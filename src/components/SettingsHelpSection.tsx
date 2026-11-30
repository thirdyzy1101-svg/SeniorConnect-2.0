import React, { useState } from 'react';
import { ShieldAlert, Save } from 'lucide-react';

interface SettingsHelpSectionProps {
  emergencyPhone: string;
  onSaveEmergencyPhone: (phone: string) => void;
  highContrast: boolean;
  onToggleHighContrast: (value: boolean) => void;
  largeText: boolean;
  onToggleLargeText: (value: boolean) => void;
  autoSpeakSigns: boolean;
  onToggleAutoSpeakSigns: (value: boolean) => void;
}

export const SettingsHelpSection: React.FC<SettingsHelpSectionProps> = ({
  emergencyPhone,
  onSaveEmergencyPhone,
  highContrast,
  onToggleHighContrast,
  largeText,
  onToggleLargeText,
  autoSpeakSigns,
  onToggleAutoSpeakSigns,
}) => {
  const [phoneInput, setPhoneInput] = useState(emergencyPhone);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveEmergencyPhone(phoneInput.trim());
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <section
        id="settings"
        className="rounded-2xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-white dark:bg-[#15211D] p-6 shadow-sm"
      >
        <p className="text-sm font-semibold text-[#125B4F] dark:text-emerald-400">
          Personalize · Saved locally
        </p>
        <h2 className="mt-1 text-2xl font-bold text-[#142621] dark:text-slate-100">
          Accessibility &amp; Emergency Settings
        </h2>

        <form onSubmit={handleSave} className="mt-4">
          <label htmlFor="emergency-phone" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
            Trusted emergency contact number
          </label>
          <div className="mt-1.5 flex flex-wrap gap-2.5">
            <input
              id="emergency-phone"
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+639171234567"
              className="flex-1 min-w-[200px] min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-3.5 py-2 font-mono text-base text-[#142621] dark:text-slate-100"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-4 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>Save number</span>
            </button>
          </div>
        </form>

        <div className="mt-5 divide-y divide-[#E6EFEA] dark:divide-[#243731]">
          <label className="flex min-h-[52px] items-center justify-between gap-4 py-3 cursor-pointer">
            <span className="text-base font-medium text-[#142621] dark:text-slate-100">
              High contrast dark mode
            </span>
            <input
              type="checkbox"
              checked={highContrast}
              onChange={(e) => onToggleHighContrast(e.target.checked)}
              className="h-6 w-6 accent-[#125B4F] dark:accent-emerald-400 cursor-pointer"
            />
          </label>

          <label className="flex min-h-[52px] items-center justify-between gap-4 py-3 cursor-pointer">
            <span className="text-base font-medium text-[#142621] dark:text-slate-100">
              Larger reading text
            </span>
            <input
              type="checkbox"
              checked={largeText}
              onChange={(e) => onToggleLargeText(e.target.checked)}
              className="h-6 w-6 accent-[#125B4F] dark:accent-emerald-400 cursor-pointer"
            />
          </label>

          <label className="flex min-h-[52px] items-center justify-between gap-4 py-3 cursor-pointer">
            <span className="text-base font-medium text-[#142621] dark:text-slate-100">
              Speak recognized ASL / FSL signs aloud
            </span>
            <input
              type="checkbox"
              checked={autoSpeakSigns}
              onChange={(e) => onToggleAutoSpeakSigns(e.target.checked)}
              className="h-6 w-6 accent-[#125B4F] dark:accent-emerald-400 cursor-pointer"
            />
          </label>
        </div>

        <div className="mt-4 flex items-start gap-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 p-3.5 text-sm text-amber-900 dark:text-amber-200">
          <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Camera, microphone, contacts, and grocery data stay in your browser on this device. No audio or video leaves your device.
          </p>
        </div>
      </section>

      <section
        id="help"
        className="rounded-2xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-white dark:bg-[#15211D] p-6 shadow-sm"
      >
        <p className="text-sm font-semibold text-[#125B4F] dark:text-emerald-400">
          Quick guide · Answers
        </p>
        <h2 className="mt-1 text-2xl font-bold text-[#142621] dark:text-slate-100">
          How to Use SeniorConnect
        </h2>

        <div className="mt-4 space-y-2.5">
          <details open className="rounded-xl border border-[#D7E4DD] dark:border-[#2A3F38] p-3.5">
            <summary className="cursor-pointer text-base font-semibold text-[#142621] dark:text-slate-100">
              Allowing camera &amp; microphone access
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-[#455A54] dark:text-slate-300">
              Click <strong>Allow camera &amp; mic</strong> in the top readiness bar or press Start Camera / Start Listening. Your browser will display a permission prompt—choose Allow. Camera and microphone access requires HTTPS or localhost.
            </p>
          </details>

          <details className="rounded-xl border border-[#D7E4DD] dark:border-[#2A3F38] p-3.5">
            <summary className="cursor-pointer text-base font-semibold text-[#142621] dark:text-slate-100">
              Using the trained ASL &amp; FSL sign models
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-[#455A54] dark:text-slate-300">
              Choose either Filipino Sign Language (FSL) or American Sign Language (ASL). Each language loads its own dedicated TensorFlow.js neural network trained on 63 normalized 3D hand landmarks. Hold a sign steady for half a second to add it to your spoken transcript.
            </p>
          </details>

          <details className="rounded-xl border border-[#D7E4DD] dark:border-[#2A3F38] p-3.5">
            <summary className="cursor-pointer text-base font-semibold text-[#142621] dark:text-slate-100">
              Uploading your download to GitHub
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-[#455A54] dark:text-slate-300">
              Use the <strong>Download GitHub Repository (.zip)</strong> button in the Export section below. Extract the ZIP folder, create a new repository on GitHub, and drag-and-drop the files or run <code className="font-mono">git push</code>. You can also download the standalone single-file HTML for instant GitHub Pages hosting.
            </p>
          </details>
        </div>
      </section>
    </div>
  );
};
