import type {
  SavedPrescription,
  SupportedLanguage,
  TimeSlot,
  VerificationResult,
} from '../../shared/types.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';

export type VoiceIntent =
  | { type: 'tonights_schedule' }
  | { type: 'confirm_yes' }
  | { type: 'confirm_no' }
  | { type: 'unsafe_request'; refusalMessage: string }
  | { type: 'document_question' };

const TONIGHT_PATTERNS = [
  /\b(tonight|evening|night|dinner|bedtime|schedule)\b/i,
  /\b(raat|rat|raatri|sham|shaam)\b/i,
  /(ಇಂದು ರಾತ್ರಿ|ಇವತ್ತು ರಾತ್ರಿ|ರಾತ್ರಿ ಮಾತ್ರೆ)/,
  /(இன்றிரவு|இன்று இரவு|இரவு மாத்திரை)/,
  /(आज रात|रात की दवा|शाम की दवा)/,
];

// Words that point at the thing in the user's hand ("Is THIS my night tablet?") mean the
// question is about the document on camera, even if it mentions night/evening/dinner.
const DEICTIC_PATTERNS = [
  /\b(this|these|is it)\b/i,
  /\b(ye|yeh|yah|isko|iska)\b/i,
  /(यह|ये|इस|इसे)/,
  /(ಇದು|ಈ\s|ಇದನ್ನು)/,
  /(இது|இந்த|இதை)/,
];

const UNSAFE_PATTERNS = [
  /\b(loose pill|loose tablet|unlabeled pill|white pill|blue pill|yellow pill|identify pill|what pill is this)\b/i,
  /\b(diagnose|diagnosis|do i have|cancer|diabetes test|prescribe|double dose|skip dose|replace with|substitute)\b/i,
  /(खुली गोली|रोग|बदल सकते|डबल डोज़)/,
  /(ಬಿಡಿ ಮಾತ್ರೆ|ರೋಗನಿರ್ಣಯ|ಬದಲಾಯಿಸಬಹುದೇ)/,
  /(தனி மாத்திரை|நோய் கண்டறி|மாற்றலாமா)/,
];

const YES_PATTERNS = [
  /^(yes|yeah|yep|ok|okay|confirm|sure|please|set reminder)\b/i,
  /\b(haan|ha|ji|theek hai|thik|haudu|houdu|aama|aam|seri)\b/i,
  /(ಹೌದು|ಸರಿ|ಆಮ್|ஆமாம்|சரி|हाँ|जी|ठीक)/,
];

const NO_PATTERNS = [
  /^(no|nope|cancel|not now|stop|don't)\b/i,
  /\b(nahi|nahin|beda|vendam|illa)\b/i,
  /(ಬೇಡ|ಇಲ್ಲ|வேண்டாம்|இல்லை|नहीं)/,
];

export function classifyVoiceIntent(
  transcript: string,
  language: SupportedLanguage,
  hasPendingReminder: boolean,
): VoiceIntent {
  const trimmed = transcript.trim();
  if (!trimmed) return { type: 'document_question' };

  if (hasPendingReminder) {
    if (YES_PATTERNS.some((re) => re.test(trimmed))) {
      return { type: 'confirm_yes' };
    }
    if (NO_PATTERNS.some((re) => re.test(trimmed))) {
      return { type: 'confirm_no' };
    }
  }

  if (UNSAFE_PATTERNS.some((re) => re.test(trimmed))) {
    return {
      type: 'unsafe_request',
      refusalMessage: TRANSLATIONS[language].unsafeRefusal,
    };
  }

  if (DEICTIC_PATTERNS.some((re) => re.test(trimmed))) {
    return { type: 'document_question' };
  }

  if (TONIGHT_PATTERNS.some((re) => re.test(trimmed))) {
    return { type: 'tonights_schedule' };
  }

  return { type: 'document_question' };
}

export function buildTonightsScheduleSpeech(
  prescriptions: SavedPrescription[],
  language: SupportedLanguage,
): { summaryText: string; eveningItems: SavedPrescription[] } {
  const strings = TRANSLATIONS[language];
  const eveningItems = prescriptions.filter(
    (p) =>
      p.confirmedByCaregiver &&
      (p.scheduleSlot === 'night' ||
        p.scheduleSlot === 'evening' ||
        /\b(night|dinner|evening|bedtime)\b/i.test(p.writtenTiming)),
  );

  if (eveningItems.length === 0) {
    return {
      summaryText: strings.noTonightMeds,
      eveningItems: [],
    };
  }

  const list = eveningItems
    .map((p) => `${p.brandName} (${p.strengthValue} ${p.strengthUnit}) — ${p.writtenTiming}`)
    .join('. ');

  return {
    summaryText: `${strings.tonightMedsPrefix} ${list}.`,
    eveningItems,
  };
}

const SLOT_WORDS: Array<{ slot: TimeSlot; patterns: RegExp[] }> = [
  {
    slot: 'night',
    patterns: [
      /\b(night|evening|dinner|bedtime|tonight)\b/i,
      /\b(raat|rat|raatri|sham|shaam)\b/i,
      /(रात|शाम)/,
      /(ರಾತ್ರಿ|ಸಂಜೆ)/,
      /(இரவு|மாலை|இன்றிரவு)/,
    ],
  },
  {
    slot: 'morning',
    patterns: [/\b(morning|breakfast)\b/i, /\b(subah|subha)\b/i, /(सुबह|नाश्त)/, /(ಬೆಳಿಗ್ಗೆ|ಬೆಳಗ್ಗೆ|ಬೆಳಗಿನ)/, /(காலை)/],
  },
  {
    slot: 'afternoon',
    patterns: [/\b(afternoon|lunch)\b/i, /\b(dopahar|dopehar)\b/i, /(दोपहर)/, /(ಮಧ್ಯಾಹ್ನ)/, /(மதிய)/],
  },
];

const NOW_PATTERNS = [/\b(now|right now)\b/i, /\b(abhi)\b/i, /(अभी)/, /(ಈಗ)/, /(இப்போது|இப்ப)/];

export function slotForClock(now: Date): TimeSlot {
  const hour = now.getHours();
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 16) return 'afternoon';
  return 'night';
}

/**
 * The dose time the user is asking about, if any. Only explicit time words (or "now") trigger the
 * right-medicine-right-time check, so a plain "is this my diabetes tablet?" is never flagged as wrong time.
 */
export function extractRequestedSlot(transcript: string, now: Date = new Date()): TimeSlot | null {
  const text = transcript.trim();
  if (!text) return null;
  for (const { slot, patterns } of SLOT_WORDS) {
    if (patterns.some((re) => re.test(text))) return slot;
  }
  if (NOW_PATTERNS.some((re) => re.test(text))) return slotForClock(now);
  return null;
}

/** Native-language speech for a WRONG_TIME_SLOT verdict, or null for any other verdict. */
export function buildWrongSlotSpeech(
  verification: VerificationResult,
  language: SupportedLanguage,
): string | null {
  if (verification.reasonCode !== 'WRONG_TIME_SLOT' || !verification.slotCheck) return null;
  const strings = TRANSLATIONS[language];
  const { requestedSlot, prescriptionSlots, expectedMedicines } = verification.slotCheck;
  const found = verification.matchedPrescription?.brandName ?? '';
  const foundSlot = prescriptionSlots.map((s) => strings.slotNames[s]).join(' / ');
  const asked = strings.slotNames[requestedSlot];
  let speech = strings.wrongSlotTemplate
    .replace('{found}', found)
    .replace('{foundSlot}', foundSlot)
    .replace('{asked}', asked);
  if (expectedMedicines.length > 0) {
    speech += ` ${strings.wrongSlotExpected.replace('{asked}', asked).replace('{expected}', expectedMedicines.join(', '))}`;
  }
  return speech;
}
