const fs = require('fs');
const path = require('path');
const natural = require('natural');

const MODEL_PATH = path.join(__dirname, 'model.json');
const DATASET_PATH = path.join(__dirname, 'dataset.json');

const tokenizer = new natural.WordTokenizer();
const stemmer = natural.PorterStemmer;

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

function loadDataset() {
  const raw = fs.readFileSync(DATASET_PATH, 'utf8');
  return JSON.parse(raw);
}

function trainClassifier() {
  const dataset = loadDataset();
  const classifier = new natural.BayesClassifier();

  dataset.fake.forEach((sample) => {
    classifier.addDocument(preprocess(sample), 'fake');
  });
  dataset.real.forEach((sample) => {
    classifier.addDocument(preprocess(sample), 'real');
  });

  classifier.train();
  return classifier;
}

function saveModel(classifier) {
fs.writeFileSync(
    MODEL_PATH,
    JSON.stringify(classifier),
    'utf8'
);
}

function loadModel() {

    const data = fs.readFileSync(MODEL_PATH, 'utf8');

    return natural.BayesClassifier.restore(JSON.parse(data));
}

function getClassifier() {
  let classifier = loadModel();
  if (!classifier) {
    classifier = trainClassifier();
    saveModel(classifier);
  }
  return classifier;
}

function evaluateModel(classifier) {
  const dataset = loadDataset();
  let correct = 0;
  let total = 0;
  const details = { fake: { tp: 0, fn: 0 }, real: { tp: 0, fn: 0 } };

  const test = [
    ...dataset.fake.map((t) => ({ text: t, label: 'fake' })),
    ...dataset.real.map((t) => ({ text: t, label: 'real' }))
  ];

  test.forEach(({ text, label }) => {
    const predicted = classifier.classify(preprocess(text));
    total += 1;
    if (predicted === label) {
      correct += 1;
      if (label === 'fake') details.fake.tp += 1;
      else details.real.tp += 1;
    } else if (label === 'fake') {
      details.fake.fn += 1;
    } else {
      details.real.fn += 1;
    }
  });

  const accuracy = total ? ((correct / total) * 100).toFixed(1) : '0.0';
  return { accuracy, correct, total, details };
}

function analyzeText(text) {
  const classifier = getClassifier();
  const tokens = preprocess(text);

  if (tokens.length < 3) {
    return {
      label: 'unknown',
      verdict: 'Insufficient text',
      confidence: 0,
      message: 'Please enter at least a few meaningful words for analysis.',
      tokens: []
    };
  }

  const label = classifier.classify(tokens);
  const probabilities = classifier.getClassifications(tokens);
  const top = probabilities.find((p) => p.label === label) || probabilities[0];
  const confidence = Math.min(99, Math.max(51, Math.round(top.value * 100)));

  const isFake = label === 'fake';
  const riskLevel =
    confidence >= 85 ? 'high' : confidence >= 70 ? 'medium' : 'low';

  const indicators = detectHeuristics(text.toLowerCase());

  return {
    label,
    verdict: isFake ? 'Likely Fake News' : 'Likely Reliable',
    confidence,
    riskLevel,
    probabilities: probabilities.map((p) => ({
      label: p.label,
      score: Math.round(p.value * 100)
    })),
    indicators,
    tokens: tokens.slice(0, 12),
    algorithm: 'Multinomial Naive Bayes (Natural.js)'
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
    { re: /microchip|mind control|chemtrail|flat earth/i, msg: 'Known misinformation topics' }
  ];

  patterns.forEach(({ re, msg }) => {
    if (re.test(text)) flags.push(msg);
  });

  return flags.slice(0, 4);
}

module.exports = {
  trainClassifier,
  saveModel,
  getClassifier,
  evaluateModel,
  analyzeText,
  preprocess,
  MODEL_PATH
};
