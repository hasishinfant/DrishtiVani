import { describe, expect, it } from 'vitest';
import { DEMO_SCENARIOS } from '../../src/demo/scenarios.ts';
import { verifyDocument } from '../../shared/verifyEngine.ts';

describe('synthetic demo scenarios', () => {
  it.each(DEMO_SCENARIOS.map((s) => [s.id, s] as const))(
    '%s produces its expected verdict in every language',
    (_id, scenario) => {
      for (const lang of ['en-IN', 'hi-IN', 'ta-IN', 'kn-IN'] as const) {
        const result = verifyDocument(
          scenario.extractionByLanguage(lang),
          scenario.syntheticSavedPrescriptions,
          {
            referenceDate: new Date('2026-11-30T12:00:00Z'),
            ...(scenario.requestedSlot ? { requestedSlot: scenario.requestedSlot } : {}),
          },
        );
        const expected = scenario.id === 'prescription-reminder' ? ['green', 'amber'] : [scenario.expectedVerdict];
        expect(expected).toContain(result.verdict);
      }
    },
  );

  it('catches the wrong-strength strip as STRENGTH_MISMATCH', () => {
    const s = DEMO_SCENARIOS.find((d) => d.id === 'wrong-strength-red')!;
    const r = verifyDocument(s.extractionByLanguage('en-IN'), s.syntheticSavedPrescriptions, {
      referenceDate: new Date('2026-11-30T12:00:00Z'),
    });
    expect(r.reasonCode).toBe('STRENGTH_MISMATCH');
  });
});
