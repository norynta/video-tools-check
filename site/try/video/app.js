import { $, el, track, start } from '../kit.js';
import { active, offer } from '../pass.js';
import { TOOLS } from './tools.js';
import * as E from './engine.js';
import * as L from './logic.js';
import * as D from './draw.js';
import { parseCsv, copyButton } from '../kit.js';
import { T, LANG, ready } from './i18n.js';
import { tr, ideaBox } from './trends.js';
await ready();
// The phone app sets window.nativeApp before this file runs: { pro, talk, share, save, offer }
const native = window.nativeApp || {};
const slug = document.body.dataset.tool, tool = TOOLS[slug], cv = $('#cv'), pro = active() || !!native.pro, FREE = 60, MOST = 600, HEAR = pro ? 3600 : 180;
const v = {}, nodes = {}; let scenes = [], pick = 0, at = 0, halt = null, busy = false, turn = 0, stopNow = false, files = null, idea = null;
const say = (t, bad) => { const m = $('#msg'); m.textContent = t || ''; m.className = bad ? 'msg err' : 'msg'; };
const words = e => String(e?.message || e || T('Something went wrong.')).replace(/^Error: /, '');

// ---- what the tools may use
const Msg = a => typeof a === 'string' ? a : T(a[0], ...a.slice(1).map(x => typeof x === 'string' && x[0] === '~' ? T(x.slice(1)) : x));
let worker, n = 0; const waiting = new Map();
function ai(job, a, move = []) {
  if (!worker) { worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data: d }) => { const w = waiting.get(d.id); if (!w) return; if (d.say) return say(Msg(d.say)); waiting.delete(d.id); d.error ? w.no(new Error(/fetch|network|load/i.test(d.error) ? T('The model did not load. Check your connection and try again.') : d.error)) : w.ok(d.done); }; worker.onerror = () => { for (const w of waiting.values()) w.no(new Error(T('This browser could not start the model. Try a current Chrome, Edge or Safari.'))); waiting.clear(); worker = null; }; }
  return new Promise((ok, no) => { const id = ++n; waiting.set(id, { ok, no }); worker.postMessage({ id, job, ...a }, move); });
}
const heard = new WeakMap(), io = {
  open: f => { if (!f) throw new Error(T('Choose a file first, or try our sample.')); return E.open(f); },
  all: async l => Promise.all((l || []).map(async f => { const m = await E.open(f); if (m.kind !== 'image') throw new Error(T('{0} is not a photo.', m.name)); return m; })), csv: parseCsv,
  loud: async m => m.db ||= L.loudness(await E.voice16(m, say), 16000),
  listen: async (f, o) => { const m = await io.open(f), key = o.lang + !!o.better, box = heard.get(m) || {}; heard.set(m, box); if (box[key]) return box[key]; const pcm = await E.voice16(m, say); if (m.dur > HEAR) io.short = T('Only the first {0} minutes were written down.', HEAR / 60) + (pro ? '' : ' ' + T('The pass covers a whole hour.')); const part = pcm.slice(0, HEAR * 16000); return (box[key] = (await ai('listen', { pcm: part, lang: o.lang, better: !!o.better }, [part.buffer])).words); },
  say_: say,
  // items: [{ text, voice }] in one language. Gives back a sound with its word times for each.
  talk: async (items, lang) => { const max = pro ? 4000 : 900, all = items.reduce((n, x) => n + x.text.length, 0); if (!items.length) return []; if (all > max) throw new Error(pro ? T('The built-in voice reads up to {0} letters at a time.', max) : T('The built-in voice reads up to {0} letters at a time. The pass raises this to 4,000.', max)); return native.talk ? native.talk(items, lang, a => say(Msg(a))) : ai('talk', { items: items.map(({ text, voice }) => ({ text, voice })), lang }); } };

// ---- fields
const clearLines = f => { if (f.k === 'file' && nodes.lines && tool.fields.some(x => x.type === 'job')) v.lines = nodes.lines.value = ''; if (f.k === 'file' && slug === 'auto-captions') v.title = nodes.title.value = ''; }; // captions of the last video
const refresh = (wait = 300) => { clearTimeout(refresh.t); refresh.t = setTimeout(build, wait); };
async function sampleFile(name, type) { const r = await fetch(`/try/video/${name}`); if (!r.ok) throw new Error(T('The sample did not load.')); return new File([await r.blob()], name, { type }); }
function record(f) { // for the maker's own voice
  let rec, tracks; const b = el('button', { type: 'button', class: 'btn secondary small', text: T('Record now') });
  b.onclick = async () => { if (rec) return rec.stop(); try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); tracks = s.getTracks(); const got = []; rec = new MediaRecorder(s); rec.ondataavailable = e => got.push(e.data); rec.onstop = () => { tracks.forEach(t => t.stop()); const type = rec.mimeType.split(';')[0]; rec = null; b.textContent = T('Record again'); v[f.k] = new File(got, `recording.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type }); say(T('Recording added.')); refresh(0); }; rec.start(); b.textContent = T('Stop'); say(T('Recording. Read your script aloud.')); } catch { rec = null; say(T('The microphone did not open. Allow it for this page, or add a file.'), 1); } };
  return b;
}
// Caption styles and colors are chosen from small live pictures. The chosen one moves.
const PICTURE = {
  style: { w: 900, h: 420, draw: (g, x, t) => { D.backdrop(g, 2, 900, 420, v.look || 'night'); const words = L.spread(T('Make people stop'), 0.1, 1.9); words.at(-1).key = true; D.captions(g, words, t % 2.2, 900, 420, { style: x, look: v.look || 'night', y: x === 'big' ? 0.58 : 0.5, u: x === 'big' ? 0.7 : 0.92 }); } },
  look: { w: 1080, h: 1080, draw: (g, x, t) => { const p = D.LOOKS[x]; D.backdrop(g, t + 2, 1080, 1080, x); D.text(g, 'Aa', { x: 540, y: 420, w: 900, size: 400, fam: 'tall', color: p.hi }); g.fillStyle = p.card; D.roundRect(g, 190, 760, 700, 150, 50); g.fill(); g.fillStyle = p.on; D.roundRect(g, 290, 815, 500, 40, 20); g.fill(); } } };
function pictures(f) {
  const q = PICTURE[f.k], k = f.k === 'style' ? 0.3 : 0.14, items = f.options.map(([x, t]) => { const [name, ...more] = T(t).split(/[:：]/), about = more.join(':').trim() || name, wide = q.w * k, high = q.h * k, c = el('canvas', { width: wide, height: high, 'aria-hidden': 'true' }); return { x, c, b: el('button', { type: 'button', role: 'radio', title: about, onclick: () => choose(x) }, c, el('span', { text: name })) }; });
  const paint = (i, t) => { const g = i.c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); q.draw(g, i.x, t); }, all = () => items.forEach(i => paint(i, 1.5)), mark = () => items.forEach(i => i.b.setAttribute('aria-checked', String(i.x === v[f.k])));
  const choose = x => { v[f.k] = x; mark(); refresh(0); for (const r of redraw) r(); }, box = el('div', { class: 'pics ' + f.k, role: 'radiogroup', 'aria-label': f.label }, ...items.map(i => i.b)); v[f.k] = f.def || f.options[0][0]; mark(); redraw.push(all);
  let seen = false; new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; }).observe(box); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(() => { if (!seen || busy || halt || document.hidden) return; const i = items.find(i => i.x === v[f.k]); if (i) paint(i, performance.now() / 1000); }, 80);
  return el('div', { class: 'picks' }, el('span', { text: f.label }), box);
}
const redraw = [];
function field(o) {
  const f = { ...o, label: T(o.label), hint: o.hint && T(o.hint), unit: o.unit && (o.unit[0] === ' ' ? ' ' : '') + T(o.unit).trim(), def: typeof o.def === 'string' && !o.raw && !o.options ? T(o.def) : o.def };
  if (o.own || o.k === 'lang') if (!o.fix && o.options.some(x => x[0] === LANG)) f.def = LANG; // the page's own language first
  const set = x => { v[f.k] = x; refresh(); }; let node;
  if (f.type === 'job') { const b = el('button', { type: 'button', class: f.main ? 'btn' : 'btn secondary', text: f.label }); b.onclick = async () => { if (busy) return; busy = true; b.disabled = true; stopPlay(); io.short = ''; try { const r = await f.run(v, io); Object.assign(v, r); for (const k in r) if (nodes[k]) { if (nodes[k].type === 'checkbox') nodes[k].checked = r[k]; else nodes[k].value = r[k]; } say(io.short || T('Done.')); track('try_use'); busy = false; await build(true); } catch (e) { say(words(e), 1); } busy = false; b.disabled = false; }; return el('div', { class: 'btns job' }, b, f.voice ? el('span', { class: 'src', text: T('An AI voice. Say so when you post: TikTok and YouTube have a switch for it.') }) : null); }
  if (f.type === 'pick') { const box = el('div', { class: 'tabs' }), draw = () => box.replaceChildren(...f.from(v).map(t => el('button', { type: 'button', text: t, onclick: () => { v[f.k] = t; nodes[f.k].value = t; refresh(0); } }))); draw(); nodes.topic?.addEventListener('input', draw); return el('div', {}, el('p', { class: 'src', text: f.label }), box); }
  if (f.type === 'check') { node = el('input', { type: 'checkbox' }); node.checked = v[f.k] = !!f.def; node.onchange = () => set(node.checked); nodes[f.k] = node; return el('label', { class: 'check' }, node, f.label); }
  if (f.type === 'range') { const out = el('b'), show = () => { out.textContent = v[f.k] + (f.unit || ''); }; node = el('input', { type: 'range', min: f.min, max: f.max, step: 1 }); node.value = v[f.k] = f.def; show(); node.oninput = () => { set(+node.value); show(); }; nodes[f.k] = node; return el('label', {}, el('span', {}, f.label + ': ', out), node); }
  if (f.type === 'select' && PICTURE[f.k]) return pictures(f);
  if (f.type === 'select') { node = el('select', {}, ...f.options.map(([x, t]) => el('option', { value: x, text: o.own ? t : T(t) }))); if (f.def) node.value = f.def; v[f.k] = node.value; node.onchange = () => set(node.value); }
  else if (/^files?$|^textfile$/.test(f.type)) {
    node = el('input', { type: 'file', accept: f.accept, multiple: f.type === 'files' }); node.onchange = async () => { const l = [...node.files]; if (!l.length) return; if (f.type === 'textfile') { v[f.into] = nodes[f.into].value = await l[0].text(); return refresh(0); } if (f.type === 'files' && l.length > f.max) say(T('Only the first {0} photos are used.', f.max)); v[f.k] = f.type === 'files' ? l.slice(0, f.max) : l[0]; delete v.words; clearLines(f); refresh(0); };
    const more = []; if (f.sample) more.push(el('button', { type: 'button', class: 'btn secondary small', 'data-sample': '', text: T('Try our sample'), onclick: async () => { say(T('Loading the sample')); try { v[f.k] = f.type === 'files' ? await Promise.all((slug === 'product-video' ? ['tote.webp'] : ['photo-1.webp', 'photo-2.webp', 'photo-3.webp', 'photo-4.webp']).map(x => sampleFile(x, 'image/webp'))) : await sampleFile('sample.mp4', 'video/mp4'); delete v.words; clearLines(f); say(''); refresh(0); } catch (e) { say(words(e), 1); } } })); if (f.k === 'own' && navigator.mediaDevices && window.MediaRecorder) more.push(record(f));
    nodes[f.k] = node; return el('div', { class: 'pickfile' }, el('label', {}, f.label, node), f.hint ? el('p', { class: 'src', text: f.hint }) : null, more.length ? el('div', { class: 'btns' }, ...more) : null);
  } else { node = f.type === 'area' ? el('textarea', { rows: f.rows, maxlength: f.max, class: f.mono ? 'data' : '', spellcheck: f.mono ? 'false' : 'true' }) : el('input', { maxlength: f.max, autocomplete: 'off' }); node.value = v[f.k] = f.def || ''; node.oninput = () => set(node.value); }
  nodes[f.k] = node; return el('label', {}, f.label, node, f.hint ? el('span', { class: 'src', text: f.hint }) : null);
}
// Today's searches turned into ready text for this tool
function useIdea(x) { idea = x; const got = tool.idea(x); for (const [k, val] of Object.entries(got)) if (val && nodes[k]) { v[k] = nodes[k].value = val; } delete v.said; say(T('Filled in from what people search today. An AI wrote it, so check the facts and change it to your own words.')); refresh(0); }
const look = new Set(['look', 'shape', 'style', 'music', 'y', 'mode', 'pos', 'fx', 'fy', 'dark', 'motion', 'emo', 'tag', 'pace', 'bar', 'cutq', 'zoomp', 'sfx']);
const order = tool.fields, box = $('#fields'), later = order.filter(f => look.has(f.k)); for (const f of order) if (!later.includes(f)) box.append(field(f)); // "pick" reads the topic, so order matters
if (later.length) box.append(el('h2', { text: T('Look and sound') }), el('div', { class: 'row' }, ...later.map(field)));
if (tool.idea) ideaBox($('#trend'), useIdea, tool.idea);

// ---- preview
const scene = () => scenes[pick];
function frame() { const s = scene(), k = Math.min(1, (pro ? 1080 : 720) / Math.min(s.W, s.H)); cv.width = Math.round(s.W * k); cv.height = Math.round(s.H * k); cv.style.aspectRatio = `${s.W} / ${s.H}`; cv.classList.toggle('wide', s.W > s.H); }
async function show(t = at) { const s = scene(); if (!s?.draw) return; at = L.clamp(t, 0, Math.max(0, s.dur - 0.02)); const mine = ++show.n, f = await E.still(s, at); if (mine === show.n && !halt) E.paint(cv, s, at, f, !pro && !tool.files); $('#seek').value = at / s.dur * 1000; $('#time').textContent = s.dur > 0.2 ? `${L.clock(at).slice(0, -3)} / ${L.clock(s.dur).slice(0, -3)}` : ''; } show.n = 0;
async function build(first) {
  const mine = ++turn; stopPlay(); const missing = tool.fields.find(f => f.need && (!v[f.k] || v[f.k].length === 0)); if (missing || busy) return;
  try {
    const r = await tool.build(v, io); if (mine !== turn) return; files = r.files || null; scenes = Array.isArray(r) ? r : [r]; pick = Math.min(pick, scenes.length - 1); drawPicks();
    const s = scene(); if (s.draw) { frame(); $('#stage').classList.add('ready'); await show(first === true ? Math.min(at, s.dur) : at || Math.min(1.2, s.dur * 0.3)); } $('#play').hidden = $('#seek').hidden = !s.draw || s.dur < 0.2; note(); $('#make').disabled = false; if (!io.short && $('#msg').className.includes('err')) say('');
  } catch (e) { if (mine === turn) { $('#make').disabled = true; $('#note').textContent = ''; say(words(e), 1); } }
}
function note() { const s = scene(), long = !pro && !tool.picture && !tool.files && s.dur > FREE + 0.5; $('#note').textContent = s.note || ''; const o = $('#offer'); o.replaceChildren(); if (pro || tool.files) return; o.append((native.offer || offer)(long ? T('This video is {0} long. Free videos stop after 1 minute.', L.clock(s.dur).slice(0, -3)) : tool.picture ? T('Free pictures carry a small line of text at the bottom.') : T('Free: 720p with a small line of text at the bottom. The pass gives 1080p without it.'))); tr(o); }
function drawPicks() { const b = $('#scenes'); b.replaceChildren(); if (scenes.length < 2) return; b.append(...scenes.map((s, i) => el('button', { type: 'button', text: s.name, 'aria-pressed': String(i === pick), onclick: () => { if (busy) return; stopPlay(); pick = i; at = Math.min(1, s.dur / 3); drawPicks(); frame(); show(); note(); } }))); }
function stopPlay() { if (halt) { halt(); halt = null; } $('#play').textContent = T('Play'); }
$('#play').onclick = () => { if (busy || !scene()?.draw) return; if (halt) { stopPlay(); return show(); } const s = scene(); if (at > s.dur - 0.3) at = 0; show.n++; track('try_use'); $('#play').textContent = T('Pause'); halt = E.play(cv, s, !pro && !tool.files, at, t => { at = Math.min(t, s.dur); $('#seek').value = at / s.dur * 1000; $('#time').textContent = `${L.clock(at).slice(0, -3)} / ${L.clock(s.dur).slice(0, -3)}`; }, e => { halt = null; $('#play').textContent = T('Play'); if (e) say(words(e), 1); }); };
$('#seek').oninput = () => { stopPlay(); if (scene()) show($('#seek').value / 1000 * scene().dur); };

// ---- result
const fileOf = (blob, name) => new File([blob], name, { type: blob.type });
const canShare = f => !!native.share || (!!navigator.canShare?.({ files: [f] }));
async function save(blob, name) { track('try_export'); if (native.save) return say(T(await native.save(blob, name))); const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
async function share(blob, name, text) { track('try_export'); try { await navigator.clipboard?.writeText(text); } catch { /* the caption can still be copied by hand */ } try { if (native.share) await native.share(blob, name, text); else await navigator.share({ files: [fileOf(blob, name)] }); } catch (e) { if (e.name !== 'AbortError') say(words(e), 1); } }
const title = s => `${slug}${s.id != null ? '-' + s.id : ''}`;
// What to write under the video, and the way to each app
const PLACES = [['TikTok', 'https://www.tiktok.com/upload'], ['YouTube', 'https://www.youtube.com/upload'], ['Instagram', 'https://www.instagram.com/'], ['Facebook', 'https://www.facebook.com/reels/create'], ['X', 'https://x.com/compose/post'], ['LinkedIn', 'https://www.linkedin.com/feed/']];
const firstWords = () => { const t = v.title || v.text || v.script || v.quote || ''; return String(t).split(/\n|\|/)[0].trim().slice(0, 140); };
let caption = null; function posting(blob, name) {
  const box = el('textarea', { rows: 3, id: 'caption' }); box.value = caption ?? [idea?.caption || firstWords(), (idea?.tags || []).map(t => '#' + t.replace(/^#|\s/g, '')).join(' ')].filter(Boolean).join('\n'); box.oninput = () => { caption = box.value; };
  const f = fileOf(blob, name), phone = canShare(f);
  return el('div', { class: 'post panel' }, el('h3', { text: T('Post it') }), el('label', {}, T('Caption and hashtags'), box), el('div', { class: 'btns' }, phone ? el('button', { type: 'button', class: 'btn', text: T('Share to an app'), onclick: () => share(blob, name, box.value) }) : null, copyButton(() => box.value, T('Copy the caption'))),
    el('p', { class: 'src', text: phone ? T('Pick TikTok, YouTube, Instagram or any app on your device. The caption is copied, so you can paste it there.') : T('Save the video first, then open the app and add the file:') }), phone ? null : el('p', {}, ...PLACES.flatMap(([n, u], i) => [i ? ' · ' : '', el('a', { href: u, target: '_blank', rel: 'noopener', text: n })])), el('p', { class: 'src', text: T('Add a sound that is popular in the app at low volume: it is licensed there, and it helps people find you.') }));
}
const urls = []; function result(list) { while (urls.length) URL.revokeObjectURL(urls.pop()); const last = list.at(-1); $('#result').replaceChildren(el('h2', { text: list.length > 1 ? T('Your files') : T('Ready') }), ...list.map(([name, blob, info]) => { const u = URL.createObjectURL(blob); urls.push(u); return el('div', { class: 'out' }, /^video/.test(blob.type) ? el('video', { src: u, controls: true, playsinline: true }) : /^image/.test(blob.type) ? el('img', { src: u, alt: name }) : null, el('div', {}, el('p', { text: `${name}${info ? ', ' + info : ''}` }), el('button', { type: 'button', class: 'btn', text: T('Save'), onclick: () => save(blob, name) }), list.length > 1 && canShare(fileOf(blob, name)) ? el('button', { type: 'button', class: 'btn secondary', text: T('Share'), onclick: () => share(blob, name, $('#caption')?.value || '') }) : null)); }), /^video/.test(last[1].type) ? posting(last[1], last[0]) : ''); $('#result').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
const png = async s => { const c = document.createElement('canvas'); c.width = s.W; c.height = s.H; E.paint(c, s, 0, await E.still(s, 0), !pro); return new Promise(r => c.toBlob(r, 'image/png')); };
async function one(s, tag) {
  const max = pro ? MOST : FREE, cut = s.dur > max ? { ...s, dur: max, mixed: null } : s; const r = await E.make(cut, { free: !pro, short: pro || s.own ? 1080 : 720, stop: () => stopNow, onProgress: (p, t) => say(tag + t) }); if (!r) return null;
  return [`${title(s)}.mp4`, r.blob, `${r.w} × ${r.h}, ${(r.blob.size / 1e6).toFixed(1)} MB${r.codec === 'avc' ? '' : '. ' + T('Your browser cannot write H.264, so some apps may not accept this file')}`];
}
async function run(list) {
  if (busy) { stopNow = true; return; } if (!E.able()) return say(T('This browser cannot make videos. Use a current Chrome, Edge, Firefox or Safari 26 or newer.'), 1);
  stopPlay(); say(T('Starting')); busy = true; stopNow = false; const b = $('#make'), was = b.textContent, t0 = performance.now(); let lock; try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not needed */ }
  try { if (tool.files) result(files.map(([name, t]) => [name, new Blob([t], { type: 'text/plain;charset=utf-8' })])); else if (tool.picture) result(await Promise.all(scenes.map(async s => [`${title(s)}.png`, await png(s)]))); else { b.textContent = T('Stop'); const out = []; for (const [i, s] of list.entries()) { const r = await one(s, list.length > 1 ? T('{0} of {1}.', i + 1, list.length) + ' ' : ''); if (!r) break; out.push(r); result(out); } } say(stopNow ? T('Stopped.') : tool.files || tool.picture ? T('Done.') : T('Done in {0} seconds.', Math.round((performance.now() - t0) / 1000))); track('try_use'); } catch (e) { say(words(e), 1); }
  lock?.release?.().catch(() => {}); busy = false; b.textContent = was; show();
}
$('#make').onclick = () => run([scene()]);
if (['clip-finder', 'video-splitter'].includes(slug)) { const all = $('#all'); all.hidden = false; all.onclick = () => { if (scenes.length < 2) return say(T('There is only one clip.')); if (!pro) return $('#offer').replaceChildren((native.offer || offer)(T('The pass makes all clips in one go. Free: one clip at a time.'))), tr($('#offer')); run(scenes); }; }
addEventListener('beforeunload', e => { if (busy) e.preventDefault(); });
if (!E.able()) say(T('You can look around, but this browser cannot make videos. Use a current Chrome, Edge, Firefox or Safari 26 or newer.'), 1);
Promise.all(['800 40px "Clip Sans"', '400 40px "Clip Tall"'].map(f => document.fonts.load(f))).catch(() => {}).then(() => { redraw.forEach(r => r()); build(); });
if (native.pro === undefined) { start('video-' + slug); tr($('#ask')); }
if (!window.nativeApp && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/try/video/sw.js').catch(() => {});
