const express = require('express');
const cors = require('cors');
const path = require('path');
const {
  retrainFromDataset,
  evaluateModel,
  analyzeText,
  addTrainingSample,
  getDatasetStats,
  getClassifier
} = require('./ml/classifier');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public')));

let modelInfo = null;

function refreshModelInfo() {
  const classifier = getClassifier();
  const metrics = evaluateModel(classifier);
  const stats = getDatasetStats();
  modelInfo = {
    name: 'Multinomial Naive Bayes',
    library: 'Natural.js',
    features: 'Tokenization, stop-word removal, Porter stemming',
    trainingSamples: metrics.total,
    fakeSamples: metrics.fakeCount,
    realSamples: metrics.realCount,
    trainingAccuracy: `${metrics.accuracy}%`,
    classes: ['fake', 'real'],
    liveInference: true,
    description:
      'Any new headline is analyzed instantly. Add labeled samples to dataset.json to improve future predictions.'
  };
  return modelInfo;
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'TruthLens Fake News Detector' });
});

app.get('/api/model-info', (_req, res) => {
  res.json(modelInfo || refreshModelInfo());
});

app.get('/api/dataset/stats', (_req, res) => {
  try {
    res.json(getDatasetStats());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** Classify ANY new headline — does not need to be in dataset */
app.post('/api/analyze', (req, res) => {
  const { text } = req.body || {};

  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Please provide news text to analyze.' });
  }

  if (text.length > 5000) {
    return res.status(400).json({ error: 'Text is too long. Maximum 5000 characters.' });
  }

  try {
    const result = analyzeText(text.trim());
    res.json({
      ...result,
      analyzedAt: new Date().toISOString(),
      charCount: text.trim().length
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Analysis failed. Please try again.' });
  }
});

/** Teach the model: save headline to dataset.json + retrain */
app.post('/api/learn', (req, res) => {
  const { text, label } = req.body || {};

  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Please provide headline text.' });
  }

  if (label !== 'fake' && label !== 'real') {
    return res.status(400).json({ error: 'Label must be "fake" or "real".' });
  }

  try {
    const learnResult = addTrainingSample(text.trim(), label, 'user');
    const analysis = analyzeText(text.trim());
    refreshModelInfo();

    res.json({
      ...learnResult,
      analysis,
      modelInfo
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/** Full retrain from entire dataset.json */
app.post('/api/retrain', (_req, res) => {
  try {
    retrainFromDataset();
    const info = refreshModelInfo();
    res.json({ success: true, message: 'Model retrained from dataset.json', modelInfo: info });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

try {
  retrainFromDataset();
  refreshModelInfo();
  console.log(`Model ready — ${modelInfo.trainingSamples} samples, accuracy: ${modelInfo.trainingAccuracy}`);
} catch (err) {
  console.error('Model init failed:', err.message);
}

app.listen(PORT, () => {
  console.log(`TruthLens running at http://localhost:${PORT}`);
});
