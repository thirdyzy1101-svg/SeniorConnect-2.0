import type { LandmarkPoint, SignLanguage } from '../types';

/**
 * Normalizes 21 MediaPipe hand landmarks into 63 translation- and scale-invariant coordinates.
 * Matches the exact feature representation used during ASL/FSL model training:
 * - Aspect-ratio corrected X coordinate (so 16:9 / 4:3 webcams do not distort hand geometry)
 * - Wrist (index 0) translated to (0, 0, 0)
 * - Divided by wrist-to-middle-MCP (index 9) Euclidean distance
 */
export function normalizeLandmarks(
  landmarks: LandmarkPoint[],
  aspectRatio = 1
): number[] {
  if (!landmarks || landmarks.length < 21) {
    return new Array(63).fill(0);
  }
  const wrist = landmarks[0];
  const centered = landmarks.map((p) => [
    (p.x - wrist.x) * aspectRatio,
    p.y - wrist.y,
    (p.z ?? 0) - (wrist.z ?? 0),
  ]);
  const m = centered[9];
  const scale = Math.max(Math.hypot(m[0], m[1], m[2]), 1e-4);
  return centered.flatMap(([x, y, z]) => [x / scale, y / scale, z / scale]);
}

export const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export function drawHandSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: LandmarkPoint[],
  width: number,
  height: number
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#34D399';
  ctx.lineWidth = 3;

  for (const [a, b] of HAND_CONNECTIONS) {
    const pa = landmarks[a];
    const pb = landmarks[b];
    if (!pa || !pb) continue;
    ctx.beginPath();
    ctx.moveTo(pa.x * width, pa.y * height);
    ctx.lineTo(pb.x * width, pb.y * height);
    ctx.stroke();
  }

  for (let i = 0; i < landmarks.length; i++) {
    const p = landmarks[i];
    ctx.beginPath();
    ctx.fillStyle = i === 0 || i === 4 || i === 8 || i === 12 || i === 16 || i === 20
      ? '#FBBF24'
      : '#ECFDF5';
    ctx.arc(p.x * width, p.y * height, i === 0 ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Generates an accurate synthetic 21-point 3D hand pose for in-app testing when no physical
 * camera is connected, matching the exact MediaPipe landmark layout.
 */
export function generateSamplePoseLandmarks(
  signIndex: number,
  language: SignLanguage
): LandmarkPoint[] {
  const poses: Array<{
    thumb: 'out' | 'up' | 'tucked' | 'across' | 'pinchIndex' | 'pinchMid';
    index: number;
    middle: number;
    ring: number;
    pinky: number;
    splay: number;
  }> = [
    { thumb: 'out', index: 0.02, middle: 0.02, ring: 0.02, pinky: 0.02, splay: 1.35 },
    { thumb: 'tucked', index: 0.04, middle: 0.04, ring: 0.04, pinky: 0.04, splay: 0.25 },
    { thumb: 'across', index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.96, splay: 0.2 },
    { thumb: 'pinchMid', index: 0.58, middle: 0.58, ring: 0.95, pinky: 0.95, splay: 0.3 },
    { thumb: 'out', index: 0.03, middle: 0.95, ring: 0.95, pinky: 0.04, splay: 1.1 },
    { thumb: 'up', index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.96, splay: 0.2 },
    language === 'ASL'
      ? { thumb: 'out', index: 0.03, middle: 0.03, ring: 0.03, pinky: 0.03, splay: 0.35 }
      : { thumb: 'across', index: 0.03, middle: 0.03, ring: 0.04, pinky: 0.94, splay: 0.95 },
    language === 'ASL'
      ? { thumb: 'across', index: 0.03, middle: 0.03, ring: 0.04, pinky: 0.94, splay: 0.95 }
      : { thumb: 'out', index: 0.03, middle: 0.03, ring: 0.03, pinky: 0.03, splay: 0.35 },
    language === 'ASL'
      ? { thumb: 'across', index: 0.03, middle: 0.03, ring: 0.96, pinky: 0.96, splay: 1.15 }
      : { thumb: 'pinchIndex', index: 0.56, middle: 0.03, ring: 0.04, pinky: 0.05, splay: 0.85 },
    language === 'ASL'
      ? { thumb: 'pinchIndex', index: 0.56, middle: 0.03, ring: 0.04, pinky: 0.05, splay: 0.85 }
      : { thumb: 'across', index: 0.02, middle: 0.96, ring: 0.96, pinky: 0.96, splay: 0.3 },
    language === 'ASL'
      ? { thumb: 'across', index: 0.02, middle: 0.96, ring: 0.96, pinky: 0.96, splay: 0.3 }
      : { thumb: 'out', index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.04, splay: 1.2 },
    language === 'ASL'
      ? { thumb: 'out', index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.04, splay: 1.2 }
      : { thumb: 'across', index: 0.03, middle: 0.03, ring: 0.96, pinky: 0.96, splay: 1.15 },
  ];

  const pose = poses[signIndex % poses.length];

  const buildChain = (
    mcp: [number, number, number],
    dirX: number,
    lengths: [number, number, number],
    level: number,
    splayRad: number
  ): Array<[number, number, number]> => {
    const curls =
      level < 0.22
        ? [level * 0.35, level * 0.3, level * 0.2]
        : [0.45 + level * 0.65, 0.65 + level * 0.7, 0.4 + level * 0.5];
    const pts: Array<[number, number, number]> = [mcp];
    let cur = [...mcp] as [number, number, number];
    let pitch = 0;
    for (let i = 0; i < 3; i++) {
      pitch += curls[i];
      const dx0 = Math.sin(splayRad) + dirX * 0.25;
      const dy0 = -Math.cos(pitch);
      const dz0 = -Math.sin(pitch) * 0.92;
      const norm = Math.hypot(dx0, dy0, dz0) || 1;
      cur = [
        cur[0] + (dx0 / norm) * lengths[i],
        cur[1] + (dy0 / norm) * lengths[i],
        cur[2] + (dz0 / norm) * lengths[i],
      ];
      pts.push(cur);
    }
    return pts;
  };

  const wrist: [number, number, number] = [0, 0, 0];
  const cmc: [number, number, number] = [-0.36, -0.26, -0.05];
  const thumbMcp: [number, number, number] = [-0.54, -0.52, -0.09];
  const indexChain = buildChain([-0.33, -0.95, 0.02], -0.12 * pose.splay, [0.4, 0.26, 0.21], pose.index, -0.14 * pose.splay);
  const middleChain = buildChain([-0.03, -1.0, 0.0], 0, [0.45, 0.29, 0.22], pose.middle, 0.01 * pose.splay);
  const ringChain = buildChain([0.24, -0.93, -0.02], 0.12 * pose.splay, [0.41, 0.27, 0.21], pose.ring, 0.13 * pose.splay);
  const pinkyChain = buildChain([0.47, -0.8, -0.04], 0.24 * pose.splay, [0.32, 0.21, 0.18], pose.pinky, 0.24 * pose.splay);

  let thumbIp: [number, number, number];
  let thumbTip: [number, number, number];
  if (pose.thumb === 'out') {
    thumbIp = [-0.78, -0.66, -0.14];
    thumbTip = [-1.02, -0.78, -0.17];
  } else if (pose.thumb === 'up') {
    thumbIp = [-0.6, -0.82, -0.12];
    thumbTip = [-0.58, -1.14, -0.12];
  } else if (pose.thumb === 'tucked') {
    thumbIp = [-0.46, -0.72, -0.12];
    thumbTip = [-0.39, -0.88, -0.15];
  } else if (pose.thumb === 'across') {
    thumbIp = [-0.34, -0.64, -0.24];
    thumbTip = [-0.08, -0.68, -0.3];
  } else if (pose.thumb === 'pinchIndex') {
    const t = indexChain[3];
    thumbIp = [(thumbMcp[0] + t[0]) * 0.55, (thumbMcp[1] + t[1]) * 0.55, (thumbMcp[2] + t[2]) * 0.55 - 0.05];
    thumbTip = [t[0], t[1], t[2]];
  } else {
    const t = middleChain[3];
    thumbIp = [(thumbMcp[0] + t[0]) * 0.55, (thumbMcp[1] + t[1]) * 0.55, (thumbMcp[2] + t[2]) * 0.55 - 0.05];
    thumbTip = [t[0], t[1], t[2]];
  }

  const raw = [wrist, cmc, thumbMcp, thumbIp, thumbTip, ...indexChain, ...middleChain, ...ringChain, ...pinkyChain];
  // Project into [0..1] viewport coordinates centered nicely for the canvas preview
  return raw.map(([x, y, z]) => ({
    x: 0.52 + x * 0.22,
    y: 0.78 + y * 0.28,
    z: z * 0.22,
  }));
}
