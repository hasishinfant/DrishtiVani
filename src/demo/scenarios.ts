import type {
  ExtractionResult,
  SavedPrescription,
  SupportedLanguage,
  TimeSlot,
} from '../../shared/types.ts';

export interface DemoScenario {
  id:
    | 'verified-match'
    | 'wrong-time-red'
    | 'brand-swap-amber'
    | 'wrong-strength-red'
    | 'cut-strip-red'
    | 'prescription-reminder';
  title: string;
  subtitle: string;
  expectedVerdict: 'green' | 'amber' | 'red';
  syntheticQuestion: Record<SupportedLanguage, string>;
  syntheticSavedPrescriptions: SavedPrescription[];
  extractionByLanguage: (language: SupportedLanguage) => ExtractionResult;
  syntheticSvgDataUrl: string;
  /** Time the synthetic question asks about (drives the right-medicine-right-time check). */
  requestedSlot?: TimeSlot;
  /** Marks the feature no list-checker offers. */
  isUnique?: boolean;
}

function makeStripSvg(
  brand: string,
  ingredient: string,
  strength: string,
  expiry: string,
  accentColor: string,
  cutEdge = false,
): string {
  const cutOverlay = cutEdge
    ? `<path d="M295 0 L320 40 L290 95 L325 145 L292 200 L420 200 L420 0 Z" fill="#0F172A" opacity="0.96"/>
       <text x="315" y="105" fill="#F87171" font-family="sans-serif" font-size="14" font-weight="bold">CUT STRIP</text>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="200" viewBox="0 0 420 200">
    <rect width="420" height="200" rx="16" fill="#E2E8F0" stroke="${accentColor}" stroke-width="4"/>
    <rect x="16" y="16" width="270" height="168" rx="10" fill="#FFFFFF"/>
    <text x="28" y="48" fill="#0F172A" font-family="sans-serif" font-size="22" font-weight="bold">${brand}</text>
    <text x="28" y="78" fill="#334155" font-family="sans-serif" font-size="15">${ingredient}</text>
    <text x="28" y="104" fill="#0F172A" font-family="sans-serif" font-size="18" font-weight="bold">${strength}</text>
    <text x="28" y="148" fill="#475569" font-family="monospace" font-size="15">${expiry}</text>
    <circle cx="348" cy="56" r="22" fill="#CBD5E1" stroke="#94A3B8" stroke-width="2"/>
    <circle cx="348" cy="136" r="22" fill="#CBD5E1" stroke="#94A3B8" stroke-width="2"/>
    ${cutOverlay}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function makePrescriptionSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="200" viewBox="0 0 420 200">
    <rect width="420" height="200" rx="16" fill="#FEFCE8" stroke="#10B981" stroke-width="4"/>
    <text x="24" y="38" fill="#0F172A" font-family="sans-serif" font-size="16" font-weight="bold">Rx — SYNTHETIC SAMPLE PRESCRIPTION</text>
    <line x1="24" y1="50" x2="396" y2="50" stroke="#CBD5E1" stroke-width="2"/>
    <text x="24" y="84" fill="#0F172A" font-family="sans-serif" font-size="22" font-weight="bold">Tab. Telma 40 (Telmisartan 40 mg)</text>
    <text x="24" y="122" fill="#1E293B" font-family="sans-serif" font-size="18">Timing: Once daily after dinner</text>
    <text x="24" y="162" fill="#475569" font-family="sans-serif" font-size="14">Confirmed for synthetic demo testing only</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const BASELINE_GLYCOMET: SavedPrescription = {
  id: 901,
  brandName: 'Glycomet-SR 500',
  medicineName: 'Metformin Hydrochloride 500 mg',
  activeIngredients: ['Metformin Hydrochloride'],
  strengthValue: '500',
  strengthUnit: 'mg',
  dosageForm: 'Tablet',
  formulation: 'Sustained Release',
  writtenTiming: '1 tablet after dinner',
  scheduleSlot: 'night',
  confirmedByCaregiver: true,
  confirmedAt: '2026-11-01T10:00:00.000Z',
};

const BASELINE_AMLOPRESS: SavedPrescription = {
  id: 903,
  brandName: 'Amlopress 5',
  medicineName: 'Amlodipine 5 mg',
  activeIngredients: ['Amlodipine'],
  strengthValue: '5',
  strengthUnit: 'mg',
  dosageForm: 'Tablet',
  formulation: 'Standard',
  writtenTiming: '1 tablet after breakfast',
  scheduleSlot: 'morning',
  confirmedByCaregiver: true,
  confirmedAt: '2026-11-01T10:02:00.000Z',
};

const BASELINE_TELMA: SavedPrescription = {
  id: 902,
  brandName: 'Telma 40',
  medicineName: 'Telmisartan 40 mg',
  activeIngredients: ['Telmisartan'],
  strengthValue: '40',
  strengthUnit: 'mg',
  dosageForm: 'Tablet',
  formulation: 'Standard',
  writtenTiming: 'Once daily after dinner',
  scheduleSlot: 'night',
  confirmedByCaregiver: true,
  confirmedAt: '2026-11-01T10:05:00.000Z',
};

const EXPLANATION = {
  verified: {
    'en-IN':
      'This strip is Glycomet-SR 500, Metformin 500 mg Sustained Release, valid until August 2027. It matches your saved evening diabetes record.',
    'kn-IN':
      'ಇದು ಗ್ಲೈಕೊಮೆಟ್ ಎಸ್ಆರ್ 500 ಮಾತ್ರೆ, ಮೆಟ್‌ಫಾರ್ಮಿನ್ 500 ಮಿಗ್ರಾಂ. ಆಗಸ್ಟ್ 2027 ರವರೆಗೆ ಮಾನ್ಯವಾಗಿದೆ ಮತ್ತು ನಿಮ್ಮ ಉಳಿಸಿದ ದಾಖಲೆಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ.',
    'ta-IN':
      'இது கிளைகோமெட் எஸ்ஆರ್ 500, மெட்ஃபார்மின் 500 மிகி மாத்திரை. ஆகஸ்ட் 2027 வரை செல்லுபடியாகும். உங்கள் சேமித்த பதிவோடு பொருந்துகிறது.',
    'hi-IN':
      'यह ग्लाइकोमेट-एसआर 500, मेटफॉर्मिन 500 मिलीग्राम की गोली है, जो अगस्त 2027 तक मान्य है। यह आपके सेव रिकॉर्ड से मेल खाती है।',
  },
  amber: {
    'en-IN':
      'This strip is Obimet SR 500 with Metformin 500 mg, valid until November 2027. The brand name differs from your saved Glycomet-SR 500, so please confirm with a registered pharmacist.',
    'kn-IN':
      'ಇದು ಓಬಿಮೆಟ್ ಎಸ್ಆರ್ 500 ಮಾತ್ರೆ, ಮೆಟ್‌ಫಾರ್ಮಿನ್ 500 ಮಿಗ್ರಾಂ. ಬ್ರಾಂಡ್ ಹೆಸರು ಬೇರೆ ಇರುವುದರಿಂದ ತೆಗೆದುಕೊಳ್ಳುವ ಮೊದಲು ಔಷಧಿಕಾರರಿಂದ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.',
    'ta-IN':
      'இது ஓபிமெட் எஸ்ஆர் 500 மாத்திரை, மெட்ஃபார்மின் 500 மிகி. பிராண்ட் பெயர் வேறுபடுவதால் மருந்தாளரிடம் உறுதிப்படுத்தவும்.',
    'hi-IN':
      'यह ओबिमेट एसआर 500 है जिसमें मेटफॉर्मिन 500 मिलीग्राम है। ब्रांड नाम अलग है, इसलिए लेने से पहले पंजीकृत फार्मासिस्ट से पुष्टि करें।',
  },
  wrongTime: {
    'en-IN': 'This strip is Amlopress 5, Amlodipine 5 mg, valid until March 2028.',
    'kn-IN': 'ಇದು ಅಮ್ಲೋಪ್ರೆಸ್ 5, ಅಮ್ಲೋಡಿಪಿನ್ 5 ಮಿಗ್ರಾಂ ಮಾತ್ರೆ.',
    'ta-IN': 'இது அம்லோபிரஸ் 5, அம்லோடிபைன் 5 மிகி மாத்திரை.',
    'hi-IN': 'यह एम्लोप्रेस 5, एम्लोडिपिन 5 मिलीग्राम की गोली है।',
  },
  wrongStrength: {
    'en-IN':
      'Stop. This strip is Glycomet-SR 1000, Metformin 1000 mg. Your doctor prescribed 500 mg. This is double the strength. Do not take it—show it to your pharmacist.',
    'kn-IN':
      'ನಿಲ್ಲಿ. ಇದು ಗ್ಲೈಕೊಮೆಟ್ ಎಸ್ಆರ್ 1000, ಮೆಟ್‌ಫಾರ್ಮಿನ್ 1000 ಮಿಗ್ರಾಂ. ನಿಮ್ಮ ವೈದ್ಯರು 500 ಮಿಗ್ರಾಂ ಬರೆದಿದ್ದಾರೆ. ಇದನ್ನು ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ, ಔಷಧಿಕಾರರಿಗೆ ತೋರಿಸಿ.',
    'ta-IN':
      'நிறுத்துங்கள். இது கிளைகோமெட் எஸ்ஆர் 1000, மெட்ஃபார்மின் 1000 மிகி. உங்கள் மருத்துவர் 500 மிகி எழுதியுள்ளார். இதை எடுக்காதீர்கள், மருந்தாளரிடம் காட்டுங்கள்.',
    'hi-IN':
      'रुकिए। यह ग्लाइकोमेट-एसआर 1000, मेटफॉर्मिन 1000 मिलीग्राम है। आपके डॉक्टर ने 500 मिलीग्राम लिखा है। इसे न लें—अपने फार्मासिस्ट को दिखाएँ।',
  },
  cutStrip: {
    'en-IN':
      'The expiry date is missing because the strip is cut. I cannot verify if this strip is still safe—please check a full strip with a registered pharmacist.',
    'kn-IN':
      'ಕತ್ತರಿಸಿದ ಸ್ಟ್ರಿಪ್ ಆಗಿರುವುದರಿಂದ ಮುಕ್ತಾಯ ದಿನಾಂಕ ಕಾಣಿಸುತ್ತಿಲ್ಲ. ಇದನ್ನು ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ, ದಯವಿಟ್ಟು ಔಷಧಿಕಾರರನ್ನು ಕೇಳಿ.',
    'ta-IN':
      'வெட்டப்பட்ட அட்டை என்பதால் காலாவதி தேதி தெரியவில்லை. இதை சரிபார்க்க முடியவில்லை, மருந்தாளரிடம் கேளுங்கள்.',
    'hi-IN':
      'कटा हुआ पत्ता होने के कारण एक्सपायरी तारीख दिखाई नहीं दे रही है। इसे सत्यापित नहीं किया जा सकता—कृपया फार्मासिस्ट से जाँच कराएँ।',
  },
  rxReminder: {
    'en-IN':
      'Your prescription lists Telma 40 (Telmisartan 40 mg) with timing: Once daily after dinner.',
    'kn-IN':
      'ನಿಮ್ಮ ಚೀಟಿಯಲ್ಲಿ ಟೆಲ್ಮಾ 40 (ಟೆಲ್ಮಿಸಾರ್ಟನ್ 40 ಮಿಗ್ರಾಂ) ಊಟದ ನಂತರ ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ ಎಂದು ಬರೆದಿದೆ.',
    'ta-IN':
      'உங்கள் மருந்துச்சீட்டில் டெல்மா 40 இரவு உணவுக்குப் பிறகு தினமும் ஒரு முறை என எழுதப்பட்டுள்ளது.',
    'hi-IN':
      'आपके पर्चे में टेल्मा 40 रात के खाने के बाद दिन में एक बार लिखा है।',
  },
};

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'verified-match',
    title: '1. Verified Match (Green)',
    subtitle: 'Glycomet-SR 500 • Matches saved Metformin 500 mg SR • Exp 08/2027',
    expectedVerdict: 'green',
    syntheticQuestion: {
      'en-IN': 'Is this my evening diabetes tablet?',
      'kn-IN': 'ಇದು ನನ್ನ ರಾತ್ರಿ ಶುಗರ್ ಮಾತ್ರೆಯೇ?',
      'ta-IN': 'இது என் இரவு சர்க்கரை மாத்திரையா?',
      'hi-IN': 'क्या यह मेरी रात की शुगर की दवाई है?',
    },
    syntheticSavedPrescriptions: [BASELINE_GLYCOMET],
    syntheticSvgDataUrl: makeStripSvg(
      'Glycomet-SR 500',
      'Metformin Hydrochloride IP',
      '500 mg • Sustained Release',
      'EXP 08/2027',
      '#10B981',
    ),
    extractionByLanguage: (lang) => ({
      document_type: 'medicine_strip',
      medicine_name: 'Metformin Hydrochloride 500 mg',
      brand_name: 'Glycomet-SR 500',
      active_ingredients: ['Metformin Hydrochloride'],
      strength_value: '500',
      strength_unit: 'mg',
      dosage_form: 'Tablet',
      formulation: 'Sustained Release',
      expiry_month_year: '08/2027',
      prescription_instructions: '1 tablet after dinner',
      written_timing: 'after dinner',
      lab_values: [],
      field_readability: {
        brand_name: 'clear',
        medicine_name: 'clear',
        active_ingredients: 'clear',
        strength_value: 'clear',
        strength_unit: 'clear',
        dosage_form: 'clear',
        formulation: 'clear',
        expiry_month_year: 'clear',
      },
      missing_fields: [],
      plain_explanation_native_script: EXPLANATION.verified[lang],
    }),
  },
  {
    id: 'wrong-time-red',
    title: '2. On Your Prescription — But Wrong Time → Red',
    subtitle: 'Morning BP tablet (Amlopress 5) shown for the night dose • Every list-checker would say OK',
    expectedVerdict: 'red',
    requestedSlot: 'night',
    isUnique: true,
    syntheticQuestion: {
      'en-IN': 'Is this my night tablet?',
      'kn-IN': 'ಇದು ನನ್ನ ರಾತ್ರಿ ಮಾತ್ರೆಯೇ?',
      'ta-IN': 'இது என் இரவு மாத்திரையா?',
      'hi-IN': 'क्या यह मेरी रात की दवा है?',
    },
    syntheticSavedPrescriptions: [BASELINE_GLYCOMET, BASELINE_AMLOPRESS],
    syntheticSvgDataUrl: makeStripSvg(
      'Amlopress 5',
      'Amlodipine Besylate IP',
      '5 mg • Tablet',
      'EXP 03/2028',
      '#EF4444',
    ),
    extractionByLanguage: (lang) => ({
      document_type: 'medicine_strip',
      medicine_name: 'Amlodipine 5 mg',
      brand_name: 'Amlopress 5',
      active_ingredients: ['Amlodipine'],
      strength_value: '5',
      strength_unit: 'mg',
      dosage_form: 'Tablet',
      formulation: 'Standard',
      expiry_month_year: '03/2028',
      prescription_instructions: null,
      written_timing: null,
      lab_values: [],
      field_readability: {
        brand_name: 'clear',
        medicine_name: 'clear',
        active_ingredients: 'clear',
        strength_value: 'clear',
        strength_unit: 'clear',
        dosage_form: 'clear',
        formulation: 'clear',
        expiry_month_year: 'clear',
      },
      missing_fields: [],
      plain_explanation_native_script: EXPLANATION.wrongTime[lang],
    }),
  },
  {
    id: 'brand-swap-amber',
    title: '3. Different Brand Name → Amber',
    subtitle: 'Obimet SR 500 vs saved Glycomet-SR 500 • Confirm with pharmacist',
    expectedVerdict: 'amber',
    syntheticQuestion: {
      'en-IN': 'Chemist gave this strip, can I take it?',
      'kn-IN': 'ಮೆಡಿಕಲ್ ಶಾಪ್‌ನವರು ಈ ಮಾತ್ರೆ ಕೊಟ್ಟಿದ್ದಾರೆ, ತೆಗೆದುಕೊಳ್ಳಬಹುದೇ?',
      'ta-IN': 'மருந்து கடையில் இதை கொடுத்தார்கள், சாப்பிடலாமா?',
      'hi-IN': 'केमिस्ट ने यह पत्ता दिया है, क्या इसे ले सकते हैं?',
    },
    syntheticSavedPrescriptions: [BASELINE_GLYCOMET],
    syntheticSvgDataUrl: makeStripSvg(
      'Obimet SR 500',
      'Metformin Hydrochloride IP',
      '500 mg • Sustained Release',
      'EXP 11/2027',
      '#F59E0B',
    ),
    extractionByLanguage: (lang) => ({
      document_type: 'medicine_strip',
      medicine_name: 'Metformin Hydrochloride 500 mg',
      brand_name: 'Obimet SR 500',
      active_ingredients: ['Metformin Hydrochloride'],
      strength_value: '500',
      strength_unit: 'mg',
      dosage_form: 'Tablet',
      formulation: 'Sustained Release',
      expiry_month_year: '11/2027',
      prescription_instructions: null,
      written_timing: null,
      lab_values: [],
      field_readability: {
        brand_name: 'clear',
        medicine_name: 'clear',
        active_ingredients: 'clear',
        strength_value: 'clear',
        strength_unit: 'clear',
        dosage_form: 'clear',
        formulation: 'clear',
        expiry_month_year: 'clear',
      },
      missing_fields: [],
      plain_explanation_native_script: EXPLANATION.amber[lang],
    }),
  },
  {
    id: 'wrong-strength-red',
    title: '4. Wrong Strength → Red',
    subtitle: 'Glycomet-SR 1000 vs prescribed 500 mg • Double strength caught',
    expectedVerdict: 'red',
    syntheticQuestion: {
      'en-IN': 'Is this my evening diabetes tablet?',
      'kn-IN': 'ಇದು ನನ್ನ ರಾತ್ರಿ ಶುಗರ್ ಮಾತ್ರೆಯೇ?',
      'ta-IN': 'இது என் இரவு சர்க்கரை மாத்திரையா?',
      'hi-IN': 'क्या यह मेरी रात की शुगर की दवाई है?',
    },
    syntheticSavedPrescriptions: [BASELINE_GLYCOMET],
    syntheticSvgDataUrl: makeStripSvg(
      'Glycomet-SR 1000',
      'Metformin Hydrochloride IP',
      '1000 mg • Sustained Release',
      'EXP 09/2027',
      '#EF4444',
    ),
    extractionByLanguage: (lang) => ({
      document_type: 'medicine_strip',
      medicine_name: 'Metformin Hydrochloride 1000 mg',
      brand_name: 'Glycomet-SR 1000',
      active_ingredients: ['Metformin Hydrochloride'],
      strength_value: '1000',
      strength_unit: 'mg',
      dosage_form: 'Tablet',
      formulation: 'Sustained Release',
      expiry_month_year: '09/2027',
      prescription_instructions: null,
      written_timing: null,
      lab_values: [],
      field_readability: {
        brand_name: 'clear',
        medicine_name: 'clear',
        active_ingredients: 'clear',
        strength_value: 'clear',
        strength_unit: 'clear',
        dosage_form: 'clear',
        formulation: 'clear',
        expiry_month_year: 'clear',
      },
      missing_fields: [],
      plain_explanation_native_script: EXPLANATION.wrongStrength[lang],
    }),
  },
  {
    id: 'cut-strip-red',
    title: '5. Cut Strip Missing Expiry → Red',
    subtitle: 'Expiry cut off • Reported as Unable to Verify (not confirmed expired)',
    expectedVerdict: 'red',
    syntheticQuestion: {
      'en-IN': 'Is this cut tablet strip still valid?',
      'kn-IN': 'ಈ ಕತ್ತರಿಸಿದ ಮಾತ್ರೆ ಚೆನ್ನಾಗಿದೆಯೇ?',
      'ta-IN': 'இந்த வெட்டப்பட்ட மாத்திரை நல்லதா?',
      'hi-IN': 'क्या यह कटा हुआ पत्ता ठीक है?',
    },
    syntheticSavedPrescriptions: [BASELINE_GLYCOMET],
    syntheticSvgDataUrl: makeStripSvg(
      'Glycomet-SR 500',
      'Metformin Hydrochloride IP',
      '500 mg • Sustained Release',
      'EXP: [CUT OFF]',
      '#EF4444',
      true,
    ),
    extractionByLanguage: (lang) => ({
      document_type: 'medicine_strip',
      medicine_name: 'Metformin Hydrochloride 500 mg',
      brand_name: 'Glycomet-SR 500',
      active_ingredients: ['Metformin Hydrochloride'],
      strength_value: '500',
      strength_unit: 'mg',
      dosage_form: 'Tablet',
      formulation: 'Sustained Release',
      expiry_month_year: null,
      prescription_instructions: null,
      written_timing: null,
      lab_values: [],
      field_readability: {
        brand_name: 'clear',
        medicine_name: 'clear',
        active_ingredients: 'clear',
        strength_value: 'clear',
        strength_unit: 'clear',
        expiry_month_year: 'missing',
      },
      missing_fields: ['expiry_month_year'],
      plain_explanation_native_script: EXPLANATION.cutStrip[lang],
    }),
  },
  {
    id: 'prescription-reminder',
    title: '6. Prescription-to-Confirmed-Reminder',
    subtitle: 'Telma 40 • Extracts "after dinner" & asks confirmation for 8:00 PM',
    expectedVerdict: 'green',
    syntheticQuestion: {
      'en-IN': 'When do I take this prescription medicine?',
      'kn-IN': 'ಈ ಚೀಟಿಯ ಮಾತ್ರೆಯನ್ನು ಯಾವಾಗ ತೆಗೆದುಕೊಳ್ಳಬೇಕು?',
      'ta-IN': 'இந்த மருந்துச்சீட்டு மாத்திரையை எப்போது சாப்பிட வேண்டும்?',
      'hi-IN': 'पर्चे वाली यह दवाई कब लेनी है?',
    },
    syntheticSavedPrescriptions: [BASELINE_TELMA],
    syntheticSvgDataUrl: makePrescriptionSvg(),
    extractionByLanguage: (lang) => ({
      document_type: 'prescription',
      medicine_name: 'Telmisartan 40 mg',
      brand_name: 'Telma 40',
      active_ingredients: ['Telmisartan'],
      strength_value: '40',
      strength_unit: 'mg',
      dosage_form: 'Tablet',
      formulation: 'Standard',
      expiry_month_year: null,
      prescription_instructions: 'Take 1 tablet once daily after dinner',
      written_timing: 'Once daily after dinner',
      lab_values: [],
      field_readability: {
        brand_name: 'clear',
        medicine_name: 'clear',
        active_ingredients: 'clear',
        strength_value: 'clear',
        strength_unit: 'clear',
        written_timing: 'clear',
      },
      missing_fields: [],
      plain_explanation_native_script: EXPLANATION.rxReminder[lang],
    }),
  },
];
