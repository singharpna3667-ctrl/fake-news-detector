const { trainClassifier, saveModel, evaluateModel } = require('./classifier');

console.log('Training Naive Bayes classifier on dataset...');
const classifier = trainClassifier();
saveModel(classifier);

const metrics = evaluateModel(classifier);
console.log(`Training complete. Model saved.`);
console.log(`Training-set accuracy: ${metrics.accuracy}% (${metrics.correct}/${metrics.total})`);
