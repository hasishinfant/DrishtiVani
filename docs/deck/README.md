# DrishtiVani — Round 2 pitch deck (7 slides)

India Runs on Voice · Healthcare access track.

📄 **PDF:** [DrishtiVani-Round2-Deck.pdf](./DrishtiVani-Round2-Deck.pdf)

| # | Slide | What it covers |
|---|---|---|
| 1 | Cover | DrishtiVani in one line, live demo and code links |
| 2 | The problem | 347M Indians aged 60+ by 2050, polypharmacy, non-adherence, near-vision impairment (with sources) |
| 3 | Our users | The elder, the family, the chemist, and how one check works |
| 4 | What only DrishtiVani does | Right medicine at the right time, answers in the spoken language, Family Alert, never guesses |
| 5 | Architecture and what it depends on | Phone → Cloudflare Worker → Sarvam Saaras v4 · PaddleOCR PP-OCRv5 (Hugging Face) · Gemini 3.5 Flash-Lite · Sarvam Bulbul v4 → rules engine → Family Alert, with a plan B for each dependency |
| 6 | Existing solutions vs DrishtiVani | Comparison with PHORA, DawaLens, Med Assistant, PillSafe, SmartMedicine, and the key changer |
| 7 | Launch plan and business model | Roadmap from live prototype to pilot, Play Store and pharmacy partners; free for elders, paid by families, pharmacies and programmes |

## Files

- `deck.json` — slide order, sections and fonts
- `deck.css` — shared design (cream, deep teal, saffron; Fraunces + Plus Jakarta Sans)
- `slides/*.html` — one file per slide, with speaker notes in each slide's `<aside>`

Sources for the figures on slide 2: UNFPA India Ageing Report 2023; six-city study of adults 60+ (PMC13488087); Udupi rural elderly non-adherence study, Patient Preference and Adherence 2023; HOMES study, Hyderabad, Eye 2020.
