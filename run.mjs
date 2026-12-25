import { inPage } from './page.js'; import { writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { existsSync } from 'node:fs'; import { serve } from './serve.mjs';
const [, , where, part = '0/1'] = process.argv, BASE = !process.env.BASE && existsSync('site') ? await serve() : process.env.BASE || 'https://norynta.com/try/video/', [i, n] = part.split('/').map(Number);
const html = await (await fetch(BASE)).text(), only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const all = [...new Set([...html.matchAll(/href="\/try\/video\/([a-z0-9-]+)\/"/g)].map(m => m[1]))].filter(s => !['es', 'pt', 'fr', 'de', 'it', 'id', 'ja', 'ko', 'hi', 'zh'].includes(s)), list = (only || all).filter((_, k) => k % n === i); mkdirSync('shots', { recursive: true });
let open, run, shot, close = async () => {}, again = async () => {}, about = '';
if (/^(safari|ios)$/.test(where)) {
  const { Builder, Capabilities } = await import('selenium-webdriver'); const c = new Capabilities(); c.set('browserName', 'safari');
  if (where === 'ios') { c.set('platformName', 'ios'); c.set('safari:useSimulator', true); c.set('safari:deviceType', 'iPhone'); }
  let d; for (let i = 0; !d; i++) try { d = await new Builder().withCapabilities(c).build(); } catch (e) { if (i > 4) throw e; console.log('Safari did not start, once more'); await new Promise(r => setTimeout(r, 5000)); } await d.manage().setTimeouts({ script: 240000, pageLoad: 90000 }); const k = await d.getCapabilities(); about = `${k.get('browserName')} ${k.get('browserVersion')} ${k.get('platformName') || ''} ${k.get('safari:platformVersion') || ''} ${k.get('safari:deviceName') || ''}`;
  open = u => d.get(u); run = s => d.executeAsyncScript(inPage, s); shot = async f => writeFileSync(f, Buffer.from(await d.takeScreenshot(), 'base64')); close = () => d.quit();
} else {
  const pw = await import('playwright'); let page, b;
  if (where === 'android') { const [dev] = await pw._android.devices(); if (BASE.includes('localhost')) (await import('node:child_process')).execSync('adb reverse tcp:8123 tcp:8123'); // a new browser for every tool: the emulator has little memory
    const begin = async () => { await dev.shell('am force-stop com.android.chrome'); const ctx = await dev.launchBrowser(); page = await ctx.newPage(); }; await begin(); about = `Chrome on ${dev.model()}`; close = () => dev.close(); again = begin; }
  else { b = await (where === 'firefox' ? pw.firefox.launch() : pw.chromium.launch({ channel: where })); page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); about = `${where} ${b.version()}`; close = () => b.close(); }
  open = u => page.goto(u, { waitUntil: 'load', timeout: 90000 }); run = s => page.evaluate(([code, s]) => new Promise(r => new Function(code)(s, null, r)), [inPage, s]); shot = f => page.screenshot({ path: f });
}
console.log(about, list.length, 'tools'); let bad = 0; const rows = [];
for (const [k, s] of list.entries()) { let r; try { if (k) await again(); await open(`${BASE}${s}/`); r = await run(200); } catch (e) { r = { ok: false, error: String(e.message || e).slice(0, 200) }; } if (!r.ok) bad++; await shot(`shots/${where}-${s}.png`).catch(() => {}); const line = `${r.ok ? 'ok  ' : 'FAIL'} ${s}: ${r.ok ? `${r.took.toFixed(1)} s, ${r.info}${r.video ? `, ${r.video.secs.toFixed(1)} s long${r.video.plays ? '' : ', did not play'}` : ''}` : r.error}`; console.log(line); rows.push(line); }
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${about}\n\`\`\`\n${rows.join('\n')}\n\`\`\`\n`);
await close(); process.exit(bad ? 1 : 0);
