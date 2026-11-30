import { Moon, Volume2, X } from 'lucide-react';
import type {
  MedicationReminder,
  SavedPrescription,
  SupportedLanguage,
} from '../../shared/types.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';

interface TonightsScheduleModalProps {
  open: boolean;
  language: SupportedLanguage;
  prescriptions: SavedPrescription[];
  reminders: MedicationReminder[];
  onRepeatSlower: (text: string) => void;
  onClose: () => void;
}

export function TonightsScheduleModal({
  open,
  language,
  prescriptions,
  reminders,
  onRepeatSlower,
  onClose,
}: TonightsScheduleModalProps) {
  if (!open) return null;

  const t = TRANSLATIONS[language];
  const eveningPrescriptions = prescriptions.filter(
    (p) =>
      p.confirmedByCaregiver &&
      (p.scheduleSlot === 'night' ||
        p.scheduleSlot === 'evening' ||
        /\b(night|dinner|evening|bedtime)\b/i.test(p.writtenTiming)),
  );

  const summarySpeech =
    eveningPrescriptions.length === 0
      ? t.noTonightMeds
      : `${t.tonightMedsPrefix} ${eveningPrescriptions
          .map((p) => `${p.brandName}, ${p.strengthValue} ${p.strengthUnit}, ${p.writtenTiming}`)
          .join('. ')}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.tonightsSchedule}
      data-testid="tonights-schedule-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 p-4"
    >
      <div className="w-full max-w-xl rounded-3xl border-4 border-sky-400 bg-[#0B1220] p-6 space-y-5 shadow-2xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Moon className="h-9 w-9 text-sky-300" aria-hidden="true" />
            <h2 className="text-[28px] font-extrabold text-white">{t.tonightsSchedule}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close schedule"
            className="min-h-[48px] min-w-[48px] rounded-2xl border-2 border-white/40 bg-slate-900 p-2 text-white"
          >
            <X className="h-7 w-7 mx-auto" />
          </button>
        </div>

        {eveningPrescriptions.length === 0 ? (
          <p className="text-2xl text-slate-200">{t.noTonightMeds}</p>
        ) : (
          <ul className="space-y-3">
            {eveningPrescriptions.map((med) => (
              <li
                key={med.id ?? med.brandName}
                className="rounded-2xl border-2 border-white/20 bg-slate-900 p-4"
              >
                <p className="text-[26px] font-bold text-white">
                  {med.brandName} ({med.strengthValue} {med.strengthUnit})
                </p>
                <p className="text-2xl text-sky-200 mt-1">{med.writtenTiming}</p>
              </li>
            ))}
          </ul>
        )}

        {reminders.length > 0 && (
          <div className="rounded-2xl border border-emerald-400/50 bg-emerald-950/50 p-4 space-y-2">
            <p className="text-xl font-bold text-emerald-300">Confirmed Reminders</p>
            {reminders.map((r) => (
              <p key={r.id ?? r.notificationId} className="text-xl text-white">
                • {r.medicineName} — {r.humanTimeLabel} ({r.writtenTiming})
              </p>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => onRepeatSlower(summarySpeech)}
          className="w-full min-h-[60px] inline-flex items-center justify-center gap-3 rounded-2xl bg-sky-400 px-5 py-3 text-2xl font-extrabold text-black hover:bg-sky-300"
        >
          <Volume2 className="h-7 w-7" aria-hidden="true" />
          <span>{t.repeatSlower}</span>
        </button>
      </div>
    </div>
  );
}
