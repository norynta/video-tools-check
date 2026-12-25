// Test builds only (CHECK=1): walks through some tools, makes a video in each and prints a line that starts with CHECK.
import { inPage } from '../../page.js';
const LIST = CHECK_LIST, at = +(localStorage.getItem('check') || 0), print = s => console.log('CHECK ' + s), wait = ms => new Promise(r => setTimeout(r, ms));
const go = n => { localStorage.setItem('check', n); if (n >= LIST.length) return print('end'); location.href = `/try/video/${LIST[n]}/index.html`; };
const warn = console.warn; console.warn = (...a) => { warn(...a); if (/new try/.test(a[0])) print('note ' + a.join(' ')); };
addEventListener('load', async () => {
  const slug = document.body.dataset.tool; await wait(1500); if (!slug) { print(`start ${navigator.userAgent.slice(0, 120)} native=${!!window.nativeApp?.talk} tools=${document.querySelectorAll('.reel a').length} frames=${typeof VideoEncoder}`); return go(at < LIST.length ? at : LIST.length); }
  if (slug !== LIST[at]) return go(at);
  try {
    if (slug === 'post-story') { for (let i = 0; i < 50 && !document.querySelector('.job button'); i++) await wait(200); const b = document.querySelector('.job button'), t = Date.now(); b.click(); await wait(500); while (b.disabled && Date.now() - t < 240000) await wait(300); const m = document.querySelector('#msg'); print(`${m.className.includes('err') ? 'FAIL' : 'ok'} voice: ${((Date.now() - t) / 1000).toFixed(1)} s, ${m.textContent}`); }
    const r = await new Promise(ok => new Function(inPage)(200, null, ok)); print(`${r.ok ? 'ok' : 'FAIL'} ${slug}: ${r.ok ? `${r.took.toFixed(1)} s, ${r.info}${r.video ? `, ${r.video.secs.toFixed(1)} s long, plays=${r.video.plays}` : ''}` : r.error}`);
    if (r.ok && slug === 'quiz-video' && /Android/.test(navigator.userAgent)) { const blob = await (await fetch(document.querySelector('.out video').src)).blob(); print(`ok save: ${await window.nativeApp.save(blob, 'check.mp4')}`); }
  } catch (e) { print(`FAIL ${slug}: ${String(e?.message || e).slice(0, 200)}`); }
  go(at + 1);
});
