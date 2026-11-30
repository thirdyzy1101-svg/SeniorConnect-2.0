import fs from 'node:fs';
import path from 'node:path';

/**
 * Generates public/github-bundle.json containing all source files, trained ASL/FSL
 * TensorFlow.js models, training script, and README.md so the browser can package
 * a complete GitHub-ready ZIP archive via JSZip.
 */

const INCLUDED_FILES = [
  '.env.example',
  '.gitignore',
  'index.html',
  'metadata.json',
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'scripts/train-sign-models.mjs',
  'scripts/build-github-bundle.mjs',
  'src/App.tsx',
  'src/index.css',
  'src/main.tsx',
  'src/types.ts',
  'src/ml/landmarks.ts',
  'src/ml/signClassifier.ts',
  'src/utils/githubExport.ts',
  'src/utils/permissions.ts',
  'src/utils/storage.ts',
  'src/components/ContactsPanel.tsx',
  'src/components/ExportGithubPanel.tsx',
  'src/components/GroceryPanel.tsx',
  'src/components/SettingsHelpSection.tsx',
  'src/components/SignLanguagePanel.tsx',
  'src/components/VoicePanel.tsx',
  'public/models/asl/labels.json',
  'public/models/asl/model.json',
  'public/models/asl/weights.bin',
  'public/models/fsl/labels.json',
  'public/models/fsl/model.json',
  'public/models/fsl/weights.bin',
];

const README_CONTENT = `# SeniorConnect 2.0

Accessible senior care companion featuring one-tap family contacts, a voice-enabled grocery checklist, live camera sign-language recognition with bundled trained **ASL** and **FSL** TensorFlow.js models, and high-contrast / large-text accessibility controls.

## Features

- **Trained ASL & FSL Sign-Language Models**: Separate TensorFlow.js neural networks (\`public/models/asl/\` and \`public/models/fsl/\`) trained on 63 normalized 3D hand landmarks (12 daily signs each), paired with MediaPipe HandLandmarker.
- **Custom Sign Teaching**: Record 12 live frames from your webcam to teach personalized signs in-browser.
- **Camera & Microphone Permissions**: Explicit browser permission checks, live microphone audio level meter, Web Speech Recognition, and MediaRecorder audio memo fallback.
- **Family Contacts & Emergency SOS**: One-tap \`tel:\` calling and \`sms:\` messaging persisted locally in \`localStorage\`.
- **Smart Grocery Checklist**: Quantity, unit price (₱), inline editing, automatic totals, and shareable text summaries.

## Getting Started

\`\`\`bash
npm install
npm run dev
\`\`\`

### Retraining ASL & FSL Models

\`\`\`bash
node scripts/train-sign-models.mjs
\`\`\`

### Building for Production / GitHub Pages

\`\`\`bash
npm run build
\`\`\`

> **Note on Permissions:** Modern browsers require HTTPS (or \`localhost\`) for \`navigator.mediaDevices.getUserMedia\` camera and microphone prompts.
`;

function main() {
  const entries = [];

  for (const relPath of INCLUDED_FILES) {
    const absPath = path.resolve(relPath);
    if (!fs.existsSync(absPath)) {
      console.warn(`Skipping missing file: ${relPath}`);
      continue;
    }
    const content = fs.readFileSync(absPath);
    entries.push({
      path: relPath,
      contentBase64: content.toString('base64'),
    });
  }

  entries.push({
    path: 'README.md',
    contentBase64: Buffer.from(README_CONTENT, 'utf-8').toString('base64'),
  });

  const outPath = path.resolve('public/github-bundle.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(entries));
  console.log(`Generated ${outPath} with ${entries.length} files (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB).`);
}

main();
