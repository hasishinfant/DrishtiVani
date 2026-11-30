import { describe, expect, it } from 'vitest';
import { verifyDocument } from '../../shared/verifyEngine.ts';
import { DEMO_SCENARIOS } from '../../src/demo/scenarios.ts';
import {
  buildFamilyAlertMessage,
  buildWhatsAppLink,
  normalizeWhatsAppNumber,
  shouldOfferFamilyAlert,
} from '../../src/utils/familyAlert.ts';
import { classifyVoiceIntent } from '../../src/utils/intentGuard.ts';

const REF = { referenceDate: new Date('2026-11-30T12:00:00Z') };
const run = (id: string) => {
  const s = DEMO_SCENARIOS.find((d) => d.id === id)!;
  const extraction = s.extractionByLanguage('en-IN');
  const verification = verifyDocument(extraction, s.syntheticSavedPrescriptions, {
    ...REF,
    ...(s.requestedSlot ? { requestedSlot: s.requestedSlot } : {}),
  });
  return { extraction, verification };
};

describe('Family Alert', () => {
  it('is offered only for stop (red) and check-first (amber) verdicts', () => {
    expect(shouldOfferFamilyAlert(run('wrong-strength-red').verification)).toBe(true);
    expect(shouldOfferFamilyAlert(run('brand-swap-amber').verification)).toBe(true);
    expect(shouldOfferFamilyAlert(run('verified-match').verification)).toBe(false);
  });

  it("writes the message in the family member's language with the exact detail", () => {
    const { extraction, verification } = run('wrong-strength-red');
    const kn = buildFamilyAlertMessage(verification, extraction, 'kn-IN');
    expect(kn).toContain('ದೃಷ್ಟಿವಾಣಿ ಕುಟುಂಬ ಎಚ್ಚರಿಕೆ');
    expect(kn).toContain('Glycomet-SR 1000 · 1000 mg');
    expect(kn).toContain('Strength mismatch');
    const en = buildFamilyAlertMessage(verification, extraction, 'en-IN');
    expect(en).toContain('told them NOT to take this medicine now');
  });

  it('addresses the family (not the elder) and keeps the exact wrong-time detail', () => {
    const { extraction, verification } = run('wrong-time-red');
    const hi = buildFamilyAlertMessage(verification, extraction, 'hi-IN');
    expect(hi).toContain('दृष्टिवाणी ने यह दवा अभी न लेने के लिए कहा है।');
    expect(hi).toContain('Your night medicine is Glycomet-SR 500');
    expect(hi).not.toContain('रुकिए।');
  });

  it('builds a WhatsApp link, defaulting 10-digit numbers to India', () => {
    expect(normalizeWhatsAppNumber('98765 43210')).toBe('919876543210');
    expect(normalizeWhatsAppNumber('+44 7700 900123')).toBe('447700900123');
    expect(normalizeWhatsAppNumber('123')).toBeNull();
    const link = buildWhatsAppLink({ name: 'Ravi', phone: '98765 43210', language: 'en-IN' }, 'Hello Ravi');
    expect(link).toBe('https://wa.me/919876543210?text=Hello%20Ravi');
  });

  it('understands "tell my family" by voice in four languages', () => {
    expect(classifyVoiceIntent('Please tell my son', 'en-IN', false).type).toBe('family_alert');
    expect(classifyVoiceIntent('बेटे को बताओ', 'hi-IN', false).type).toBe('family_alert');
    expect(classifyVoiceIntent('ಮಗನಿಗೆ ಹೇಳು', 'kn-IN', false).type).toBe('family_alert');
    expect(classifyVoiceIntent('மகனிடம் சொல்லு', 'ta-IN', false).type).toBe('family_alert');
    expect(classifyVoiceIntent('Is this my night tablet?', 'en-IN', false).type).toBe('document_question');
  });
});
