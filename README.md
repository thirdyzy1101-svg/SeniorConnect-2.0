# SeniorConnect 2.0

Accessible senior care companion featuring one-tap family contacts, a voice-enabled grocery checklist, live camera sign-language recognition with bundled trained **ASL** and **FSL** TensorFlow.js models, and high-contrast / large-text accessibility controls.

## Opening Live on GitHub Pages

1. Open your GitHub repository **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. GitHub will run the included `.github/workflows/deploy.yml` workflow (`npm install && npm run build`) and publish your live HTTPS site (required for camera and microphone permissions).

## Local Development

```bash
npm install
npm run dev
```

### Retraining ASL & FSL Models

```bash
node scripts/train-sign-models.mjs
```
