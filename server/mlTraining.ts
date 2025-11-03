import LogisticRegression from 'ml-logistic-regression';
import { Matrix } from 'ml-matrix';
import { promises as fs } from 'fs';
import path from 'path';
import type { TrainingExample } from './datasetBuilder.js';

export interface TrainedModel {
  model: LogisticRegression;
  featureCount: number;
  trainedAt: string;
  eventFilter: string;
  performance: ModelPerformance;
}

export interface ModelPerformance {
  accuracy: number;
  brierScore: number;
  logLoss: number;
  rocAuc: number;
  validationSamples: number;
  trainingSamples: number;
}

export interface DataSplit {
  trainX: number[][];
  trainY: number[];
  valX: number[][];
  valY: number[];
  testX: number[][];
  testY: number[];
}

const MODEL_DIR = path.join(process.cwd(), 'ml_models');
const MODEL_PATH = path.join(MODEL_DIR, 'match_predictor.json');

/**
 * CRITICAL: Metadata fields to exclude from numeric feature matrices
 * These are string/non-numeric fields that should NOT be included in ML training/inference
 */
export const METADATA_FIELDS = [
  'team1_name', 
  'team2_name', 
  'map_name', 
  'feature_extraction_date', 
  'missing_features_count'
];

/**
 * Extract numeric features from a feature vector, excluding metadata fields
 * MUST be used consistently in both training and inference to ensure feature shape matches
 */
export function extractNumericFeatures(features: Record<string, any>): number[] {
  const numericFeatures = Object.entries(features)
    .filter(([key]) => !METADATA_FIELDS.includes(key))
    .map(([_, value]) => value as number);
  
  // Validate all features are numeric
  const hasInvalidFeature = numericFeatures.some(val => typeof val !== 'number' || !isFinite(val));
  if (hasInvalidFeature) {
    const invalidKeys = Object.entries(features)
      .filter(([key, val]) => !METADATA_FIELDS.includes(key) && (typeof val !== 'number' || !isFinite(val)))
      .map(([key]) => key);
    throw new Error(`Invalid non-numeric features found: ${invalidKeys.join(', ')}`);
  }
  
  return numericFeatures;
}

/**
 * Split dataset into train/validation/test sets with stratification
 * 70% train, 15% validation, 15% test
 */
export function splitDataset(examples: TrainingExample[]): DataSplit {
  console.log(`📊 Splitting ${examples.length} examples into train/val/test sets...`);
  
  // Shuffle examples for random split
  const shuffled = [...examples].sort(() => Math.random() - 0.5);
  
  // Separate by class for stratification
  const class0 = shuffled.filter(ex => ex.label === 0);
  const class1 = shuffled.filter(ex => ex.label === 1);
  
  console.log(`   Class distribution: ${class0.length} losses, ${class1.length} wins`);
  
  // Calculate split indices for each class
  const split = (arr: TrainingExample[]) => {
    const trainSize = Math.floor(arr.length * 0.7);
    const valSize = Math.floor(arr.length * 0.15);
    
    return {
      train: arr.slice(0, trainSize),
      val: arr.slice(trainSize, trainSize + valSize),
      test: arr.slice(trainSize + valSize)
    };
  };
  
  const split0 = split(class0);
  const split1 = split(class1);
  
  // Combine and convert to features/labels using shared helper
  const toArrays = (examples: TrainingExample[]) => {
    const X = examples.map(ex => extractNumericFeatures(ex.features));
    const y = examples.map(ex => ex.label);
    return { X, y };
  };
  
  const train = toArrays([...split0.train, ...split1.train]);
  const val = toArrays([...split0.val, ...split1.val]);
  const test = toArrays([...split0.test, ...split1.test]);
  
  console.log(`   ✅ Split complete: train=${train.y.length}, val=${val.y.length}, test=${test.y.length}`);
  
  return {
    trainX: train.X,
    trainY: train.y,
    valX: val.X,
    valY: val.y,
    testX: test.X,
    testY: test.y
  };
}

/**
 * Train logistic regression model on match prediction data
 */
export async function trainModel(
  examples: TrainingExample[],
  eventFilter: string = 'All Events'
): Promise<TrainedModel> {
  console.log(`🎓 Starting model training with ${examples.length} examples...`);
  
  if (examples.length === 0) {
    throw new Error('No training examples provided');
  }
  
  // Split dataset
  const { trainX, trainY, valX, valY } = splitDataset(examples);
  
  // Extract feature count from first example (excluding metadata)
  const featureCount = extractNumericFeatures(examples[0].features).length;
  console.log(`   Feature count: ${featureCount} (numeric features only)`);
  
  // Train logistic regression model
  console.log('   🔧 Training logistic regression model...');
  const model = new LogisticRegression({
    numSteps: 1000,
    learningRate: 0.005
  });
  
  // Convert arrays to Matrix objects
  const X = new Matrix(trainX);
  const Y = Matrix.columnVector(trainY);
  
  model.train(X, Y);
  console.log('   ✅ Model training complete');
  
  // Evaluate on validation set
  console.log('   📊 Evaluating model performance...');
  const performance = evaluateModel(model, valX, valY, trainY.length);
  
  console.log(`   ✅ Validation Accuracy: ${(performance.accuracy * 100).toFixed(2)}%`);
  console.log(`   ✅ Brier Score: ${performance.brierScore.toFixed(4)}`);
  console.log(`   ✅ Log Loss: ${performance.logLoss.toFixed(4)}`);
  console.log(`   ✅ ROC-AUC: ${performance.rocAuc.toFixed(4)}`);
  
  return {
    model,
    featureCount,
    trainedAt: new Date().toISOString(),
    eventFilter,
    performance
  };
}

/**
 * Evaluate model performance on validation set
 */
function evaluateModel(
  model: LogisticRegression,
  valX: number[][],
  valY: number[],
  trainingSamples: number
): ModelPerformance {
  // Convert validation data to Matrix for prediction
  const valXMatrix = new Matrix(valX);
  
  // Get predictions (probabilities)
  const probabilities = model.predict(valXMatrix);
  
  // Convert to binary predictions (threshold = 0.5)
  const predictions = probabilities.map((p: number) => p >= 0.5 ? 1 : 0);
  
  // Calculate accuracy
  const correct = predictions.filter((pred: number, i: number) => pred === valY[i]).length;
  const accuracy = correct / valY.length;
  
  // Calculate Brier Score (mean squared error of probabilities)
  const brierScore = probabilities.reduce((sum: number, prob: number, i: number) => {
    return sum + Math.pow(prob - valY[i], 2);
  }, 0) / valY.length;
  
  // Calculate Log Loss (binary cross-entropy)
  const epsilon = 1e-15; // Prevent log(0)
  const logLoss = -probabilities.reduce((sum: number, prob: number, i: number) => {
    const p = Math.max(epsilon, Math.min(1 - epsilon, prob));
    const actual = valY[i];
    return sum + (actual * Math.log(p) + (1 - actual) * Math.log(1 - p));
  }, 0) / valY.length;
  
  // Calculate ROC-AUC (simplified approximation)
  const rocAuc = calculateROCAUC(probabilities, valY);
  
  return {
    accuracy,
    brierScore,
    logLoss,
    rocAuc,
    validationSamples: valY.length,
    trainingSamples
  };
}

/**
 * Calculate ROC-AUC score
 */
function calculateROCAUC(probabilities: number[], labels: number[]): number {
  // Create pairs of (probability, label)
  const pairs = probabilities.map((prob, i) => ({ prob, label: labels[i] }));
  
  // Sort by probability descending
  pairs.sort((a, b) => b.prob - a.prob);
  
  // Count positive and negative samples
  const positives = labels.filter(l => l === 1).length;
  const negatives = labels.length - positives;
  
  if (positives === 0 || negatives === 0) {
    return 0.5; // No discrimination possible
  }
  
  // Calculate AUC using trapezoidal rule
  let truePositives = 0;
  let falsePositives = 0;
  let auc = 0;
  let prevFPR = 0;
  
  for (const pair of pairs) {
    if (pair.label === 1) {
      truePositives++;
    } else {
      falsePositives++;
      const tpr = truePositives / positives;
      const fpr = falsePositives / negatives;
      auc += (fpr - prevFPR) * tpr;
      prevFPR = fpr;
    }
  }
  
  return auc;
}

/**
 * Save trained model to disk
 */
export async function saveModel(trainedModel: TrainedModel): Promise<void> {
  console.log('💾 Saving model to disk...');
  
  // Ensure model directory exists
  await fs.mkdir(MODEL_DIR, { recursive: true });
  
  // Serialize model using built-in toJSON method
  const modelData = trainedModel.model.toJSON();
  
  const serialized = {
    model: modelData,
    featureCount: trainedModel.featureCount,
    trainedAt: trainedModel.trainedAt,
    eventFilter: trainedModel.eventFilter,
    performance: trainedModel.performance
  };
  
  // Write to file
  await fs.writeFile(MODEL_PATH, JSON.stringify(serialized, null, 2));
  console.log(`   ✅ Model saved to ${MODEL_PATH}`);
}

/**
 * Load trained model from disk
 */
export async function loadModel(): Promise<TrainedModel | null> {
  try {
    const data = await fs.readFile(MODEL_PATH, 'utf-8');
    const parsed = JSON.parse(data);
    
    // Load model using built-in load method
    const model = LogisticRegression.load(parsed.model);
    
    console.log(`✅ Loaded model trained on ${parsed.trainedAt}`);
    
    return {
      model,
      featureCount: parsed.featureCount,
      trainedAt: parsed.trainedAt,
      eventFilter: parsed.eventFilter,
      performance: parsed.performance
    };
  } catch (error) {
    console.log('⚠️ No saved model found');
    return null;
  }
}

/**
 * Predict match outcome using trained model
 * CRITICAL: Uses extractNumericFeatures() to match training feature shape
 */
export function predictMatch(
  model: LogisticRegression,
  features: Record<string, any>
): { probability: number; confidence: number; warning?: string } {
  // CRITICAL: Extract numeric features only (excluding metadata)
  // This MUST match the feature shape used during training
  const featureArray = extractNumericFeatures(features);
  
  // Log feature statistics for debugging
  console.log('\n🔍 PREDICTION FEATURE DIAGNOSTICS:');
  console.log(`   Total features: ${featureArray.length}`);
  console.log(`   Min value: ${Math.min(...featureArray).toFixed(4)}`);
  console.log(`   Max value: ${Math.max(...featureArray).toFixed(4)}`);
  console.log(`   Avg value: ${(featureArray.reduce((sum, v) => sum + v, 0) / featureArray.length).toFixed(4)}`);
  console.log(`   Zero features: ${featureArray.filter(v => v === 0).length}`);
  
  // Log sample feature values for key metrics
  const featureEntries = Object.entries(features).filter(([key]) => !METADATA_FIELDS.includes(key));
  console.log('\n📊 Sample Feature Values:');
  console.log(`   team1_tir: ${features.team1_tir?.toFixed(2)}`);
  console.log(`   team2_tir: ${features.team2_tir?.toFixed(2)}`);
  console.log(`   team1_avg_piv: ${features.team1_avg_piv?.toFixed(2)}`);
  console.log(`   team2_avg_piv: ${features.team2_avg_piv?.toFixed(2)}`);
  console.log(`   delta_tir: ${features.delta_tir?.toFixed(2)}`);
  console.log(`   delta_avg_piv: ${features.delta_avg_piv?.toFixed(2)}`);
  
  // Convert to Matrix for prediction
  const featureMatrix = new Matrix([featureArray]);
  const probabilities = model.predict(featureMatrix);
  let probability = probabilities[0];
  
  // VALIDATION: Clamp extreme predictions to reasonable range
  // If prediction is >95% or <5%, it's likely due to feature imbalance
  const originalProbability = probability;
  let warning: string | undefined;
  
  if (probability > 0.95) {
    console.warn(`⚠️  EXTREME PREDICTION DETECTED: ${(probability * 100).toFixed(1)}% - clamping to 95%`);
    probability = 0.95;
    warning = `Prediction was extremely confident (${(originalProbability * 100).toFixed(1)}%). This may indicate feature imbalance. Model retraining with normalized features recommended.`;
  } else if (probability < 0.05) {
    console.warn(`⚠️  EXTREME PREDICTION DETECTED: ${(probability * 100).toFixed(1)}% - clamping to 5%`);
    probability = 0.05;
    warning = `Prediction was extremely confident (${((1 - originalProbability) * 100).toFixed(1)}% for opposing team). This may indicate feature imbalance. Model retraining with normalized features recommended.`;
  }
  
  if (warning) {
    console.warn(`   This suggests feature normalization or model retraining may be needed`);
  }
  
  // Calculate confidence (distance from 0.5)
  const confidence = Math.abs(probability - 0.5) * 2;
  
  console.log(`\n🎯 Final Prediction: ${(probability * 100).toFixed(1)}% win probability (confidence: ${(confidence * 100).toFixed(1)}%)`);
  
  return { probability, confidence, warning };
}
