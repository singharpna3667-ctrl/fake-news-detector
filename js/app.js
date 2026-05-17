const API = '';

const SAMPLES = {
  fake:
    'Breaking: Scientists confirm drinking bleach cures coronavirus overnight — government hides the cure from public',
  real:
    'Federal Reserve raises interest rates by a quarter point amid ongoing inflation concerns, officials say'
};

let lastAnalyzedText = '';

const form = document.getElementById('analyzeForm');
const textarea = document.getElementById('newsText');
const charCount = document.getElementById('charCount');
const clearBtn = document.getElementById('clearBtn');
const submitBtn = document.getElementById('submitBtn');
const btnLabel = submitBtn.querySelector('.btn-label');
const btnSpinner = submitBtn.querySelector('.btn-spinner');
const resultPanel = document.getElementById('resultPanel');
const errorBox = document.getElementById('errorBox');
const verdictIcon = document.getElementById('verdictIcon');
const verdictTitle = document.getElementById('verdictTitle');
const confidenceValue = document.getElementById('confidenceValue');
const confidenceBar = document.getElementById('confidenceBar');
const probabilityGrid = document.getElementById('probabilityGrid');
const indicatorsBlock = document.getElementById('indicatorsBlock');
const indicatorsList = document.getElementById('indicatorsList');
const resultNote = document.getElementById('resultNote');
const teachBlock = document.getElementById('teachBlock');
const teachStatus = document.getElementById('teachStatus');
const teachFakeBtn = document.getElementById('teachFakeBtn');
const teachRealBtn = document.getElementById('teachRealBtn');
const learnForm = document.getElementById('learnForm');
const learnText = document.getElementById('learnText');
const learnMessage = document.getElementById('learnMessage');

function setLoading(loading) {
  submitBtn.disabled = loading;
  btnSpinner.hidden = !loading;
  btnLabel.textContent = loading ? 'Analyzing…' : 'Analyze text';
}

function hideError() {
  errorBox.hidden = true;
  errorBox.textContent = '';
}

function showError(message) {
  errorBox.hidden = false;
  errorBox.textContent = message;
  resultPanel.hidden = true;
}

function updateCharCount() {
  charCount.textContent = textarea.value.length;
}

function renderResult(data) {
  hideError();
  resultPanel.hidden = false;
  teachBlock.hidden = data.label === 'unknown';
  teachStatus.hidden = true;

  const isFake = data.label === 'fake';
  const isReal = data.label === 'real';

  verdictIcon.className = 'verdict-icon ' + (data.label || 'unknown');
  verdictIcon.textContent = isFake ? '⚠' : isReal ? '✓' : '?';

  verdictTitle.textContent = data.verdict || 'Unknown';
  verdictTitle.className = isFake ? 'fake' : isReal ? 'real' : '';

  const conf = data.confidence || 0;
  confidenceValue.textContent = conf + '%';
  confidenceBar.style.width = conf + '%';
  confidenceBar.className = 'confidence-fill ' + (isFake ? 'fake' : isReal ? 'real' : '');

  if (data.probabilities && data.probabilities.length) {
    probabilityGrid.innerHTML = data.probabilities
      .map(
        (p) => `
      <div class="prob-card ${p.label}">
        <span class="label">${p.label === 'fake' ? 'Fake probability' : 'Real probability'}</span>
        <span class="score">${p.score}%</span>
      </div>`
      )
      .join('');
    probabilityGrid.hidden = false;
  } else {
    probabilityGrid.hidden = true;
  }

  if (data.indicators && data.indicators.length) {
    indicatorsBlock.hidden = false;
    indicatorsList.innerHTML = data.indicators.map((i) => `<li>${escapeHtml(i)}</li>`).join('');
  } else {
    indicatorsBlock.hidden = true;
  }

  if (data.note) {
    resultNote.hidden = false;
    resultNote.textContent = data.note;
  } else {
    resultNote.hidden = true;
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function analyzeText(text) {
  setLoading(true);
  hideError();
  lastAnalyzedText = text;

  try {
    const res = await fetch(`${API}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });

    const data = await res.json();

    if (!res.ok) {
      showError(data.error || 'Analysis failed.');
      return;
    }

    renderResult(data);
  } catch {
    showError('Cannot reach server. Run npm start in the project folder.');
  } finally {
    setLoading(false);
  }
}

async function teachModel(label) {
  const text = lastAnalyzedText || textarea.value.trim();
  if (!text) return;

  teachStatus.hidden = false;
  teachStatus.textContent = 'Saving to dataset.json and retraining…';

  try {
    const res = await fetch(`${API}/api/learn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, label })
    });
    const data = await res.json();

    if (!res.ok) {
      teachStatus.textContent = data.error || 'Could not save sample.';
      return;
    }

    teachStatus.textContent = data.message + ` (${data.totalSamples} samples, ${data.trainingAccuracy} accuracy)`;
    loadModelInfo();
    if (data.analysis) renderResult(data.analysis);
  } catch {
    teachStatus.textContent = 'Server error while training.';
  }
}

async function learnFromForm(text, label) {
  learnMessage.hidden = false;
  learnMessage.className = 'learn-message';
  learnMessage.textContent = 'Saving and retraining model…';

  try {
    const res = await fetch(`${API}/api/learn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, label })
    });
    const data = await res.json();

    if (!res.ok) {
      learnMessage.className = 'learn-message error';
      learnMessage.textContent = data.error || 'Failed to save.';
      return;
    }

    learnMessage.textContent =
      data.message + ` Total: ${data.totalSamples} samples · Accuracy: ${data.trainingAccuracy}`;
    learnText.value = '';
    loadModelInfo();
  } catch {
    learnMessage.className = 'learn-message error';
    learnMessage.textContent = 'Cannot reach server.';
  }
}

async function loadModelInfo() {
  try {
    const res = await fetch(`${API}/api/model-info`);
    const info = await res.json();
    if (info.trainingAccuracy) {
      document.getElementById('statAccuracy').textContent = info.trainingAccuracy;
    }
    if (info.trainingSamples) {
      document.getElementById('statSamples').textContent = info.trainingSamples;
    }
  } catch {
    document.getElementById('statAccuracy').textContent = 'N/A';
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = textarea.value.trim();
  if (!text) {
    showError('Please enter some news text to analyze.');
    return;
  }
  analyzeText(text);
});

learnForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = learnText.value.trim();
  const label = document.querySelector('input[name="learnLabel"]:checked')?.value;
  if (!text) {
    learnMessage.hidden = false;
    learnMessage.className = 'learn-message error';
    learnMessage.textContent = 'Enter a headline to add.';
    return;
  }
  learnFromForm(text, label);
});

textarea.addEventListener('input', updateCharCount);

clearBtn.addEventListener('click', () => {
  textarea.value = '';
  lastAnalyzedText = '';
  updateCharCount();
  resultPanel.hidden = true;
  hideError();
  textarea.focus();
});

teachFakeBtn.addEventListener('click', () => teachModel('fake'));
teachRealBtn.addEventListener('click', () => teachModel('real'));

document.querySelectorAll('.example-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.sample;
    textarea.value = SAMPLES[key] || '';
    updateCharCount();
    analyzeText(textarea.value);
  });
});

document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener('click', (e) => {
    const id = link.getAttribute('href');
    if (id === '#') return;
    e.preventDefault();
    document.querySelector(id)?.scrollIntoView({ behavior: 'smooth' });
  });
});

updateCharCount();
loadModelInfo();
