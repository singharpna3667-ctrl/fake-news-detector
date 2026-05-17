const { retrainFromDataset, evaluateModel } = require('./classifier');

console.log('Retraining from dataset.json...');
const { classifier } = retrainFromDataset();
const metrics = evaluateModel(classifier);

console.log(`Done. Samples: ${metrics.total} (fake: ${metrics.fakeCount}, real: ${metrics.realCount})`);
console.log(`Training accuracy: ${metrics.accuracy}%`);
