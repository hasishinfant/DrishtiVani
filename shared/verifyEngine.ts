import type {
  ExtractionResult,
  OcrResult,
  SavedPrescription,
  SuggestedReminder,
  TimeSlot,
  VerificationResult,
} from './types.ts';

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const SALT_SUFFIXES = new Set([
  'hydrochloride',
  'hcl',
  'sodium',
  'potassium',
  'calcium',
  'maleate',
  'tartrate',
  'besylate',
  'mesylate',
  'succinate',
  'fumarate',
  'ip',
  'bp',
  'usp',
]);

const FORMULATION_SYNONYMS: Record<string, string> = {
  sr: 'sustained release',
  'sustained release': 'sustained release',
  'sustained-release': 'sustained release',
  er: 'extended release',
  xr: 'extended release',
  'extended release': 'extended release',
  'extended-release': 'extended release',
  cr: 'controlled release',
  'controlled release': 'controlled release',
  ir: 'immediate release',
  'immediate release': 'immediate release',
  'immediate-release': 'immediate release',
  ec: 'enteric coated',
  'enteric coated': 'enteric coated',
  dt: 'dispersible tablet',
  md: 'mouth dissolving',
  od: 'once daily',
  plain: 'standard',
  standard: 'standard',
};

const DOSAGE_FORM_SYNONYMS: Record<string, string> = {
  tab: 'tablet',
  tabs: 'tablet',
  tablet: 'tablet',
  tablets: 'tablet',
  cap: 'capsule',
  caps: 'capsule',
  capsule: 'capsule',
  capsules: 'capsule',
  syr: 'syrup',
  syrup: 'syrup',
  inj: 'injection',
  injection: 'injection',
};

function cleanText(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

function normalizeToken(value: string | null | undefined): string {
  return cleanText(value).toLowerCase();
}

export function normalizeIngredient(raw: string): string {
  const words = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  while (words.length > 1 && SALT_SUFFIXES.has(words[words.length - 1])) {
    words.pop();
  }
  return words.join(' ');
}

function normalizeIngredientList(list: string[]): string[] {
  return list
    .flatMap((item) => item.split(/[+,/]/))
    .map((item) => normalizeIngredient(item))
    .filter(Boolean)
    .sort();
}

function normalizeBrandForComparison(
  brand: string | null | undefined,
  strengthValue?: string | null,
  strengthUnit?: string | null,
): string {
  let s = normalizeToken(brand).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (strengthValue && strengthUnit) {
    const num = strengthValue.trim().toLowerCase();
    const unit = strengthUnit.trim().toLowerCase();
    s = s
      .replace(new RegExp(`\\b${escapeRegex(num)}\\s*${escapeRegex(unit)}\\b`, 'g'), '')
      .replace(new RegExp(`\\b${escapeRegex(num)}\\b$`, 'g'), '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return s;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeFormulation(raw: string | null | undefined): string {
  const token = normalizeToken(raw).replace(/[^a-z0-9\s-]/g, '');
  if (!token) return '';
  return FORMULATION_SYNONYMS[token] ?? token;
}

function normalizeDosageForm(raw: string | null | undefined): string {
  const token = normalizeToken(raw).replace(/[^a-z0-9\s]/g, '');
  if (!token) return '';
  return DOSAGE_FORM_SYNONYMS[token] ?? token;
}

function normalizeStrengthValue(raw: string | null | undefined): number | null {
  const cleaned = cleanText(raw).replace(/,/g, '');
  if (!cleaned) return null;
  const match = cleaned.match(/^\d+(?:\.\d+)?/);
  if (!match) return null;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : null;
}

export function parseExpiryMonthYear(
  raw: string | null | undefined,
): { month: number; year: number; formatted: string } | null {
  const text = cleanText(raw);
  if (!text) return null;

  // Match MM/YYYY or MM-YYYY or MM/YY
  const numericMonthFirst = text.match(/\b(0?[1-9]|1[0-2])\s*[-/.]\s*(\d{2}|\d{4})\b/);
  if (numericMonthFirst) {
    const month = Number(numericMonthFirst[1]);
    let year = Number(numericMonthFirst[2]);
    if (year < 100) year += 2000;
    return { month, year, formatted: `${String(month).padStart(2, '0')}/${year}` };
  }

  // Match YYYY-MM or YYYY/MM
  const yearFirst = text.match(/\b(20\d{2})\s*[-/.]\s*(0?[1-9]|1[0-2])\b/);
  if (yearFirst) {
    const year = Number(yearFirst[1]);
    const month = Number(yearFirst[2]);
    return { month, year, formatted: `${String(month).padStart(2, '0')}/${year}` };
  }

  // Match MMM YYYY or MMM-YY (e.g. AUG 2027, Aug-27)
  const monthNameMatch = text.toLowerCase().match(/\b([a-z]{3,9})\s*[-/. ]?\s*(\d{2}|\d{4})\b/);
  if (monthNameMatch) {
    const month = MONTH_NAMES[monthNameMatch[1]];
    if (month) {
      let year = Number(monthNameMatch[2]);
      if (year < 100) year += 2000;
      return { month, year, formatted: `${String(month).padStart(2, '0')}/${year}` };
    }
  }

  return null;
}

export function isExpiryInPast(
  parsed: { month: number; year: number },
  referenceDate: Date = new Date(),
): boolean {
  const curYear = referenceDate.getFullYear();
  const curMonth = referenceDate.getMonth() + 1;
  return parsed.year < curYear || (parsed.year === curYear && parsed.month < curMonth);
}

/**
 * Deterministic timing-to-reminder parser. Never invents a schedule if timing is absent or ambiguous.
 */
export function parseWrittenTimingToSuggestedReminder(
  medicineName: string | null,
  writtenTiming: string | null,
): SuggestedReminder | null {
  const timing = cleanText(writtenTiming);
  const med = cleanText(medicineName);
  if (!timing || !med) return null;

  const lower = timing.toLowerCase();

  if (/\b(after dinner|post dinner|evening|night|bedtime|hs|rat ko|raat|raatri)\b/.test(lower)) {
    return {
      medicineName: med,
      writtenTiming: timing,
      suggestedTime24: '20:00',
      humanTimeLabel: '8:00 PM',
      scheduleSlot: 'night',
    };
  }
  if (/\b(before breakfast|empty stomach|early morning|subah khali pet)\b/.test(lower)) {
    return {
      medicineName: med,
      writtenTiming: timing,
      suggestedTime24: '07:30',
      humanTimeLabel: '7:30 AM',
      scheduleSlot: 'morning',
    };
  }
  if (/\b(after breakfast|morning|breakfast|subah)\b/.test(lower)) {
    return {
      medicineName: med,
      writtenTiming: timing,
      suggestedTime24: '08:30',
      humanTimeLabel: '8:30 AM',
      scheduleSlot: 'morning',
    };
  }
  if (/\b(after lunch|lunch|afternoon|dopahar)\b/.test(lower)) {
    return {
      medicineName: med,
      writtenTiming: timing,
      suggestedTime24: '13:30',
      humanTimeLabel: '1:30 PM',
      scheduleSlot: 'afternoon',
    };
  }

  return null;
}

/**
 * Which time slots a confirmed prescription belongs to, from its saved slot and written timing.
 * Understands "1-0-1" style notation, twice/thrice daily, and meal/time words. Returns null when
 * the timing is custom or unknown, in which case no time-slot check is made.
 */
export function slotsForPrescription(rx: SavedPrescription): TimeSlot[] | null {
  const slots = new Set<TimeSlot>();
  if (rx.scheduleSlot === 'morning') slots.add('morning');
  if (rx.scheduleSlot === 'afternoon') slots.add('afternoon');
  if (rx.scheduleSlot === 'evening' || rx.scheduleSlot === 'night') slots.add('night');

  const timing = cleanText(rx.writtenTiming).toLowerCase();
  const dashNotation = timing.match(/\b([0-2](?:\.5)?|½)\s*-\s*([0-2](?:\.5)?|½)\s*-\s*([0-2](?:\.5)?|½)\b/);
  if (dashNotation) {
    const [, m, a, n] = dashNotation;
    if (m !== '0') slots.add('morning');
    if (a !== '0') slots.add('afternoon');
    if (n !== '0') slots.add('night');
  }
  if (/\b(thrice|three times|tds|tid|t\.d\.s)\b/.test(timing)) {
    slots.add('morning');
    slots.add('afternoon');
    slots.add('night');
  }
  if (/\b(twice|two times|bd|bid|b\.d)\b/.test(timing)) {
    slots.add('morning');
    slots.add('night');
  }
  if (/\b(morning|breakfast)\b/.test(timing)) slots.add('morning');
  if (/\b(afternoon|lunch)\b/.test(timing)) slots.add('afternoon');
  if (/\b(evening|night|dinner|bedtime|hs)\b/.test(timing)) slots.add('night');

  return slots.size > 0 ? [...slots] : null;
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((val, idx) => val === b[idx]);
}

function findCandidatePrescription(
  extracted: ExtractionResult,
  saved: SavedPrescription[],
): { candidate: SavedPrescription | null; matchBasis: 'exact_ingredient' | 'brand' | 'none' } {
  const extractedIngredients = normalizeIngredientList(extracted.active_ingredients);
  const extractedBrand = normalizeBrandForComparison(
    extracted.brand_name ?? extracted.medicine_name,
    extracted.strength_value,
    extracted.strength_unit,
  );
  const extractedMed = normalizeBrandForComparison(
    extracted.medicine_name,
    extracted.strength_value,
    extracted.strength_unit,
  );

  // 1. Exact active ingredient match (prefer matching brand + strength if multiple)
  if (extractedIngredients.length > 0) {
    const ingredientMatches = saved.filter((rec) =>
      arraysEqual(normalizeIngredientList(rec.activeIngredients), extractedIngredients),
    );
    if (ingredientMatches.length > 0) {
      const exactBrand = ingredientMatches.find((rec) => {
        const savedBrand = normalizeBrandForComparison(
          rec.brandName,
          rec.strengthValue,
          rec.strengthUnit,
        );
        return savedBrand === extractedBrand || savedBrand === extractedMed;
      });
      if (exactBrand) {
        return { candidate: exactBrand, matchBasis: 'exact_ingredient' };
      }
      const exactStrength = ingredientMatches.find((rec) => {
        const extVal = normalizeStrengthValue(extracted.strength_value);
        const recVal = normalizeStrengthValue(rec.strengthValue);
        return (
          extVal !== null &&
          recVal !== null &&
          extVal === recVal &&
          normalizeToken(rec.strengthUnit) === normalizeToken(extracted.strength_unit)
        );
      });
      return {
        candidate: exactStrength ?? ingredientMatches[0],
        matchBasis: 'exact_ingredient',
      };
    }
  }

  // 2. Fallback: brand or medicine name match (catches active ingredient mismatch on same brand family)
  const nameMatches = saved.find((rec) => {
    const recBrand = normalizeBrandForComparison(
      rec.brandName,
      rec.strengthValue,
      rec.strengthUnit,
    );
    const recMed = normalizeBrandForComparison(
      rec.medicineName,
      rec.strengthValue,
      rec.strengthUnit,
    );
    return (
      (extractedBrand && (recBrand === extractedBrand || recMed === extractedBrand)) ||
      (extractedMed && (recBrand === extractedMed || recMed === extractedMed))
    );
  });

  if (nameMatches) {
    return { candidate: nameMatches, matchBasis: 'brand' };
  }

  return { candidate: null, matchBasis: 'none' };
}

const COMMON_INGREDIENTS = [
  'metformin',
  'glimepiride',
  'amlodipine',
  'telmisartan',
  'atorvastatin',
  'rosuvastatin',
  'losartan',
  'paracetamol',
  'acetaminophen',
  'pantoprazole',
  'omeprazole',
  'clopidogrel',
  'aspirin',
  'sitagliptin',
  'vildagliptin',
  'insulin',
];

const IGNORE_HEADER_WORDS = new Set([
  'tablet',
  'tablets',
  'capsule',
  'capsules',
  'sustained',
  'extended',
  'controlled',
  'immediate',
  'release',
  'hydrochloride',
  'strip',
  'batch',
  'mfg',
  'exp',
  'expiry',
  'mrp',
  'india',
  'pharma',
  'ltd',
  'pvt',
  'rx',
]);

const EXPIRY_KEYWORD = /\b(?:exp(?:iry)?(?:\s*date)?|use\s+before|best\s+before)\b\.?/i;
const MANUFACTURE_KEYWORD = /\b(?:mfg|mfd|mfg\s*date|manufactured|manufacturing\s*date|dom)\b/i;
const DATE_LIKE =
  /\b(0?[1-9]|1[0-2])\s*[-/.]\s*(20\d{2}|\d{2})\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s*[-/. ]?\s*(20\d{2}|\d{2})\b/i;

/**
 * Reads the expiry date from one OCR line. Indian strips often print "MFG 09/2025 EXP 08/2027"
 * on a single line, so when an expiry keyword is present only the text after it is parsed.
 * A line that only carries a manufacturing date is never treated as an expiry date.
 */
function parseOcrLineExpiry(text: string): { month: number; year: number; formatted: string } | null {
  const expKeyword = EXPIRY_KEYWORD.exec(text);
  if (expKeyword) {
    return parseExpiryMonthYear(text.slice(expKeyword.index + expKeyword[0].length));
  }
  if (MANUFACTURE_KEYWORD.test(text)) return null;
  return DATE_LIKE.test(text) ? parseExpiryMonthYear(text) : null;
}

/**
 * Deterministically cross-checks PaddleOCR printed lines against Gemini's structured extraction.
 * Never treats OCR confidence as proof of correctness; flags any disagreement as Unable to Verify.
 */
export function crossCheckOcrVsGemini(
  extracted: ExtractionResult,
  ocrResults?: OcrResult[],
): string[] {
  if (!ocrResults || ocrResults.length === 0) return [];

  const readableLines = ocrResults
    .flatMap((res) => res.lines)
    .filter((line) => line.readable && line.confidence >= 0.7 && line.text.trim().length > 0);

  if (readableLines.length === 0) return [];

  const fullOcrText = readableLines.map((l) => l.text).join('\n');
  const fullOcrLower = fullOcrText.toLowerCase();
  const disagreements: string[] = [];

  // 1. Strength cross-check (e.g., OCR sees "850 mg" while Gemini says "500 mg")
  const ocrStrengths: Array<{ value: number; unit: string; raw: string }> = [];
  const strengthRegex = /\b(\d+(?:\.\d+)?)\s*(mg|mcg|ug|g|ml|iu|%)\b/gi;
  for (const match of fullOcrText.matchAll(strengthRegex)) {
    const val = Number(match[1]);
    if (Number.isFinite(val)) {
      ocrStrengths.push({ value: val, unit: match[2].toLowerCase(), raw: match[0] });
    }
  }
  const gemStrengthVal = normalizeStrengthValue(extracted.strength_value);
  const gemStrengthUnit = normalizeToken(extracted.strength_unit);
  if (ocrStrengths.length > 0 && gemStrengthVal !== null && gemStrengthUnit) {
    const anyMatch = ocrStrengths.some(
      (s) => s.value === gemStrengthVal && s.unit === gemStrengthUnit,
    );
    if (!anyMatch) {
      disagreements.push(
        `Strength disagreement: OCR read "${ocrStrengths.map((s) => s.raw).join(', ')}", Gemini read "${extracted.strength_value} ${extracted.strength_unit}"`,
      );
    }
  }

  // 2. Expiry cross-check (e.g., OCR sees "02/2025" while Gemini says "08/2027")
  const ocrExpiries: Array<{ month: number; year: number; formatted: string }> = [];
  for (const line of readableLines) {
    const parsed = parseOcrLineExpiry(line.text);
    if (parsed) ocrExpiries.push(parsed);
  }
  const gemExpiry = parseExpiryMonthYear(extracted.expiry_month_year);
  if (ocrExpiries.length > 0 && gemExpiry) {
    const expiryMatch = ocrExpiries.some(
      (e) => e.month === gemExpiry.month && e.year === gemExpiry.year,
    );
    if (!expiryMatch) {
      disagreements.push(
        `Expiry disagreement: OCR read "${ocrExpiries.map((e) => e.formatted).join(', ')}", Gemini read "${gemExpiry.formatted}"`,
      );
    }
  }

  // 3. Formulation cross-check (SR / ER / IR / CR)
  const gemFormulation = normalizeFormulation(extracted.formulation);
  if (gemFormulation) {
    const ocrMentionsSR = /\b(sr|sustained[\s-]release)\b/i.test(fullOcrLower);
    const ocrMentionsER = /\b(er|xr|extended[\s-]release)\b/i.test(fullOcrLower);
    const ocrMentionsIR = /\b(ir|immediate[\s-]release)\b/i.test(fullOcrLower);
    const ocrMentionsCR = /\b(cr|controlled[\s-]release)\b/i.test(fullOcrLower);
    const ocrFormulations = [
      ocrMentionsSR ? 'sustained release' : null,
      ocrMentionsER ? 'extended release' : null,
      ocrMentionsIR ? 'immediate release' : null,
      ocrMentionsCR ? 'controlled release' : null,
    ].filter(Boolean) as string[];

    if (ocrFormulations.length > 0 && !ocrFormulations.includes(gemFormulation)) {
      disagreements.push(
        `Formulation disagreement: OCR read "${ocrFormulations.join(', ')}", Gemini read "${extracted.formulation}"`,
      );
    }
  }

  // 4. Active ingredient cross-check (when OCR reads known Latin active ingredients)
  const ocrDetectedIngredients = COMMON_INGREDIENTS.filter((ing) =>
    new RegExp(`\\b${ing}\\b`, 'i').test(fullOcrLower),
  );
  const gemIngredients = normalizeIngredientList(extracted.active_ingredients);
  if (ocrDetectedIngredients.length > 0 && gemIngredients.length > 0) {
    const overlap = ocrDetectedIngredients.some((ocrIng) =>
      gemIngredients.some((gemIng) => gemIng.includes(ocrIng) || ocrIng.includes(gemIng)),
    );
    if (!overlap) {
      disagreements.push(
        `Active ingredient disagreement: OCR read "${ocrDetectedIngredients.join(', ')}", Gemini read "${extracted.active_ingredients.join(', ')}"`,
      );
    }
  }

  // 5. Medicine/brand name cross-check (when OCR has high-confidence Latin brand words)
  const ocrAlphaWords = (fullOcrLower.match(/\b[a-z]{4,}\b/g) ?? []).filter(
    (w) => !IGNORE_HEADER_WORDS.has(w) && !COMMON_INGREDIENTS.includes(w),
  );
  const gemBrandTokens = (
    `${extracted.brand_name ?? ''} ${extracted.medicine_name ?? ''}`
      .toLowerCase()
      .match(/\b[a-z]{4,}\b/g) ?? []
  ).filter((w) => !IGNORE_HEADER_WORDS.has(w) && !COMMON_INGREDIENTS.includes(w));

  if (ocrAlphaWords.length >= 1 && gemBrandTokens.length >= 1) {
    const anyBrandOverlap = gemBrandTokens.some((bt) =>
      ocrAlphaWords.some((ow) => ow === bt || ow.includes(bt) || bt.includes(ow)),
    );
    if (!anyBrandOverlap && ocrResults.some((r) => r.selected_language === 'en-IN')) {
      disagreements.push(
        `Medicine/brand name disagreement: OCR did not match "${extracted.brand_name ?? extracted.medicine_name}"`,
      );
    }
  }

  return disagreements;
}

/**
 * Deterministic verification engine.
 * Pure TypeScript rules compare validated Gemini extraction JSON (and optional PaddleOCR results)
 * against Dexie saved prescriptions. Gemini NEVER decides safety or approves substitutions.
 */
export function verifyDocument(
  extracted: ExtractionResult,
  savedPrescriptions: SavedPrescription[],
  options: { referenceDate?: Date; ocrResults?: OcrResult[]; requestedSlot?: TimeSlot } = {},
): VerificationResult {
  const referenceDate = options.referenceDate ?? new Date();

  if (extracted.document_type === 'lab_report') {
    return {
      verdict: 'lab_info',
      reasonCode: 'LAB_REPORT_EXPLAINED',
      headline: 'Lab Report Values Explained',
      guidance:
        'These values are compared only against the reference ranges printed on your report. This is not a medical diagnosis—please review with your doctor.',
      matchedPrescription: null,
      differences: [],
      requiresPharmacistConfirmation: false,
      missingOrUnclearCriticalFields: [],
      parsedExpiry: null,
      isExpired: false,
      suggestedReminder: null,
    };
  }

  if (extracted.document_type === 'unknown') {
    return {
      verdict: 'red',
      reasonCode: 'UNKNOWN_DOCUMENT',
      headline: 'Unable to Verify Document',
      guidance:
        'Could not clearly recognize a medicine strip, prescription, or lab report. Hold steady closer to the label or ask a pharmacist.',
      matchedPrescription: null,
      differences: ['Unrecognized document type'],
      requiresPharmacistConfirmation: true,
      missingOrUnclearCriticalFields: ['document_type'],
      parsedExpiry: null,
      isExpired: false,
      suggestedReminder: null,
    };
  }

  const readability = extracted.field_readability ?? {};
  const missingSet = new Set(extracted.missing_fields ?? []);

  // Prescription flow: extract written timing safely without inventing dosage or frequency
  if (extracted.document_type === 'prescription') {
    const medLabel = cleanText(extracted.brand_name ?? extracted.medicine_name);
    const suggestedReminder = parseWrittenTimingToSuggestedReminder(
      medLabel,
      extracted.written_timing,
    );
    const { candidate } = findCandidatePrescription(extracted, savedPrescriptions);

    const criticalMissing: string[] = [];
    if (!medLabel || readability.medicine_name === 'missing' || readability.medicine_name === 'unclear') {
      if (!cleanText(extracted.brand_name) || readability.brand_name === 'unclear') {
        criticalMissing.push('medicine_name');
      }
    }
    if (readability.written_timing === 'unclear' || readability.written_timing === 'missing') {
      criticalMissing.push('written_timing');
    }

    if (criticalMissing.length > 0 && !suggestedReminder) {
      return {
        verdict: 'red',
        reasonCode: 'CRITICAL_FIELDS_UNREADABLE',
        headline: 'Unable to Verify Prescription',
        guidance:
          'Critical prescription details or timing are unclear. Please hold closer or confirm the timing with your pharmacist or doctor.',
        matchedPrescription: candidate,
        differences: criticalMissing.map((f) => `Unclear or missing field: ${f}`),
        requiresPharmacistConfirmation: true,
        missingOrUnclearCriticalFields: criticalMissing,
        parsedExpiry: null,
        isExpired: false,
        suggestedReminder: null,
      };
    }

    // Handwritten prescription instructions ALWAYS require separate human verification
    if (extracted.is_handwritten_instructions) {
      return {
        verdict: 'amber',
        reasonCode: 'PRESCRIPTION_TIMING_EXTRACTED',
        headline: 'Handwritten Prescription — Human Verification Required',
        guidance:
          'OCR is intended for printed text only. Handwritten prescription instructions require separate human verification by your caregiver, doctor, or registered pharmacist before taking or saving.',
        matchedPrescription: candidate,
        differences: ['Handwritten instructions require separate human verification'],
        requiresPharmacistConfirmation: true,
        missingOrUnclearCriticalFields: [],
        parsedExpiry: null,
        isExpired: false,
        suggestedReminder,
      };
    }

    return {
      verdict: candidate ? 'green' : 'amber',
      reasonCode: 'PRESCRIPTION_TIMING_EXTRACTED',
      headline: suggestedReminder
        ? 'Prescription Timing Read — Confirmation Needed'
        : 'Prescription Read',
      guidance: suggestedReminder
        ? `Your prescription says "${suggestedReminder.writtenTiming}". Confirm before saving a reminder.`
        : 'Prescription read. Please confirm with your caregiver or pharmacist before saving.',
      matchedPrescription: candidate,
      differences: candidate ? [] : ['New prescription not yet in saved caregiver records'],
      requiresPharmacistConfirmation: !candidate,
      missingOrUnclearCriticalFields: [],
      parsedExpiry: null,
      isExpired: false,
      suggestedReminder,
    };
  }

  // Medicine strip deterministic verification
  const ocrDisagreements = crossCheckOcrVsGemini(extracted, options.ocrResults);
  if (ocrDisagreements.length > 0) {
    return {
      verdict: 'red',
      reasonCode: 'OCR_GEMINI_DISAGREEMENT',
      headline: 'Unable to Verify — OCR & Label Reading Disagree',
      guidance:
        'Printed OCR text and visual label extraction disagreed on critical medicine details. Please take another camera view or confirm with a registered pharmacist. Never guess or auto-correct.',
      matchedPrescription: findCandidatePrescription(extracted, savedPrescriptions).candidate,
      differences: ocrDisagreements,
      requiresPharmacistConfirmation: true,
      missingOrUnclearCriticalFields: [],
      parsedExpiry: parseExpiryMonthYear(extracted.expiry_month_year),
      isExpired: false,
      suggestedReminder: null,
    };
  }

  // Medicine strip deterministic verification
  const missingOrUnclearCritical: string[] = [];

  const hasName = Boolean(cleanText(extracted.brand_name) || cleanText(extracted.medicine_name));
  const nameReadabilityOk =
    readability.brand_name === 'clear' || readability.medicine_name === 'clear';
  if (!hasName || !nameReadabilityOk) {
    if (
      readability.brand_name === 'unclear' ||
      readability.brand_name === 'missing' ||
      readability.medicine_name === 'unclear' ||
      readability.medicine_name === 'missing' ||
      !hasName
    ) {
      missingOrUnclearCritical.push('medicine_name');
    }
  }

  const normalizedIngredients = normalizeIngredientList(extracted.active_ingredients);
  if (
    normalizedIngredients.length === 0 ||
    readability.active_ingredients === 'unclear' ||
    readability.active_ingredients === 'missing' ||
    missingSet.has('active_ingredients')
  ) {
    missingOrUnclearCritical.push('active_ingredients');
  }

  const extractedStrengthNum = normalizeStrengthValue(extracted.strength_value);
  const extractedStrengthUnit = normalizeToken(extracted.strength_unit);
  if (
    extractedStrengthNum === null ||
    !extractedStrengthUnit ||
    readability.strength_value === 'unclear' ||
    readability.strength_value === 'missing' ||
    readability.strength_unit === 'unclear' ||
    readability.strength_unit === 'missing' ||
    missingSet.has('strength_value')
  ) {
    missingOrUnclearCritical.push('strength');
  }

  // Expiry check: missing expiry is ALWAYS "Unable to Verify" (never confirmed expired!)
  const parsedExpiry = parseExpiryMonthYear(extracted.expiry_month_year);
  const expiryUnreadable =
    !parsedExpiry ||
    readability.expiry_month_year === 'missing' ||
    readability.expiry_month_year === 'unclear' ||
    missingSet.has('expiry_month_year');

  if (expiryUnreadable) {
    return {
      verdict: 'red',
      reasonCode: 'MISSING_OR_UNCLEAR_EXPIRY',
      headline: 'Unable to Verify — Missing Expiry Date',
      guidance:
        'The expiry date is missing or unreadable (for example, on a cut strip). This cannot be confirmed safe—please check the full strip with a registered pharmacist.',
      matchedPrescription: findCandidatePrescription(extracted, savedPrescriptions).candidate,
      differences: ['Expiry date missing or unreadable'],
      requiresPharmacistConfirmation: true,
      missingOrUnclearCriticalFields: [...missingOrUnclearCritical, 'expiry_month_year'],
      parsedExpiry: null,
      isExpired: false,
      suggestedReminder: null,
    };
  }

  if (isExpiryInPast(parsedExpiry, referenceDate)) {
    return {
      verdict: 'red',
      reasonCode: 'EXPIRED',
      headline: `Expired Medicine (${parsedExpiry.formatted})`,
      guidance: `Do not take this medicine. The printed expiry date (${parsedExpiry.formatted}) is in the past. Please replace it after checking with your pharmacist.`,
      matchedPrescription: findCandidatePrescription(extracted, savedPrescriptions).candidate,
      differences: [`Expired on ${parsedExpiry.formatted}`],
      requiresPharmacistConfirmation: true,
      missingOrUnclearCriticalFields: missingOrUnclearCritical,
      parsedExpiry,
      isExpired: true,
      suggestedReminder: null,
    };
  }

  if (missingOrUnclearCritical.length > 0) {
    return {
      verdict: 'red',
      reasonCode: 'CRITICAL_FIELDS_UNREADABLE',
      headline: 'Unable to Verify — Unclear Label',
      guidance:
        'Critical fields (name, active ingredient, or strength) are blurry or missing. Hold the strip closer in good light or ask a pharmacist.',
      matchedPrescription: findCandidatePrescription(extracted, savedPrescriptions).candidate,
      differences: missingOrUnclearCritical.map((f) => `Critical field unreadable: ${f}`),
      requiresPharmacistConfirmation: true,
      missingOrUnclearCriticalFields: missingOrUnclearCritical,
      parsedExpiry,
      isExpired: false,
      suggestedReminder: null,
    };
  }

  // Compare against saved caregiver/elder-confirmed prescription records
  const { candidate } = findCandidatePrescription(extracted, savedPrescriptions);
  if (!candidate) {
    return {
      verdict: 'red',
      reasonCode: 'NO_MATCHING_SAVED_RECORD',
      headline: 'Unable to Verify — Not in Saved Records',
      guidance:
        'This medicine does not match any confirmed prescription saved on your device. Do not take it without confirming with your doctor or registered pharmacist.',
      matchedPrescription: null,
      differences: ['No matching saved prescription found'],
      requiresPharmacistConfirmation: true,
      missingOrUnclearCriticalFields: [],
      parsedExpiry,
      isExpired: false,
      suggestedReminder: null,
    };
  }

  const savedIngredients = normalizeIngredientList(candidate.activeIngredients);
  if (!arraysEqual(normalizedIngredients, savedIngredients)) {
    return {
      verdict: 'red',
      reasonCode: 'INGREDIENT_MISMATCH',
      headline: 'Unable to Verify — Ingredient Mismatch',
      guidance: `Active ingredients (${extracted.active_ingredients.join(', ')}) do not match your saved record (${candidate.activeIngredients.join(', ')}). Check with a pharmacist before taking.`,
      matchedPrescription: candidate,
      differences: [
        `Active ingredients differ: found "${extracted.active_ingredients.join(', ')}", expected "${candidate.activeIngredients.join(', ')}"`,
      ],
      requiresPharmacistConfirmation: true,
      missingOrUnclearCriticalFields: [],
      parsedExpiry,
      isExpired: false,
      suggestedReminder: null,
    };
  }

  const savedStrengthNum = normalizeStrengthValue(candidate.strengthValue);
  const savedStrengthUnit = normalizeToken(candidate.strengthUnit);
  if (
    savedStrengthNum === null ||
    extractedStrengthNum !== savedStrengthNum ||
    extractedStrengthUnit !== savedStrengthUnit
  ) {
    return {
      verdict: 'red',
      reasonCode: 'STRENGTH_MISMATCH',
      headline: 'Unable to Verify — Wrong Strength',
      guidance: `Strength mismatch: strip shows ${extracted.strength_value} ${extracted.strength_unit}, but your saved record is ${candidate.strengthValue} ${candidate.strengthUnit}. Do not take without checking with your doctor or pharmacist.`,
      matchedPrescription: candidate,
      differences: [
        `Strength mismatch: found ${extracted.strength_value} ${extracted.strength_unit}, expected ${candidate.strengthValue} ${candidate.strengthUnit}`,
      ],
      requiresPharmacistConfirmation: true,
      missingOrUnclearCriticalFields: [],
      parsedExpiry,
      isExpired: false,
      suggestedReminder: null,
    };
  }

  // Right medicine, right time: the strip is on the prescription, but is it the one for the time the user asked about?
  if (options.requestedSlot) {
    const prescriptionSlots = slotsForPrescription(candidate);
    if (prescriptionSlots && !prescriptionSlots.includes(options.requestedSlot)) {
      const requested = options.requestedSlot;
      const expectedMedicines = savedPrescriptions
        .filter((rx) => rx !== candidate && (slotsForPrescription(rx) ?? []).includes(requested))
        .map((rx) => rx.brandName);
      return {
        verdict: 'red',
        reasonCode: 'WRONG_TIME_SLOT',
        headline: `Not Now — This Is Your ${prescriptionSlots.join(' / ')} Medicine`,
        guidance: `${candidate.brandName} is on your prescription, but for ${prescriptionSlots.join(' and ')}, not ${requested}. ${
          expectedMedicines.length > 0
            ? `Your ${requested} medicine is ${expectedMedicines.join(', ')}.`
            : `No ${requested} medicine is saved in your confirmed records.`
        } Do not take this one now.`,
        matchedPrescription: candidate,
        differences: [`Prescribed for ${prescriptionSlots.join(' and ')}, asked about ${requested}`],
        requiresPharmacistConfirmation: false,
        missingOrUnclearCriticalFields: [],
        parsedExpiry,
        isExpired: false,
        suggestedReminder: null,
        slotCheck: { requestedSlot: requested, prescriptionSlots, expectedMedicines },
      };
    }
  }

  // Active ingredients + strength + expiry all pass. Now check brand, formulation, dosage form, and non-critical legibility.
  const differences: string[] = [];

  const extractedBrand = normalizeBrandForComparison(
    extracted.brand_name ?? extracted.medicine_name,
    extracted.strength_value,
    extracted.strength_unit,
  );
  const savedBrand = normalizeBrandForComparison(
    candidate.brandName,
    candidate.strengthValue,
    candidate.strengthUnit,
  );
  const savedMed = normalizeBrandForComparison(
    candidate.medicineName,
    candidate.strengthValue,
    candidate.strengthUnit,
  );

  const brandMatches =
    extractedBrand !== '' && (extractedBrand === savedBrand || extractedBrand === savedMed);

  if (!brandMatches) {
    differences.push(
      `Brand differs: strip shows "${extracted.brand_name ?? extracted.medicine_name}", saved record is "${candidate.brandName}"`,
    );
  }

  const extractedFormulation = normalizeFormulation(extracted.formulation);
  const savedFormulation = normalizeFormulation(candidate.formulation);
  const formulationDiffers =
    savedFormulation !== '' &&
    extractedFormulation !== '' &&
    extractedFormulation !== savedFormulation;
  const formulationMissingWhenRequired =
    savedFormulation !== '' && savedFormulation !== 'standard' && extractedFormulation === '';

  if (formulationDiffers || formulationMissingWhenRequired) {
    differences.push(
      `Formulation differs: found "${extracted.formulation ?? 'unspecified'}", saved record is "${candidate.formulation}"`,
    );
  }

  const extractedDosageForm = normalizeDosageForm(extracted.dosage_form);
  const savedDosageForm = normalizeDosageForm(candidate.dosageForm);
  if (savedDosageForm && extractedDosageForm && savedDosageForm !== extractedDosageForm) {
    differences.push(
      `Dosage form differs: found "${extracted.dosage_form}", saved record is "${candidate.dosageForm}"`,
    );
  }

  const nonCriticalUnclear = Object.entries(readability)
    .filter(([field, state]) => {
      if (state !== 'unclear') return false;
      return [
        'dosage_form',
        'formulation',
        'prescription_instructions',
        'written_timing',
      ].includes(field);
    })
    .map(([field]) => field);

  if (nonCriticalUnclear.length > 0) {
    differences.push(`Unclear secondary details: ${nonCriticalUnclear.join(', ')}`);
  }

  if (differences.length > 0) {
    const reasonCode = !brandMatches
      ? 'BRAND_DIFFERENCE'
      : formulationDiffers || formulationMissingWhenRequired || savedDosageForm !== extractedDosageForm
        ? 'FORMULATION_OR_PACKAGING_DIFFERENCE'
        : 'NON_CRITICAL_UNCLEAR';

    return {
      verdict: 'amber',
      reasonCode,
      headline: 'Needs Pharmacist Confirmation',
      guidance:
        'Active ingredient and strength match, but brand, formulation, or secondary text differs. Please confirm this strip with a registered pharmacist before taking.',
      matchedPrescription: candidate,
      differences,
      requiresPharmacistConfirmation: true,
      missingOrUnclearCriticalFields: [],
      parsedExpiry,
      isExpired: false,
      suggestedReminder: parseWrittenTimingToSuggestedReminder(
        candidate.brandName,
        candidate.writtenTiming,
      ),
    };
  }

  return {
    verdict: 'green',
    reasonCode: 'VERIFIED_MATCH',
    headline: 'Matches Saved Record',
    guidance: `Verified match with your saved record (${candidate.brandName} ${candidate.strengthValue} ${candidate.strengthUnit}), valid until ${parsedExpiry.formatted}.`,
    matchedPrescription: candidate,
    differences: [],
    requiresPharmacistConfirmation: false,
    missingOrUnclearCriticalFields: [],
    parsedExpiry,
    isExpired: false,
    suggestedReminder: parseWrittenTimingToSuggestedReminder(
      candidate.brandName,
      candidate.writtenTiming,
    ),
  };
}
