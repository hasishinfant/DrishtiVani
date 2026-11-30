import type {
  ExtractionResult,
  FamilyContact,
  SupportedLanguage,
  VerificationResult,
} from '../../shared/types.ts';

interface AlertStrings {
  title: string;
  stop: string;
  check: string;
  callToAction: string;
  medicine: string;
}

const ALERT_STRINGS: Record<SupportedLanguage, AlertStrings> = {
  'en-IN': {
    title: 'DrishtiVani family alert',
    stop: 'DrishtiVani told them NOT to take this medicine now.',
    check: 'DrishtiVani asked them to confirm this medicine with a pharmacist before taking it.',
    callToAction: 'Please call them to help.',
    medicine: 'Medicine',
  },
  'kn-IN': {
    title: 'ದೃಷ್ಟಿವಾಣಿ ಕುಟುಂಬ ಎಚ್ಚರಿಕೆ',
    stop: 'ಈ ಮಾತ್ರೆಯನ್ನು ಈಗ ತೆಗೆದುಕೊಳ್ಳಬಾರದು ಎಂದು ದೃಷ್ಟಿವಾಣಿ ಹೇಳಿದೆ.',
    check: 'ತೆಗೆದುಕೊಳ್ಳುವ ಮೊದಲು ಔಷಧಿಕಾರರಿಂದ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಲು ದೃಷ್ಟಿವಾಣಿ ಹೇಳಿದೆ.',
    callToAction: 'ದಯವಿಟ್ಟು ಅವರಿಗೆ ಕರೆ ಮಾಡಿ ಸಹಾಯ ಮಾಡಿ.',
    medicine: 'ಮಾತ್ರೆ',
  },
  'ta-IN': {
    title: 'திருஷ்டிவாணி குடும்ப எச்சரிக்கை',
    stop: 'இந்த மாத்திரையை இப்போது எடுக்க வேண்டாம் என்று திருஷ்டிவாணி சொன்னது.',
    check: 'எடுப்பதற்கு முன் மருந்தாளரிடம் உறுதிப்படுத்தும்படி திருஷ்டிவாணி சொன்னது.',
    callToAction: 'தயவுசெய்து அவர்களை அழைத்து உதவுங்கள்.',
    medicine: 'மாத்திரை',
  },
  'hi-IN': {
    title: 'दृष्टिवाणी परिवार अलर्ट',
    stop: 'दृष्टिवाणी ने यह दवा अभी न लेने के लिए कहा है।',
    check: 'दृष्टिवाणी ने लेने से पहले फार्मासिस्ट से पुष्टि करने के लिए कहा है।',
    callToAction: 'कृपया उन्हें फ़ोन करके मदद करें।',
    medicine: 'दवा',
  },
};

/** Family Alert is offered for "stop" (red) and "check first" (amber) verdicts only. */
export function shouldOfferFamilyAlert(verification: VerificationResult): boolean {
  return verification.verdict === 'red' || verification.verdict === 'amber';
}

/** WhatsApp message in the family member's own language, with the exact English detail for clarity. */
export function buildFamilyAlertMessage(
  verification: VerificationResult,
  extraction: ExtractionResult,
  familyLanguage: SupportedLanguage,
): string {
  const s = ALERT_STRINGS[familyLanguage];
  const medicine =
    [extraction.brand_name, extraction.strength_value && extraction.strength_unit
      ? `${extraction.strength_value} ${extraction.strength_unit}`
      : null]
      .filter(Boolean)
      .join(' · ') || extraction.medicine_name || '—';
  const reason = verification.verdict === 'red' ? s.stop : s.check;
  return [
    `⚠️ ${s.title}`,
    `${s.medicine}: ${medicine}`,
    reason,
    `${verification.headline}. ${verification.guidance}`,
    s.callToAction,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Digits only, defaulting to India (+91) for 10-digit mobile numbers. */
export function normalizeWhatsAppNumber(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function buildWhatsAppLink(contact: FamilyContact, message: string): string | null {
  const number = normalizeWhatsAppNumber(contact.phone);
  if (!number) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
