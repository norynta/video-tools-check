// Accuracy, speed, long files, ZIP and layout of /transcribe/: node transcribe.mjs <chrome|msedge|firefox|webkit> <quick|long>
import * as pw from 'playwright'; import { serve } from './serve.mjs'; import { readFileSync, mkdirSync, copyFileSync, appendFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import os from 'node:os';
const [, , where, kind] = process.argv, base = process.env.BASE || (await serve()).replace('/try/video/', '/transcribe/'); mkdirSync('shots', { recursive: true });
const out = s => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n\n'); };
const b = await (/firefox|webkit/.test(where) ? pw[where].launch() : pw.chromium.launch({ channel: where })); out(`### ${where} ${b.version()}, ${os.cpus().length} x ${os.cpus()[0].model}`);
const norm = s => s.toLowerCase().replace(/\bmr\b\.?/g, 'mister').replace(/\bmrs\b\.?/g, 'missus').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
function wer(ref, hyp) { const a = norm(ref), h = norm(hyp); let p = h.map((_, j) => j + 1); p.unshift(0); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= h.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== h[j - 1])); p = c; } return p[h.length] / a.length; }
let bad = 0; const check = (ok, t) => { if (!ok) bad++; out(`${ok ? 'ok' : 'FAIL'}: ${t}`); };
async function page(paid, w = 1280) { const c = await b.newContext({ viewport: { width: w, height: 850 }, acceptDownloads: true }); if (paid) await c.addInitScript(() => localStorage.setItem('transcribe-pass', JSON.stringify({ ref: 'cs_live_' + 'a'.repeat(20), ok: true, at: Date.now() }))); const p = await c.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => { bad++; out('FAIL page error: ' + e.message); }); await p.goto(base); return p; }
const finish = (p, ms) => p.waitForFunction(() => /ready\.|could be transcribed/.test(document.querySelector('#msg').textContent), null, { timeout: ms });
const text = async (p, i = 0) => { const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.job').nth(i).getByRole('button', { name: 'TXT' }).click()]); return readFileSync(await d.path(), 'utf8'); };
const ref = readFileSync('audio/ref.txt', 'utf8'), secs = +readFileSync('audio/secs.txt', 'utf8');
if (kind === 'quick') {
  let p = await page(false, 390); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(wide <= 0, `phone width fits (${wide})`); check(await p.evaluate(() => crossOriginIsolated), 'may use several processor cores'); await p.screenshot({ path: `shots/${where}-phone.png`, fullPage: true });
  p = await page(false); check(await p.locator('#buy').innerText() === 'Get the full version for $19', 'offer is shown');
  await p.setInputFiles('#file', 'audio/warm.mp3'); await finish(p, 600000); check(await p.locator('.job').count() === 1, 'first file, model loaded');
  for (const better of [false, true]) {
    if (better) { await p.check('#better'); await p.setInputFiles('#file', 'audio/warm.mp3'); await p.waitForFunction(() => /Listening|Loading/.test(document.querySelector('#msg').textContent)); await finish(p, 900000); }
    const t = Date.now(); await p.setInputFiles('#file', 'audio/speech.mp3'); await p.waitForFunction(() => !/ready\./.test(document.querySelector('#msg').textContent)); await finish(p, 1800000); const took = (Date.now() - t) / 1000, h = await text(p), e = wer(ref, h);
    out(`**${better ? 'more accurate' : 'normal'}: ${(e * 100).toFixed(1)}% of words wrong, ${(secs / took).toFixed(1)} times faster than playing** (${secs.toFixed(0)} s in ${took.toFixed(0)} s)`); check(e < 0.2, 'text matches the reference'); console.log(h.slice(0, 600));
  }
  await p.screenshot({ path: `shots/${where}-done.png` });
  p = await page(true); await p.selectOption('#lang', 'fr'); await p.setInputFiles('#file', ['audio/french.mp3']); await finish(p, 900000); const fr = await text(p); check(/j'aime|déteste/i.test(fr), 'French: ' + fr.trim()); await p.selectOption('#lang', 'en');
  await p.setInputFiles('#file', ['audio/warm.mp3', 'audio/warm.wav', 'audio/warm.m4a', 'audio/warm.mp4', 'audio/broken.mp3', 'audio/silence.mp3']); await p.waitForFunction(() => document.querySelectorAll('.job').length === 6); await finish(p, 900000);
  out((await p.locator('.job .bar').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')).join(' | ')); check(/^4 of 6/.test(await p.locator('#msg').innerText()), 'bad and silent files do not stop the rest');
  const [z] = await Promise.all([p.waitForEvent('download'), p.click('#zip')]); copyFileSync(await z.path(), 'out.zip'); const names = execFileSync('python3', ['-c', "import zipfile;z=zipfile.ZipFile('out.zip');assert z.testzip() is None;print(len(z.namelist()))"]).toString().trim(); check(names === '12', `ZIP holds ${names} files`); await p.screenshot({ path: `shots/${where}-many.png`, fullPage: true });
} else {
  let p = await page(false); await p.setInputFiles('#file', 'audio/long.mp3'); await finish(p, 60000); check(/longer than 60 minutes/.test(await p.locator('.job').innerText()), 'free version stops at 60 minutes');
  p = await page(true); const t = Date.now(); await p.setInputFiles('#file', 'audio/long.mp3'); const tick = setInterval(() => p.locator('.job .bar span').innerText().then(x => console.log(((Date.now() - t) / 60000).toFixed(1), x)).catch(() => {}), 60000); await finish(p, 150 * 60000); clearInterval(tick);
  const h = await text(p), n = norm(h).length, want = norm(ref).length * +readFileSync('audio/times.txt', 'utf8'); check(Math.abs(n / want - 1) < 0.08, `3 hour file: ${n} words of ${want}, ${((Date.now() - t) / 60000).toFixed(0)} minutes`);
}
await b.close(); process.exit(bad ? 1 : 0);
