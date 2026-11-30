# DrishtiVani: hackathon intro plan

**Format:** 1920×1080, 30 fps, 90 s intro, then the 63 s screen-recorded demo (≈2:33 total).
**Tone:** polished product launch, light colors only (warm cream paper, white cards, pastel tints, deep-tone accents taken from the app's own large-print theme).
**Type:** Atkinson Hyperlegible Next (the app's own low-vision font) + Noto Sans Kannada / Tamil / Devanagari.
**Music:** original synth bed, 120 BPM (beat 0.5 s, bar 2 s), C major / A minor, soft and bright. Every scene cut lands on a bar line. It fades out under the hand-off so the demo's own app voice is clear.

**Angle:** "Can you read this?" A strip of tiny print that even the viewer can't read. Then the research, the fix, and the one check nobody else does: *right medicine, right time*.

## Storyboard

| # | Time | Scene | On screen |
|---|---|---|---|
| 1 | 0–6 | Hook | A huge, blurry medicine strip. "Can you read this?" → "Millions of elders can't." |
| 2 | 6–16 | Problem | Four cards: tiny print on shiny foil · a different brand from the pharmacy · cut strips, no expiry · right pill, wrong time. "One wrong tablet goes unnoticed." |
| 3 | 16–32 | Research | 149 M → 347 M Indians aged 60+ by 2050 (UNFPA India Ageing Report 2023) · 826 M people with unaddressed near-vision loss (WHO) · 1 in 3 urban Indian elders on 5+ medicines daily (2025, 6-city study) · US$42 B a year: the global cost of medication errors (WHO) |
| 4 | 32–38 | Reveal | DrishtiVani / ದೃಷ್ಟಿವಾಣಿ / திருஷ்டிவாணி / दृष्टिवाणी. "See. Understand. Remember." The question "Is this my night tablet?" in 4 languages |
| 5 | 38–48 | How it works | Point → Ask → Read live (PaddleOCR + Gemini must agree) → Fixed rules decide → Answer aloud. Four verdicts |
| 6 | 48–58 | Novelty | 8 PM, Amlopress 5. Other apps: "On your list ✓". DrishtiVani: "Stop. Amlopress 5 is your morning medicine. Your night medicine is Glycomet-SR 500." |
| 7 | 58–68 | Comparison | Pill-reminder apps vs scan-and-read apps vs DrishtiVani, six rows of checks |
| 8 | 68–78 | Tech stack | Architecture: phone (React 19, Capacitor) → Cloudflare Worker + Hono → Sarvam Saaras v4 / Bulbul v4 · PaddleOCR PP-OCRv5 · Gemini Flash · deterministic verify engine · Dexie on-device |
| 9 | 78–86 | Benefits / why it matters | No typing, no reading · 4 Indian languages · never guesses · family alert on WhatsApp · frames never stored |
| 10 | 86–90 | Hand-off | "Let's see it live." Pastel wipe into the demo |

No personal data, keys or internal hosts appear on screen. Medicine names come from the app's synthetic demo strips.
