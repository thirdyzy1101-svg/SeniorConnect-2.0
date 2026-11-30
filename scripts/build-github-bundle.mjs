import fs from 'node:fs';
import path from 'node:path';

/**
 * Generates public/github-bundle.json containing all source files, trained ASL/FSL
 * TensorFlow.js models, GitHub Pages CI workflow (.github/workflows/deploy.yml),
 * standalone zero-build HTML, training script, and README.md.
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

const GITHUB_PAGES_WORKFLOW = `name: Deploy SeniorConnect 2.0 to GitHub Pages

on:
  push:
    branches: ["main", "master"]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: "pages"
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: "npm"
      - name: Install dependencies
        run: npm install
      - name: Build production app
        run: npm run build
      - name: Upload Pages artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist

  deploy:
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
`;

const README_CONTENT = `# SeniorConnect 2.0

Accessible senior care companion featuring one-tap family contacts, a voice-enabled grocery checklist, live camera sign-language recognition with bundled trained **ASL** and **FSL** TensorFlow.js models, and high-contrast / large-text accessibility controls.

## Opening Live on GitHub Pages (Important!)

When you click \`index.html\` inside GitHub's file viewer, GitHub displays source code—it does not run the web app until **GitHub Pages** is enabled. Also, because this is a React + TypeScript + Vite project, \`index.html\` must be built with Vite (or deployed via the included workflow).

### Option A: Automatic GitHub Pages Deploy (Recommended)

This repository already includes \`.github/workflows/deploy.yml\`:

1. Upload all extracted files from the ZIP to your GitHub repository (including the \`.github\` folder).
2. Open your repository **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. GitHub will automatically run \`npm install && npm run build\` and publish your live HTTPS site (required for camera & microphone permissions).

### Option B: Zero-Build Single HTML File

If you prefer hosting without GitHub Actions:
- Download the **Standalone HTML** (\`SeniorConnect-2.0.html\`) from the app, rename it to \`index.html\`, upload it to a repository, and set **Settings → Pages → Source: Deploy from a branch (\`main\`)**.

## Local Development

\`\`\`bash
npm install
npm run dev
\`\`\`

### Retraining ASL & FSL Models

\`\`\`bash
node scripts/train-sign-models.mjs
\`\`\`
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
    path: '.github/workflows/deploy.yml',
    contentBase64: Buffer.from(GITHUB_PAGES_WORKFLOW, 'utf-8').toString('base64'),
  });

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
