// Makes real videos in Chrome, saves them and one sheet of frames for each: node film.mjs "quiz-video auto-captions"
import { serve } from './serve.mjs'; import { writeFileSync, mkdirSync, existsSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { chromium } from 'playwright';
const BASE = existsSync('site') ? await serve() : 'https://norynta.com/try/video/', b = await chromium.launch({ channel: 'chrome' }); mkdirSync('shots', { recursive: true }); let bad = 0;
for (const s of process.argv[2].split(' ')) {
  const t0 = Date.now(), p = await b.newPage({ viewport: { width: 1000, height: 1500 } }); p.on('pageerror', e => { bad++; console.log(s, 'page error', e.message); });
  const err = async () => { if (await p.$eval('#msg', x => x.className.includes('err'))) throw new Error(await p.$eval('#msg', x => x.textContent)); };
  try {
    await p.goto(`${BASE}${s}/`); await p.waitForSelector('#fields label');
    for (const x of await p.$$('[data-sample]')) { await x.click(); await p.waitForTimeout(1500); }
    if (s === 'auto-captions') { await p.setInputFiles('.pickfile input[multiple]', ['site/try/video/tote.webp', 'site/try/video/thumbs/tier-list.webp']); await p.click('.pics.style button:nth-child(7)'); }
    if (await p.$('.job button')) { await p.click('.job button'); await p.waitForTimeout(300); await p.waitForFunction(() => !document.querySelector('.job button').disabled, null, { timeout: 240000 }); await err(); await p.waitForTimeout(500); }
    if (await p.$('.pics')) { await p.$eval('.pics', x => x.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); } await p.screenshot({ path: `shots/${s}-page.png` });
    await p.waitForFunction(() => !document.querySelector('#make').disabled, null, { timeout: 60000 }); await p.click('#make');
    await p.waitForFunction(() => document.querySelector('#result .out') || document.querySelector('#msg').className.includes('err'), null, { timeout: 240000 }); await err();
    const u = await p.evaluate(async () => { const r = new FileReader(), f = await (await fetch(document.querySelector('#result .out video').src)).blob(); return new Promise(ok => { r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(f); }); });
    writeFileSync(`shots/${s}.mp4`, Buffer.from(u, 'base64')); const secs = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `shots/${s}.mp4`]).toString();
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `shots/${s}.mp4`, '-vf', `fps=${(16 / secs).toFixed(4)},scale=240:-2,tile=8x2`, '-frames:v', '1', `shots/${s}-sheet.png`]);
    console.log('ok', s, secs.toFixed(1) + ' s long', ((Date.now() - t0) / 1000).toFixed(0) + ' s to make;', await p.$$eval('#fields textarea, #fields input[maxlength]', l => l.map(x => x.value.slice(0, 160)).join(' // ')));
  } catch (e) { bad++; console.log('FAIL', s, String(e.message).slice(0, 300)); await p.screenshot({ path: `shots/${s}-fail.png` }).catch(() => {}); }
  await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);
