import sys
p = sys.argv[1]
s = open(p).read()
rep = [
("*{box-sizing:border-box;margin:0;padding:0}", "*{box-sizing:border-box;margin:0;padding:0}\nem{font-style:normal}"),
('<div id="eyechart" style="margin-top:30px;display:flex;', '<div id="eyechart" style="position:absolute;right:70px;top:70px;display:flex;'),
("grid-template-columns:repeat(20,26px);gap:9px", "grid-template-columns:repeat(25,22px);gap:5px"),
("d.style.cssText='width:26px;height:26px;", "d.style.cssText='width:22px;height:22px;"),
('<div id="bug" style="position:absolute;left:52px;bottom:40px;', '<div id="bug" style="position:absolute;right:52px;bottom:36px;'),
('class="phone" data-in="1.0" data-fx="left" style="left:150px;top:310px"', 'class="phone" data-in="1.0" data-fx="left" style="left:150px;top:310px;height:650px"'),
("The hospital “right drug, right time” bedside check, brought home by voice. No barcodes.", "The hospital “right drug, right time” check, brought home by voice."),
("height:86px;align-items:center;border-top:2px solid #ece4d6;font-size:31px;font-weight:700", "height:86px;align-items:center;border-top:2px solid #ece4d6;font-size:29px;font-weight:700;white-space:nowrap"),
("const APP=['React 19','TypeScript','Vite','Tailwind CSS v4','Capacitor · Android','AudioWorklet mic','Dexie · IndexedDB','Local reminders'];", "const APP=['React 19','TypeScript','Vite','Tailwind CSS v4','Capacitor · Android','Dexie · IndexedDB'];"),
("['wave','Sarvam Saaras v4','Real-time speech-to-text, code-mix',", "['wave','Sarvam Saaras v4','Real-time speech-to-text',"),
("['speaker','Sarvam Bulbul v4','Natural Indian voices, spoken back',", "['speaker','Sarvam Bulbul v4','Natural Indian voices',"),
("['scan','PaddleOCR PP-OCRv5 · FastAPI','Live on-camera reading, Hugging Face weights',", "['scan','PaddleOCR v5 · FastAPI','Live on-camera text reading',"),
("['spark','Google Gemini Flash','Structured JSON, Zod-validated',", "['spark','Google Gemini Flash','Structured JSON, Zod-checked',"),
("['mic','Just ask','No typing, no reading, no shutter button',", "['mic','Just ask','No typing, no reading, no buttons',"),
("['shield','Never guesses','Unclear strip? It says “unable to verify”',", "['shield','Never guesses','Unclear? It says “unable to verify”',"),
('data-fx="up" style="height:250px;padding:34px 36px"', 'data-fx="up" style="height:260px;padding:32px 36px;white-space:nowrap"'),
('stroke="#c9bda8" stroke-width="4" stroke-linecap="round" stroke-dasharray="8 10"', 'stroke="#c9bda8" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 12"'),
]
for a, b in rep:
    assert s.count(a) == 1, (a[:70], s.count(a))
    s = s.replace(a, b)
open(p, 'w').write(s)
print('patched', len(rep))
