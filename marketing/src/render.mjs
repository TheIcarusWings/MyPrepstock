// SPDX-License-Identifier: GPL-3.0-only
// Renders a video frame by frame from stage.html and muxes the sound-effects track.
// Usage: node render.mjs video days:en gobag:en ...   or   node render.mjs still days:en:1.5,4
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import { fileURLToPath } from 'node:url';
const S = process.env.S || fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), FPS = 30;
const [,, mode, ...jobs] = process.argv; // mode: still|video ; jobs: v:lang[:t1,t2]
const browser = await chromium.launch();
async function run(job) {
  const [v, lang, times] = job.split(':');
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.text().includes('IMGFAIL')) console.log(m.text()); });
  page.on('pageerror', e => console.log('PAGEERR', job, e.message));
  await page.goto(`file://${S}/src/stage.html?v=${v}&lang=${lang}`);
  await page.evaluate(() => window.ready);
  const D = await page.evaluate(() => window.D), cover = await page.evaluate(() => window.COVER);
  const name = `myprepstock-${v}-${lang}`;
  if (mode === 'still') {
    mkdirSync(`${S}/stills`, { recursive: true });
    for (const t of times.split(',')) { await page.evaluate(t => window.seek(t), Number(t)); await page.screenshot({ path: `${S}/stills/${v}-${lang}-${t}.jpg`, type: 'jpeg', quality: 80 }); }
  } else {
    mkdirSync(`${S}/out`, { recursive: true });
    await page.evaluate(t => window.seek(t), cover); await page.screenshot({ path: `${S}/out/${name}-cover.png` });
    const meta = await page.evaluate(() => ({ sfx: window.SFX, script: window.SCRIPT, dur: window.D }));
    writeFileSync(`${S}/out/meta-${v}-${lang}.json`, JSON.stringify(meta));
    execFileSync('python3', [`${S}/src/sfx.py`, `${S}/out/meta-${v}-${lang}.json`, `${S}/out/sfx-${v}-${lang}.wav`]);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', `${S}/out/sfx-${v}-${lang}.wav`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(FPS), '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', `${S}/out/${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
    const n = Math.round(D * FPS);
    for (let i = 0; i < n; i++) { await page.evaluate(t => window.seek(t), i / FPS); const buf = await page.screenshot({ type: 'jpeg', quality: 96 }); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); }
    ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log('done', name, n, 'frames');
  }
  await page.close();
}
const queue = [...jobs]; await Promise.all(Array.from({ length: 4 }, async () => { for (let j = queue.shift(); j; j = queue.shift()) await run(j); }));
await browser.close();
