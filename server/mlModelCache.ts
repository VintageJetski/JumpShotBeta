import fs from 'fs/promises';
import path from 'path';
import LogisticRegression from 'ml-logistic-regression';

const CACHE_DIR = path.join(process.cwd(), 'server', 'ml_cache');
const MODEL_FILE = 'trained_model.json';
const METADATA_FILE = 'model_metadata.json';

export interface ModelMetadata {
  trainedAt: string;
  datasetSize: number;
  accuracy: number;
  logLoss: number;
  rocAuc: number;
  brierScore: number;
  eventFilter: string;
  minDate?: string;
  maxDate?: string;
  hyperparameters: {
    learningRate: number;
    iterations: number;
  };
  featureCount: number;
  crossValidationFolds: number;
}

export interface NormalizationParams {
  mean: number[];
  std: number[];
  featureCount: number;
}

export interface SerializedModel {
  weights: number[];
  normalization: NormalizationParams;
  options: {
    numSteps: number;
    learningRate: number;
  };
  metadata: ModelMetadata;
}

let cachedModel: LogisticRegression | null = null;
let cachedMetadata: ModelMetadata | null = null;
let cachedNormalization: NormalizationParams | null = null;

export async function saveModel(
  model: LogisticRegression,
  normalization: NormalizationParams,
  metadata: ModelMetadata
): Promise<void> {
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });

    const weightsArray = model.weights ? model.weights.to1DArray() : [];
    
    const serialized: SerializedModel = {
      weights: weightsArray,
      normalization,
      options: {
        numSteps: (model as any).numSteps || 1000,
        learningRate: (model as any).learningRate || 0.005
      },
      metadata
    };

    const modelPath = path.join(CACHE_DIR, MODEL_FILE);
    const metadataPath = path.join(CACHE_DIR, METADATA_FILE);

    await fs.writeFile(modelPath, JSON.stringify(serialized, null, 2));
    await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2));

    cachedModel = model;
    cachedMetadata = metadata;
    cachedNormalization = normalization;

    console.log('💾 Model saved to cache:', modelPath);
    console.log('📊 Model metadata:', {
      trainedAt: metadata.trainedAt,
      datasetSize: metadata.datasetSize,
      accuracy: metadata.accuracy.toFixed(3),
      logLoss: metadata.logLoss.toFixed(3)
    });
  } catch (error) {
    console.error('❌ Failed to save model to cache:', error);
    throw error;
  }
}

export async function loadModel(): Promise<{
  model: LogisticRegression | null;
  metadata: ModelMetadata | null;
  normalization: NormalizationParams | null;
}> {
  if (cachedModel && cachedMetadata && cachedNormalization) {
    console.log('✅ Using in-memory cached model');
    return { model: cachedModel, metadata: cachedMetadata, normalization: cachedNormalization };
  }

  try {
    const modelPath = path.join(CACHE_DIR, MODEL_FILE);
    const metadataPath = path.join(CACHE_DIR, METADATA_FILE);

    const modelExists = await fs.access(modelPath).then(() => true).catch(() => false);
    const metadataExists = await fs.access(metadataPath).then(() => true).catch(() => false);

    if (!modelExists || !metadataExists) {
      console.log('ℹ️  No cached model found');
      return { model: null, metadata: null, normalization: null };
    }

    const modelData = await fs.readFile(modelPath, 'utf-8');
    const metadataData = await fs.readFile(metadataPath, 'utf-8');

    const serialized: SerializedModel = JSON.parse(modelData);
    const metadata: ModelMetadata = JSON.parse(metadataData);

    const LRModule = await import('ml-logistic-regression');
    const LR = LRModule.default;
    const Matrix = (await import('ml-matrix')).Matrix;

    // CRITICAL: Create column vector (N×1) not row vector (1×N)
    // ml-logistic-regression expects weights as a column vector
    const weightsMatrix = Matrix.columnVector(serialized.weights);
    
    const model = new LR({
      numSteps: serialized.options.numSteps,
      learningRate: serialized.options.learningRate
    });

    (model as any).weights = weightsMatrix;

    cachedModel = model;
    cachedMetadata = metadata;
    cachedNormalization = serialized.normalization;

    console.log('✅ Loaded model from cache:', {
      trainedAt: metadata.trainedAt,
      datasetSize: metadata.datasetSize,
      accuracy: metadata.accuracy.toFixed(3),
      age: getModelAge(metadata.trainedAt)
    });

    return { model, metadata, normalization: serialized.normalization };
  } catch (error) {
    console.error('❌ Failed to load model from cache:', error);
    return { model: null, metadata: null, normalization: null };
  }
}

export async function clearCache(): Promise<void> {
  try {
    const modelPath = path.join(CACHE_DIR, MODEL_FILE);
    const metadataPath = path.join(CACHE_DIR, METADATA_FILE);

    await fs.unlink(modelPath).catch(() => {});
    await fs.unlink(metadataPath).catch(() => {});

    cachedModel = null;
    cachedMetadata = null;
    cachedNormalization = null;

    console.log('🗑️  Model cache cleared');
  } catch (error) {
    console.error('❌ Failed to clear cache:', error);
    throw error;
  }
}

export async function getCachedMetadata(): Promise<ModelMetadata | null> {
  if (cachedMetadata) {
    return cachedMetadata;
  }

  try {
    const metadataPath = path.join(CACHE_DIR, METADATA_FILE);
    const exists = await fs.access(metadataPath).then(() => true).catch(() => false);
    
    if (!exists) {
      return null;
    }

    const data = await fs.readFile(metadataPath, 'utf-8');
    const metadata: ModelMetadata = JSON.parse(data);
    cachedMetadata = metadata;
    return metadata;
  } catch (error) {
    console.error('❌ Failed to load metadata:', error);
    return null;
  }
}

export function getInMemoryModel(): LogisticRegression | null {
  return cachedModel;
}

export function getInMemoryMetadata(): ModelMetadata | null {
  return cachedMetadata;
}

function getModelAge(trainedAt: string): string {
  const trained = new Date(trainedAt);
  const now = new Date();
  const diffMs = now.getTime() - trained.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 0) {
    return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  } else if (diffHours > 0) {
    return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  } else {
    return 'just now';
  }
}
