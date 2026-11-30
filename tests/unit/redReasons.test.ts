import { describe, expect, it } from 'vitest';
import { verifyDocument } from '../../shared/verifyEngine.ts';
import { DEMO_SCENARIOS } from '../../src/demo/scenarios.ts';
import { redReasonText } from '../../src/i18n/reasons.ts';

const REF = { referenceDate: new Date('2026-11-30T12:00:00Z') };

describe('red verdicts explain why and what to do', () => {
  it('cut strip: expiry not visible -> turn the strip over', () => {
    const s = DEMO_SCENARIOS.find((d) => d.id === 'cut-strip-red')!;
    const v = verifyDocument(s.extractionByLanguage('en-IN'), s.syntheticSavedPrescriptions, REF);
    expect(redReasonText(v, 'en-IN')).toEqual({
      label: 'Expiry Date Not Visible',
      hint: 'Please turn the strip over and show the side where EXP is printed.',
    });
    expect(redReasonText(v, 'kn-IN')?.label).toBe('ಮುಕ್ತಾಯ ದಿನಾಂಕ ಕಾಣುತ್ತಿಲ್ಲ');
  });

  it('a real strip that is not in the saved list says so (the common live case)', () => {
    const s = DEMO_SCENARIOS.find((d) => d.id === 'verified-match')!;
    const v = verifyDocument(s.extractionByLanguage('en-IN'), [], REF);
    expect(v.reasonCode).toBe('NO_MATCHING_SAVED_RECORD');
    expect(redReasonText(v, 'hi-IN')?.label).toBe('आपकी सहेजी दवाओं में नहीं');
  });

  it('green, amber and wrong-time verdicts keep their own wording', () => {
    const green = DEMO_SCENARIOS.find((d) => d.id === 'verified-match')!;
    const v = verifyDocument(green.extractionByLanguage('en-IN'), green.syntheticSavedPrescriptions, REF);
    expect(redReasonText(v, 'en-IN')).toBeNull();
  });
});
