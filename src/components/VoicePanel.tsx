import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Plus, ShieldCheck, Volume2, CircleStop } from 'lucide-react';
import type { PermissionStateValue } from '../types';
import { describeMediaError, requestMicrophoneStream } from '../utils/permissions';

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResult;
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface VoicePanelProps {
  micPermission: PermissionStateValue;
  onMicPermissionChange: (state: PermissionStateValue) => void;
  onAddGroceryFromVoice: (text: string) => void;
  onNotify: (message: string) => void;
}

export const VoicePanel: React.FC<VoicePanelProps> = ({
  micPermission,
  onMicPermissionChange,
  onAddGroceryFromVoice,
  onNotify,
}) => {
  const [speechLang, setSpeechLang] = useState<'en-PH' | 'en-US' | 'fil-PH'>('en-PH');
  const [listening, setListening] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [statusMessage, setStatusMessage] = useState('Tap Allow Microphone or Start Listening to begin.');
  const [statusTone, setStatusTone] = useState<'neutral' | 'ok' | 'warn'>('neutral');
  const [transcript, setTranscript] = useState('');
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  const cleanupMicAudio = () => {
    cancelAnimationFrame(rafRef.current);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setMicActive(false);
    setMicLevel(0);
  };

  useEffect(() => {
    return () => {
      cleanupMicAudio();
      recognitionRef.current?.stop();
      if (recordedAudioUrl) {
        URL.revokeObjectURL(recordedAudioUrl);
      }
    };
  }, [recordedAudioUrl]);

  const startMicrophoneMonitor = async (): Promise<boolean> => {
    try {
      const stream = await requestMicrophoneStream();
      streamRef.current = stream;
      onMicPermissionChange('granted');
      setMicActive(true);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        setMicLevel(Math.min(100, Math.round((avg / 90) * 100)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      // Also capture a short audio memo fallback so seniors can review or test mic even without Web Speech API
      if (typeof MediaRecorder !== 'undefined') {
        chunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        recorderRef.current = recorder;
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          if (chunksRef.current.length > 0) {
            const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
            setRecordedAudioUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return URL.createObjectURL(blob);
            });
          }
        };
        recorder.start();
      }
      return true;
    } catch (err) {
      onMicPermissionChange('denied');
      setStatusMessage(describeMediaError(err, 'microphone'));
      setStatusTone('warn');
      return false;
    }
  };

  const handleRequestMicOnly = async () => {
    if (micActive) {
      cleanupMicAudio();
      setStatusMessage('Microphone test stopped. Permission remains enabled.');
      setStatusTone('ok');
      return;
    }
    const ok = await startMicrophoneMonitor();
    if (ok) {
      setStatusMessage('Microphone is allowed and active. Speak to test the audio meter.');
      setStatusTone('ok');
      onNotify('Microphone access granted.');
    }
  };

  const handleStartListening = async () => {
    if (listening) return;

    // First explicitly ensure microphone permission is requested and allowed
    if (!micActive) {
      const ok = await startMicrophoneMonitor();
      if (!ok) return;
    }

    if (!speechSupported) {
      setListening(true);
      setStatusMessage(
        'Microphone is recording a voice memo (live speech-to-text requires Chrome, Edge, or Safari). Type or play back below.'
      );
      setStatusTone('ok');
      return;
    }

    try {
      const SRConstructor = (
        (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
      ) as new () => SpeechRecognitionInstance;

      const rec = new SRConstructor();
      rec.lang = speechLang;
      rec.continuous = true;
      rec.interimResults = true;

      let committed = transcript ? `${transcript.trim()} ` : '';
      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            committed += `${piece.trim()} `;
          } else {
            interim += piece;
          }
        }
        setTranscript(`${committed}${interim}`.trim());
      };

      rec.onerror = (ev) => {
        setStatusMessage(`Speech recognition note: ${ev.error}. Microphone audio meter remains active.`);
        setStatusTone('warn');
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setListening(true);
      setStatusMessage(`Listening in ${speechLang}. Speak grocery items clearly.`);
      setStatusTone('ok');
    } catch (err) {
      setStatusMessage(describeMediaError(err, 'microphone'));
      setStatusTone('warn');
    }
  };

  const handleStopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
    cleanupMicAudio();
    setStatusMessage('Listening stopped.');
    setStatusTone('neutral');
  };

  const handleAddText = () => {
    const cleaned = transcript.trim();
    if (!cleaned) {
      onNotify('Speak or type an item first.');
      return;
    }
    onAddGroceryFromVoice(cleaned);
    setTranscript('');
  };

  const handleSpeakBack = () => {
    if (!transcript.trim()) return;
    if (!('speechSynthesis' in window)) {
      onNotify('Text-to-speech is not available in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(transcript));
  };

  return (
    <section
      id="voice"
      className="rounded-2xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-white dark:bg-[#15211D] p-6 shadow-sm flex flex-col justify-between"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6EFEA] dark:border-[#243731] pb-4">
          <div>
            <p className="text-sm font-semibold text-[#125B4F] dark:text-emerald-400">
              Talk to SeniorConnect · Speech &amp; audio memo
            </p>
            <h2 className="mt-1 text-2xl font-bold text-[#142621] dark:text-slate-100">
              Voice Assistant
            </h2>
          </div>
          <span
            className={`text-xs font-semibold ${
              micPermission === 'granted'
                ? 'text-emerald-700 dark:text-emerald-300'
                : micPermission === 'denied'
                ? 'text-red-700 dark:text-red-300'
                : 'text-[#556B64] dark:text-slate-400'
            }`}
          >
            Mic permission: {micPermission}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleStartListening}
            disabled={listening}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-5 py-2.5 text-base font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            <span>{listening ? 'Listening…' : 'Start listening'}</span>
          </button>

          <button
            type="button"
            onClick={handleStopListening}
            disabled={!listening && !micActive}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-[#EDF4F0] hover:bg-[#E1EDE6] disabled:opacity-45 dark:bg-[#1E2E29] dark:hover:bg-[#263B34] px-4 py-2.5 text-base font-semibold text-[#125B4F] dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
          >
            <CircleStop className="h-4 w-4" aria-hidden="true" />
            <span>Stop</span>
          </button>

          <button
            type="button"
            onClick={handleRequestMicOnly}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white hover:bg-[#F3F8F5] dark:bg-[#0D1513] dark:hover:bg-[#192722] px-4 py-2.5 text-sm font-semibold text-[#142621] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            {micActive ? (
              <MicOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{micActive ? 'End mic check' : 'Test / allow mic'}</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 items-center">
          <div>
            <label htmlFor="speech-lang" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
              Spoken language
            </label>
            <select
              id="speech-lang"
              value={speechLang}
              onChange={(e) => setSpeechLang(e.target.value as 'en-PH' | 'en-US' | 'fil-PH')}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-3 py-2 text-sm text-[#142621] dark:text-slate-100"
            >
              <option value="en-PH">English (Philippines)</option>
              <option value="en-US">English (United States)</option>
              <option value="fil-PH">Filipino / Tagalog</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-medium text-[#556B64] dark:text-slate-400">
              <span>Microphone input level</span>
              <span className="font-mono tabular-nums">{micActive ? `${micLevel}%` : 'Idle'}</span>
            </div>
            <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-[#E6EFEA] dark:bg-[#243731]">
              <div
                className="h-full bg-[#125B4F] dark:bg-emerald-400 transition-[width] duration-75"
                style={{ width: `${micLevel}%` }}
              />
            </div>
          </div>
        </div>

        <p
          role="status"
          className={`mt-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
            statusTone === 'ok'
              ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
              : statusTone === 'warn'
              ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
              : 'bg-[#F2F6F4] text-[#455A54] dark:bg-[#101A17] dark:text-slate-300'
          }`}
        >
          {statusMessage}
        </p>

        <div className="mt-4">
          <label htmlFor="voice-transcript" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
            Recognized words (or type directly)
          </label>
          <textarea
            id="voice-transcript"
            rows={3}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Say items like '2 kilos of rice and bananas'..."
            className="mt-1 w-full rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] p-3.5 text-base text-[#142621] dark:text-slate-100 focus-visible:outline-2 focus-visible:outline-[#125B4F]"
          />
        </div>

        {recordedAudioUrl && (
          <div className="mt-3 rounded-xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-[#F7FAF8] dark:bg-[#0D1513] p-3">
            <p className="text-xs font-semibold text-[#556B64] dark:text-slate-400 mb-1.5">
              Latest microphone recording playback
            </p>
            <audio controls src={recordedAudioUrl} className="w-full h-10" />
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleAddText}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-[#EDF4F0] hover:bg-[#E1EDE6] dark:bg-[#1E2E29] dark:hover:bg-[#263B34] px-4 py-2.5 text-base font-semibold text-[#125B4F] dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add to grocery list</span>
        </button>

        <button
          type="button"
          onClick={handleSpeakBack}
          disabled={!transcript.trim()}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white hover:bg-[#F3F8F5] disabled:opacity-45 dark:bg-[#0D1513] dark:hover:bg-[#192722] px-4 py-2.5 text-base font-semibold text-[#142621] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          <Volume2 className="h-4 w-4" aria-hidden="true" />
          <span>Read aloud</span>
        </button>
      </div>
    </section>
  );
};
