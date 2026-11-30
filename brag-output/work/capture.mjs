// Usage: node capture.mjs stills t1,t2,...   |   node capture.mjs frames <fps> <duration> <workers>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(join(here, 'intro.html')).href;
const [mode, ...args] = process.argv.slice(2);

async function openPage(browser) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.ready);
  return page;
}

const browser = await chromium.launch();
if (mode === 'stills') {
  const out = join(here, 'stills');
  mkdirSync(out, { recursive: true });
  const page = await openPage(browser);
  for (const t of args[0].split(',').map(Number)) {
    await page.evaluate((t) => window.render(t), t);
    await page.screenshot({ path: join(out, `t${String(t).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 85 });
  }
} else if (mode === 'stream') {
  // Render frames in parallel and pipe them, in order, straight into ffmpeg (no frames on disk).
  const fps = +args[0], dur = +args[1], workers = +args[2] || 6, outFile = args[3], audio = args[4];
  const total = Math.round(fps * dur);
  const { spawn } = await import('node:child_process');
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    ...(audio ? ['-i', audio] : []), '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', String(fps),
    ...(audio ? ['-c:a', 'aac', '-b:a', '192k', '-shortest'] : []), '-movflags', '+faststart', outFile], { stdio: ['pipe', 'inherit', 'inherit'] });
  const buf = new Map(); let next = 0, done = 0;
  const flush = async () => {
    while (buf.has(next)) {
      const b = buf.get(next); buf.delete(next); next++;
      if (!ff.stdin.write(b)) await new Promise((r) => ff.stdin.once('drain', r));
    }
  };
  let claim = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    const page = await openPage(browser);
    while (true) {
      while (buf.size > 120) await new Promise((r) => setTimeout(r, 20));
      const i = claim++; if (i >= total) break;
      await page.evaluate((t) => window.render(t), i / fps);
      buf.set(i, await page.screenshot({ type: 'jpeg', quality: 95 }));
      await flush();
      if (++done % 300 === 0) console.log(`${done}/${total}`);
    }
  }));
  await flush();
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log('done', total, outFile);
} else {
  const fps = +args[0], dur = +args[1], workers = +args[2] || 6;
  const total = Math.round(fps * dur);
  const out = join(here, 'frames');
  mkdirSync(out, { recursive: true });
  let done = 0;
  await Promise.all(Array.from({ length: workers }, async (_, w) => {
    const page = await openPage(browser);
    for (let i = w; i < total; i += workers) {
      await page.evaluate((t) => window.render(t), i / fps);
      await page.screenshot({ path: join(out, `${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 93 });
      if (++done % 300 === 0) console.log(`${done}/${total}`);
    }
  }));
  console.log('done', total);
}
await browser.close();
