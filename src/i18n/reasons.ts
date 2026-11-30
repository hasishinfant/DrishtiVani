import type { SupportedLanguage, VerificationReasonCode, VerificationResult } from '../../shared/types.ts';

interface ReasonText {
  label: string;
  /** What the elder should do next. */
  hint: string;
}

type RedReason = Exclude<
  VerificationReasonCode,
  | 'VERIFIED_MATCH'
  | 'BRAND_DIFFERENCE'
  | 'FORMULATION_OR_PACKAGING_DIFFERENCE'
  | 'NON_CRITICAL_UNCLEAR'
  | 'PRESCRIPTION_TIMING_EXTRACTED'
  | 'LAB_REPORT_EXPLAINED'
  | 'WRONG_TIME_SLOT'
>;

/** Red verdicts say exactly WHY and WHAT TO DO, instead of a generic "Unable to verify". */
const RED_REASONS: Record<SupportedLanguage, Record<RedReason, ReasonText>> = {
  'en-IN': {
    NO_MATCHING_SAVED_RECORD: { label: 'Not in Your Saved Medicines', hint: 'This medicine is not in your saved list. Ask your family to add it before you take it.' },
    MISSING_OR_UNCLEAR_EXPIRY: { label: 'Expiry Date Not Visible', hint: 'Please turn the strip over and show the side where EXP is printed.' },
    CRITICAL_FIELDS_UNREADABLE: { label: "Can't Read the Label Clearly", hint: 'Hold the strip closer, in good light, and keep it still.' },
    OCR_GEMINI_DISAGREEMENT: { label: "Readings Don't Match", hint: 'Please show the strip again, closer and still.' },
    STRENGTH_MISMATCH: { label: 'Wrong Strength', hint: 'Do not take it. Show it to your pharmacist.' },
    INGREDIENT_MISMATCH: { label: 'Different Medicine', hint: 'Do not take it. Show it to your pharmacist.' },
    EXPIRED: { label: 'Expired Medicine', hint: 'Do not take it. Replace it after asking your pharmacist.' },
    UNKNOWN_DOCUMENT: { label: 'Not a Medicine Label', hint: 'Please show the medicine strip clearly to the camera.' },
  },
  'kn-IN': {
    NO_MATCHING_SAVED_RECORD: { label: 'ಉಳಿಸಿದ ಮಾತ್ರೆಗಳಲ್ಲಿ ಇಲ್ಲ', hint: 'ಈ ಮಾತ್ರೆ ನಿಮ್ಮ ಉಳಿಸಿದ ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲ. ತೆಗೆದುಕೊಳ್ಳುವ ಮೊದಲು ಮನೆಯವರಿಗೆ ಸೇರಿಸಲು ಹೇಳಿ.' },
    MISSING_OR_UNCLEAR_EXPIRY: { label: 'ಮುಕ್ತಾಯ ದಿನಾಂಕ ಕಾಣುತ್ತಿಲ್ಲ', hint: 'ದಯವಿಟ್ಟು ಸ್ಟ್ರಿಪ್ ತಿರುಗಿಸಿ, EXP ಬರೆದಿರುವ ಭಾಗವನ್ನು ತೋರಿಸಿ.' },
    CRITICAL_FIELDS_UNREADABLE: { label: 'ಲೇಬಲ್ ಸ್ಪಷ್ಟವಾಗಿ ಓದಲು ಆಗುತ್ತಿಲ್ಲ', hint: 'ಸ್ಟ್ರಿಪ್ ಅನ್ನು ಹತ್ತಿರ, ಒಳ್ಳೆಯ ಬೆಳಕಿನಲ್ಲಿ, ಅಲುಗಾಡದಂತೆ ಹಿಡಿಯಿರಿ.' },
    OCR_GEMINI_DISAGREEMENT: { label: 'ಓದಿದ ವಿವರಗಳು ಹೊಂದುತ್ತಿಲ್ಲ', hint: 'ದಯವಿಟ್ಟು ಸ್ಟ್ರಿಪ್ ಅನ್ನು ಮತ್ತೆ ಹತ್ತಿರದಿಂದ ತೋರಿಸಿ.' },
    STRENGTH_MISMATCH: { label: 'ತಪ್ಪು ಪ್ರಮಾಣ', hint: 'ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ. ಔಷಧಿಕಾರರಿಗೆ ತೋರಿಸಿ.' },
    INGREDIENT_MISMATCH: { label: 'ಬೇರೆ ಮಾತ್ರೆ', hint: 'ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ. ಔಷಧಿಕಾರರಿಗೆ ತೋರಿಸಿ.' },
    EXPIRED: { label: 'ಅವಧಿ ಮುಗಿದ ಮಾತ್ರೆ', hint: 'ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ. ಔಷಧಿಕಾರರನ್ನು ಕೇಳಿ ಬದಲಾಯಿಸಿ.' },
    UNKNOWN_DOCUMENT: { label: 'ಮಾತ್ರೆಯ ಲೇಬಲ್ ಅಲ್ಲ', hint: 'ದಯವಿಟ್ಟು ಮಾತ್ರೆಯ ಸ್ಟ್ರಿಪ್ ಅನ್ನು ಕ್ಯಾಮೆರಾಗೆ ಸ್ಪಷ್ಟವಾಗಿ ತೋರಿಸಿ.' },
  },
  'ta-IN': {
    NO_MATCHING_SAVED_RECORD: { label: 'சேமித்த மருந்துகளில் இல்லை', hint: 'இந்த மருந்து உங்கள் சேமித்த பட்டியலில் இல்லை. எடுப்பதற்கு முன் குடும்பத்தினரிடம் சேர்க்கச் சொல்லுங்கள்.' },
    MISSING_OR_UNCLEAR_EXPIRY: { label: 'காலாவதி தேதி தெரியவில்லை', hint: 'தயவுசெய்து அட்டையைத் திருப்பி, EXP அச்சிடப்பட்ட பக்கத்தைக் காட்டுங்கள்.' },
    CRITICAL_FIELDS_UNREADABLE: { label: 'லேபிளைத் தெளிவாகப் படிக்க முடியவில்லை', hint: 'அட்டையை அருகில், நல்ல வெளிச்சத்தில், அசையாமல் பிடியுங்கள்.' },
    OCR_GEMINI_DISAGREEMENT: { label: 'படித்த விவரங்கள் பொருந்தவில்லை', hint: 'தயவுசெய்து அட்டையை மீண்டும் அருகில் காட்டுங்கள்.' },
    STRENGTH_MISMATCH: { label: 'தவறான அளவு', hint: 'எடுக்காதீர்கள். மருந்தாளரிடம் காட்டுங்கள்.' },
    INGREDIENT_MISMATCH: { label: 'வேறு மருந்து', hint: 'எடுக்காதீர்கள். மருந்தாளரிடம் காட்டுங்கள்.' },
    EXPIRED: { label: 'காலாவதியான மருந்து', hint: 'எடுக்காதீர்கள். மருந்தாளரிடம் கேட்டு மாற்றுங்கள்.' },
    UNKNOWN_DOCUMENT: { label: 'மருந்து லேபிள் அல்ல', hint: 'தயவுசெய்து மருந்து அட்டையை கேமராவில் தெளிவாகக் காட்டுங்கள்.' },
  },
  'hi-IN': {
    NO_MATCHING_SAVED_RECORD: { label: 'आपकी सहेजी दवाओं में नहीं', hint: 'यह दवा आपकी सहेजी सूची में नहीं है। लेने से पहले परिवार से इसे जोड़ने को कहें।' },
    MISSING_OR_UNCLEAR_EXPIRY: { label: 'एक्सपायरी तारीख नहीं दिख रही', hint: 'कृपया पत्ता पलटकर वह हिस्सा दिखाएँ जहाँ EXP लिखा है।' },
    CRITICAL_FIELDS_UNREADABLE: { label: 'लेबल साफ़ नहीं पढ़ा जा रहा', hint: 'पत्ते को पास, अच्छी रोशनी में, स्थिर पकड़ें।' },
    OCR_GEMINI_DISAGREEMENT: { label: 'पढ़ी गई जानकारी मेल नहीं खा रही', hint: 'कृपया पत्ता फिर से पास से दिखाएँ।' },
    STRENGTH_MISMATCH: { label: 'गलत स्ट्रेंथ', hint: 'इसे न लें। फार्मासिस्ट को दिखाएँ।' },
    INGREDIENT_MISMATCH: { label: 'अलग दवा', hint: 'इसे न लें। फार्मासिस्ट को दिखाएँ।' },
    EXPIRED: { label: 'एक्सपायर्ड दवा', hint: 'इसे न लें। फार्मासिस्ट से पूछकर बदलें।' },
    UNKNOWN_DOCUMENT: { label: 'यह दवा का लेबल नहीं है', hint: 'कृपया दवा का पत्ता कैमरे को साफ़ दिखाएँ।' },
  },
};

export function redReasonText(
  verification: VerificationResult,
  language: SupportedLanguage,
): ReasonText | null {
  if (verification.verdict !== 'red') return null;
  return RED_REASONS[language][verification.reasonCode as RedReason] ?? null;
}
