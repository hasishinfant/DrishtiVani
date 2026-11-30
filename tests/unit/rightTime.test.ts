import { describe, expect, it } from 'vitest';
import type { ExtractionResult, SavedPrescription } from '../../shared/types.ts';
import { slotsForPrescription, verifyDocument } from '../../shared/verifyEngine.ts';
import { buildWrongSlotSpeech, extractRequestedSlot } from '../../src/utils/intentGuard.ts';

const rx = (over: Partial<SavedPrescription>): SavedPrescription => ({
  brandName: 'X',
  medicineName: 'X',
  activeIngredients: ['X'],
  strengthValue: '5',
  strengthUnit: 'mg',
  dosageForm: 'Tablet',
  formulation: 'Standard',
  writtenTiming: '',
  scheduleSlot: 'custom',
  confirmedByCaregiver: true,
  confirmedAt: '2026-11-01T00:00:00.000Z',
  ...over,
});

const GLYCOMET = rx({
  brandName: 'Glycomet-SR 500',
  medicineName: 'Metformin Hydrochloride 500 mg',
  activeIngredients: ['Metformin Hydrochloride'],
  strengthValue: '500',
  formulation: 'Sustained Release',
  writtenTiming: '1 tablet after dinner',
  scheduleSlot: 'night',
});
const AMLOPRESS = rx({
  brandName: 'Amlopress 5',
  medicineName: 'Amlodipine 5 mg',
  activeIngredients: ['Amlodipine'],
  writtenTiming: '1 tablet after breakfast',
  scheduleSlot: 'morning',
});

const amlopressStrip: ExtractionResult = {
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
    expiry_month_year: 'clear',
  },
  missing_fields: [],
  plain_explanation_native_script: 'Amlopress 5.',
};
const REF = { referenceDate: new Date('2026-11-30T12:00:00Z') };

describe('right medicine, right time', () => {
  it('reads the requested time from questions in all four languages', () => {
    expect(extractRequestedSlot('Is this my night tablet?')).toBe('night');
    expect(extractRequestedSlot('Is this my evening tablet?')).toBe('night');
    expect(extractRequestedSlot('क्या ये मेरी रात की दवा है?')).toBe('night');
    expect(extractRequestedSlot('ಇದು ನನ್ನ ಬೆಳಿಗ್ಗೆ ಮಾತ್ರೆಯೇ?')).toBe('morning');
    expect(extractRequestedSlot('இது என் இரவு மாத்திரையா?')).toBe('night');
    expect(extractRequestedSlot('Is this my afternoon medicine?')).toBe('afternoon');
  });

  it('maps "now" to the clock and never invents a time when none is asked', () => {
    expect(extractRequestedSlot('Can I take this now?', new Date(2026, 10, 30, 8, 0))).toBe('morning');
    expect(extractRequestedSlot('Can I take this now?', new Date(2026, 10, 30, 21, 0))).toBe('night');
    expect(extractRequestedSlot('Is this my diabetes tablet?')).toBeNull();
  });

  it('understands 1-0-1 notation, twice daily and custom timing', () => {
    expect(slotsForPrescription(rx({ writtenTiming: '1-0-1' }))?.sort()).toEqual(['morning', 'night']);
    expect(slotsForPrescription(rx({ writtenTiming: 'twice daily' }))?.sort()).toEqual(['morning', 'night']);
    expect(slotsForPrescription(rx({ writtenTiming: '1-1-1' }))?.sort()).toEqual(['afternoon', 'morning', 'night']);
    expect(slotsForPrescription(rx({ writtenTiming: 'as directed' }))).toBeNull();
  });

  it('flags the morning BP tablet shown for the night dose as WRONG_TIME_SLOT and names the night medicine', () => {
    const r = verifyDocument(amlopressStrip, [GLYCOMET, AMLOPRESS], { ...REF, requestedSlot: 'night' });
    expect(r.verdict).toBe('red');
    expect(r.reasonCode).toBe('WRONG_TIME_SLOT');
    expect(r.slotCheck).toEqual({ requestedSlot: 'night', prescriptionSlots: ['morning'], expectedMedicines: ['Glycomet-SR 500'] });
    expect(buildWrongSlotSpeech(r, 'en-IN')).toBe(
      'Stop. Amlopress 5 is your morning medicine, not your night medicine. Do not take it now. Your night medicine is Glycomet-SR 500.',
    );
    expect(buildWrongSlotSpeech(r, 'kn-IN')).toContain('ಬೆಳಿಗ್ಗೆಯ');
  });

  it('passes the same strip at the right time, and never runs the check without an asked time', () => {
    expect(verifyDocument(amlopressStrip, [GLYCOMET, AMLOPRESS], { ...REF, requestedSlot: 'morning' }).verdict).toBe('green');
    expect(verifyDocument(amlopressStrip, [GLYCOMET, AMLOPRESS], REF).verdict).toBe('green');
  });

  it('does not flag twice-daily or custom-timing medicines, and existing reds still win', () => {
    const twiceDaily = rx({ ...AMLOPRESS, writtenTiming: '1-0-1', scheduleSlot: 'morning' });
    expect(verifyDocument(amlopressStrip, [twiceDaily], { ...REF, requestedSlot: 'night' }).verdict).toBe('green');
    const custom = rx({ ...AMLOPRESS, writtenTiming: 'as directed', scheduleSlot: 'custom' });
    expect(verifyDocument(amlopressStrip, [custom], { ...REF, requestedSlot: 'night' }).verdict).toBe('green');
    const expired = { ...amlopressStrip, expiry_month_year: '01/2025' };
    expect(verifyDocument(expired, [GLYCOMET, AMLOPRESS], { ...REF, requestedSlot: 'night' }).reasonCode).toBe('EXPIRED');
  });
});
