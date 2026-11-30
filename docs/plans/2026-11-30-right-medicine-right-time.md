# Right medicine, right time

**Date:** 2026-11-30 · **Status:** implemented

## Why
Competitors (PHORA, Med Assistant, PillSafe, SamaSalt-Mitra and others) all answer
"is this medicine on my list?". For an elder on 5+ medicines, a likely error is taking a medicine that
*is* on the list at the wrong time (morning BP tablet at night). List-checkers pass it. Hospitals prevent
this with the "rights of medication administration" check at the bedside; nothing does this at home.

## Behaviour
- Runs only when the question names a time: night/evening/morning/afternoon words in en/hi/kn/ta, or
  "now" (mapped to the clock: 5–11 morning, 11–16 afternoon, else night). No time asked → no check.
- After all existing checks pass (expiry, readability, OCR/Gemini agreement, ingredient, strength), if the
  matched prescription's slots don't include the asked slot → **red, `WRONG_TIME_SLOT`**, naming the
  saved medicine(s) for the asked slot.
- Slots come from `scheduleSlot` plus written timing ("1-0-1", twice/thrice daily, meal words).
  Evening = night. `custom`/unknown timing → never flagged.
- Spoken and shown in the user's language ("Not now — wrong time").

## Code
- `shared/verifyEngine.ts`: `slotsForPrescription`, rule in `verifyDocument({ requestedSlot })`
- `src/utils/intentGuard.ts`: `extractRequestedSlot`, `buildWrongSlotSpeech`
- `src/i18n/translations.ts`: `wrongSlotTemplate`, `wrongSlotExpected`, `slotNames`, `notNowLabel`
- Demo: `wrong-time-red` scenario in `src/demo/scenarios.ts`
- Tests: `tests/unit/rightTime.test.ts`, `tests/unit/demoScenarios.test.ts`, `tests/rtl/App.test.tsx`

## Next
Open the app from a reminder notification straight into "show me your 8 PM tablet" mode.
