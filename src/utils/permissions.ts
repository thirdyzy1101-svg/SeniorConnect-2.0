import type { PermissionStateValue } from '../types';

export async function queryMediaPermission(
  name: 'camera' | 'microphone'
): Promise<PermissionStateValue> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }
  if (!navigator.permissions?.query) {
    return 'prompt';
  }
  try {
    const result = await navigator.permissions.query({
      name: name as PermissionName,
    });
    if (result.state === 'granted' || result.state === 'denied' || result.state === 'prompt') {
      return result.state;
    }
    return 'prompt';
  } catch {
    return 'prompt';
  }
}

export function describeMediaError(err: unknown, kind: 'camera' | 'microphone'): string {
  const label = kind === 'camera' ? 'Camera' : 'Microphone';
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return `${label} permission was blocked. Click the lock or camera/mic icon in your browser address bar to allow access, then try again.`;
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return `No ${kind} device was found on this device. Connect a ${kind} or use the built-in sample tools.`;
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return `${label} is currently in use by another app or tab. Close the other app and try again.`;
    }
    if (err.name === 'SecurityError') {
      return `${label} access requires a secure HTTPS connection or localhost.`;
    }
    return `${label} error (${err.name}): ${err.message}`;
  }
  if (err instanceof Error) {
    return `${label} error: ${err.message}`;
  }
  return `Unable to access ${kind}.`;
}

export async function requestCameraStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera access requires HTTPS or localhost in a modern browser.');
  }
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
    audio: false,
  });
}

export async function requestMicrophoneStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access requires HTTPS or localhost in a modern browser.');
  }
  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: false,
  });
}
