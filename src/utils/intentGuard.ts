import type { SavedPrescription, SupportedLanguage } from '../../shared/types.ts';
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
