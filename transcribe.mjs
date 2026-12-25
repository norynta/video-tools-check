// Accuracy, speed, long files, ZIP and layout of /transcribe/: node transcribe.mjs <chrome|msedge|firefox|webkit> <basics|normal|better|long>
import * as pw from 'playwright'; import { serve } from './serve.mjs'; import { readFileSync, mkdirSync, copyFileSync, appendFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import os from 'node:os';
const [, , where, kind] = process.argv, base = process.env.BASE || (await serve()).replace('/try/video/', '/transcribe/index.html'); mkdirSync('shots', { recursive: true });
const out = s => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n\n'); };
const b = await (/firefox|webkit/.test(where) ? pw[where].launch() : pw.chromium.launch({ channel: where })); out(`### ${where} ${b.version()}, ${os.cpus().length} x ${os.cpus()[0].model}`);
const norm = s => s.toLowerCase().replace(/\bmr\b\.?/g, 'mister').replace(/\bmrs\b\.?/g, 'missus').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
function wer(ref, hyp) { const a = norm(ref), h = norm(hyp); let p = h.map((_, j) => j + 1); p.unshift(0); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= h.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== h[j - 1])); p = c; } return p[h.length] / a.length; }
let bad = 0; const check = (ok, t) => { if (!ok) bad++; out(`${ok ? 'ok' : 'FAIL'}: ${t}`); };
async function page(paid, w = 1280) { const c = await b.newContext({ viewport: { width: w, height: 850 }, acceptDownloads: true }); if (paid) await c.addInitScript(() => localStorage.setItem('transcribe-pass', JSON.stringify({ ref: 'cs_live_' + 'a'.repeat(20), ok: true, at: Date.now() }))); const p = await c.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => { bad++; out('FAIL page error: ' + e.message); }); await p.goto(base); return p; }
const finish = (p, ms) => p.waitForFunction(() => /ready\.|could be transcribed/.test(document.querySelector('#msg').textContent), null, { timeout: ms });
const text = async (p, i = 0) => { const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.job').nth(i).getByRole('button', { name: 'TXT' }).click()]); return readFileSync(await d.path(), 'utf8'); };
const ref = readFileSync('audio/ref.txt', 'utf8'), secs = +readFileSync('audio/secs.txt', 'utf8');
const started = p => p.waitForFunction(() => !/ready\.|could be/.test(document.querySelector('#msg').textContent));
if (where === 'webkit') { const p = await page(false, 390); check(/does not work in Safari/.test(await p.locator('#msg').innerText()) && !(await p.locator('#drop').isVisible()) && !(await p.locator('#shop').isVisible()), 'Safari: a clear message, no file button and nothing for sale'); await p.screenshot({ path: 'shots/webkit.png' });
} else if (kind === 'normal' || kind === 'better') {
  const p = await page(false); if (kind === 'better') await p.selectOption('#mode', 'better'); await p.setInputFiles('#file', 'audio/warm.mp3'); await finish(p, 900000); check(await p.locator('.job details').count() === 1, 'first file, model loaded: ' + await p.locator('.job').innerText());
  const t = Date.now(); await p.setInputFiles('#file', 'audio/speech.mp3'); await started(p); await finish(p, 2400000); const took = (Date.now() - t) / 1000, h = await text(p), e = wer(ref, h);
  out(`**${kind}: ${(e * 100).toFixed(1)}% of words wrong, ${(secs / took).toFixed(1)} times faster than playing** (${secs.toFixed(0)} s in ${took.toFixed(0)} s)`); check(e < 0.2, 'text matches the reference'); console.log(h.slice(0, 600)); await p.screenshot({ path: `shots/${where}-done.png` });
} else if (kind === 'basics') {
  let p = await page(false, 390); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(wide <= 0, `phone width fits (${wide})`); check(await p.evaluate(() => crossOriginIsolated), 'may use several processor cores'); await p.screenshot({ path: `shots/${where}-phone.png`, fullPage: true });
  p = await page(false); check(await p.locator('#buy').innerText() === 'Get the full version for $19', 'offer is shown');
  await p.setInputFiles('#file', 'audio/long.m4a'); await finish(p, 60000); check(/longer than 60 minutes/.test(await p.locator('.job').innerText()), 'free version stops at 60 minutes');
  p = await page(true); await p.selectOption('#lang', 'fr'); await p.setInputFiles('#file', ['audio/french.mp3']); await finish(p, 900000); const fr = await text(p); check(/j'aime|déteste/i.test(fr), 'French: ' + fr.trim()); await p.selectOption('#lang', 'en');
  await p.setInputFiles('#file', ['audio/warm.mp3', 'audio/warm.wav', 'audio/warm.m4a', 'audio/warm.mp4', 'audio/broken.mp3', 'audio/silence.mp3']); await started(p); await finish(p, 900000);
  out((await p.locator('.job .bar').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')).join(' | ')); check(/^4 of 6/.test(await p.locator('#msg').innerText()), 'bad and silent files do not stop the rest');
  const [z] = await Promise.all([p.waitForEvent('download'), p.click('#zip')]); copyFileSync(await z.path(), 'out.zip'); const names = execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', "import zipfile;z=zipfile.ZipFile('out.zip');assert z.testzip() is None;print(len(z.namelist()))"]).toString().trim(); check(names === '12', `ZIP holds ${names} files`); await p.screenshot({ path: `shots/${where}-many.png`, fullPage: true });
} else {
  const p = await page(true), t = Date.now(); await p.setInputFiles('#file', 'audio/long.m4a'); await finish(p, 25 * 60000); const shown = await p.locator('.job pre').innerText().catch(() => ''); console.log(shown);
  for (const at of [0, 5400, 10700]) check(shown.split('\n').some(l => { const m = /^\[([\d:]+)\](.*)/.exec(l); return m && /quilter/i.test(m[2]) && Math.abs(m[1].split(':').reduce((a, x) => a * 60 + +x, 0) - at) <= 2; }), `3 hour file: speech found at ${at} s`); out(`${((Date.now() - t) / 60000).toFixed(1)} minutes`);
}
await b.close(); process.exit(bad ? 1 : 0);
