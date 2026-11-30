import { describe, expect, it } from 'vitest';
import {
  isExpiryInPast,
  parseExpiryMonthYear,
  parseWrittenTimingToSuggestedReminder,
  verifyDocument,
} from '../../shared/verifyEngine.ts';
import type { ExtractionResult, SavedPrescription } from '../../shared/types.ts';

const SAVED_RECORDS: SavedPrescription[] = [
  {
    id: 1,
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
    confirmedAt: '2026-10-01T00:00:00.000Z',
  },
];

function makeBaseExtraction(overrides: Partial<ExtractionResult> = {}): ExtractionResult {
  return {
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
    plain_explanation_native_script: 'Glycomet-SR 500 valid until August 2027.',
    ...overrides,
  };
}

const REF_DATE = new Date('2026-11-29T12:00:00Z');

describe('verifyEngine deterministic rules', () => {
  it('returns GREEN when brand, active ingredients, strength, formulation, and future expiry all match', () => {
    const result = verifyDocument(makeBaseExtraction(), SAVED_RECORDS, {
      referenceDate: REF_DATE,
    });
    expect(result.verdict).toBe('green');
    expect(result.reasonCode).toBe('VERIFIED_MATCH');
    expect(result.requiresPharmacistConfirmation).toBe(false);
    expect(result.isExpired).toBe(false);
    expect(result.parsedExpiry?.formatted).toBe('08/2027');
  });

  it('returns AMBER when brand name differs even if active ingredients and strength match', () => {
    const result = verifyDocument(
      makeBaseExtraction({ brand_name: 'Obimet SR 500' }),
      SAVED_RECORDS,
      { referenceDate: REF_DATE },
    );
    expect(result.verdict).toBe('amber');
    expect(result.reasonCode).toBe('BRAND_DIFFERENCE');
    expect(result.requiresPharmacistConfirmation).toBe(true);
    expect(result.differences[0]).toContain('Obimet SR 500');
  });

  it('returns AMBER when formulation differs (Immediate Release vs Sustained Release)', () => {
    const result = verifyDocument(
      makeBaseExtraction({ formulation: 'Immediate Release' }),
      SAVED_RECORDS,
      { referenceDate: REF_DATE },
    );
    expect(result.verdict).toBe('amber');
    expect(result.reasonCode).toBe('FORMULATION_OR_PACKAGING_DIFFERENCE');
    expect(result.requiresPharmacistConfirmation).toBe(true);
  });

  it('returns AMBER when non-critical field readability is unclear', () => {
    const result = verifyDocument(
      makeBaseExtraction({
        field_readability: {
          brand_name: 'clear',
          medicine_name: 'clear',
          active_ingredients: 'clear',
          strength_value: 'clear',
          strength_unit: 'clear',
          expiry_month_year: 'clear',
          prescription_instructions: 'unclear',
        },
      }),
      SAVED_RECORDS,
      { referenceDate: REF_DATE },
    );
    expect(result.verdict).toBe('amber');
    expect(result.reasonCode).toBe('NON_CRITICAL_UNCLEAR');
  });

  it('returns RED when strength mismatches saved record', () => {
    const result = verifyDocument(
      makeBaseExtraction({ strength_value: '850' }),
      SAVED_RECORDS,
      { referenceDate: REF_DATE },
    );
    expect(result.verdict).toBe('red');
    expect(result.reasonCode).toBe('STRENGTH_MISMATCH');
  });

  it('returns RED when active ingredient mismatches saved record', () => {
    const result = verifyDocument(
      makeBaseExtraction({
        brand_name: 'Glycomet-SR 500',
        active_ingredients: ['Glimepiride'],
      }),
      SAVED_RECORDS,
      { referenceDate: REF_DATE },
    );
    expect(result.verdict).toBe('red');
    expect(result.reasonCode).toBe('INGREDIENT_MISMATCH');
  });

  it('returns RED and isExpired=true when expiry date is in the past', () => {
    const result = verifyDocument(
      makeBaseExtraction({ expiry_month_year: '02/2024' }),
      SAVED_RECORDS,
      { referenceDate: REF_DATE },
    );
    expect(result.verdict).toBe('red');
    expect(result.reasonCode).toBe('EXPIRED');
    expect(result.isExpired).toBe(true);
  });

  it('returns RED (Unable to Verify) and isExpired=false when cut strip is missing expiry date', () => {
    const result = verifyDocument(
      makeBaseExtraction({
        expiry_month_year: null,
        field_readability: {
          brand_name: 'clear',
          medicine_name: 'clear',
          active_ingredients: 'clear',
          strength_value: 'clear',
          strength_unit: 'clear',
          expiry_month_year: 'missing',
        },
        missing_fields: ['expiry_month_year'],
      }),
      SAVED_RECORDS,
      { referenceDate: REF_DATE },
    );
    expect(result.verdict).toBe('red');
    expect(result.reasonCode).toBe('MISSING_OR_UNCLEAR_EXPIRY');
    expect(result.isExpired).toBe(false);
    expect(result.headline).toContain('Unable to Verify');
  });

  it('returns RED when critical fields are blurry/unclear', () => {
    const result = verifyDocument(
      makeBaseExtraction({
        field_readability: {
          brand_name: 'clear',
          medicine_name: 'clear',
          active_ingredients: 'unclear',
          strength_value: 'unclear',
          strength_unit: 'clear',
          expiry_month_year: 'clear',
        },
      }),
      SAVED_RECORDS,
      { referenceDate: REF_DATE },
    );
    expect(result.verdict).toBe('red');
    expect(result.reasonCode).toBe('CRITICAL_FIELDS_UNREADABLE');
  });

  it('parses various expiry formats accurately', () => {
    expect(parseExpiryMonthYear('AUG 2027')).toEqual({ month: 8, year: 2027, formatted: '08/2027' });
    expect(parseExpiryMonthYear('2025-03')).toEqual({ month: 3, year: 2025, formatted: '03/2025' });
    expect(parseExpiryMonthYear('11/26')).toEqual({ month: 11, year: 2026, formatted: '11/2026' });
    expect(isExpiryInPast({ month: 10, year: 2026 }, REF_DATE)).toBe(true);
    expect(isExpiryInPast({ month: 11, year: 2026 }, REF_DATE)).toBe(false);
  });

  it('extracts deterministic reminder timing from prescription without inventing ambiguous schedules', () => {
    const reminder = parseWrittenTimingToSuggestedReminder('Telma 40', 'Once daily after dinner');
    expect(reminder).not.toBeNull();
    expect(reminder?.suggestedTime24).toBe('20:00');
    expect(reminder?.humanTimeLabel).toBe('8:00 PM');

    expect(parseWrittenTimingToSuggestedReminder('Telma 40', 'Take when needed')).toBeNull();
    expect(parseWrittenTimingToSuggestedReminder('Telma 40', null)).toBeNull();
  });

  it('handles lab reports as non-diagnostic informational summaries', () => {
    const labResult = verifyDocument(
      makeBaseExtraction({
        document_type: 'lab_report',
        lab_values: [
          {
            test_name: 'HbA1c',
            value: '6.8',
            unit: '%',
            printed_reference_range: '4.0 - 5.6 %',
            status: 'high',
          },
        ],
      }),
      SAVED_RECORDS,
      { referenceDate: REF_DATE },
    );
    expect(labResult.verdict).toBe('lab_info');
    expect(labResult.reasonCode).toBe('LAB_REPORT_EXPLAINED');
  });

  it('returns RED (Unable to Verify) when PaddleOCR and Gemini disagree on strength, expiry, or ingredient', () => {
    const ocrStrengthMismatch = verifyDocument(makeBaseExtraction(), SAVED_RECORDS, {
      referenceDate: REF_DATE,
      ocrResults: [
        {
          text: 'Glycomet-SR 850 mg\nEXP 08/2027',
          lines: [
            { text: 'Glycomet-SR 850 mg', confidence: 0.96, bbox: [[0, 0], [100, 0], [100, 20], [0, 20]], readable: true },
            { text: 'EXP 08/2027', confidence: 0.94, bbox: [[0, 30], [100, 30], [100, 50], [0, 50]], readable: true },
          ],
          bounding_boxes: [[[0, 0], [100, 0], [100, 20], [0, 20]]],
          recognition_confidence: 0.95,
          selected_language: 'en-IN',
          detection_model: 'PP-OCRv5_mobile_det',
          recognition_model: 'en_PP-OCRv5_mobile_rec',
          unreadable_regions: [],
          image_width: 640,
          image_height: 480,
          latency_ms: 140,
        },
      ],
    });
    expect(ocrStrengthMismatch.verdict).toBe('red');
    expect(ocrStrengthMismatch.reasonCode).toBe('OCR_GEMINI_DISAGREEMENT');
    expect(ocrStrengthMismatch.requiresPharmacistConfirmation).toBe(true);

    const ocrExpiryMismatch = verifyDocument(makeBaseExtraction(), SAVED_RECORDS, {
      referenceDate: REF_DATE,
      ocrResults: [
        {
          text: 'Glycomet-SR 500 mg\nEXP 02/2025',
          lines: [
            { text: 'Glycomet-SR 500 mg', confidence: 0.95, bbox: [[0, 0], [100, 0], [100, 20], [0, 20]], readable: true },
            { text: 'EXP 02/2025', confidence: 0.92, bbox: [[0, 30], [100, 30], [100, 50], [0, 50]], readable: true },
          ],
          bounding_boxes: [[[0, 0], [100, 0], [100, 20], [0, 20]]],
          recognition_confidence: 0.935,
          selected_language: 'en-IN',
          detection_model: 'PP-OCRv5_mobile_det',
          recognition_model: 'en_PP-OCRv5_mobile_rec',
          unreadable_regions: [],
          image_width: 640,
          image_height: 480,
          latency_ms: 140,
        },
      ],
    });
    expect(ocrExpiryMismatch.verdict).toBe('red');
    expect(ocrExpiryMismatch.reasonCode).toBe('OCR_GEMINI_DISAGREEMENT');
  });

  it('uses the EXP date, not the MFG date, when both are printed on the same OCR line', () => {
    const ocrWithLines = (lineTexts: string[]) => [
      {
        text: lineTexts.join('\n'),
        lines: lineTexts.map((text, i) => ({
          text,
          confidence: 0.99,
          bbox: [[0, i * 30], [100, i * 30], [100, i * 30 + 20], [0, i * 30 + 20]],
          readable: true,
        })),
        bounding_boxes: [],
        recognition_confidence: 0.99,
        selected_language: 'en-IN' as const,
        detection_model: 'PP-OCRv5_mobile_det',
        recognition_model: 'en_PP-OCRv5_mobile_rec',
        unreadable_regions: [],
        image_width: 900,
        image_height: 420,
        latency_ms: 120,
      },
    ];
    const verifyWith = (lineTexts: string[]) =>
      verifyDocument(makeBaseExtraction(), SAVED_RECORDS, {
        referenceDate: REF_DATE,
        ocrResults: ocrWithLines(['Glycomet-SR 500', 'Metformin Hydrochloride IP 500 mg', ...lineTexts]),
      });

    // Exact line observed from live PaddleOCR on a strip: MFG before EXP
    expect(verifyWith(['B.No. GSR2417 MFG 09/2025 EXP 08/2027']).reasonCode).toBe('VERIFIED_MATCH');
    // EXP before MFG
    expect(verifyWith(['EXP 08/2027 MFG 09/2025']).reasonCode).toBe('VERIFIED_MATCH');
    // A manufacturing date on its own line is never treated as an expiry date
    expect(verifyWith(['MFG 09/2025', 'EXP 08/2027']).reasonCode).toBe('VERIFIED_MATCH');
    // A genuine expiry disagreement on a combined line is still caught
    const mismatch = verifyWith(['MFG 09/2023 EXP 02/2025']);
    expect(mismatch.verdict).toBe('red');
    expect(mismatch.reasonCode).toBe('OCR_GEMINI_DISAGREEMENT');
  });

  it('requires separate human verification for handwritten prescription instructions', () => {
    const handwrittenRx = verifyDocument(
      makeBaseExtraction({
        document_type: 'prescription',
        is_handwritten_instructions: true,
        written_timing: 'after dinner',
      }),
      SAVED_RECORDS,
      { referenceDate: REF_DATE },
    );
    expect(handwrittenRx.verdict).toBe('amber');
    expect(handwrittenRx.requiresPharmacistConfirmation).toBe(true);
    expect(handwrittenRx.headline).toContain('Human Verification Required');
  });
});
