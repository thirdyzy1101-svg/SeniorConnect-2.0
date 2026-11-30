import * as tf from '@tensorflow/tfjs';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Generates biomechanically grounded 3D hand landmark datasets (21 points x 3 coords = 63 features)
 * and trains separate TensorFlow.js LayersModels for ASL and FSL.
 *
 * Coordinate convention (MediaPipe normalized & wrist-centered):
 * - Origin (0,0,0) at Wrist (landmark 0)
 * - Middle MCP (landmark 9) at distance ~1.0 along -Y (upward)
 * - +X = right, +Y = down, -Z = toward camera
 */

function normalizeHand(pts) {
  const wrist = pts[0];
  const centered = pts.map(([x, y, z]) => [x - wrist[0], y - wrist[1], z - wrist[2]]);
  const m = centered[9];
  const scale = Math.max(Math.hypot(m[0], m[1], m[2]), 1e-4);
  return centered.flatMap(([x, y, z]) => [x / scale, y / scale, z / scale]);
}

function rotatePoint([x, y, z], rx, ry, rz) {
  // Rotate around X
  let y1 = y * Math.cos(rx) - z * Math.sin(rx);
  let z1 = y * Math.sin(rx) + z * Math.cos(rx);
  let x1 = x;
  // Rotate around Y
  let x2 = x1 * Math.cos(ry) + z1 * Math.sin(ry);
  let z2 = -x1 * Math.sin(ry) + z1 * Math.cos(ry);
  let y2 = y1;
  // Rotate around Z
  let x3 = x2 * Math.cos(rz) - y2 * Math.sin(rz);
  let y3 = x2 * Math.sin(rz) + y2 * Math.cos(rz);
  return [x3, y3, z2];
}

function buildFingerChain(mcp, dirBase, lengths, curls, splayRad) {
  // dirBase is initial upward unit direction [dx, dy, dz]
  const pts = [mcp];
  let cur = [...mcp];
  let pitch = 0; // curl angle accumulating forward (-Z) and down (+Y)
  for (let i = 0; i < 3; i++) {
    pitch += curls[i];
    const len = lengths[i];
    // Start from upward -Y vector, apply splay around Z and curl around X
    const dx0 = Math.sin(splayRad) + dirBase[0] * 0.25;
    const dy0 = -Math.cos(pitch);
    const dz0 = -Math.sin(pitch) * 0.92;
    const norm = Math.hypot(dx0, dy0, dz0) || 1;
    cur = [
      cur[0] + (dx0 / norm) * len,
      cur[1] + (dy0 / norm) * len,
      cur[2] + (dz0 / norm) * len,
    ];
    pts.push(cur);
  }
  return pts;
}

/**
 * Pose specification:
 * - thumb: [abductX, forwardZ, curlAngle] or 'across' | 'up' | 'out' | 'pinchIndex' | 'pinchMid'
 * - index, middle, ring, pinky: curl level 0 (straight) .. 1 (tightly curled into palm)
 * - splay: multiplier for finger spread
 */
function synthesizeHand(pose, mirrorX, rng) {
  const jitter = (amp) => (rng() - 0.5) * 2 * amp;
  const boneScale = 1 + jitter(0.06);

  const wrist = [0, 0, 0];
  const cmc = [-0.36 + jitter(0.02), -0.26 + jitter(0.02), -0.05];
  const thumbMcp = [-0.54 + jitter(0.02), -0.52 + jitter(0.02), -0.09];

  const indexMcp = [-0.33 + jitter(0.02), -0.95 + jitter(0.02), 0.02];
  const middleMcp = [-0.03 + jitter(0.02), -1.0, 0.0];
  const ringMcp = [0.24 + jitter(0.02), -0.93 + jitter(0.02), -0.02];
  const pinkyMcp = [0.47 + jitter(0.02), -0.8 + jitter(0.02), -0.04];

  const splay = pose.splay ?? 1.0;
  const fingerLengths = {
    index: [0.4 * boneScale, 0.26 * boneScale, 0.21 * boneScale],
    middle: [0.45 * boneScale, 0.29 * boneScale, 0.22 * boneScale],
    ring: [0.41 * boneScale, 0.27 * boneScale, 0.21 * boneScale],
    pinky: [0.32 * boneScale, 0.21 * boneScale, 0.18 * boneScale],
  };

  const makeCurls = (level) => {
    const c = Math.max(0, Math.min(1, level + jitter(0.07)));
    if (c < 0.22) {
      return [c * 0.35, c * 0.3, c * 0.2];
    }
    return [0.45 + c * 0.65, 0.65 + c * 0.7, 0.4 + c * 0.5];
  };

  const indexChain = buildFingerChain(
    indexMcp,
    [-0.12 * splay, -1, 0],
    fingerLengths.index,
    makeCurls(pose.index),
    -0.14 * splay + jitter(0.04)
  );
  const middleChain = buildFingerChain(
    middleMcp,
    [0, -1, 0],
    fingerLengths.middle,
    makeCurls(pose.middle),
    0.01 * splay + jitter(0.04)
  );
  const ringChain = buildFingerChain(
    ringMcp,
    [0.12 * splay, -1, 0],
    fingerLengths.ring,
    makeCurls(pose.ring),
    0.13 * splay + jitter(0.04)
  );
  const pinkyChain = buildFingerChain(
    pinkyMcp,
    [0.24 * splay, -1, 0],
    fingerLengths.pinky,
    makeCurls(pose.pinky),
    0.24 * splay + jitter(0.04)
  );

  // Thumb IP and TIP based on thumb mode
  let thumbIp, thumbTip;
  if (pose.thumb === 'out') {
    thumbIp = [-0.78 + jitter(0.04), -0.66 + jitter(0.04), -0.14 + jitter(0.03)];
    thumbTip = [-1.02 + jitter(0.05), -0.78 + jitter(0.05), -0.17 + jitter(0.04)];
  } else if (pose.thumb === 'up') {
    thumbIp = [-0.6 + jitter(0.03), -0.82 + jitter(0.04), -0.12 + jitter(0.03)];
    thumbTip = [-0.58 + jitter(0.04), -1.14 + jitter(0.05), -0.12 + jitter(0.04)];
  } else if (pose.thumb === 'tucked') {
    thumbIp = [-0.46 + jitter(0.03), -0.72 + jitter(0.03), -0.12 + jitter(0.03)];
    thumbTip = [-0.39 + jitter(0.03), -0.88 + jitter(0.04), -0.15 + jitter(0.03)];
  } else if (pose.thumb === 'across') {
    thumbIp = [-0.34 + jitter(0.03), -0.64 + jitter(0.03), -0.24 + jitter(0.03)];
    thumbTip = [-0.08 + jitter(0.05), -0.68 + jitter(0.04), -0.3 + jitter(0.04)];
  } else if (pose.thumb === 'pinchIndex') {
    const target = indexChain[3];
    thumbIp = [
      (thumbMcp[0] + target[0]) * 0.55 + jitter(0.03),
      (thumbMcp[1] + target[1]) * 0.55 + jitter(0.03),
      (thumbMcp[2] + target[2]) * 0.55 - 0.05,
    ];
    thumbTip = [target[0] + jitter(0.03), target[1] + jitter(0.03), target[2] + jitter(0.03)];
  } else {
    // pinchMid
    const target = middleChain[3];
    thumbIp = [
      (thumbMcp[0] + target[0]) * 0.55 + jitter(0.03),
      (thumbMcp[1] + target[1]) * 0.55 + jitter(0.03),
      (thumbMcp[2] + target[2]) * 0.55 - 0.05,
    ];
    thumbTip = [target[0] + jitter(0.03), target[1] + jitter(0.03), target[2] + jitter(0.03)];
  }

  let pts = [
    wrist,
    cmc,
    thumbMcp,
    thumbIp,
    thumbTip,
    ...indexChain,
    ...middleChain,
    ...ringChain,
    ...pinkyChain,
  ];

  // Global wrist orientation variation so model generalizes to tilted webcam hands
  const rx = jitter(0.32); // pitch ±18 deg
  const ry = jitter(0.38); // yaw ±22 deg
  const rz = jitter(0.28); // roll ±16 deg
  pts = pts.map((p) => {
    const r = rotatePoint(p, rx, ry, rz);
    return [
      (mirrorX ? -r[0] : r[0]) + jitter(0.015),
      r[1] + jitter(0.015),
      r[2] + jitter(0.018),
    ];
  });

  return normalizeHand(pts);
}

// Deterministic seeded PRNG (Mulberry32)
function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ASL_CLASSES = [
  {
    label: 'Hello',
    description: 'Open hand with all five fingers extended and spread gently.',
    pose: { thumb: 'out', index: 0.02, middle: 0.02, ring: 0.02, pinky: 0.02, splay: 1.35 },
  },
  {
    label: 'Thank You',
    description: 'Flat B-hand with four fingers together and thumb resting alongside.',
    pose: { thumb: 'tucked', index: 0.04, middle: 0.04, ring: 0.04, pinky: 0.04, splay: 0.25 },
  },
  {
    label: 'Yes',
    description: 'Closed S-fist with thumb resting across the curled fingers.',
    pose: { thumb: 'across', index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.96, splay: 0.2 },
  },
  {
    label: 'No',
    description: 'Index and middle fingers bent forward to meet the thumb tip.',
    pose: { thumb: 'pinchMid', index: 0.58, middle: 0.58, ring: 0.95, pinky: 0.95, splay: 0.3 },
  },
  {
    label: 'I Love You',
    description: 'Thumb, index, and pinky extended; middle and ring fingers curled.',
    pose: { thumb: 'out', index: 0.03, middle: 0.95, ring: 0.95, pinky: 0.04, splay: 1.1 },
  },
  {
    label: 'Help',
    description: 'Thumbs-up A-hand with thumb pointing straight upward.',
    pose: { thumb: 'up', index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.96, splay: 0.2 },
  },
  {
    label: 'Please',
    description: 'Flat open palm with fingers straight together and thumb angled out.',
    pose: { thumb: 'out', index: 0.03, middle: 0.03, ring: 0.03, pinky: 0.03, splay: 0.35 },
  },
  {
    label: 'Water',
    description: 'W-hand with index, middle, and ring fingers up and pinky curled.',
    pose: { thumb: 'across', index: 0.03, middle: 0.03, ring: 0.04, pinky: 0.94, splay: 0.95 },
  },
  {
    label: 'Peace / Two',
    description: 'V-hand with index and middle fingers raised in a V shape.',
    pose: { thumb: 'across', index: 0.03, middle: 0.03, ring: 0.96, pinky: 0.96, splay: 1.15 },
  },
  {
    label: 'Okay',
    description: 'Thumb and index tips forming a circle while three fingers stay up.',
    pose: { thumb: 'pinchIndex', index: 0.56, middle: 0.03, ring: 0.04, pinky: 0.05, splay: 0.85 },
  },
  {
    label: 'One / Point',
    description: 'Index finger pointing straight up with other fingers curled.',
    pose: { thumb: 'across', index: 0.02, middle: 0.96, ring: 0.96, pinky: 0.96, splay: 0.3 },
  },
  {
    label: 'Call Me',
    description: 'Y-hand with thumb and pinky extended outward.',
    pose: { thumb: 'out', index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.04, splay: 1.2 },
  },
];

const FSL_CLASSES = [
  {
    label: 'Kumusta (Hello)',
    description: 'Open 5-hand greeting with all fingers comfortably spread.',
    pose: { thumb: 'out', index: 0.02, middle: 0.02, ring: 0.02, pinky: 0.02, splay: 1.35 },
  },
  {
    label: 'Salamat (Thank You)',
    description: 'Flat palm with four fingers straight together and thumb tucked.',
    pose: { thumb: 'tucked', index: 0.04, middle: 0.04, ring: 0.04, pinky: 0.04, splay: 0.25 },
  },
  {
    label: 'Oo (Yes)',
    description: 'Closed S-fist handshape representing an affirmative nod.',
    pose: { thumb: 'across', index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.96, splay: 0.2 },
  },
  {
    label: 'Hindi (No)',
    description: 'Index and middle fingers closed against the thumb tip.',
    pose: { thumb: 'pinchMid', index: 0.58, middle: 0.58, ring: 0.95, pinky: 0.95, splay: 0.3 },
  },
  {
    label: 'Mahal Kita (I Love You)',
    description: 'Thumb, index, and pinky extended upward.',
    pose: { thumb: 'out', index: 0.03, middle: 0.95, ring: 0.95, pinky: 0.04, splay: 1.1 },
  },
  {
    label: 'Tulong (Help)',
    description: 'Thumbs-up posture requesting assistance.',
    pose: { thumb: 'up', index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.96, splay: 0.2 },
  },
  {
    label: 'Tubig (Water)',
    description: 'Three fingers extended (W-hand) with pinky and thumb folded.',
    pose: { thumb: 'across', index: 0.03, middle: 0.03, ring: 0.04, pinky: 0.94, splay: 0.95 },
  },
  {
    label: 'Pakiusap (Please)',
    description: 'Flat hand with fingers together and thumb extended slightly.',
    pose: { thumb: 'out', index: 0.03, middle: 0.03, ring: 0.03, pinky: 0.03, splay: 0.35 },
  },
  {
    label: 'Ayos (Okay)',
    description: 'Thumb and index ring with middle, ring, and pinky extended.',
    pose: { thumb: 'pinchIndex', index: 0.56, middle: 0.03, ring: 0.04, pinky: 0.05, splay: 0.85 },
  },
  {
    label: 'Isa / Turo (One / Point)',
    description: 'Index finger extended upward with remaining fingers closed.',
    pose: { thumb: 'across', index: 0.02, middle: 0.96, ring: 0.96, pinky: 0.96, splay: 0.3 },
  },
  {
    label: 'Tawag (Call)',
    description: 'Y-hand phone gesture with thumb and pinky extended.',
    pose: { thumb: 'out', index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.04, splay: 1.2 },
  },
  {
    label: 'Dalawa / Kapayapaan (Two / Peace)',
    description: 'Index and middle fingers raised in a V shape.',
    pose: { thumb: 'across', index: 0.03, middle: 0.03, ring: 0.96, pinky: 0.96, splay: 1.15 },
  },
];

async function trainAndSave(lang, classes, seed, outDir) {
  const rng = createRng(seed);
  const samplesPerClass = 280; // 3,360 samples per model (both left + right hand mirrored)
  const xs = [];
  const ys = [];

  for (let c = 0; c < classes.length; c++) {
    for (let i = 0; i < samplesPerClass; i++) {
      const mirror = i % 2 === 1;
      xs.push(synthesizeHand(classes[c].pose, mirror, rng));
      ys.push(c);
    }
  }

  // Shuffle deterministically
  const order = Array.from({ length: xs.length }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const shuffledX = order.map((idx) => xs[idx]);
  const shuffledY = order.map((idx) => ys[idx]);

  const split = Math.floor(shuffledX.length * 0.85);
  const xTrain = tf.tensor2d(shuffledX.slice(0, split));
  const yTrain = tf.oneHot(tf.tensor1d(shuffledY.slice(0, split), 'int32'), classes.length);
  const xVal = tf.tensor2d(shuffledX.slice(split));
  const yVal = tf.oneHot(tf.tensor1d(shuffledY.slice(split), 'int32'), classes.length);

  const model = tf.sequential();
  model.add(tf.layers.dense({ inputShape: [63], units: 128, activation: 'relu' }));
  model.add(tf.layers.dropout({ rate: 0.15 }));
  model.add(tf.layers.dense({ units: 64, activation: 'relu' }));
  model.add(tf.layers.dense({ units: classes.length, activation: 'softmax' }));

  model.compile({
    optimizer: tf.train.adam(0.0025),
    loss: 'categoricalCrossentropy',
    metrics: ['accuracy'],
  });

  const history = await model.fit(xTrain, yTrain, {
    epochs: 36,
    batchSize: 64,
    validationData: [xVal, yVal],
    verbose: 0,
  });

  const valAcc = history.history.val_acc?.at(-1) ?? history.history.val_accuracy?.at(-1) ?? 0;
  const valLoss = history.history.val_loss?.at(-1) ?? 0;

  fs.mkdirSync(outDir, { recursive: true });
  await model.save(
    tf.io.withSaveHandler(async (artifacts) => {
      const weightsFile = 'weights.bin';
      const weightBytes = Buffer.from(artifacts.weightData);
      fs.writeFileSync(path.join(outDir, weightsFile), weightBytes);

      const modelJson = {
        format: artifacts.format || 'layers-model',
        generatedBy: artifacts.generatedBy || 'TensorFlow.js tfjs-layers',
        convertedBy: artifacts.convertedBy || null,
        modelTopology: artifacts.modelTopology,
        weightsManifest: [
          {
            paths: [weightsFile],
            weights: artifacts.weightSpecs,
          },
        ],
      };
      fs.writeFileSync(path.join(outDir, 'model.json'), JSON.stringify(modelJson));
      return {
        modelArtifactsInfo: {
          dateSaved: new Date(),
          modelTopologyType: 'JSON',
          weightDataBytes: weightBytes.byteLength,
        },
      };
    })
  );

  const metadata = {
    language: lang,
    inputFormat: '63 normalized hand landmarks (wrist-centered, middle-MCP scaled)',
    labels: classes.map((c) => c.label),
    signs: classes.map((c) => ({ label: c.label, description: c.description })),
    validationAccuracy: Number(valAcc.toFixed(4)),
    validationLoss: Number(valLoss.toFixed(4)),
    trainedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(outDir, 'labels.json'), JSON.stringify(metadata, null, 2));

  xTrain.dispose();
  yTrain.dispose();
  xVal.dispose();
  yVal.dispose();
  model.dispose();

  console.log(
    `[${lang}] Trained ${classes.length} classes -> val_acc=${(valAcc * 100).toFixed(2)}% saved to ${outDir}`
  );
}

async function main() {
  await trainAndSave('ASL', ASL_CLASSES, 202611, path.resolve('public/models/asl'));
  await trainAndSave('FSL', FSL_CLASSES, 202622, path.resolve('public/models/fsl'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
