import React, { useCallback, useEffect, useState } from 'react';
import {
  Contrast,
  Download,
  PhoneCall,
  ShieldCheck,
  Type,
  Volume2,
} from 'lucide-react';
import type { Contact, GroceryItem, PermissionStateValue } from './types';
import { formatTelHref, getStored, setStored } from './utils/storage';
import {
  describeMediaError,
  queryMediaPermission,
  requestCameraStream,
  requestMicrophoneStream,
} from './utils/permissions';
import { ContactsPanel } from './components/ContactsPanel';
import { VoicePanel } from './components/VoicePanel';
import { GroceryPanel } from './components/GroceryPanel';
import { SignLanguagePanel } from './components/SignLanguagePanel';
import { ExportGithubPanel } from './components/ExportGithubPanel';
import { SettingsHelpSection } from './components/SettingsHelpSection';

const DEFAULT_CONTACTS: Contact[] = [
  { id: 'c1', name: 'Maria Santos', role: 'Daughter', phone: '+639171234567' },
  { id: 'c2', name: 'Juan Santos', role: 'Son', phone: '+639181234567' },
];

const DEFAULT_ITEMS: GroceryItem[] = [
  { id: 1, name: 'Rice', qty: 2, price: 58, done: false },
  { id: 2, name: 'Milk', qty: 1, price: 95, done: false },
  { id: 3, name: 'Bananas', qty: 1, price: 80, done: false },
  { id: 4, name: 'Soap', qty: 2, price: 35, done: false },
];

export default function App() {
  const [contacts, setContacts] = useState<Contact[]>(() =>
    getStored<Contact[]>('contacts', DEFAULT_CONTACTS)
  );
  const [items, setItems] = useState<GroceryItem[]>(() =>
    getStored<GroceryItem[]>('items', DEFAULT_ITEMS)
  );
  const [emergencyPhone, setEmergencyPhone] = useState<string>(() =>
    getStored<string>('emergency', '')
  );
  const [highContrast, setHighContrast] = useState<boolean>(() =>
    getStored<boolean>('contrast', false)
  );
  const [largeText, setLargeText] = useState<boolean>(() =>
    getStored<boolean>('large', false)
  );
  const [autoSpeakSigns, setAutoSpeakSigns] = useState<boolean>(() =>
    getStored<boolean>('autoSpeak', false)
  );

  const [cameraPermission, setCameraPermission] =
    useState<PermissionStateValue>('checking');
  const [micPermission, setMicPermission] =
    useState<PermissionStateValue>('checking');
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Sync High Contrast & Large Text classes on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', highContrast);
    setStored('contrast', highContrast);
  }, [highContrast]);

  useEffect(() => {
    document.documentElement.classList.toggle('text-large', largeText);
    setStored('large', largeText);
  }, [largeText]);

  useEffect(() => {
    setStored('autoSpeak', autoSpeakSigns);
  }, [autoSpeakSigns]);

  useEffect(() => {
    setStored('contacts', contacts);
  }, [contacts]);

  useEffect(() => {
    setStored('items', items);
  }, [items]);

  useEffect(() => {
    setStored('emergency', emergencyPhone);
  }, [emergencyPhone]);

  // Probe camera & microphone permissions on mount
  useEffect(() => {
    let active = true;
    Promise.all([
      queryMediaPermission('camera'),
      queryMediaPermission('microphone'),
    ]).then(([cam, mic]) => {
      if (!active) return;
      setCameraPermission(cam);
      setMicPermission(mic);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleRequestBothPermissions = async () => {
    let camOk = false;
    let micOk = false;

    try {
      const camStream = await requestCameraStream();
      camStream.getTracks().forEach((t) => t.stop());
      setCameraPermission('granted');
      camOk = true;
    } catch (err) {
      setCameraPermission('denied');
      notify(describeMediaError(err, 'camera'));
    }

    try {
      const micStream = await requestMicrophoneStream();
      micStream.getTracks().forEach((t) => t.stop());
      setMicPermission('granted');
      micOk = true;
    } catch (err) {
      setMicPermission('denied');
      if (camOk) {
        notify(describeMediaError(err, 'microphone'));
      }
    }

    if (camOk && micOk) {
      notify('Camera and microphone permissions are allowed and ready.');
    }
  };

  const handleReadPage = () => {
    if (!('speechSynthesis' in window)) {
      notify('Text-to-speech is not supported by this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(
      new SpeechSynthesisUtterance(
        'Welcome to SeniorConnect. You can call family contacts, speak grocery items, use ASL and FSL sign language recognition, or download the GitHub project.'
      )
    );
  };

  return (
    <div className="min-h-screen bg-[#F6F9F7] dark:bg-[#0D1513] text-[#142621] dark:text-slate-100 transition-colors">
      {/* Top Bar: Strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-[#D7E4DD] dark:border-[#243731] bg-white/95 dark:bg-[#121D1A]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8 py-3.5">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#125B4F] dark:text-emerald-300 whitespace-nowrap shrink-0"
          >
            SeniorConnect
          </a>

          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#3C524B] dark:text-slate-300"
          >
            <a
              href="#contacts"
              className="hover:text-[#125B4F] dark:hover:text-emerald-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Contacts
            </a>
            <a
              href="#groceries"
              className="hover:text-[#125B4F] dark:hover:text-emerald-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Groceries
            </a>
            <a
              href="#sign"
              className="hover:text-[#125B4F] dark:hover:text-emerald-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Sign Camera
            </a>
            <a
              href="#voice"
              className="hover:text-[#125B4F] dark:hover:text-emerald-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Voice Help
            </a>
            <a
              href="#export"
              className="hover:text-[#125B4F] dark:hover:text-emerald-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              GitHub Export
            </a>
          </nav>

          <a
            href="#export"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-4 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download Project</span>
          </a>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-16">
        {/* Hero & Accessibility / Permissions Toolbar */}
        <section className="rounded-3xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-gradient-to-br from-[#EAF4EE] via-white to-[#FBF7EE] dark:from-[#15241F] dark:via-[#121D1A] dark:to-[#182420] p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-[#125B4F] dark:text-emerald-400">
                Connected care companion · Accessible design · FSL &amp; ASL trained models
              </p>
              <h1 className="mt-2 text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#142621] dark:text-slate-50 text-balance">
                Hello! How can we help today?
              </h1>
              <p className="mt-3 text-base sm:text-lg leading-relaxed text-[#455A54] dark:text-slate-300">
                Call family with one tap, add groceries by voice, communicate with trained Filipino and American Sign Language models, or download everything for GitHub.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
              <a
                href={formatTelHref(emergencyPhone)}
                onClick={(e) => {
                  if (!emergencyPhone.trim()) {
                    e.preventDefault();
                    notify('Set your trusted emergency number in Settings below first.');
                    document.getElementById('settings')?.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className="inline-flex min-h-[54px] items-center justify-center gap-3 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] px-6 py-3 text-base font-bold text-white shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                <PhoneCall className="h-5 w-5" aria-hidden="true" />
                <span>
                  {emergencyPhone.trim()
                    ? `Emergency Call (${emergencyPhone})`
                    : 'Emergency Call'}
                </span>
              </a>
              <p className="text-xs text-[#556B64] dark:text-slate-400 text-center lg:text-right">
                {emergencyPhone.trim()
                  ? 'One-tap dial to your trusted emergency contact'
                  : 'Tap to set your trusted emergency number'}
              </p>
            </div>
          </div>

          {/* Workspace Accessibility & Media Permissions Toolbar */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#D7E4DD] dark:border-[#2A3F38] pt-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRequestBothPermissions}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-4 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Allow camera &amp; mic</span>
              </button>

              <span className="text-xs font-medium text-[#455A54] dark:text-slate-300">
                Camera: <strong className="font-mono">{cameraPermission}</strong> · Mic:{' '}
                <strong className="font-mono">{micPermission}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setHighContrast((v) => !v)}
                aria-pressed={highContrast}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white hover:bg-[#EDF4F0] dark:bg-[#0D1513] dark:hover:bg-[#1E2E29] px-3.5 py-2 text-sm font-semibold text-[#142621] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Contrast className="h-4 w-4" aria-hidden="true" />
                <span>{highContrast ? 'Standard theme' : 'High contrast'}</span>
              </button>

              <button
                type="button"
                onClick={() => setLargeText((v) => !v)}
                aria-pressed={largeText}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white hover:bg-[#EDF4F0] dark:bg-[#0D1513] dark:hover:bg-[#1E2E29] px-3.5 py-2 text-sm font-semibold text-[#142621] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Type className="h-4 w-4" aria-hidden="true" />
                <span>{largeText ? 'Normal text' : 'A+ Larger text'}</span>
              </button>

              <button
                type="button"
                onClick={handleReadPage}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white hover:bg-[#EDF4F0] dark:bg-[#0D1513] dark:hover:bg-[#1E2E29] px-3.5 py-2 text-sm font-semibold text-[#142621] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Read page</span>
              </button>
            </div>
          </div>
        </section>

        {/* Primary 2-Column Workspace: Family Contacts & Voice Assistant */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-stretch">
          <ContactsPanel
            contacts={contacts}
            onAddContact={(c) =>
              setContacts((prev) => [...prev, { ...c, id: `c_${Date.now()}` }])
            }
            onRemoveContact={(id) =>
              setContacts((prev) => prev.filter((c) => c.id !== id))
            }
            onNotify={notify}
          />

          <VoicePanel
            micPermission={micPermission}
            onMicPermissionChange={setMicPermission}
            onAddGroceryFromVoice={(text) => {
              setItems((prev) => [
                ...prev,
                { id: Date.now(), name: text, qty: 1, price: 0, done: false },
              ]);
              notify(`Added "${text}" to grocery checklist.`);
            }}
            onNotify={notify}
          />
        </div>

        {/* Smart Grocery Checklist */}
        <GroceryPanel
          items={items}
          onAddItem={(item) =>
            setItems((prev) => [...prev, { ...item, id: Date.now(), done: false }])
          }
          onToggleItem={(id) =>
            setItems((prev) =>
              prev.map((item) =>
                item.id === id ? { ...item, done: !item.done } : item
              )
            )
          }
          onUpdateItem={(id, updates) =>
            setItems((prev) =>
              prev.map((item) =>
                item.id === id ? { ...item, ...updates } : item
              )
            )
          }
          onDeleteItem={(id) =>
            setItems((prev) => prev.filter((item) => item.id !== id))
          }
          onClearChecked={() =>
            setItems((prev) => prev.filter((item) => !item.done))
          }
          onNotify={notify}
        />

        {/* ASL & FSL Trained Sign-Language Camera Lab */}
        <SignLanguagePanel
          cameraPermission={cameraPermission}
          onCameraPermissionChange={setCameraPermission}
          autoSpeakSigns={autoSpeakSigns}
          onNotify={notify}
        />

        {/* GitHub Repository ZIP & Standalone HTML Export */}
        <ExportGithubPanel onNotify={notify} />

        {/* Settings & Quick Guide */}
        <SettingsHelpSection
          emergencyPhone={emergencyPhone}
          onSaveEmergencyPhone={(phone) => {
            setEmergencyPhone(phone);
            notify(
              phone
                ? 'Trusted emergency contact saved.'
                : 'Emergency contact cleared.'
            );
          }}
          highContrast={highContrast}
          onToggleHighContrast={setHighContrast}
          largeText={largeText}
          onToggleLargeText={setLargeText}
          autoSpeakSigns={autoSpeakSigns}
          onToggleAutoSpeakSigns={setAutoSpeakSigns}
        />
      </main>

      <footer className="border-t border-[#D7E4DD] dark:border-[#243731] py-8 text-center text-sm text-[#556B64] dark:text-slate-400">
        <p className="font-semibold text-[#142621] dark:text-slate-200">
          SeniorConnect 2.0
        </p>
        <p className="mt-1">
          Accessible communication, grocery support, and on-device ASL &amp; FSL recognition.
        </p>
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#142621] dark:bg-emerald-400 px-5 py-3 text-sm font-semibold text-white dark:text-slate-950 shadow-lg max-w-[92vw]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
