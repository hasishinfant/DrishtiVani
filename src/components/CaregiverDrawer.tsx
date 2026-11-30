import { useState, type FormEvent } from 'react';
import {
  Bell,
  Beaker,
  Bug,
  Globe,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  FamilyContact,
  MedicationReminder,
  SavedPrescription,
  SupportedLanguage,
} from '../../shared/types.ts';
import { DEMO_SCENARIOS, type DemoScenario } from '../demo/scenarios.ts';
import { LANGUAGE_OPTIONS, TRANSLATIONS } from '../i18n/translations.ts';
import { DEFAULT_VOICES_BY_LANGUAGE } from '../utils/apiClient.ts';

interface CaregiverDrawerProps {
  open: boolean;
  onClose: () => void;
  language: SupportedLanguage;
  onSelectLanguage: (lang: SupportedLanguage) => void;
  autoDetectLanguage: boolean;
  onToggleAutoDetectLanguage: (enabled: boolean) => void;
  showDebugOverlay: boolean;
  onToggleDebugOverlay: (enabled: boolean) => void;
  cameraActive: boolean;
  facingMode: 'environment' | 'user';
  onSwitchCamera: () => void;
  prescriptions: SavedPrescription[];
  reminders: MedicationReminder[];
  keytermsConsent: boolean;
  selectedSpeaker: string;
  onSelectSpeaker: (speakerId: string) => void;
  onPreviewSpeaker: (speakerId: string) => void;
  onToggleKeytermsConsent: (consent: boolean) => void;
  onRunDemoScenario: (scenario: DemoScenario) => void;
  onAddPrescription: (rx: Omit<SavedPrescription, 'id'>) => Promise<void>;
  onLoadSampleRecords: () => Promise<void>;
  onDeleteAllLocalData: () => Promise<void>;
  dataDeletedBanner: string | null;
  familyContact?: FamilyContact | null;
  onSaveFamilyContact: (contact: FamilyContact) => Promise<void>;
}

export function CaregiverDrawer({
  open,
  onClose,
  language,
  onSelectLanguage,
  autoDetectLanguage,
  onToggleAutoDetectLanguage,
  showDebugOverlay,
  onToggleDebugOverlay,
  cameraActive,
  facingMode,
  onSwitchCamera,
  prescriptions,
  reminders,
  keytermsConsent,
  selectedSpeaker,
  onSelectSpeaker,
  onPreviewSpeaker,
  onToggleKeytermsConsent,
  onRunDemoScenario,
  onAddPrescription,
  onLoadSampleRecords,
  onDeleteAllLocalData,
  dataDeletedBanner,
  familyContact,
  onSaveFamilyContact,
}: CaregiverDrawerProps) {
  const t = TRANSLATIONS[language];

  const [brandName, setBrandName] = useState('');
  const [ingredient, setIngredient] = useState('');
  const [strengthValue, setStrengthValue] = useState('');
  const [strengthUnit, setStrengthUnit] = useState('mg');
  const [formulation, setFormulation] = useState('Standard');
  const [writtenTiming, setWrittenTiming] = useState('1 tablet after dinner');
  const [scheduleSlot, setScheduleSlot] = useState<'morning' | 'afternoon' | 'evening' | 'night'>(
    'night',
  );
  const [confirmEraseArmed, setConfirmEraseArmed] = useState(false);
  const [familyName, setFamilyName] = useState(familyContact?.name ?? '');
  const [familyPhone, setFamilyPhone] = useState(familyContact?.phone ?? '');
  const [familyLanguage, setFamilyLanguage] = useState<SupportedLanguage>(
    familyContact?.language ?? language,
  );
  const [familySaved, setFamilySaved] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!brandName.trim() || !ingredient.trim() || !strengthValue.trim()) return;
    await onAddPrescription({
      brandName: brandName.trim(),
      medicineName: `${ingredient.trim()} ${strengthValue.trim()} ${strengthUnit}`,
      activeIngredients: ingredient
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      strengthValue: strengthValue.trim(),
      strengthUnit,
      dosageForm: 'Tablet',
      formulation: formulation.trim() || 'Standard',
      writtenTiming: writtenTiming.trim() || 'As prescribed',
      scheduleSlot,
      confirmedByCaregiver: true,
      confirmedAt: new Date().toISOString(),
    });
    setBrandName('');
    setIngredient('');
    setStrengthValue('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.caregiverAndDemo}
      data-testid="caregiver-drawer-body"
      className="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-sm"
    >
      <div className="relative flex h-full w-full max-w-xl flex-col border-l-2 border-slate-700 bg-[#FBF7EF] text-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-700 px-5 py-4">
          <div className="flex items-center gap-3">
            <Beaker className="h-7 w-7 text-amber-300" aria-hidden="true" />
            <h2 className="text-2xl font-extrabold text-white">{t.caregiverAndDemo}</h2>
          </div>
          <button
            type="button"
            data-testid="caregiver-drawer-close"
            onClick={onClose}
            aria-label="Close caregiver settings"
            className="min-h-[48px] min-w-[48px] rounded-2xl border-2 border-slate-500 bg-slate-900 p-2 text-white hover:border-white"
          >
            <X className="h-7 w-7 mx-auto" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* 1. Language & Camera Controls */}
          <div className="space-y-3">
            <h3 className="text-2xl font-extrabold text-amber-300 flex items-center gap-2">
              <Globe className="h-6 w-6" aria-hidden="true" />
              <span>Language &amp; Speech</span>
            </h3>
            <div role="group" aria-label="Select Language" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {LANGUAGE_OPTIONS.map((code) => {
                const selected = language === code;
                return (
                  <button
                    key={code}
                    type="button"
                    data-testid={`lang-btn-${code}`}
                    aria-pressed={selected}
                    onClick={() => onSelectLanguage(code)}
                    className={`min-h-[52px] rounded-2xl border-2 px-2 py-2 text-xl font-extrabold transition-colors ${
                      selected
                        ? 'border-sky-400 bg-sky-400 text-black'
                        : 'border-slate-600 bg-slate-900 text-white hover:border-slate-400'
                    }`}
                  >
                    {TRANSLATIONS[code].nativeName}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center gap-3 pt-1 text-lg font-semibold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                data-testid="auto-lang-checkbox"
                checked={autoDetectLanguage}
                onChange={(e) => onToggleAutoDetectLanguage(e.target.checked)}
                className="h-5 w-5 accent-amber-300"
              />
              <span>Auto-detect mixed regional speech (code-mixing)</span>
            </label>

            {cameraActive && (
              <button
                type="button"
                data-testid="switch-camera-btn"
                onClick={onSwitchCamera}
                className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border-2 border-slate-500 bg-slate-900 px-4 py-2 text-lg font-bold text-white hover:border-white"
              >
                <RefreshCw className="h-5 w-5" aria-hidden="true" />
                <span>Camera: {facingMode === 'environment' ? 'Rear' : 'Front'} (Switch)</span>
              </button>
            )}
          </div>

          {/* Family Alert contact (stored only on this device) */}
          <form
            data-testid="family-contact-form"
            className="space-y-3 border-t border-slate-800 pt-5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!familyName.trim() || familyPhone.replace(/\D/g, '').length < 10) return;
              await onSaveFamilyContact({
                name: familyName.trim(),
                phone: familyPhone.trim(),
                language: familyLanguage,
              });
              setFamilySaved(true);
            }}
          >
            <h3 className="text-2xl font-extrabold text-emerald-300">Family Alert (WhatsApp)</h3>
            <p className="text-lg text-slate-300">
              When DrishtiVani says “stop” or “check first”, one tap sends this person a WhatsApp
              message in their language. Saved only on this phone; nothing is sent without a tap.
            </p>
            <input
              data-testid="family-name-input"
              value={familyName}
              onChange={(e) => {
                setFamilyName(e.target.value);
                setFamilySaved(false);
              }}
              placeholder="Name (e.g. Ravi, son)"
              className="w-full min-h-[52px] rounded-xl border-2 border-slate-600 bg-slate-950 px-4 text-xl text-white"
            />
            <input
              data-testid="family-phone-input"
              value={familyPhone}
              inputMode="tel"
              onChange={(e) => {
                setFamilyPhone(e.target.value);
                setFamilySaved(false);
              }}
              placeholder="WhatsApp number (e.g. 98765 43210)"
              className="w-full min-h-[52px] rounded-xl border-2 border-slate-600 bg-slate-950 px-4 text-xl text-white"
            />
            <div role="group" aria-label="Family member's language" className="grid grid-cols-4 gap-2">
              {LANGUAGE_OPTIONS.map((code) => (
                <button
                  key={code}
                  type="button"
                  data-testid={`family-lang-${code}`}
                  aria-pressed={familyLanguage === code}
                  onClick={() => {
                    setFamilyLanguage(code);
                    setFamilySaved(false);
                  }}
                  className={`min-h-[52px] rounded-2xl border-2 px-1 text-lg font-extrabold ${
                    familyLanguage === code
                      ? 'border-sky-400 bg-sky-400 text-black'
                      : 'border-slate-600 bg-slate-900 text-white'
                  }`}
                >
                  {TRANSLATIONS[code].nativeName}
                </button>
              ))}
            </div>
            <button
              type="submit"
              data-testid="family-save-btn"
              className="w-full min-h-[56px] rounded-2xl bg-emerald-400 px-5 text-xl font-extrabold text-black hover:bg-emerald-300"
            >
              {familySaved ? '✓ Saved' : 'Save family contact'}
            </button>
          </form>

          {/* 2. Zero-Key Synthetic Demo Mode */}
          <div className="space-y-3 border-t border-slate-800 pt-5">
            <h3 className="text-2xl font-extrabold text-amber-300">
              Synthetic Demo Mode (Zero API Keys Required)
            </h3>
            <p className="text-lg text-slate-300">
              Tap any sample scenario to preview verification and voice readout immediately.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DEMO_SCENARIOS.map((scenario) => (
                <button
                  key={scenario.id}
                  type="button"
                  data-testid={`demo-scenario-${scenario.id}`}
                  onClick={() => {
                    onRunDemoScenario(scenario);
                    onClose();
                  }}
                  className="min-h-[72px] rounded-2xl border-2 border-slate-600 bg-slate-900 p-4 text-left hover:border-amber-300 hover:bg-slate-800 transition-colors"
                >
                  <p className="text-xl font-extrabold text-white">{scenario.title}</p>
                  <p className="text-base text-slate-300 mt-1">{scenario.subtitle}</p>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Judge / Developer Debug Overlay Toggle */}
          <div className="space-y-2 border-t border-slate-800 pt-5">
            <h3 className="text-2xl font-extrabold text-sky-300 flex items-center gap-2">
              <Bug className="h-6 w-6" aria-hidden="true" />
              <span>Judge Debug Overlay</span>
            </h3>
            <label className="flex items-start gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-4 cursor-pointer">
              <input
                type="checkbox"
                data-testid="debug-overlay-toggle"
                checked={showDebugOverlay}
                onChange={(e) => onToggleDebugOverlay(e.target.checked)}
                className="mt-1 h-6 w-6 accent-sky-400"
              />
              <span className="text-lg text-slate-200">
                Show live PaddleOCR bounding boxes, pipeline turn state, and TTS model diagnostics
                on the home screen. (Off by default for elders.)
              </span>
            </label>
          </div>

          {/* 4. Caregiver Saved Prescriptions */}
          <div className="space-y-3 border-t border-slate-800 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-2xl font-extrabold text-emerald-300 flex items-center gap-2">
                <ShieldCheck className="h-7 w-7" aria-hidden="true" />
                <span>Saved Prescriptions ({prescriptions.length})</span>
              </h3>
              {prescriptions.length === 0 && (
                <button
                  type="button"
                  data-testid="load-sample-prescriptions-btn"
                  onClick={onLoadSampleRecords}
                  className="min-h-[48px] rounded-xl border-2 border-emerald-400 px-4 py-2 text-lg font-bold text-emerald-300 hover:bg-emerald-950"
                >
                  Load Sample Records
                </button>
              )}
            </div>

            {prescriptions.length === 0 ? (
              <p data-testid="empty-prescriptions-msg" className="text-xl text-slate-300">
                No confirmed prescriptions saved locally.
              </p>
            ) : (
              <ul className="space-y-2">
                {prescriptions.map((rx) => (
                  <li
                    key={rx.id ?? rx.brandName}
                    className="rounded-2xl border border-slate-700 bg-slate-900/90 p-3"
                  >
                    <p className="text-xl font-bold text-white">
                      {rx.brandName} — {rx.strengthValue} {rx.strengthUnit} ({rx.formulation})
                    </p>
                    <p className="text-lg text-slate-300">
                      {rx.activeIngredients.join(', ')} • {rx.writtenTiming}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <input
                type="text"
                placeholder="Brand (e.g. Glycomet-SR 500)"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="min-h-[48px] rounded-xl border border-slate-600 bg-slate-950 px-3 text-lg text-white"
              />
              <input
                type="text"
                placeholder="Active ingredient (e.g. Metformin)"
                value={ingredient}
                onChange={(e) => setIngredient(e.target.value)}
                className="min-h-[48px] rounded-xl border border-slate-600 bg-slate-950 px-3 text-lg text-white"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Strength (e.g. 500)"
                  value={strengthValue}
                  onChange={(e) => setStrengthValue(e.target.value)}
                  className="w-2/3 min-h-[48px] rounded-xl border border-slate-600 bg-slate-950 px-3 text-lg text-white"
                />
                <select
                  value={strengthUnit}
                  onChange={(e) => setStrengthUnit(e.target.value)}
                  className="w-1/3 min-h-[48px] rounded-xl border border-slate-600 bg-slate-950 px-2 text-lg text-white"
                >
                  <option value="mg">mg</option>
                  <option value="mcg">mcg</option>
                  <option value="g">g</option>
                  <option value="ml">ml</option>
                </select>
              </div>
              <input
                type="text"
                placeholder="Formulation (e.g. Sustained Release)"
                value={formulation}
                onChange={(e) => setFormulation(e.target.value)}
                className="min-h-[48px] rounded-xl border border-slate-600 bg-slate-950 px-3 text-lg text-white"
              />
              <input
                type="text"
                placeholder="Written timing (e.g. after dinner)"
                value={writtenTiming}
                onChange={(e) => setWrittenTiming(e.target.value)}
                className="min-h-[48px] rounded-xl border border-slate-600 bg-slate-950 px-3 text-lg text-white"
              />
              <select
                value={scheduleSlot}
                onChange={(e) =>
                  setScheduleSlot(e.target.value as 'morning' | 'afternoon' | 'evening' | 'night')
                }
                className="min-h-[48px] rounded-xl border border-slate-600 bg-slate-950 px-3 text-lg text-white"
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
                <option value="night">Night</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-2 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2 text-xl font-extrabold text-black hover:bg-emerald-300"
              >
                <Plus className="h-6 w-6" aria-hidden="true" />
                <span>Add Confirmed Prescription</span>
              </button>
            </form>
          </div>

          {/* 5. Reminders */}
          <div className="space-y-2 border-t border-slate-800 pt-4">
            <h3 className="text-2xl font-extrabold text-sky-300 flex items-center gap-2">
              <Bell className="h-6 w-6" aria-hidden="true" />
              <span>Confirmed Reminders ({reminders.length})</span>
            </h3>
            {reminders.length === 0 ? (
              <p className="text-lg text-slate-400">No reminders confirmed yet.</p>
            ) : (
              <ul className="space-y-2">
                {reminders.map((rem) => (
                  <li
                    key={rem.id ?? rem.notificationId}
                    className="rounded-xl border border-sky-700/60 bg-slate-900 p-3 text-xl text-white"
                  >
                    {rem.medicineName} • {rem.humanTimeLabel} ({rem.writtenTiming})
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 6. Regional Voice Selection & Samples (Bulbul v4 Flash) */}
          <div className="space-y-3 border-t border-slate-800 pt-4">
            <h3 className="text-2xl font-extrabold text-amber-300 flex items-center gap-2">
              <Volume2 className="h-6 w-6" aria-hidden="true" />
              <span>Voice Speaker ({language})</span>
            </h3>
            <div className="space-y-2">
              {DEFAULT_VOICES_BY_LANGUAGE[language].map((voice) => {
                const isSelected = selectedSpeaker === voice.id;
                return (
                  <div
                    key={voice.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 p-3 ${
                      isSelected
                        ? 'border-emerald-400 bg-emerald-950/60'
                        : 'border-slate-700 bg-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`select-voice-${voice.id}`}
                      onClick={() => onSelectSpeaker(voice.id)}
                      className="flex-1 text-left min-h-[44px]"
                    >
                      <p className="text-xl font-bold text-white">{voice.label}</p>
                      <p className="text-base text-slate-300">{voice.style}</p>
                    </button>
                    <button
                      type="button"
                      data-testid={`sample-voice-${voice.id}`}
                      onClick={() => onPreviewSpeaker(voice.id)}
                      className="min-h-[48px] rounded-xl border-2 border-amber-300 bg-amber-300 px-4 py-2 text-lg font-extrabold text-black hover:bg-amber-200"
                    >
                      Sample
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7. Privacy, Disclosure, Consent & One-Tap Data Deletion */}
          <div className="space-y-4 border-t border-slate-800 pt-4">
            <div
              data-testid="external-ai-banner"
              className="rounded-2xl border border-slate-600 bg-slate-900 px-4 py-3 text-base text-slate-200"
            >
              {t.externalAiNotice}
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                data-testid="keyterms-consent-checkbox"
                checked={keytermsConsent}
                onChange={(e) => onToggleKeytermsConsent(e.target.checked)}
                className="mt-1 h-6 w-6 accent-emerald-400"
              />
              <span className="text-lg text-slate-200">
                Consent to share saved medicine names (max 50) with voice recognition to improve
                accuracy. (Never proves medicine identity.)
              </span>
            </label>

            <div className="space-y-2">
              {!confirmEraseArmed ? (
                <button
                  type="button"
                  data-testid="delete-all-data-btn"
                  onClick={() => setConfirmEraseArmed(true)}
                  className="w-full min-h-[60px] inline-flex items-center justify-center gap-3 rounded-2xl border-2 border-rose-400 bg-rose-950/70 px-5 py-3 text-2xl font-extrabold text-rose-200 hover:bg-rose-900"
                >
                  <Trash2 className="h-7 w-7" aria-hidden="true" />
                  <span>{t.deleteAllData}</span>
                </button>
              ) : (
                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    data-testid="confirm-delete-all-data-btn"
                    onClick={async () => {
                      await onDeleteAllLocalData();
                      setConfirmEraseArmed(false);
                    }}
                    className="flex-1 min-h-[60px] rounded-2xl bg-rose-500 px-5 py-3 text-2xl font-extrabold text-black hover:bg-rose-400"
                  >
                    Confirm Erase Everything
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEraseArmed(false)}
                    className="flex-1 min-h-[60px] rounded-2xl border-2 border-slate-500 bg-slate-800 px-5 py-3 text-2xl font-bold text-white"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {dataDeletedBanner && (
                <p
                  data-testid="data-deleted-banner"
                  className="rounded-xl border border-emerald-400 bg-emerald-950 p-3 text-xl font-bold text-emerald-200"
                >
                  {dataDeletedBanner}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
