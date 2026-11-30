import {
  AlertTriangle,
  Users,
  BellPlus,
  CheckCircle2,
  ClipboardList,
  MessageCircleQuestion,
  ShieldAlert,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ExtractionResult,
  SuggestedReminder,
  SupportedLanguage,
  VerificationResult,
} from '../../shared/types.ts';
import { redReasonText } from '../i18n/reasons.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { shouldOfferFamilyAlert } from '../utils/familyAlert.ts';
import { buildWrongSlotSpeech } from '../utils/intentGuard.ts';

interface VerdictCardProps {
  language: SupportedLanguage;
  extraction: ExtractionResult;
  verification: VerificationResult;
  isDemo: boolean;
  demoImageUrl?: string | null;
  askedQuestion?: string | null;
  onFamilyAlert?: () => void;
  spokenEngineLabel: string | null;
  showDebugInfo?: boolean;
  pendingReminder: SuggestedReminder | null;
  reminderFeedback: string | null;
  needsCloserRetry?: boolean;
  onRetryCloserView?: () => void;
  onRepeatSlower: () => void;
  onAskFollowUp: () => void;
  onConfirmReminder: () => void;
  onDeclineReminder: () => void;
  onDismiss: () => void;
}

export function VerdictCard({
  language,
  extraction,
  verification,
  isDemo,
  demoImageUrl,
  askedQuestion,
  onFamilyAlert,
  spokenEngineLabel,
  showDebugInfo = false,
  pendingReminder,
  reminderFeedback,
  needsCloserRetry,
  onRetryCloserView,
  onRepeatSlower,
  onAskFollowUp,
  onConfirmReminder,
  onDeclineReminder,
  onDismiss,
}: VerdictCardProps) {
  const t = TRANSLATIONS[language];

  const palette = {
    green: {
      border: 'border-emerald-400',
      bg: 'bg-emerald-950/95',
      badgeBg: 'bg-emerald-400 text-black',
      label: t.verdictGreen,
      Icon: CheckCircle2,
    },
    amber: {
      border: 'border-amber-400',
      bg: 'bg-amber-950/95',
      badgeBg: 'bg-amber-400 text-black',
      label: t.verdictAmber,
      Icon: AlertTriangle,
    },
    red: {
      border: 'border-rose-400',
      bg: 'bg-rose-950/95',
      badgeBg: 'bg-rose-400 text-black',
      label:
        verification.reasonCode === 'WRONG_TIME_SLOT'
          ? t.notNowLabel
          : (redReasonText(verification, language)?.label ?? t.verdictRed),
      Icon: ShieldAlert,
    },
    lab_info: {
      border: 'border-sky-400',
      bg: 'bg-slate-900/95',
      badgeBg: 'bg-sky-400 text-black',
      label: t.verdictLab,
      Icon: ClipboardList,
    },
  }[verification.verdict];

  const VerdictIcon = palette.Icon;

  const reminderPrompt = pendingReminder
    ? t.reminderAskTemplate
        .replace('{timing}', pendingReminder.writtenTiming)
        .replace('{time}', pendingReminder.humanTimeLabel)
    : null;

  return (
    <section
      aria-live="polite"
      data-testid="verdict-card"
      data-verdict={verification.verdict}
      className={`rounded-3xl border-4 ${palette.border} ${palette.bg} p-5 shadow-2xl space-y-4`}
    >
      {isDemo && (
        <div
          data-testid="demo-mode-badge"
          className="rounded-xl bg-amber-300 px-3 py-2 text-lg font-extrabold text-black"
        >
          {t.demoModeBanner}
        </div>
      )}

      {askedQuestion && (
        <div
          data-testid="asked-question"
          className="flex items-start gap-3 rounded-2xl border-2 border-sky-400 bg-sky-950 px-4 py-3"
        >
          <MessageCircleQuestion className="mt-1 h-7 w-7 shrink-0 text-sky-300" aria-hidden="true" />
          <div>
            <p className="text-base font-bold text-sky-300">{t.youAskedLabel}</p>
            <p className="text-2xl font-bold leading-snug text-white">“{askedQuestion}”</p>
          </div>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-2xl font-extrabold ${palette.badgeBg}`}
          >
            <VerdictIcon className="h-8 w-8 shrink-0" aria-hidden="true" />
            <span>{palette.label}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close result"
          className="min-h-[48px] min-w-[48px] rounded-2xl border-2 border-white/40 bg-black/50 p-2 text-white hover:bg-black/80"
        >
          <X className="h-7 w-7 mx-auto" />
        </button>
      </div>

      {demoImageUrl && (
        <div className="overflow-hidden rounded-2xl border-2 border-white/20 bg-slate-950 p-2">
          <img
            src={demoImageUrl}
            alt="Synthetic healthcare document preview"
            className="mx-auto max-h-44 w-auto object-contain"
          />
        </div>
      )}

      {(extraction.brand_name || extraction.medicine_name) && (
        <div className="rounded-2xl bg-black/45 p-4 border border-white/15">
          <p className="text-[28px] leading-tight font-bold text-white">
            {extraction.brand_name ?? extraction.medicine_name}
          </p>
          <p className="mt-1 text-2xl text-slate-200">
            {extraction.active_ingredients.join(' + ') || 'Ingredient unclear'}{' '}
            {extraction.strength_value
              ? `• ${extraction.strength_value} ${extraction.strength_unit ?? ''}`
              : ''}
          </p>
          {verification.parsedExpiry && (
            <p className="mt-1 text-xl font-semibold text-slate-300">
              Expiry: {verification.parsedExpiry.formatted}
            </p>
          )}
        </div>
      )}

      <p
        data-testid="verdict-explanation"
        className="text-[26px] leading-snug font-semibold text-white"
      >
        {buildWrongSlotSpeech(verification, language) ?? extraction.plain_explanation_native_script}
      </p>

      {redReasonText(verification, language) && (
        <p
          data-testid="verdict-hint"
          className="rounded-2xl border-2 border-rose-400 bg-slate-900 px-4 py-3 text-2xl font-extrabold leading-snug text-rose-200"
        >
          👉 {redReasonText(verification, language)?.hint}
        </p>
      )}

      <p className="text-2xl leading-snug text-slate-100">{verification.guidance}</p>

      {onFamilyAlert && shouldOfferFamilyAlert(verification) && (
        <button
          type="button"
          data-testid="family-alert-btn"
          onClick={onFamilyAlert}
          className="w-full min-h-[72px] inline-flex items-center justify-center gap-3 rounded-2xl border-4 border-emerald-200 bg-emerald-400 px-5 py-3 text-2xl font-extrabold text-black hover:bg-emerald-300"
        >
          <Users className="h-8 w-8 shrink-0" aria-hidden="true" />
          <span>{t.familyAlertBtn}</span>
          <span className="rounded-lg bg-white/15 px-2 py-0.5 text-base font-bold">WhatsApp</span>
        </button>
      )}

      {verification.differences.length > 0 && (
        <ul className="list-disc pl-6 space-y-1 text-xl text-amber-200">
          {verification.differences.map((diff, idx) => (
            <li key={idx}>{diff}</li>
          ))}
        </ul>
      )}

      {verification.requiresPharmacistConfirmation && (
        <div className="rounded-2xl border-2 border-amber-300 bg-black/50 p-3 text-xl font-bold text-amber-200">
          {t.pharmacistDirective}
        </div>
      )}

      {extraction.document_type === 'lab_report' && extraction.lab_values.length > 0 && (
        <div className="space-y-2 rounded-2xl bg-black/50 p-4 border border-sky-400/40">
          <p className="text-xl font-bold text-sky-300">
            Printed Reference Comparison (Not a Diagnosis)
          </p>
          {extraction.lab_values.map((lv, idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2 text-2xl"
            >
              <span className="font-semibold text-white">{lv.test_name}</span>
              <span className="text-sky-200">
                {lv.value} {lv.unit} ({lv.status}) • Ref: {lv.printed_reference_range}
              </span>
            </div>
          ))}
        </div>
      )}

      {pendingReminder && reminderPrompt && (
        <div
          data-testid="reminder-confirmation-box"
          className="rounded-2xl border-2 border-emerald-300 bg-slate-950 p-4 space-y-3"
        >
          <div className="flex items-start gap-3">
            <BellPlus className="h-8 w-8 shrink-0 text-emerald-300 mt-1" aria-hidden="true" />
            <p className="text-2xl font-bold text-white leading-snug">{reminderPrompt}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="confirm-reminder-btn"
              onClick={onConfirmReminder}
              className="min-h-[60px] rounded-2xl bg-emerald-400 px-5 py-3 text-2xl font-extrabold text-black hover:bg-emerald-300"
            >
              {t.confirmReminderBtn}
            </button>
            <button
              type="button"
              data-testid="decline-reminder-btn"
              onClick={onDeclineReminder}
              className="min-h-[60px] rounded-2xl border-2 border-white/40 bg-slate-800 px-5 py-3 text-2xl font-bold text-white hover:bg-slate-700"
            >
              {t.declineReminderBtn}
            </button>
          </div>
        </div>
      )}

      {reminderFeedback && (
        <div
          data-testid="reminder-saved-feedback"
          className="rounded-2xl border-2 border-emerald-400 bg-emerald-950 p-3 text-2xl font-bold text-emerald-200"
        >
          {reminderFeedback}
        </div>
      )}

      {needsCloserRetry && onRetryCloserView && (
        <button
          type="button"
          data-testid="retry-closer-btn"
          onClick={onRetryCloserView}
          className="w-full min-h-[60px] rounded-2xl border-2 border-yellow-200 bg-yellow-400 px-5 py-3 text-2xl font-extrabold text-black hover:bg-yellow-300"
        >
          Retry Closer View
        </button>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          data-testid="repeat-slower-btn"
          onClick={onRepeatSlower}
          className="flex-1 min-h-[60px] inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-2xl font-extrabold text-black hover:bg-slate-200"
        >
          <Volume2 className="h-7 w-7" aria-hidden="true" />
          <span>{t.repeatSlower}</span>
        </button>
        <button
          type="button"
          data-testid="ask-followup-btn"
          onClick={onAskFollowUp}
          className="flex-1 min-h-[60px] inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-white bg-slate-900 px-5 py-3 text-2xl font-bold text-white hover:bg-slate-800"
        >
          <MessageCircleQuestion className="h-7 w-7" aria-hidden="true" />
          <span>{t.askFollowUp}</span>
        </button>
      </div>

      {showDebugInfo && spokenEngineLabel && (
        <p className="text-base text-slate-300 font-medium">Audio: {spokenEngineLabel}</p>
      )}
    </section>
  );
}
