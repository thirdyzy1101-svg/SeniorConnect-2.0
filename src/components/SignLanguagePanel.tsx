import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Eraser,
  Hand,
  Link2,
  Plus,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  LandmarkPoint,
  PermissionStateValue,
  PredictionCandidate,
  SignLanguage,
} from '../types';
import {
  drawHandSkeleton,
  generateSamplePoseLandmarks,
  normalizeLandmarks,
} from '../ml/landmarks';
import {
  type CustomTrainedSign,
  type LoadedSignModel,
  getHandLandmarker,
  loadBundledSignModel,
  loadCustomUrlModel,
  predictSign,
} from '../ml/signClassifier';
import { describeMediaError, requestCameraStream } from '../utils/permissions';
import { getStored, setStored } from '../utils/storage';

interface SignLanguagePanelProps {
  cameraPermission: PermissionStateValue;
  onCameraPermissionChange: (state: PermissionStateValue) => void;
  autoSpeakSigns: boolean;
  onNotify: (message: string) => void;
}

export const SignLanguagePanel: React.FC<SignLanguagePanelProps> = ({
  cameraPermission,
  onCameraPermissionChange,
  autoSpeakSigns,
  onNotify,
}) => {
  const [language, setLanguage] = useState<SignLanguage>('FSL');
  const [loadedModel, setLoadedModel] = useState<LoadedSignModel | null>(null);
  const [modelStatus, setModelStatus] = useState('Loading trained FSL model…');
  const [modelTone, setModelTone] = useState<'neutral' | 'ok' | 'warn'>('neutral');

  const [cameraOn, setCameraOn] = useState(false);
  const [camStatus, setCamStatus] = useState('Camera is off. Start camera or test a sample hand pose.');
  const [camTone, setCamTone] = useState<'neutral' | 'ok' | 'warn'>('neutral');

  const [candidates, setCandidates] = useState<PredictionCandidate[]>([]);
  const [transcript, setTranscript] = useState('');
  const [activeTab, setActiveTab] = useState<'guide' | 'teach' | 'custom-url'>('guide');

  // External custom TFJS URL state
  const [customUrl, setCustomUrl] = useState('');
  const [customLabelsText, setCustomLabelsText] = useState('');

  // In-browser custom sign teaching state
  const [customSigns, setCustomSigns] = useState<CustomTrainedSign[]>(() =>
    getStored<CustomTrainedSign[]>('custom_signs', [])
  );
  const [newSignName, setNewSignName] = useState('');
  const [recordingFramesLeft, setRecordingFramesLeft] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const loadedModelRef = useRef<LoadedSignModel | null>(null);
  const languageRef = useRef<SignLanguage>(language);
  const autoSpeakRef = useRef<boolean>(autoSpeakSigns);
  const customSignsRef = useRef<CustomTrainedSign[]>(customSigns);
  const recordingTargetRef = useRef<{ label: string; frames: number[][]; remaining: number } | null>(
    null
  );
  const lastStableRef = useRef<{ label: string; count: number; lastAppend: number }>({
    label: '',
    count: 0,
    lastAppend: 0,
  });
  const latestLandmarksRef = useRef<LandmarkPoint[] | null>(null);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    autoSpeakRef.current = autoSpeakSigns;
  }, [autoSpeakSigns]);

  useEffect(() => {
    customSignsRef.current = customSigns;
    setStored('custom_signs', customSigns);
  }, [customSigns]);

  const speakText = useCallback((text: string) => {
    if (!text.trim() || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }, []);

  const appendRecognizedLabel = useCallback(
    (label: string) => {
      const now = Date.now();
      const tracker = lastStableRef.current;
      if (tracker.label === label) {
        tracker.count += 1;
      } else {
        tracker.label = label;
        tracker.count = 1;
      }

      if (tracker.count >= 5 && now - tracker.lastAppend > 1700) {
        tracker.lastAppend = now;
        const cleanLabel = label.replace(/\s*\(Custom\)$/, '');
        setTranscript((prev) => (prev ? `${prev} · ${cleanLabel}` : cleanLabel));
        if (autoSpeakRef.current) {
          speakText(cleanLabel);
        }
      }
    },
    [speakText]
  );

  // Load bundled trained ASL or FSL model whenever language changes
  useEffect(() => {
    let cancelled = false;
    setModelStatus(`Loading trained ${language} neural network…`);
    setModelTone('neutral');

    loadBundledSignModel(language)
      .then((loaded) => {
        if (cancelled) {
          loaded.model.dispose();
          return;
        }
        if (loadedModelRef.current) {
          loadedModelRef.current.model.dispose();
        }
        loadedModelRef.current = loaded;
        setLoadedModel(loaded);
        const accPct = (loaded.metadata.validationAccuracy * 100).toFixed(1);
        setModelStatus(
          `Trained ${language} model ready (${loaded.metadata.labels.length} signs · ${accPct}% validation accuracy).`
        );
        setModelTone('ok');
      })
      .catch((err) => {
        if (cancelled) return;
        setModelStatus(
          `Could not load bundled ${language} model: ${
            err instanceof Error ? err.message : 'Unknown error'
          }`
        );
        setModelTone('warn');
      });

    return () => {
      cancelled = true;
    };
  }, [language]);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setCameraOn(false);
    setCamStatus('Camera is off. Start camera or test a sample hand pose.');
    setCamTone('neutral');
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      if (loadedModelRef.current) {
        loadedModelRef.current.model.dispose();
        loadedModelRef.current = null;
      }
    };
  }, [stopCamera]);

  const runLoop = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!streamRef.current || !video || !canvas) return;

    if (video.readyState >= 2) {
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        try {
          const tracker = await getHandLandmarker();
          const result = tracker.detectForVideo(video, performance.now());
          const hands = result.landmarks || [];
          if (hands.length > 0) {
            hands.forEach((hand) => drawHandSkeleton(ctx, hand, canvas.width, canvas.height));
            const primary = hands[0];
            latestLandmarksRef.current = primary;
            const aspect = canvas.width / Math.max(1, canvas.height);

            // Handle custom sign recording if active
            if (recordingTargetRef.current && recordingTargetRef.current.remaining > 0) {
              const feat = normalizeLandmarks(primary, aspect);
              recordingTargetRef.current.frames.push(feat);
              recordingTargetRef.current.remaining -= 1;
              setRecordingFramesLeft(recordingTargetRef.current.remaining);
              if (recordingTargetRef.current.remaining === 0) {
                const completed = recordingTargetRef.current;
                recordingTargetRef.current = null;
                setCustomSigns((prev) => [
                  ...prev.filter(
                    (s) =>
                      !(
                        s.language === languageRef.current &&
                        s.label.toLowerCase() === completed.label.toLowerCase()
                      )
                  ),
                  {
                    id: `${Date.now()}`,
                    language: languageRef.current,
                    label: completed.label,
                    samples: completed.frames,
                  },
                ]);
                onNotify(`Learned custom ${languageRef.current} sign "${completed.label}".`);
              }
            }

            const langCustom = customSignsRef.current.filter(
              (s) => s.language === languageRef.current
            );
            const preds = await predictSign(loadedModelRef.current, primary, aspect, langCustom);
            setCandidates(preds);
            setCamStatus(
              `${hands.length} hand(s) tracked · Recognizing ${languageRef.current} signs.`
            );
            setCamTone('ok');

            if (preds[0] && preds[0].confidence >= 0.72) {
              appendRecognizedLabel(preds[0].label);
            }
          } else {
            setCamStatus('Camera active. Hold one hand clearly inside the frame.');
            setCamTone('neutral');
          }
        } catch (err) {
          console.warn('Hand detection frame error:', err);
        }
      }
    }

    if (streamRef.current) {
      rafRef.current = requestAnimationFrame(runLoop);
    }
  }, [appendRecognizedLabel, onNotify]);

  const handleStartCamera = async () => {
    try {
      setCamStatus('Requesting camera permission and loading hand tracker…');
      setCamTone('neutral');
      const [stream] = await Promise.all([requestCameraStream(), getHandLandmarker()]);
      streamRef.current = stream;
      onCameraPermissionChange('granted');

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
      setCamStatus('Camera active. Show your hand clearly.');
      setCamTone('ok');
      rafRef.current = requestAnimationFrame(runLoop);
    } catch (err) {
      onCameraPermissionChange('denied');
      setCamStatus(describeMediaError(err, 'camera'));
      setCamTone('warn');
    }
  };

  const handleTestSamplePose = async (signIndex: number) => {
    const sample = generateSamplePoseLandmarks(signIndex, language);
    latestLandmarksRef.current = sample;

    const canvas = canvasRef.current;
    if (canvas) {
      if (!cameraOn) {
        canvas.width = 640;
        canvas.height = 480;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawHandSkeleton(ctx, sample, canvas.width, canvas.height);
      }
    }

    const langCustom = customSigns.filter((s) => s.language === language);
    const preds = await predictSign(loadedModelRef.current, sample, 4 / 3, langCustom);
    setCandidates(preds);
    if (preds[0]) {
      setCamStatus(
        `Sample ${language} hand pose evaluated -> ${preds[0].label} (${Math.round(
          preds[0].confidence * 100
        )}%).`
      );
      setCamTone('ok');
      const cleanLabel = preds[0].label.replace(/\s*\(Custom\)$/, '');
      setTranscript((prev) => (prev ? `${prev} · ${cleanLabel}` : cleanLabel));
      if (autoSpeakSigns) {
        speakText(cleanLabel);
      }
    }
  };

  const handleLoadExternalModel = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = customUrl.trim();
    if (!url) {
      setModelStatus('Enter a valid TensorFlow.js model.json URL.');
      setModelTone('warn');
      return;
    }
    const labels = customLabelsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (labels.length === 0) {
      setModelStatus('Enter comma-separated output labels matching your model.');
      setModelTone('warn');
      return;
    }

    try {
      setModelStatus('Loading custom TensorFlow.js model…');
      const loaded = await loadCustomUrlModel(url, language, labels);
      if (loadedModelRef.current) {
        loadedModelRef.current.model.dispose();
      }
      loadedModelRef.current = loaded;
      setLoadedModel(loaded);
      setModelStatus(`Custom ${language} model loaded (${labels.length} classes).`);
      setModelTone('ok');
      onNotify('Custom TensorFlow.js model loaded.');
    } catch (err) {
      setModelStatus(
        `Could not load custom model: ${err instanceof Error ? err.message : 'Invalid URL'}`
      );
      setModelTone('warn');
    }
  };

  const handleResetToBundled = async () => {
    try {
      const loaded = await loadBundledSignModel(language);
      if (loadedModelRef.current) {
        loadedModelRef.current.model.dispose();
      }
      loadedModelRef.current = loaded;
      setLoadedModel(loaded);
      setModelStatus(`Restored built-in trained ${language} model.`);
      setModelTone('ok');
    } catch (err) {
      setModelStatus(
        `Failed to reload built-in model: ${err instanceof Error ? err.message : 'Error'}`
      );
      setModelTone('warn');
    }
  };

  const handleStartCustomRecording = () => {
    const label = newSignName.trim();
    if (!label) {
      onNotify('Enter a phrase or word for your custom sign first.');
      return;
    }
    if (!cameraOn) {
      onNotify('Start the camera first so we can capture 12 frames of your hand.');
      return;
    }
    recordingTargetRef.current = { label, frames: [], remaining: 12 };
    setRecordingFramesLeft(12);
    setNewSignName('');
  };

  const signsList = loadedModel?.metadata.signs ?? [];
  const languageCustomSigns = customSigns.filter((s) => s.language === language);
  const topCandidate = candidates[0];

  return (
    <section
      id="sign"
      className="rounded-2xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-white dark:bg-[#15211D] p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6EFEA] dark:border-[#243731] pb-4">
        <div>
          <p className="text-sm font-semibold text-[#125B4F] dark:text-emerald-400">
            Inclusive communication lab · Bundled TensorFlow.js models
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#142621] dark:text-slate-100">
            ASL &amp; FSL Sign-Language Camera
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Sign language selector"
            className="inline-flex rounded-xl bg-[#EDF4F0] dark:bg-[#1E2E29] p-1"
          >
            {(['FSL', 'ASL'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  language === lang
                    ? 'bg-white dark:bg-[#0D1513] text-[#125B4F] dark:text-emerald-300 shadow-xs'
                    : 'text-[#455A54] dark:text-slate-300 hover:text-[#142621]'
                }`}
              >
                {lang === 'FSL' ? 'Filipino (FSL)' : 'American (ASL)'}
              </button>
            ))}
          </div>
          <span className="text-xs font-semibold text-[#556B64] dark:text-slate-400">
            Camera: {cameraPermission}
          </span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Live Camera & Landmark Canvas */}
        <div className="lg:col-span-7">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#0D1B17] border border-[#243B34]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 h-full w-full object-contain"
            />
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />

            {!cameraOn && !latestLandmarksRef.current && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-emerald-50/90">
                <Hand className="h-12 w-12 text-emerald-300 mb-3" aria-hidden="true" />
                <p className="text-lg font-semibold">Camera preview &amp; 21-point hand tracker</p>
                <p className="mt-1 max-w-md text-sm text-emerald-100/75">
                  Click <strong>Start camera</strong> to allow webcam access, or click any sign card below to test the trained {language} model directly.
                </p>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleStartCamera}
              disabled={cameraOn}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-5 py-2.5 text-base font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>{cameraOn ? 'Camera running' : 'Start camera'}</span>
            </button>

            <button
              type="button"
              onClick={stopCamera}
              disabled={!cameraOn}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-[#EDF4F0] hover:bg-[#E1EDE6] disabled:opacity-45 dark:bg-[#1E2E29] dark:hover:bg-[#263B34] px-4 py-2.5 text-base font-semibold text-[#125B4F] dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
            >
              <CameraOff className="h-4 w-4" aria-hidden="true" />
              <span>Stop camera</span>
            </button>
          </div>

          <p
            role="status"
            className={`mt-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
              camTone === 'ok'
                ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                : camTone === 'warn'
                ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                : 'bg-[#F2F6F4] text-[#455A54] dark:bg-[#101A17] dark:text-slate-300'
            }`}
          >
            {camStatus}
          </p>
        </div>

        {/* Right: Recognition Readout & Transcript */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          <div>
            <div
              className={`rounded-xl px-3.5 py-2.5 text-sm font-medium flex items-center gap-2 ${
                modelTone === 'ok'
                  ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : modelTone === 'warn'
                  ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                  : 'bg-[#F2F6F4] text-[#455A54] dark:bg-[#101A17] dark:text-slate-300'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{modelStatus}</span>
            </div>

            <div className="mt-4 rounded-2xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-[#F7FAF8] dark:bg-[#0D1513] p-4">
              <p className="text-xs font-semibold text-[#556B64] dark:text-slate-400">
                Detected {language} sign
              </p>
              <p className="mt-1 text-2xl font-bold text-[#125B4F] dark:text-emerald-300">
                {topCandidate
                  ? `${topCandidate.label}`
                  : cameraOn
                  ? 'Waiting for hand…'
                  : 'Ready'}
              </p>

              {candidates.length > 0 && (
                <div className="mt-3 space-y-2">
                  {candidates.map((cand) => {
                    const pct = Math.round(cand.confidence * 100);
                    return (
                      <div key={cand.label}>
                        <div className="flex justify-between text-xs font-medium text-[#2F443E] dark:text-slate-300">
                          <span>{cand.label}</span>
                          <span className="font-mono tabular-nums">{pct}%</span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#DCE8E1] dark:bg-[#22352E]">
                          <div
                            className="h-full bg-[#125B4F] dark:bg-emerald-400 transition-[width] duration-150"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-4">
              <label
                htmlFor="sign-transcript"
                className="block text-sm font-medium text-[#2F443E] dark:text-slate-300"
              >
                Recognized sign transcript
              </label>
              <div
                id="sign-transcript"
                aria-live="polite"
                className="mt-1 min-h-[104px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-[#F7FAF8] dark:bg-[#0D1513] p-3.5 text-base font-medium text-[#142621] dark:text-slate-100"
              >
                {transcript || 'Hold a sign steady for half a second, or tap a sample sign below.'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => speakText(transcript)}
              disabled={!transcript.trim()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] disabled:opacity-45 dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-4 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>Speak transcript</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTranscript('');
                setCandidates([]);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-[#EDF4F0] hover:bg-[#E1EDE6] dark:bg-[#1E2E29] dark:hover:bg-[#263B34] px-4 py-2 text-sm font-semibold text-[#125B4F] dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Eraser className="h-4 w-4" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Tabs: Sign Reference & Sample Tester / Teach Custom Sign / Custom URL */}
      <div className="mt-6 border-t border-[#E6EFEA] dark:border-[#243731] pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[#EDF4F0] dark:bg-[#1E2E29] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'guide'
                  ? 'bg-white dark:bg-[#0D1513] text-[#125B4F] dark:text-emerald-300 shadow-xs'
                  : 'text-[#455A54] dark:text-slate-300'
              }`}
            >
              {language} Sign Guide &amp; Sample Tester ({signsList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('teach')}
              className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'teach'
                  ? 'bg-white dark:bg-[#0D1513] text-[#125B4F] dark:text-emerald-300 shadow-xs'
                  : 'text-[#455A54] dark:text-slate-300'
              }`}
            >
              Teach Custom Sign ({languageCustomSigns.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('custom-url')}
              className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'custom-url'
                  ? 'bg-white dark:bg-[#0D1513] text-[#125B4F] dark:text-emerald-300 shadow-xs'
                  : 'text-[#455A54] dark:text-slate-300'
              }`}
            >
              External Model URL
            </button>
          </div>
        </div>

        {activeTab === 'guide' && (
          <div className="mt-4">
            <p className="text-sm text-[#556B64] dark:text-slate-400 mb-3">
              Tap any {language} sign card below to project its 3D hand landmark pose into the trained TensorFlow.js classifier and verify recognition immediately.
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {signsList.map((sign, index) => (
                <button
                  key={sign.label}
                  type="button"
                  onClick={() => handleTestSamplePose(index)}
                  className="text-left rounded-xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-[#FAFDFB] hover:bg-[#EDF4F0] dark:bg-[#101A17] dark:hover:bg-[#1E2E29] p-3.5 transition-colors"
                >
                  <p className="text-base font-bold text-[#142621] dark:text-slate-100">
                    {sign.label}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#556B64] dark:text-slate-400">
                    {sign.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'teach' && (
          <div className="mt-4 rounded-xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-[#F7FAF8] dark:bg-[#0D1513] p-4">
            <div className="flex items-start gap-2.5">
              <Sparkles className="h-5 w-5 text-[#125B4F] dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-semibold text-[#142621] dark:text-slate-100">
                  Teach a personal {language} sign on your own hand
                </h3>
                <p className="mt-1 text-sm text-[#556B64] dark:text-slate-400">
                  Start the camera, type a word (such as &ldquo;Medicine&rdquo; or &ldquo;Doctor&rdquo;), hold your hand gesture steady, and click Record 12 frames.
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2.5">
              <input
                type="text"
                value={newSignName}
                onChange={(e) => setNewSignName(e.target.value)}
                placeholder="e.g. Medicine"
                className="flex-1 min-w-[200px] min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#15211D] px-3.5 py-2 text-base"
              />
              <button
                type="button"
                onClick={handleStartCustomRecording}
                disabled={recordingFramesLeft > 0}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {recordingFramesLeft > 0
                    ? `Capturing (${recordingFramesLeft})…`
                    : 'Record 12 frames'}
                </span>
              </button>
            </div>

            {languageCustomSigns.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {languageCustomSigns.map((cs) => (
                  <button
                    key={cs.id}
                    type="button"
                    onClick={() =>
                      setCustomSigns((prev) => prev.filter((item) => item.id !== cs.id))
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#15211D] px-3 py-1 text-xs font-semibold text-[#142621] dark:text-slate-200 hover:border-red-400"
                  >
                    <span>{cs.label}</span>
                    <span className="text-red-600 dark:text-red-400">×</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'custom-url' && (
          <form
            onSubmit={handleLoadExternalModel}
            className="mt-4 rounded-xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-[#F7FAF8] dark:bg-[#0D1513] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label htmlFor="ext-model-url" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
                  TensorFlow.js LayersModel URL
                </label>
                <input
                  id="ext-model-url"
                  type="url"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="https://your-host/model.json"
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#15211D] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ext-model-labels" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
                  Comma-separated labels (in training order)
                </label>
                <input
                  id="ext-model-labels"
                  type="text"
                  value={customLabelsText}
                  onChange={(e) => setCustomLabelsText(e.target.value)}
                  placeholder="hello, thank you, yes, no"
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#15211D] px-3.5 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] dark:bg-emerald-500 dark:text-slate-950 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0"
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                <span>Load external model</span>
              </button>
              <button
                type="button"
                onClick={handleResetToBundled}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#15211D] px-4 py-2 text-sm font-semibold text-[#142621] dark:text-slate-200 whitespace-nowrap shrink-0"
              >
                <span>Restore built-in {language} model</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
};
