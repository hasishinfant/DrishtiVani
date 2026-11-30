import { Camera, Eye, Mic, ShieldCheck, Volume2, X } from 'lucide-react';
import type { SupportedLanguage } from '../../shared/types.ts';
import { DEMO_SCENARIOS, type DemoScenario } from '../demo/scenarios.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';

const LANGUAGES: SupportedLanguage[] = ['kn-IN', 'ta-IN', 'hi-IN', 'en-IN'];

const VERDICT_STYLE: Record<DemoScenario['expectedVerdict'], string> = {
  green: 'border-emerald-400 bg-emerald-950/80 hover:bg-emerald-900',
  amber: 'border-amber-400 bg-amber-950/80 hover:bg-amber-900',
  red: 'border-rose-400 bg-rose-950/80 hover:bg-rose-900',
};

export const INTRO_SEEN_KEY = 'drishtivani.introSeen';

export function hasSeenIntro(): boolean {
  try {
    return window.localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markIntroSeen(): void {
  try {
    window.localStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // Private mode / blocked storage: the intro simply shows again next visit
  }
}

interface JudgeIntroProps {
  open: boolean;
  language: SupportedLanguage;
  onSelectLanguage: (code: SupportedLanguage) => void;
  onRunScenario: (scenario: DemoScenario) => void;
  onClose: () => void;
}

/**
 * First-visit explainer: the problem, what DrishtiVani does, the core innovation,
 * and one-tap sample strips so anyone can try it without a real medicine strip.
 */
export function JudgeIntro({ open, language, onSelectLanguage, onRunScenario, onClose }: JudgeIntroProps) {
  if (!open) return null;

  return (
    <div
      data-testid="judge-intro"
      role="dialog"
      aria-modal="true"
      aria-labelledby="judge-intro-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-[#070B12] text-white"
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-emerald-300">
              India Runs on Voice · Healthcare
            </p>
            <h1 id="judge-intro-title" className="text-4xl font-extrabold tracking-tight">
              DrishtiVani
            </h1>
            <p className="text-xl font-bold text-sky-200">See. Understand. Remember.</p>
          </div>
          <button
            type="button"
            data-testid="judge-intro-close"
            onClick={onClose}
            aria-label="Close introduction"
            className="min-h-[48px] min-w-[48px] rounded-2xl border-2 border-white/40 bg-black/50 p-2 hover:bg-black/80"
          >
            <X className="mx-auto h-7 w-7" aria-hidden="true" />
          </button>
        </div>

        <p className="rounded-3xl border-2 border-emerald-400 bg-emerald-950/60 px-5 py-4 text-2xl font-extrabold leading-snug">
          Point your phone at a medicine strip and ask in your language:{' '}
          <span className="text-emerald-300">“Is this the medicine my doctor prescribed?”</span>
        </p>

        <section className="space-y-2 rounded-3xl border-2 border-slate-600 bg-slate-900/80 px-5 py-4">
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-amber-300">
            <Eye className="h-6 w-6" aria-hidden="true" /> The problem
          </h2>
          <p className="text-lg leading-relaxed text-slate-100">
            Older adults with weak near vision cannot read the tiny print on shiny medicine strips.
            Pharmacies often hand over a <b>different brand</b> than the one on the prescription, the
            strip may be cut, and family is not always there to check. A wrong strength or an expired
            strip can go unnoticed.
          </p>
        </section>

        <section className="space-y-2 rounded-3xl border-2 border-slate-600 bg-slate-900/80 px-5 py-4">
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-sky-300">
            <Mic className="h-6 w-6" aria-hidden="true" /> What it does
          </h2>
          <p className="text-lg leading-relaxed text-slate-100">
            Hold the strip to the camera and speak in <b>Kannada, Tamil, Hindi or English</b>. No
            typing, no shutter button. DrishtiVani reads the label live and answers aloud:
          </p>
          <ul className="space-y-1 text-lg font-bold">
            <li className="text-emerald-300">● Matches your prescription</li>
            <li className="text-rose-300">● On your prescription, but not for now: “that's your morning tablet”</li>
            <li className="text-amber-300">● Same medicine, different brand: confirm with pharmacist</li>
            <li className="text-rose-300">● Wrong strength or expired: do not take</li>
            <li className="text-rose-300">● Can't read it clearly: unable to verify, ask a pharmacist</li>
          </ul>
        </section>

        <section className="space-y-3 rounded-3xl border-2 border-emerald-500 bg-slate-900/80 px-5 py-4">
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-emerald-300">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" /> Core innovation
          </h2>
          <ol className="space-y-3 text-lg leading-relaxed text-slate-100">
            <li
              data-testid="innovation-right-time"
              className="rounded-2xl border-2 border-rose-400 bg-rose-950/50 px-4 py-3"
            >
              <b className="text-white">★ Right medicine, right time.</b> Other apps ask “is this
              medicine on my list?” and would say yes to your morning BP tablet at 8 PM. DrishtiVani
              checks the strip in your hand <b>at the moment you take it</b> against the dose that is
              due: “Stop, that's your morning tablet. Your night tablet is Glycomet.” This is the
              hospital “right drug, right time” bedside check, brought home by voice, with no barcodes.
            </li>
            <li>
              <b className="text-white">1. It checks, not just reads.</b> The printed composition
              (ingredient, strength, SR/IR release type, expiry) is compared with the prescription
              your caregiver confirmed, so a different brand name cannot fool it.
            </li>
            <li>
              <b className="text-white">2. AI never decides safety.</b> Live on-camera OCR (PaddleOCR)
              and Gemini must agree, and fixed, tested rules give the verdict. When unsure, it says
              “Unable to verify” and never guesses.
            </li>
            <li>
              <b className="text-white">3. Voice-first in 4 Indian languages.</b> Real-time speech
              recognition (Sarvam Saaras) and natural Indian voices (Sarvam Bulbul), with reminders
              set only after you say yes.
            </li>
          </ol>
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-white">
            <Volume2 className="h-6 w-6 text-sky-300" aria-hidden="true" /> Choose a language, then try
            a sample strip
          </h2>
          <div role="group" aria-label="Select language" className="grid grid-cols-4 gap-2">
            {LANGUAGES.map((code) => (
              <button
                key={code}
                type="button"
                data-testid={`intro-lang-${code}`}
                aria-pressed={language === code}
                onClick={() => onSelectLanguage(code)}
                className={`min-h-[52px] rounded-2xl border-2 px-1 text-lg font-extrabold ${
                  language === code
                    ? 'border-amber-300 bg-amber-300 text-black'
                    : 'border-slate-600 bg-slate-900 text-white hover:border-slate-400'
                }`}
              >
                {TRANSLATIONS[code].nativeName}
              </button>
            ))}
          </div>
          <div className="grid gap-2">
            {DEMO_SCENARIOS.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                data-testid={`intro-scenario-${scenario.id}`}
                onClick={() => onRunScenario(scenario)}
                className={`rounded-2xl border-2 px-4 py-3 text-left ${VERDICT_STYLE[scenario.expectedVerdict]}`}
              >
                {scenario.isUnique && (
                  <p className="mb-1 inline-block rounded-full bg-rose-300 px-3 py-0.5 text-sm font-extrabold text-black">
                    ★ Only in DrishtiVani
                  </p>
                )}
                <p className="text-lg font-extrabold text-white">{scenario.title}</p>
                <p className="text-base text-slate-200">{scenario.subtitle}</p>
              </button>
            ))}
          </div>
          <p className="text-sm text-slate-400">
            Sample strips are synthetic and run through the real verification engine and voice.
          </p>
        </section>

        <button
          type="button"
          data-testid="judge-intro-live"
          onClick={onClose}
          className="min-h-[72px] w-full rounded-full border-4 border-emerald-200 bg-emerald-400 px-6 text-2xl font-extrabold text-black hover:bg-emerald-300"
        >
          <span className="inline-flex items-center gap-3">
            <Camera className="h-8 w-8" aria-hidden="true" /> Use my camera (live)
          </span>
        </button>

        <p className="pb-4 text-center text-base text-slate-400">
          DrishtiVani is not a doctor. It never diagnoses, prescribes, changes doses or approves
          substitutions. Demo uses synthetic documents only.
        </p>
      </div>
    </div>
  );
}
