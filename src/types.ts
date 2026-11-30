export type SignLanguage = 'FSL' | 'ASL';

export type PermissionStateValue = 'granted' | 'denied' | 'prompt' | 'unsupported' | 'checking';

export interface Contact {
  id: string;
  name: string;
  role: string;
  phone: string;
}

export interface GroceryItem {
  id: number;
  name: string;
  qty: number;
  price: number;
  done: boolean;
}

export interface SignClassInfo {
  label: string;
  description: string;
}

export interface SignModelMetadata {
  language: SignLanguage;
  inputFormat: string;
  labels: string[];
  signs: SignClassInfo[];
  validationAccuracy: number;
  validationLoss: number;
  trainedAt: string;
}

export interface PredictionCandidate {
  label: string;
  confidence: number;
}

export interface LandmarkPoint {
  x: number;
  y: number;
  z: number;
}

export interface BundleFileEntry {
  path: string;
  contentBase64: string;
}
