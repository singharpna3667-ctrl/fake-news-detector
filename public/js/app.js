const API = '';

const SAMPLES = {
  fake:
    'Breaking: Scientists confirm drinking bleach cures coronavirus overnight — government hides the cure from public',
  real:
    'Federal Reserve raises interest rates by a quarter point amid ongoing inflation concerns, officials say'
};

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

  const isFake = data.label === 'fake';
  const isReal = data.label === 'real';
  const isUnknown = data.label === 'unknown';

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
    if (info.name) {
      document.getElementById('statAlgorithm').textContent = 'Naive Bayes';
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

textarea.addEventListener('input', updateCharCount);

clearBtn.addEventListener('click', () => {
  textarea.value = '';
  updateCharCount();
  resultPanel.hidden = true;
  hideError();
  textarea.focus();
});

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
