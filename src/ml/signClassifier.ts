import * as tf from '@tensorflow/tfjs';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type {
  LandmarkPoint,
  PredictionCandidate,
  SignLanguage,
  SignModelMetadata,
} from '../types';
import { normalizeLandmarks } from './landmarks';

let landmarkerInstance: HandLandmarker | null = null;
let landmarkerPromise: Promise<HandLandmarker> | null = null;

export async function getHandLandmarker(): Promise<HandLandmarker> {
  if (landmarkerInstance) return landmarkerInstance;
  if (landmarkerPromise) return landmarkerPromise;

  landmarkerPromise = (async () => {
    let vision;
    try {
      vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
    } catch {
      vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );
    }

    const tryCreate = async (modelAssetPath: string, delegate: 'GPU' | 'CPU') => {
      return HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
      });
    };

    try {
      landmarkerInstance = await tryCreate('./mediapipe/hand_landmarker.task', 'GPU');
    } catch {
      try {
        landmarkerInstance = await tryCreate('./mediapipe/hand_landmarker.task', 'CPU');
      } catch {
        landmarkerInstance = await tryCreate(
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
          'CPU'
        );
      }
    }
    return landmarkerInstance;
  })();

  return landmarkerPromise;
}

export interface LoadedSignModel {
  model: tf.LayersModel;
  metadata: SignModelMetadata;
  source: 'bundled' | 'custom-url';
}

export async function loadBundledSignModel(language: SignLanguage): Promise<LoadedSignModel> {
  const dir = language === 'ASL' ? './models/asl' : './models/fsl';
  const [model, metaRes] = await Promise.all([
    tf.loadLayersModel(`${dir}/model.json`),
    fetch(`${dir}/labels.json`),
  ]);
  if (!metaRes.ok) {
    throw new Error(`Could not load ${language} sign labels metadata.`);
  }
  const metadata = (await metaRes.json()) as SignModelMetadata;
  return { model, metadata, source: 'bundled' };
}

export async function loadCustomUrlModel(
  url: string,
  language: SignLanguage,
  customLabels: string[]
): Promise<LoadedSignModel> {
  const model = await tf.loadLayersModel(url);
  const metadata: SignModelMetadata = {
    language,
    inputFormat: '63 normalized hand landmarks',
    labels: customLabels,
    signs: customLabels.map((label) => ({
      label,
      description: 'Custom user-supplied TensorFlow.js classifier output class.',
    })),
    validationAccuracy: 0,
    validationLoss: 0,
    trainedAt: new Date().toISOString(),
  };
  return { model, metadata, source: 'custom-url' };
}

export interface CustomTrainedSign {
  id: string;
  language: SignLanguage;
  label: string;
  samples: number[][];
}

/**
 * Predicts top sign candidates from 21 hand landmarks.
 * Also supports user-recorded custom sign prototypes via cosine-similarity matching
 * so seniors or caregivers can teach new signs live on their own hands.
 */
export async function predictSign(
  loaded: LoadedSignModel | null,
  landmarks: LandmarkPoint[],
  aspectRatio: number,
  customSigns: CustomTrainedSign[] = []
): Promise<PredictionCandidate[]> {
  const features = normalizeLandmarks(landmarks, aspectRatio);
  const candidates: PredictionCandidate[] = [];

  if (loaded) {
    const tensor = tf.tensor2d([features], [1, 63]);
    const prediction = loaded.model.predict(tensor) as tf.Tensor;
    const probs = await prediction.data();
    tensor.dispose();
    prediction.dispose();

    for (let i = 0; i < probs.length; i++) {
      const label = loaded.metadata.labels[i] || `Class ${i + 1}`;
      candidates.push({ label, confidence: probs[i] });
    }
  }

  // Evaluate any custom-recorded hand signs using nearest-centroid similarity
  for (const custom of customSigns) {
    if (custom.samples.length === 0) continue;
    let bestDist = Infinity;
    for (const sample of custom.samples) {
      let sq = 0;
      for (let i = 0; i < 63; i++) {
        const d = features[i] - sample[i];
        sq += d * d;
      }
      const dist = Math.sqrt(sq / 63);
      if (dist < bestDist) bestDist = dist;
    }
    // Convert normalized Euclidean distance into a calibrated 0..1 score
    const score = Math.max(0, Math.min(0.99, Math.exp(-bestDist * 4.2)));
    if (score > 0.45) {
      candidates.push({ label: `${custom.label} (Custom)`, confidence: score });
    }
  }

  candidates.sort((a, b) => b.confidence - a.confidence);
  return candidates.slice(0, 3);
}
