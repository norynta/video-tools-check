// Runs inside the page. Resolves with what the tool made. No page data leaves the browser.
export const inPage = `
const done = arguments[arguments.length - 1], secs = arguments[0], shot = arguments[1];
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s), t0 = Date.now(), left = () => Date.now() - t0 < secs * 1000;
  while (!q('#fields')?.children.length && left()) await wait(200);
  for (const b of [...document.querySelectorAll('.pickfile button')].filter(b => b.dataset.sample != null || /sample/i.test(b.textContent))) { b.click(); await wait(300); while (/loading/i.test(q('#msg').textContent) && left()) await wait(200); await wait(700); }
  const job = q('.job button'); if (job && document.body.dataset.tool.match(/auto-captions|clip-finder|bleep|subtitle-file/)) { await wait(500); job.click(); await wait(500); while (job.disabled && left()) await wait(300); if (q('#msg').className.includes('err')) throw new Error('listen: ' + q('#msg').textContent); }
  while (q('#make').disabled && left()) { await wait(200); if (q('#msg').className.includes('err')) { await wait(1500); if (q('#make').disabled) throw new Error(q('#msg').textContent); } }
  const a = Date.now(); q('#make').click();
  while (!q('#result .out') && left()) { await wait(250); if (q('#msg').className.includes('err')) throw new Error(q('#msg').textContent); }
  if (!q('#result .out')) throw new Error('time ran out: ' + q('#msg').textContent);
  const took = (Date.now() - a) / 1000, info = q('#result .out p').textContent, m = q('#result .out video'); let d = null;
  if (m) { m.muted = true; m.load(); for (let i = 0; i < 60 && !(m.duration > 0); i++) await wait(100); await m.play().catch(() => {}); for (let i = 0; i < 40 && !(m.currentTime > 0); i++) await wait(100); d = { secs: m.duration, w: m.videoWidth, h: m.videoHeight, plays: m.currentTime > 0 }; m.pause(); if (!(d.secs > 0 && d.w > 0)) throw new Error('the made video does not open: ' + info); }
  return { ok: true, took, info, video: d };
})().then(done, e => done({ ok: false, error: String(e.message || e).slice(0, 300), msg: document.querySelector('#msg')?.textContent }));`;
