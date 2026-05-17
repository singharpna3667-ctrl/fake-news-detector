# TruthLens — Fake News Detection System

College final-year project: a full-stack web app that classifies news text as **likely fake** or **likely reliable** using **Multinomial Naive Bayes** machine learning in Node.js.

## Tech stack

| Layer | Technology |
|-------|------------|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Node.js, Express |
| Machine learning | Natural.js (Naive Bayes classifier) |

## How to run

```bash
cd fake-news-detector
npm install
npm run train    # optional — retrains and saves model
npm start
```

Open **http://localhost:3000** in your browser.

## API

**POST** `/api/analyze`

```json
{ "text": "Your news headline or paragraph here" }
```

**GET** `/api/model-info` — algorithm name, training accuracy, sample count

## ML pipeline (for viva / report)

1. **Dataset** — labeled fake vs real headlines in `ml/dataset.json`
2. **Preprocessing** — tokenization, stop-word removal, Porter stemming
3. **Training** — `natural.BayesClassifier` learns word probabilities per class
4. **Inference** — new text is preprocessed and classified with confidence scores
5. **Heuristics** — optional red-flag patterns (clickbait, conspiracy language)

## Project structure

```
fake-news-detector/
├── server.js           # Express API
├── ml/
│   ├── classifier.js   # ML logic
│   ├── dataset.json    # Training data
│   ├── train.js        # Train script
│   └── model.json      # Saved model (generated)
└── public/
    ├── index.html
    ├── css/style.css
    └── js/app.js
```

## Limitations (mention in presentation)

- Trained on a small curated dataset; not a substitute for fact-checking
- Works best on English headline-style text
- For production, use larger datasets (e.g. LIAR, FakeNewsNet) and cross-validation

## License

MIT — for educational use.
