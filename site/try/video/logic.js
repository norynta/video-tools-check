// Pure logic for the video tools: no page, no network. Tested by scripts/test-video-tools.mjs.
import { T, LANG } from './i18n.js';
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const ease = x => { x = clamp(x, 0, 1); return 1 - (1 - x) ** 3; };
export const back = x => { x = clamp(x, 0, 1); const c = 1.7; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
export const rowsOf = s => String(s ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
export const cells = s => String(s).split(/[|｜]/).map(x => x.trim());
const r2 = x => Math.round(x * 100) / 100;

// Chinese and Japanese are written without spaces, so each sign counts as a word there.
const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}', TOKEN = new RegExp(`[${CJK}][、。，！？ー]*|[^\\s${CJK}]+`, 'gu'), IS = new RegExp(`[${CJK}、。，！？ー]$`, 'u');
export const tokens = s => String(s ?? '').match(TOKEN) || [];
export const join = ws => ws.reduce((s, w) => s + (s && !(IS.test(s) && new RegExp(`^[${CJK}]`, 'u').test(w)) ? ' ' : '') + w, '');

// ---- words and captions. A word is { w, a, b }: text, start and end in seconds.
export function spread(text, a, b) {
  const ws = tokens(text), size = ws.map(w => w.length + 2 + (/[.!?…]$/.test(w) ? 4 : /[,;:]$/.test(w) ? 2 : 0)), sum = size.reduce((x, y) => x + y, 0);
  let t = a;
  return ws.map((w, i) => { const from = t; t += (b - a) * size[i] / sum; return { w, a: from, b: t }; });
}
export function groupWords(words, maxChars = 18, maxGap = 0.6, maxWords = 4) {
  const out = []; let g = [];
  const flush = () => { if (g.length) out.push({ words: g, a: g[0].a, b: g.at(-1).b }); g = []; };
  for (const w of words) {
    if (g.length && (g.length >= maxWords || g.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length > maxChars || w.a - g.at(-1).b > maxGap || /[.!?…。！？]$/.test(g.at(-1).w))) flush();
    g.push(w);
  }
  flush();
  // hold each group until the next one starts, but not across a long pause
  out.forEach((x, i) => { const n = out[i + 1]; x.until = n ? Math.min(n.a, x.b + 0.8) : x.b + 0.4; });
  return out;
}
export const clock = t => { t = Math.max(0, t); const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(2).padStart(5, '0')}`; };
export const toLines = words => groupWords(words, 42, 0.8, 9).map(g => `${clock(g.a)} - ${clock(g.b)} | ${join(g.words.map(w => w.w))}`).join('\n');
export function readTime(s) {
  const p = String(s).trim().replace(',', '.').split(':');
  if (!p.length || p.length > 3 || p.some(x => !/^\d+(\.\d+)?$/.test(x))) return null;
  return p.reduce((n, x) => n * 60 + Number(x), 0);
}
// "0:01.20 - 0:02.90 | text" or a subtitle file (SRT, VTT). Original word times are kept where the words did not change.
export function fromLines(text, orig = []) {
  const out = [], bad = [];
  const add = (a, b, t) => {
    const was = orig.filter(w => w.a >= a - 0.02 && w.b <= b + 0.02), ws = tokens(t);
    if (was.length === ws.length && was.length) ws.forEach((w, i) => out.push({ ...was[i], w })); else out.push(...spread(t, a, b));
  };
  if (/-->/.test(text)) {
    for (const block of String(text).replace(/\r/g, '').split(/\n\s*\n/)) {
      const m = /([\d:.,]+)\s*-->\s*([\d:.,]+)[^\n]*\n([\s\S]+)/.exec(block); if (!m) continue;
      const a = readTime(m[1]), b = readTime(m[2]); if (a == null || b == null || b <= a) { bad.push(block.slice(0, 40)); continue; }
      add(a, b, m[3].replace(/<[^>]*>|\{\\[^}]*\}/g, '').replace(/\n/g, ' '));
    }
  } else for (const l of rowsOf(text)) {
    const m = /^([\d:.,]+)\s*-\s*([\d:.,]+)\s*\|\s*(.*)$/.exec(l), a = m && readTime(m[1]), b = m && readTime(m[2]);
    if (!m || a == null || b == null || b <= a) { bad.push(l.slice(0, 40)); continue; }
    if (m[3]) add(a, b, m[3]);
  }
  return { words: out.sort((x, y) => x.a - y.a), bad };
}
const stamp = (t, sep) => { const ms = Math.round(t * 1000), p = (n, k = 2) => String(n).padStart(k, '0'); return `${p(Math.floor(ms / 36e5))}:${p(Math.floor(ms / 6e4) % 60)}:${p(Math.floor(ms / 1e3) % 60)}${sep}${p(ms % 1000, 3)}`; };
const cues = words => groupWords(words, 42, 0.8, 9);
export const toSrt = words => cues(words).map((g, i) => `${i + 1}\n${stamp(g.a, ',')} --> ${stamp(g.b, ',')}\n${join(g.words.map(w => w.w))}\n`).join('\n');
export const toVtt = words => 'WEBVTT\n\n' + cues(words).map(g => `${stamp(g.a, '.')} --> ${stamp(g.b, '.')}\n${join(g.words.map(w => w.w))}\n`).join('\n');
const SWEAR = 'fuck fucking fucked fucker motherfucker shit shitty bullshit bitch bitches asshole bastard cunt dick piss pissed goddamn'.split(' ');
export const plain = w => w.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
export function bleeps(words, list) {
  const bad = new Set([...rowsOf(String(list || '').replace(/,/g, '\n')).map(plain), ...(list ? [] : SWEAR)]);
  return words.filter(w => bad.has(plain(w.w)));
}
export const mask = w => w.replace(/[\p{L}\p{N}]+/u, m => m[0] + '*'.repeat(Math.max(1, m.length - 1)));
export const swearList = SWEAR.join(', ');

// ---- sound. Loudness is one number (dB) for each 20 ms step.
export const STEP = 0.02;
export function loudness(pcm, rate) {
  const n = Math.round(rate * STEP), out = new Float32Array(Math.ceil(pcm.length / n));
  for (let i = 0; i < out.length; i++) { let s = 0, k = 0; for (let j = i * n; j < Math.min(pcm.length, (i + 1) * n); j++, k++) s += pcm[j] * pcm[j]; out[i] = 10 * Math.log10(s / Math.max(1, k) + 1e-10); }
  return out;
}
export function speechLevel(db, sens = 50) { // between the quiet floor and the loud parts of this recording
  const s = Float32Array.from(db).sort(), q = p => s[Math.floor((s.length - 1) * p)] ?? -60, lo = Math.max(-70, q(0.1)), hi = q(0.9);
  return hi - lo < 6 ? lo - 1 : lo + (hi - lo) * (0.1 + 0.6 * sens / 100);
}
export function keepParts(db, dur, { sens = 40, min = 0.4, pad = 0.1 } = {}) {
  const lim = speechLevel(db, sens), keep = []; let a = -1;
  for (let i = 0; i <= db.length; i++) { const on = i < db.length && db[i] > lim; if (on && a < 0) a = i; else if (!on && a >= 0) { keep.push([a * STEP, i * STEP]); a = -1; } }
  const out = [];
  for (const [x, y] of keep) { if (y - x < 0.06) continue; const p = out.at(-1); if (p && x - p[1] < min) p[1] = y; else out.push([x, y]); }
  const w = out.map(([x, y]) => [Math.max(0, x - pad), Math.min(dur, y + pad)]);
  for (let i = 1; i < w.length; i++) if (w[i][0] < w[i - 1][1]) w[i][0] = w[i - 1][1];
  return w.length ? w : [[0, dur]];
}
export function withWords(parts, words) { // the kept parts, made longer where they would cut into a word
  const all = [...parts, ...words.map(w => [Math.max(0, w.a - 0.04), Math.min(w.b, w.a + 1.2) + 0.06])].sort((x, y) => x[0] - y[0]), out = [];
  for (const [a, b] of all) { const p = out.at(-1); if (p && a <= p[1] + 0.12) p[1] = Math.max(p[1], b); else out.push([a, b]); } return out;
}
export const inPart = (parts, a, b) => parts.map(([x, y]) => [Math.max(a, x), Math.min(b, y)]).filter(([x, y]) => y - x > 0.05);
export function toCut(parts, t) { let at = 0; for (const [a, b] of parts) { if (t >= a && t < b) return at + t - a; at += b - a; } return null; } // where a moment of the file lands, or null if it was cut out
export const strong = w => !!emojiFor(w) || /\d/.test(w); // words the captions show in a second color
export const total = parts => parts.reduce((n, [a, b]) => n + b - a, 0);
export function atCut(parts, t) { for (let i = 0; i < parts.length; i++) { const d = parts[i][1] - parts[i][0]; if (t < d || i === parts.length - 1) return { t: Math.min(parts[i][1] - 1e-3, parts[i][0] + t), i }; t -= d; } return { t: 0, i: 0 }; }
export function cutWords(words, parts) {
  const out = []; let at = 0;
  for (const [a, b] of parts) { for (const w of words) { const m = (w.a + w.b) / 2; if (m >= a && m < b) out.push({ w: w.w, a: at + Math.max(0, w.a - a), b: at + Math.min(b, w.b) - a }); } at += b - a; }
  return out;
}
export function peaks(db, { gap = 1.5, count = 60 } = {}) { // moments that jump above the last second
  const c = [];
  for (let i = 25; i < db.length - 2; i++) { let m = 0; for (let k = i - 25; k < i - 2; k++) m += db[k]; m /= 23; const j = db[i] - m; if (j > 7 && db[i] >= db[i - 1] && db[i] >= db[i + 1]) c.push([i * STEP, j]); }
  c.sort((x, y) => y[1] - x[1]); const out = [];
  for (const x of c) if (out.length < count && out.every(y => Math.abs(y - x[0]) > gap)) out.push(x[0]);
  return out.sort((a, b) => a - b);
}
export function tempo(db) { // beats per minute from how the loudness repeats, and where the first beat is
  const f = new Float32Array(db.length); for (let i = 1; i < db.length; i++) f[i] = Math.max(0, db[i] - db[i - 1]);
  let best = 0, bpm = 120;
  for (let b = 70; b <= 170; b++) { const lag = 60 / b / STEP; let s = 0; for (let i = 0; i + 2 * lag < f.length; i++) s += f[i] * (f[Math.round(i + lag)] + 0.5 * f[Math.round(i + 2 * lag)]); if (s > best) { best = s; bpm = b; } }
  const lag = 60 / bpm / STEP; let off = 0, top = -1;
  for (let o = 0; o < lag; o++) { let s = 0; for (let i = o; i < f.length; i += lag) s += f[Math.round(i)] ?? 0; if (s > top) { top = s; off = o; } }
  return { bpm, offset: off * STEP };
}

// ---- finding clips. A score made from things you can check, never a promise of views.
const STRONG = new Set('never always secret mistake wrong best worst money free stop why how nobody everyone first biggest truth problem crazy hate love lost million thousand died won failed illegal shocking actually'.split(' '));
export function findClips(words, db, dur, len = 30, want = 5) {
  if (!words.length) return [];
  const sent = []; let s = [];
  for (let i = 0; i < words.length; i++) { s.push(words[i]); const n = words[i + 1]; if (!n || /[.!?…]$/.test(words[i].w) || n.a - words[i].b > 0.9 || s.length > 40) { sent.push(s); s = []; } }
  const mean = db.length ? db.reduce((a, b) => a + b, 0) / db.length : -40, all = [];
  for (let i = 0; i < sent.length; i++) {
    let j = i; const a = sent[i][0].a;
    while (j + 1 < sent.length && sent[j + 1].at(-1).b - a <= len) j++;
    const b = sent[j].at(-1).b, d = b - a; if (d < Math.min(len * 0.4, dur * 0.5)) continue;
    const open = sent[i].map(w => plain(w.w)), text = sent[i].map(w => w.w).join(' '), body = sent.slice(i, j + 1).flat(), why = []; let score = 40;
    if (/\?$/.test(text) || /^(why|how|what|who|when|did|do|have|is|are|can)$/.test(open[0])) { score += 14; why.push(T('opens with a question')); }
    if (/\d/.test(text)) { score += 10; why.push(T('a number in the first line')); }
    const st = open.filter(w => STRONG.has(w)); if (st.length) { score += Math.min(14, st.length * 7); why.push(T('strong word: {0}', st[0])); }
    if (open.length <= 12) { score += 6; why.push(T('short first line')); }
    if (/^(and|but|so|because|or|um|uh|like|which|that)$/.test(open[0])) { score -= 14; why.push(T('starts mid-thought')); }
    const pace = body.length / d; if (pace > 2.6) { score += 8; why.push(T('fast talk')); } else if (pace < 1.5) score -= 8;
    let m = 0, n = 0; for (let k = Math.floor(a / STEP); k < Math.min(db.length, b / STEP); k++, n++) m += db[k]; if (n && m / n > mean + 1.5) { score += 8; why.push(T('louder than the rest')); }
    if (/[.!?…]$/.test(body.at(-1).w)) score += 5;
    all.push({ a: Math.max(0, a - 0.1), b: Math.min(dur, b + 0.25), score: clamp(Math.round(score), 1, 99), why, text });
  }
  all.sort((x, y) => y.score - x.score || x.a - y.a); const out = [];
  for (const c of all) if (out.length < want && out.every(o => Math.min(o.b, c.b) - Math.max(o.a, c.a) < 0.25 * (c.b - c.a))) out.push(c);
  return out;
}
export function splitParts(dur, len, db) { // cut near the wished length, at the quietest moment within 3 s
  const out = []; let a = 0; len = Math.max(5, len);
  while (dur - a > len * 1.15) {
    const end = a + len; let b = end;
    if (db?.length) { let q = Infinity; for (let t = Math.max(a + 3, end - 3); t <= end; t += STEP) { const v = db[Math.round(t / STEP)] ?? 0; if (v < q - 0.5) { q = v; b = t; } } }
    out.push([a, b]); a = b;
  }
  out.push([a, dur]); return out;
}

// ---- generated videos
const h = s => { let x = 2166136261; for (const c of String(s)) x = Math.imul(x ^ c.codePointAt(0), 16777619); return x >>> 0; };
export const rand = (seed, i = 0) => { let x = h(seed + ':' + i); x = Math.imul(x ^ (x >>> 15), 2246822507); x = Math.imul(x ^ (x >>> 13), 3266489909); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
export function quiz(text) {
  let last = -1; return rowsOf(text).map((l, n) => { const [q, right, ...wrong] = cells(l); if (!q || !right || !wrong.length) throw new Error(T('Line {0} needs a question, the right answer and at least one wrong answer, with | between them.', n + 1));
    const list = [right, ...wrong.slice(0, 3)].map((t, i) => ({ t, ok: !i, k: rand(l, i) })).sort((a, b) => a.k - b.k); if (list.findIndex(x => x.ok) === last) list.push(list.shift()); last = list.findIndex(x => x.ok); return { q, list }; }); // never the same place twice in a row
}
export function choices(text) {
  return rowsOf(text).map((l, n) => { const [a, b, p] = cells(l); if (!a || !b) throw new Error(T('Line {0} needs two choices with | between them.', n + 1)); const v = p ? parseFloat(p) : null; if (p && !(v >= 0 && v <= 100)) throw new Error(T('Line {0}: the number must be between 0 and 100.', n + 1)); return { a, b, p: v }; });
}
export const chat = text => rowsOf(text).map(l => { const m = /^([^:：]{1,24})(?::\s+|：\s*)(.+)$/.exec(l), who = m?.[1].trim(); return m ? { who, me: /^(me|i)$/i.test(who) || who.toLowerCase() === T('Me').toLowerCase(), text: m[2] } : { note: l }; });
export function num(s) { const m = /^([^\d-]*)(-?[\d,. ]*\d)\s*(.*)$/.exec(String(s ?? '').trim()); if (!m) return null; const raw = m[2].replace(/[, ](?=\d{3}(\D|$))/g, ''), v = Number(raw); return Number.isFinite(v) ? { pre: m[1], v, dec: (raw.split('.')[1] || '').length, post: m[3] ? (/^[%°]/.test(m[3]) ? '' : ' ') + m[3] : '' } : null; }
export const fmt = (v, d = 0) => v.toLocaleString({ zh: 'zh-TW', hi: 'en-IN' }[LANG] || LANG, { minimumFractionDigits: d, maximumFractionDigits: d });
// rows: first row "name, 2019, 2020 ...", then one row for each bar
export function race(rows) {
  if (rows.length < 3 || rows[0].length < 3) throw new Error(T('Paste a table: names in the first column, then one column for each date.'));
  const steps = rows[0].slice(1), bars = rows.slice(1).map(r => ({ name: r[0], v: steps.map((_, i) => { const x = num(r[i + 1])?.v; return x == null ? null : x; }) }));
  for (const b of bars) { if (b.v.every(x => x == null)) throw new Error(T('No numbers for {0}.', b.name || '?')); let last = 0; b.v = b.v.map(x => x == null ? last : (last = x)); }
  return { steps, bars };
}
export function raceAt({ steps, bars }, p) { // p: 0 … steps-1
  const i = clamp(Math.floor(p), 0, steps.length - 1), j = Math.min(i + 1, steps.length - 1), f = p - i;
  const at = (k, x) => bars[k].v[x], rank = x => { const o = bars.map((_, k) => k).sort((a, b) => at(b, x) - at(a, x) || a - b), r = []; o.forEach((k, n) => { r[k] = n; }); return r; };
  const A = rank(i), B = rank(j), g = f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) ** 2;
  return { label: steps[f > 0.5 ? j : i], bars: bars.map((b, k) => ({ name: b.name, k, v: at(k, i) + (at(k, j) - at(k, i)) * f, y: A[k] + (B[k] - A[k]) * g })) };
}
export const HOOKS = ['Stop scrolling if you care about {0}', '3 mistakes people make with {0}', 'What nobody told me about {0}', 'I tried {0} for 30 days', '{0}, explained in 30 seconds', 'Do this before you start with {0}', 'Is {0} worth it?', 'The part of {0} everyone skips', '{0}: beginner or expert?', 'If I had to start {0} again'];
export const hooks = topic => { const t = String(topic || '').trim() || T('your topic'); return HOOKS.map(f => T(f, t)).map(x => x[0].toUpperCase() + x.slice(1)); };
export const targetRate = (mb, secs, audio = 128e3) => Math.max(150e3, Math.floor(mb * 8e6 * 0.94 / secs - audio));

// ---- text for the built-in voice
export function speakable(s) { // the voice reads letters and numbers; signs it does not know are left out or said
  s = String(s).normalize('NFKD').replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|[\u200d\ufe0f♥☆♡©\\]/gu, '').replace(/[–‑—]/g, '-').replace(/[“”„«»]/g, '"').replace(/[‘’´`]/g, "'").replace(/[_\[\]|/#→←<>]/g, ' ').replace(/\s+([,.!?;:'])/g, '$1').replace(/(["'])\1+/g, '$1').replace(/\s+/g, ' ').trim();
  return /[.!?;:,'")\]}…。」』]$/.test(s) ? s : s + '.';
}
export function sentences(text, max = 220) { // short enough for one breath of the voice model
  const out = [];
  for (const s of String(text).replace(/\s+/g, ' ').match(/(?:[^.!?…。！？।؟]|\.(?=\d))+[.!?…。！？।؟]*["'”’)\]」』]*/g) || []) { if (!/[\p{L}\p{N}]/u.test(s)) continue; let cur = ''; for (const part of s.trim().split(/(?<=[,;:])\s|(?<=[、，])/)) { if (cur && cur.length + part.length > max) { out.push(cur); cur = part; } else cur += (cur ? ' ' : '') + part; } if (cur) out.push(cur); }
  return out;
}

// ---- more kinds of video
export const facts = text => rowsOf(text).map((l, n) => { const [q, a, why = ''] = cells(l), low = String(a || '').toLowerCase(), yes = /^(true|t|yes|1)$/.test(low) || low === T('True').toLowerCase(); if (!q || !(yes || /^(false|f|no|0)$/.test(low) || low === T('False').toLowerCase())) throw new Error(T('Line {0} needs a statement, then true or false, with | between them.', n + 1)); return { q, yes, why }; });
export const pairs = (text, what) => rowsOf(text).map((l, n) => { const [a, b] = cells(l); if (!a || !b) throw new Error(T('Line {0} needs two parts with | between them.', n + 1)); return { a, b }; });
export function tiers(text) { return rowsOf(text).slice(0, 24).map((l, n) => { const [name, t] = cells(l), i = 'SABCD'.indexOf(String(t || '').toUpperCase()); if (!name || !t || i < 0) throw new Error(T('Line {0} needs a name and one of the letters S, A, B, C or D, with | between them.', n + 1)); return { name, i }; }); }
export function oddSpot(round, cols, rows, seed) { return Math.floor(rand(seed + '|' + round.a + round.b, 7) * cols * rows); }
// Pictures that fit strong words. Small on purpose: a wrong picture is worse than none.
const EMO = [['💰', 'money cash dollar dollars rich price dinero plata dinheiro argent geld'], ['🔥', 'fire hot crazy fuego fogo feu feuer'], ['❤️', 'love heart amor amour liebe'], ['😱', 'shocking scary shocked miedo medo peur angst'], ['😂', 'funny laugh laughing joke risa rir drole lustig'], ['🧠', 'brain mind think smart cerebro cerveau gehirn'], ['⏰', 'time late clock minutes hours tiempo hora tempo temps heure zeit uhr'], ['🚀', 'fast launch grow growth rocket rapido rapide schnell'], ['🏆', 'win winner won best champion ganar mejor ganhar melhor gagner meilleur gewinnen beste'], ['❌', 'wrong mistake mistakes never error errores erro erreur fehler nie nunca jamais'], ['✅', 'right correct yes correcto certo richtig'], ['🤫', 'secret secrets secreto segredo geheimnis'], ['💡', 'idea ideas tip tips trick consejo dica astuce tipp'], ['🎁', 'free gift gratis regalo presente cadeau geschenk kostenlos'], ['☕', 'coffee cafe kaffee'], ['🍕', 'pizza'], ['🍔', 'food burger comida nourriture essen'], ['🐶', 'dog dogs perro cachorro chien hund'], ['🐱', 'cat cats gato chat katze'], ['🎵', 'music song musica musique musik lied'], ['⚽', 'football soccer futbol futebol fussball'], ['🏠', 'home house casa maison haus'], ['✈️', 'travel flight plane trip viaje viagem voyage reise'], ['📱', 'phone app telefono celular telephone handy'], ['💪', 'strong gym workout fuerte forte stark'], ['😴', 'sleep tired sleeping dormir sommeil schlafen'], ['🌍', 'world earth mundo monde welt'], ['📈', 'views sales growth ventas vendas ventes'], ['👀', 'look watch see mira olha regarde schau'], ['🤯', 'unbelievable insane increible incrivel incroyable unglaublich']].flatMap(([e, w]) => w.split(' ').map(x => [x, e]));
const EMAP = new Map(EMO); export const emojiFor = w => EMAP.get(plain(w).replace(/[\u0300-\u036f]/g, ''));
// Where the movement is: one number (0 left … 1 right) for each step, from small gray pictures. Smooth, so the view never jumps.
export function follow(frames, w, h) {
  const out = []; let last = 0.5;
  for (let i = 0; i < frames.length; i++) { let sum = 0, at = 0; if (i) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.abs(frames[i][y * w + x] - frames[i - 1][y * w + x]); if (d > 12) { sum += d; at += d * (x + 0.5) / w; } } if (sum > w * h * 0.6) last = at / sum; out.push(last); }
  if (out.length > 1) out[0] = out[1]; const n = out.length, one = d => { let v = out[d > 0 ? 0 : n - 1]; for (let k = 0; k < n; k++) { const i = d > 0 ? k : n - 1 - k; v += (out[i] - v) * 0.22; out[i] = v; } }; one(1); one(-1); return out;
}
// Falling balls with names. Same seed, same race. Positions at 30 per second.
export function ballRace(names, seed, { rows = 20, W = 1080 } = {}) {
  const R = names.length > 8 ? 40 : 48, gap = 210, pegs = [], rnd = (() => { let i = 0; return () => rand(seed, i++); })();
  for (let r = 0; r < rows; r++) { const y = 700 + r * gap, n = r % 2 ? 4 : 3; for (let k = 0; k < n; k++) pegs.push({ x: W * (k + 1) / (n + 1) + (rnd() - 0.5) * 50, y: y + (rnd() - 0.5) * 40, r: 26 }); }
  const end = 700 + rows * gap + 200, b = names.map((name, i) => ({ name, x: 120 + (W - 240) * (i % 6 + 0.5) / 6 + rnd() * 20, y: 200 - Math.floor(i / 6) * 130 + rnd() * 30, vx: (rnd() - 0.5) * 200, vy: 0, done: 0 })), frames = [], hits = [], order = []; const dt = 1 / 240; let t = 0;
  for (let f = 0; f < 30 * 60; f++) {
    frames.push(b.map(o => [Math.round(o.x), Math.round(o.y)])); if (order.length === b.length) break;
    for (let s = 0; s < 8; s++) { t += dt;
      for (const o of b) { if (o.done) { o.y += (end + 260 - o.y) * 0.02; continue; } o.vy = Math.min(1500, o.vy + 1500 * dt); o.x += o.vx * dt; o.y += o.vy * dt; if (o.x < R) { o.x = R; o.vx = Math.abs(o.vx) * 0.7; } if (o.x > W - R) { o.x = W - R; o.vx = -Math.abs(o.vx) * 0.7; }
        for (const p of pegs) { const dx = o.x - p.x, dy = o.y - p.y, m = R + p.r; if (Math.abs(dy) > m || dx * dx + dy * dy > m * m) continue; const d = Math.hypot(dx, dy) || 1, nx = dx / d || 0.01, ny = dy / d, v = o.vx * nx + o.vy * ny; o.x = p.x + nx * m; o.y = p.y + ny * m; if (v < 0) { o.vx -= 1.62 * v * nx; o.vy -= 1.62 * v * ny; o.vx += (rnd() - 0.5) * 160; if (v < -260 && (!hits.length || t - hits.at(-1) > 0.09)) hits.push(t); } }
        o.slow = Math.abs(o.vx) + Math.abs(o.vy) < 90 ? (o.slow || 0) + 1 : 0; if (o.slow > 50) { o.vx = (rnd() - 0.5) * 900; o.vy = -260; o.slow = 0; }
        if (o.y > end) { o.done = t; order.push(b.indexOf(o)); } }
      for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const p = b[i], q = b[j]; if (p.done || q.done) continue; const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d >= 2 * R || !d) continue; const nx = dx / d, ny = dy / d, over = (2 * R - d) / 2, v = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny; p.x -= nx * over; p.y -= ny * over; q.x += nx * over; q.y += ny * over; if (v < 0) { p.vx += v * nx * 0.9; p.vy += v * ny * 0.9; q.vx -= v * nx * 0.9; q.vy -= v * ny * 0.9; } }
    }
  }
  b.forEach((o, i) => { if (!order.includes(i)) order.push(i); }); return { frames, pegs, hits, order, end, R, at: b.map(o => o.done), W };
}
// A wheel that slows down and stops in the middle of the chosen slice
export function wheel(n, seed, turns = 6) { const win = Math.floor(rand(seed, 3) * n), slice = Math.PI * 2 / n, stop = turns * Math.PI * 2 - (win + 0.5 + (rand(seed, 4) - 0.5) * 0.6) * slice; return { win, slice, at: p => stop * (1 - (1 - clamp(p, 0, 1)) ** 3) }; }
