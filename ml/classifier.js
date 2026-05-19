const fs = require('fs');
const path = require('path');
const natural = require('natural');

const MODEL_PATH = path.join(__dirname, 'model.json');
const DATASET_PATH = path.join(__dirname, 'dataset.json');

const tokenizer = new natural.WordTokenizer();
const stemmer = natural.PorterStemmer;

let cachedClassifier = null;

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might',
  'that', 'this', 'these', 'those', 'it', 'its', 'as', 'by', 'with', 'from',
  'not', 'no', 'so', 'if', 'than', 'then', 'there', 'their', 'they', 'you',
  'your', 'we', 'our', 'he', 'she', 'his', 'her', 'them', 'into', 'about'
]);

function preprocess(text) {
  if (!text || typeof text !== 'string') return [];
  return tokenizer
    .tokenize(text.toLowerCase().replace(/[^\w\s']/g, ' '))
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
    .map((word) => stemmer.stem(word));
}

function normalizeText(text) {
  return text.trim().replace(/\s+/g, ' ');
}

/** Supports new { samples: [] } and legacy { fake: [], real: [] } formats */
function loadDataset() {
  const raw = fs.readFileSync(DATASET_PATH, 'utf8');
  const data = JSON.parse(raw);

  if (Array.isArray(data.samples)) {
    return {
      description: data.description || '',
      samples: data.samples
        .filter((s) => s.text && s.label)
        .map((s) => ({
          text: normalizeText(s.text),
          label: s.label === 'fake' ? 'fake' : 'real',
          category: s.category || 'general',
          addedAt: s.addedAt || null
        }))
    };
  }

  const samples = [];
  (data.fake || []).forEach((text) => {
    samples.push({ text: normalizeText(text), label: 'fake', category: 'legacy' });
  });
  (data.real || []).forEach((text) => {
    samples.push({ text: normalizeText(text), label: 'real', category: 'legacy' });
  });
  return { description: '', samples };
}

function saveDataset(dataset) {
  const payload = {
    description: dataset.description,
    samples: dataset.samples,
    lastUpdated: new Date().toISOString()
  };
  fs.writeFileSync(DATASET_PATH, JSON.stringify(payload, null, 2), 'utf8');
}

function getSamplesByLabel(dataset, label) {
  return dataset.samples.filter((s) => s.label === label);
}

function trainClassifierFromDataset(dataset) {
  const classifier = new natural.BayesClassifier();

  dataset.samples.forEach((sample) => {
    if (sample.text.split(/\s+/).length >= 3) {
      classifier.addDocument(sample.text, sample.label);
    }
  });

  classifier.train();
  return classifier;
}

function saveModel(classifier) {
  fs.writeFileSync(MODEL_PATH, JSON.stringify(classifier), 'utf8');
}

function loadModel() {
  if (!fs.existsSync(MODEL_PATH)) return null;
  const raw = JSON.parse(fs.readFileSync(MODEL_PATH, 'utf8'));
  return natural.BayesClassifier.restore(raw, stemmer);
}

function setClassifier(classifier) {
  cachedClassifier = classifier;
  saveModel(classifier);
}

function getClassifier() {
  if (cachedClassifier) return cachedClassifier;

  const dataset = loadDataset();
  if (dataset.samples.length === 0) {
    throw new Error('Dataset is empty. Add training samples first.');
  }

  cachedClassifier = loadModel();
  if (!cachedClassifier) {
    cachedClassifier = trainClassifierFromDataset(dataset);
    saveModel(cachedClassifier);
  }
  return cachedClassifier;
}

function retrainFromDataset() {
  const dataset = loadDataset();
  const classifier = trainClassifierFromDataset(dataset);
  setClassifier(classifier);
  return { dataset, classifier };
}

function evaluateModel(classifier) {
  const dataset = loadDataset();
  let correct = 0;
  let total = 0;

  dataset.samples.forEach((sample) => {
    const predicted = classifier.classify(sample.text);
    total += 1;
    if (predicted === sample.label) correct += 1;
  });

  const accuracy = total ? ((correct / total) * 100).toFixed(1) : '0.0';
  const fakeCount = getSamplesByLabel(dataset, 'fake').length;
  const realCount = getSamplesByLabel(dataset, 'real').length;

  return { accuracy, correct, total, fakeCount, realCount };
}

/**
 * Real-life flow: ANY new headline is classified without being in dataset first.
 */
function analyzeText(text) {
  const classifier = getClassifier();
  const cleaned = normalizeText(text);
  const tokens = preprocess(cleaned);
  const wordCount = cleaned.split(/\s+/).filter(Boolean).length;

  if (wordCount < 3) {
    return {
      label: 'unknown',
      verdict: 'Insufficient text',
      confidence: 0,
      message: 'Please enter at least a few meaningful words for analysis.',
      tokens: [],
      isNewHeadline: true
    };
  }

  const label = classifier.classify(cleaned);
  const rawProbs = classifier.getClassifications(cleaned);
  const sum = rawProbs.reduce((s, p) => s + p.value, 0) || 1;
  const probabilities = rawProbs.map((p) => ({
    label: p.label,
    score: Math.round((p.value / sum) * 100)
  }));
  const top = probabilities.find((p) => p.label === label) || probabilities[0];
  const confidence = Math.min(99, Math.max(52, top.score || 52));

  const isFake = label === 'fake';
  const indicators = detectHeuristics(cleaned.toLowerCase());

  return {
    label,
    verdict: isFake ? 'Likely Fake News' : 'Likely Reliable',
    confidence,
    riskLevel: confidence >= 85 ? 'high' : confidence >= 70 ? 'medium' : 'low',
    probabilities,
    indicators,
    tokens: tokens.slice(0, 12),
    algorithm: 'Multinomial Naive Bayes (Natural.js)',
    isNewHeadline: true,
    note: 'This headline was classified live — it does not need to exist in dataset.json first.'
  };
}

/**
 * Add a real labeled headline to dataset.json and retrain so future similar news improves.
 */
function addTrainingSample(text, label, category = 'user') {
  const cleaned = normalizeText(text);
  const validLabel = label === 'fake' ? 'fake' : 'real';

  if (cleaned.length < 10) {
    throw new Error('Headline is too short. Enter at least 10 characters.');
  }

  if (cleaned.split(/\s+/).filter(Boolean).length < 3) {
    throw new Error('Not enough meaningful words in headline.');
  }

  const dataset = loadDataset();
  const exists = dataset.samples.some(
    (s) => s.text.toLowerCase() === cleaned.toLowerCase()
  );

  if (!exists) {
    dataset.samples.push({
      text: cleaned,
      label: validLabel,
      category,
      addedAt: new Date().toISOString()
    });
    saveDataset(dataset);
  }

  const classifier = getClassifier();
  classifier.addDocument(cleaned, validLabel);
  classifier.train();
  setClassifier(classifier);

  const metrics = evaluateModel(classifier);

  return {
    added: !exists,
    duplicate: exists,
    totalSamples: metrics.total,
    fakeCount: metrics.fakeCount,
    realCount: metrics.realCount,
    trainingAccuracy: `${metrics.accuracy}%`,
    message: exists
      ? 'Headline already in dataset — model was refreshed.'
      : 'New headline saved to dataset.json and model retrained.'
  };
}

function getDatasetStats() {
  const dataset = loadDataset();
  const metrics = evaluateModel(getClassifier());
  return {
    totalSamples: dataset.samples.length,
    fakeCount: metrics.fakeCount,
    realCount: metrics.realCount,
    trainingAccuracy: `${metrics.accuracy}%`,
    lastUpdated: dataset.samples.length
      ? dataset.samples[dataset.samples.length - 1].addedAt
      : null
  };
}

function detectHeuristics(text) {
  const flags = [];
  const patterns = [
    { re: /click here|order now|limited time|act now/i, msg: 'Clickbait / urgency language' },
    { re: /shocking|you won'?t believe|doctors hate|secret cure/i, msg: 'Sensational phrasing' },
    { re: /they don'?t want you|mainstream media silent|cover.?up/i, msg: 'Conspiracy framing' },
    { re: /100%|guaranteed|instantly|overnight cure/i, msg: 'Unrealistic claims' },
    { re: /anonymous source|leaked|whistleblower|insider says/i, msg: 'Unverifiable sourcing' },
    { re: /microchip|mind control|chemtrail|flat earth/i, msg: 'Known misinformation topics' },
    { re: /whatsapp forward|viral post|unverified/i, msg: 'Unverified viral spread' }
  ];

  patterns.forEach(({ re, msg }) => {
    if (re.test(text)) flags.push(msg);
  });

  return flags.slice(0, 4);
}

module.exports = {
  loadDataset,
  trainClassifierFromDataset,
  retrainFromDataset,
  getClassifier,
  evaluateModel,
  analyzeText,
  addTrainingSample,
  getDatasetStats,
  preprocess,
  MODEL_PATH
};
