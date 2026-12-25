// Everything that is painted. Sizes are for a 1080-wide picture; the engine scales it.
import { clamp, ease, back, groupWords, rand, tokens, join } from './logic.js';
export const LOOKS = {
  night: { name: 'Night', bg: ['#12101f', '#2b1b4d', '#0d3b4f'], ink: '#ffffff', hi: '#ffd23f', card: '#ffffff', on: '#17132b' },
  lime: { name: 'Lime', bg: ['#0c1a12', '#14402a', '#2f5d1e'], ink: '#ffffff', hi: '#c6ff4d', card: '#f4ffe2', on: '#10240f' },
  coral: { name: 'Coral', bg: ['#4a1030', '#b3324a', '#e8743b'], ink: '#ffffff', hi: '#ffe45c', card: '#fff4ec', on: '#3b0f22' },
  ocean: { name: 'Ocean', bg: ['#04263f', '#075e86', '#0b8c8c'], ink: '#ffffff', hi: '#7cf5e0', card: '#effdff', on: '#04263f' },
  paper: { name: 'Paper', bg: ['#f4efe4', '#eadfca', '#f9f6ee'], ink: '#1d1a14', hi: '#d4351c', card: '#1d1a14', on: '#ffffff' },
  mono: { name: 'Black', bg: ['#050505', '#141414', '#0a0a0a'], ink: '#ffffff', hi: '#ff3b5c', card: '#ffffff', on: '#050505' },
  arcade: { name: 'Arcade', bg: ['#0a0620', '#2a0b52', '#7a1fa2'], ink: '#ffffff', hi: '#27f5e4', card: '#ffffff', on: '#1a0838', kind: 'grid', art: '#ff4fd8' },
  sunset: { name: 'Sunset', bg: ['#3a0f5c', '#d13a6b', '#ff8a3d'], ink: '#ffffff', hi: '#ffe45c', card: '#fff6ea', on: '#3a0f3f', kind: 'waves', art: '#ffb35c' },
  candy: { name: 'Candy', bg: ['#ff5fa2', '#ff8fc0', '#8f6bff'], ink: '#ffffff', hi: '#fff27a', card: '#ffffff', on: '#5a1450', kind: 'dots', art: '#ffffff' },
  space: { name: 'Space', bg: ['#02030c', '#0a1030', '#1b2a6b'], ink: '#ffffff', hi: '#8fd3ff', card: '#eef5ff', on: '#0a1030', kind: 'stars', art: '#ffffff' },
  gold: { name: 'Gold', bg: ['#0f0b02', '#2b2006', '#6b4e0c'], ink: '#fffaf0', hi: '#ffcb3d', card: '#fff4d6', on: '#2b2006', kind: 'rays', art: '#ffcb3d' },
  electric: { name: 'Electric', bg: ['#0b2bff', '#2a5bff', '#00b3ff'], ink: '#ffffff', hi: '#e9ff3d', card: '#ffffff', on: '#0a1f9c', kind: 'rays', art: '#ffffff' } };
export const FONTS = { bold: '"Clip Sans"', tall: '"Clip Tall"' };
const REST = ', "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, "Noto Sans", "Noto Sans CJK SC", sans-serif';
export const font = (g, size, fam = 'bold') => { g.font = `${fam === 'tall' ? 400 : 800} ${size}px ${FONTS[fam]}${REST}`; };
export function wrap(g, text, w) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let cur = [];
    for (let t of tokens(para)) {
      if (cur.length && g.measureText(join([...cur, t])).width > w) { out.push(join(cur)); cur = []; }
      while (g.measureText(t).width > w && [...t].length > 1) { let k = [...t].length - 1; while (k > 1 && g.measureText([...t].slice(0, k).join('')).width > w) k--; out.push([...t].slice(0, k).join('')); t = [...t].slice(k).join(''); }
      cur.push(t);
    }
    out.push(join(cur));
  }
  return out;
}
const memo = new Map();
export function fit(g, text, w, h, max = 120, min = 26, fam = 'bold', lead = 1.14) {
  const key = [text, w, h, max, min, fam, lead].join('\u0001'); if (memo.has(key)) return memo.get(key);
  let r; for (let size = max; ; size -= 4) { font(g, size, fam); const lines = wrap(g, text, w); r = { size, lines, lead: size * lead, h: lines.length * size * lead, fam }; if (size <= min || (r.h <= h && !tokens(text).some(x => g.measureText(x).width > w))) break; }
  if (memo.size > 400) memo.clear(); memo.set(key, r); return r;
}
export function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); }
// y is the middle of the block unless top is set
export function text(g, str, { x, y, w, h = 9999, size = 90, min = 26, fam = 'bold', color = '#fff', stroke = 0, bg, pad = 26, align = 'center', top = false, alpha = 1, scale = 1, lead }) {
  if (!str || alpha <= 0) return { h: 0 };
  const f = fit(g, str, w, h, size, min, fam, lead), y0 = top ? y : y - f.h / 2;
  g.save(); g.globalAlpha *= alpha; if (scale !== 1) { const cy = y0 + f.h / 2; g.translate(x, cy); g.scale(scale, scale); g.translate(-x, -cy); }
  font(g, f.size, fam); g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
  f.lines.forEach((l, i) => { const ly = y0 + f.lead * (i + 0.5), lw = g.measureText(l).width;
    if (bg) { g.fillStyle = bg; roundRect(g, align === 'left' ? x - pad : x - lw / 2 - pad, ly - f.lead / 2 - 4, lw + pad * 2, f.lead + 8, 18); g.fill(); }
    if (stroke) { g.strokeStyle = 'rgba(0,0,0,.92)'; g.lineWidth = stroke; g.strokeText(l, x, ly + f.size * 0.04); }
    g.fillStyle = color; g.fillText(l, x, ly + f.size * 0.04); });
  g.restore(); return { h: f.h, top: y0, size: f.size };
}
export function backdrop(g, t, W, H, look, kind = 'glow') {
  const p = LOOKS[look] || LOOKS.night, a = g.createLinearGradient(0, 0, W * 0.4, H); a.addColorStop(0, p.bg[0]); a.addColorStop(1, p.bg[1]); g.fillStyle = a; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) { const r = Math.max(W, H) * (0.34 + 0.12 * rand('r', i)), x = W * (0.5 + 0.5 * Math.sin(t * 0.22 + i * 1.9)), y = H * (0.5 + 0.5 * Math.cos(t * 0.17 + i * 2.6)), c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, p.bg[i % 2 ? 2 : 1] + 'cc'); c.addColorStop(1, p.bg[i % 2 ? 2 : 1] + '00'); g.fillStyle = c; g.fillRect(0, 0, W, H); }
  if (kind === 'glow' && p.kind) { g.save(); ART[p.kind](g, t, W, H, p.art); g.restore(); const s = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.72); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.38)'); g.fillStyle = s; g.fillRect(0, 0, W, H); return; }
  if (kind === 'balls') return balls(g, t, W, H, p); if (kind === 'hop') return hop(g, t, W, H, p); if (kind === 'rings') return rings(g, t, W, H, p);
  g.fillStyle = p.ink; for (let i = 0; i < 26; i++) { const v = 24 + 60 * rand('v', i), y = H - ((t * v + rand('y', i) * H) % (H + 40)) + 20; g.globalAlpha = 0.05 + 0.12 * rand('a', i); g.beginPath(); g.arc(W * rand('x', i) + 20 * Math.sin(t + i), y, 3 + 9 * rand('s', i), 0, 7); g.fill(); } g.globalAlpha = 1;
}
// A moving pattern for each of the livelier looks, quiet enough to read words on
const ART = {
  grid(g, t, W, H, c) { const y0 = H * 0.62, sun = Math.min(W, H) * 0.3, a = g.createLinearGradient(0, y0 - sun * 1.6, 0, y0); a.addColorStop(0, '#ffd23f'); a.addColorStop(1, c); g.globalAlpha = 0.42; g.fillStyle = a; g.beginPath(); g.arc(W / 2, y0 - sun * 0.55, sun, 0, 7); g.fill(); g.globalAlpha = 1; g.fillStyle = '#12082e'; g.fillRect(0, y0, W, H - y0); g.strokeStyle = c; g.lineWidth = 4;
    for (let i = 0; i < 12; i++) { const z = (i + (t * 0.8) % 1) / 12, y = y0 + (H - y0) * z ** 2.4; g.globalAlpha = 0.15 + 0.55 * z; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } g.globalAlpha = 0.45; for (let i = -9; i <= 9; i++) { g.beginPath(); g.moveTo(W / 2 + i * W * 0.05, y0); g.lineTo(W / 2 + i * W * 0.38, H); g.stroke(); } },
  waves(g, t, W, H, c) { for (let k = 0; k < 5; k++) { const y0 = H * (0.52 + 0.11 * k), amp = H * 0.022; g.globalAlpha = 0.16; g.fillStyle = k % 2 ? '#4a1060' : c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= 24; x++) g.lineTo(W * x / 24, y0 + amp * Math.sin(x * 0.42 + t * (0.9 - k * 0.1) + k * 1.7) + amp * 0.6 * Math.sin(x * 0.9 - t * 0.7 + k)); g.lineTo(W, H); g.fill(); } },
  dots(g, t, W, H, c) { const s = 90; g.fillStyle = c; g.globalAlpha = 0.2; g.beginPath(); for (let y = 0, j = 0; y < H + s; y += s, j++) for (let x = (j % 2) * s / 2; x < W + s; x += s) { const r = 5 + 15 * (0.5 + 0.5 * Math.sin(x * 0.004 + y * 0.005 - t * 1.6)); g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.fill(); },
  stars(g, t, W, H, c) { g.strokeStyle = c; g.lineCap = 'round'; for (let i = 0; i < 110; i++) { const a = rand('sa', i) * 6.283, z = (rand('sz', i) + t * (0.1 + 0.1 * rand('sv', i))) % 1, r = Math.max(W, H) * 0.62 * z * z + 20, l = 4 + 60 * z * z; g.globalAlpha = 0.75 * z; g.lineWidth = 1.5 + 5 * z; g.beginPath(); g.moveTo(W / 2 + r * Math.cos(a), H * 0.45 + r * Math.sin(a)); g.lineTo(W / 2 + (r + l) * Math.cos(a), H * 0.45 + (r + l) * Math.sin(a)); g.stroke(); } },
  rays(g, t, W, H, c) { const R = Math.hypot(W, H); g.fillStyle = c; g.globalAlpha = 0.1; g.beginPath(); for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7 + t * 0.12; g.moveTo(W / 2, H * 0.42); g.lineTo(W / 2 + R * Math.cos(a), H * 0.42 + R * Math.sin(a)); g.lineTo(W / 2 + R * Math.cos(a + 0.224), H * 0.42 + R * Math.sin(a + 0.224)); } g.fill(); } };
// Paper pieces from both sides for a right answer. u: seconds since it started
export function confetti(g, u, W, H, seed = 'c') { if (u < 0 || u > 2.4) return; const m = Math.min(W, H) / 1080; g.save(); for (let i = 0; i < 90; i++) { const left = i % 2, r = k => rand(seed + k, i), vx = (left ? 1 : -1) * (260 + 950 * r('x')) * m, vy = -(1100 + 1300 * r('y')) * m, x = (left ? -20 : W + 20) + vx * u, y = H * 0.72 + vy * u + 1350 * m * u * u; g.globalAlpha = clamp((2.4 - u) / 0.5, 0, 1); g.save(); g.translate(x, y); g.rotate(r('a') * 6 + u * (4 + 8 * r('w'))); g.fillStyle = `hsl(${Math.floor(360 * r('h'))} 95% 62%)`; g.fillRect(-15 * m, -8 * m * Math.cos(u * 9 + i), 30 * m, 16 * m * Math.cos(u * 9 + i)); g.restore(); } g.restore(); }
// Big opening words: lines come in one after another, the last one in the bright color
export function opening(g, str, t, W, H, p) {
  const f = fit(g, String(str).toUpperCase(), W * 0.86, H * 0.42, 230, 60, 'tall', 1.14), n = f.lines.length, m = Math.min(W, H) / 1080; f.lines.forEach((l, i) => { const u = (t + 0.16 - 0.05 * i) / 0.32; if (u <= 0) return; const y = H * 0.45 - f.h / 2 + f.lead * (i + 0.5), dx = (1 - ease(u)) * W * (i % 2 ? 0.5 : -0.5); text(g, l, { x: W / 2 + dx, y, w: W, h: f.lead * 1.2, size: f.size, min: f.size, fam: 'tall', color: n > 1 && i === n - 1 ? p.hi : p.ink, alpha: ease(u), scale: 1 + 0.02 * Math.sin(t * 5 + i) }); });
  const w = W * 0.34 * ease((t - 0.35) / 0.4); g.fillStyle = p.hi; roundRect(g, W / 2 - w / 2, H * 0.45 + f.h / 2 + 34 * m, w, 16 * m, 8 * m); g.fill();
}
// Our own calm motion for under a clip: balls that bounce on a line, each at its own pace, in step again every 60 s
function balls(g, t, W, H, p) {
  const n = 12, floor = H * 0.84; g.strokeStyle = p.ink; g.globalAlpha = 0.35; g.lineWidth = 4; g.beginPath(); g.moveTo(W * 0.06, floor + 30); g.lineTo(W * 0.94, floor + 30); g.stroke(); g.globalAlpha = 1;
  for (let i = 0; i < n; i++) { const f = (28 + i) / 60, ph = (t * f) % 1, up = 4 * ph * (1 - ph), x = W * (0.09 + 0.82 * i / (n - 1)); g.fillStyle = `hsl(${(i * 30 + 20) % 360} 90% 62%)`; g.beginPath(); g.arc(x, floor - up * H * 0.62, W * 0.03, 0, 7); g.fill(); const hit = Math.min(ph, 1 - ph); if (hit < 0.06) { g.globalAlpha = 1 - hit / 0.06; g.strokeStyle = g.fillStyle; g.lineWidth = 5; g.beginPath(); g.ellipse(x, floor + 30, W * 0.05, 10, 0, 0, 7); g.stroke(); g.globalAlpha = 1; } }
}
// A ball that hops along an endless path of tiles, seen from above and behind
function hop(g, t, W, H, p) {
  const far = H * 0.24, near = H * 1.02, beat = t * 2.4, step = Math.floor(beat), u = beat - step, lane = i => (rand('lane', i) - 0.5) * 1.5, at = z => { const k = 1 / (1 + z * 0.42); return { y: far + (near - far) * k, k }; };
  for (let i = 11; i >= 0; i--) { const z = i - u, a = at(Math.max(-0.6, z)), b = at(Math.max(-0.6, z + 0.62)), x = lane(step + i), w = 0.15; g.fillStyle = `hsl(${((step + i) * 26) % 360} 85% ${i ? 60 : 72}%)`; g.globalAlpha = clamp((11.5 - z) / 3, 0, 1); g.beginPath(); g.moveTo(W * (0.5 + (x * 0.33 - w) * a.k * 1.5), a.y); g.lineTo(W * (0.5 + (x * 0.33 + w) * a.k * 1.5), a.y); g.lineTo(W * (0.5 + (x * 0.33 + w) * b.k * 1.5), b.y); g.lineTo(W * (0.5 + (x * 0.33 - w) * b.k * 1.5), b.y); g.fill(); } g.globalAlpha = 1;
  const x0 = lane(step), x1 = lane(step + 1), a = at(0.2), bx = W * (0.5 + (x0 + (x1 - x0) * ease(u)) * 0.33 * a.k * 1.5), up = 4 * u * (1 - u) * H * 0.2, r = W * 0.062; g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(bx, a.y - 6, r * (1 - up / H), r * 0.3, 0, 0, 7); g.fill(); g.fillStyle = p.card; g.beginPath(); g.arc(bx, a.y - r - up, r, 0, 7); g.fill(); g.fillStyle = p.hi; g.beginPath(); g.arc(bx - r * 0.3, a.y - r * 1.3 - up, r * 0.28, 0, 7); g.fill();
}
// Rings with a gap that turn while dots run through them
function rings(g, t, W, H, p) {
  const cx = W / 2, cy = H / 2, m = Math.min(W, H) * 0.44; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const r = m * (0.2 + 0.1 * i), a = t * (0.5 + i * 0.07) * (i % 2 ? -1 : 1); g.strokeStyle = `hsl(${(i * 38 + t * 20) % 360} 90% 62%)`; g.lineWidth = m * 0.045; g.beginPath(); g.arc(cx, cy, r, a, a + 5.2); g.stroke(); }
  for (let i = 0; i < 6; i++) { const a = t * 1.7 + i * 1.047, r = m * (0.15 + 0.92 * (0.5 + 0.5 * Math.sin(t * 0.8 + i))); g.fillStyle = p.card; g.beginPath(); g.arc(cx + r * Math.cos(a), cy + r * Math.sin(a), m * 0.04, 0, 7); g.fill(); }
}
export function cover(g, img, x, y, w, h, { zoom = 1, fx = 0.5, fy = 0.5, contain = false, r = 0, flip = false } = {}) {
  if (!img) return; const iw = img.displayWidth || img.naturalWidth || img.width, ih = img.displayHeight || img.naturalHeight || img.height, s = (contain ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih)) * zoom, dw = iw * s, dh = ih * s;
  g.save(); if (r) roundRect(g, x, y, w, h, r); else { g.beginPath(); g.rect(x, y, w, h); } g.clip(); if (flip) { g.translate(2 * x + w, 0); g.scale(-1, 1); } g.drawImage(img, x + (w - dw) * (contain ? 0.5 : fx), y + (h - dh) * (contain ? 0.5 : fy), dw, dh); g.restore();
}
let small; // a blurred copy, made by drawing very small first: works in every browser, unlike canvas filters
export function blurCover(g, img, W, H) { if (!img) return; small ||= document.createElement('canvas'); small.width = 27; small.height = Math.round(27 * H / W); const s = small.getContext('2d'); cover(s, img, 0, 0, small.width, small.height, { zoom: 1.15 }); g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, W, H); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, H); g.restore(); }
export const STYLES = { pop: 'Pop: spoken word in color', box: 'Box: spoken word in a box', grow: 'Grow: spoken word gets bigger', neon: 'Neon: glowing letters', clean: 'Clean: white on dark', one: 'One word at a time',
  hype: 'Hype: tall letters that jump', fill: 'Karaoke: color runs through the words', build: 'Build: words appear as you say them', tiles: 'Tiles: each word on its own card', shine: 'Shine: letters in two colors', big: 'Big word: the strong word fills the screen' };
export const groupsFor = (words, style) => { const [chars, most] = { clean: [34, 7], one: [16, 1], hype: [14, 3], big: [20, 4], build: [24, 5], tiles: [18, 3] }[style] || [16, 3]; return groupWords(words, chars, 0.6, most); };
const TALL = new Set(['hype', 'big']), HOT = '#5cff8f';
export function captions(g, words, t, W, H, { style = 'pop', y = 0.72, look = 'night', groups, u = Math.min(W, H * 0.8) / 1080 } = {}) {
  const gs = groups || groupsFor(words, style), cur = gs.find(x => t >= x.a - 0.03 && t < x.until); if (!cur) return;
  const since = t - cur.a, p = LOOKS[look] || LOOKS.night, hi = look === 'paper' ? '#ffd23f' : p.hi, Y = H * y, S = W * 0.86, up = TALL.has(style), says = w => up ? w.w.toUpperCase() : w.w, str = join(cur.words.map(says));
  const emoji = top => { if (!cur.emoji) return; const k = back(since / 0.22), tilt = 0.12 * Math.sin(since * 7) * Math.exp(-since * 1.6); g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.translate(W / 2, top - 85 * u); g.rotate(tilt); g.scale(k, k); font(g, 130 * u); g.fillStyle = '#fff'; g.fillText(cur.emoji, 0, 0); g.restore(); };
  if (style === 'clean') { emoji(Y - 100 * u); return void text(g, str, { x: W / 2, y: Y, w: S, h: 260 * u, size: 62 * u, bg: 'rgba(0,0,0,.72)', lead: 1.35 }); }
  if (style === 'one') { emoji(Y - 105 * u); return void text(g, str.toUpperCase(), { x: W / 2, y: Y, w: S, h: 260 * u, size: 170 * u, fam: 'tall', color: hi, stroke: 22 * u, scale: 0.8 + 0.2 * back(since / 0.12) }); }
  if (style === 'big') { // the strongest word of the group is huge, the rest is small above and below it
    const n = cur.words.length, k = cur.words.reduce((a, w, i) => (w.key ? 100 : 0) + [...w.w].length > (cur.words[a].key ? 100 : 0) + [...cur.words[a].w].length ? i : a, 0), key = says(cur.words[k]), f = fit(g, key, S, 330 * u, 330 * u, 60 * u, 'tall', 1.08), pre = join(cur.words.slice(0, k).map(says)), post = join(cur.words.slice(k + 1).map(says)), at = cur.words[k].a, small = (x, yy, a) => text(g, x, { x: W / 2, y: yy, w: S, h: 100 * u, size: 84 * u, fam: 'tall', stroke: 16 * u, alpha: ease((t - a) / 0.12) });
    emoji(Y - f.h / 2 - (pre ? 105 : 10) * u); if (pre) small(pre, Y - f.h / 2 - 50 * u, cur.a); if (t >= at - 0.03) text(g, key, { x: W / 2, y: Y, w: S, h: 400 * u, size: f.size, fam: 'tall', color: cur.words[k].key ? HOT : hi, stroke: 26 * u, lead: 1.08, scale: 0.6 + 0.4 * back((t - at) / 0.18) }); if (post && t >= cur.words[k + 1].a) small(post, Y + f.h / 2 + 50 * u, cur.words[k + 1].a); return void n; }
  const f = fit(g, str, S, 330 * u, (up ? 150 : 104) * u, 40 * u, up ? 'tall' : 'bold', style === 'tiles' ? 1.5 : 1.2); emoji(Y - f.h / 2); g.save(); font(g, f.size, f.fam); g.textBaseline = 'middle'; g.lineJoin = 'round'; g.textAlign = 'left';
  const sc = 0.92 + 0.08 * back(since / 0.14); g.translate(W / 2, Y); g.scale(sc, sc); if (style === 'hype') g.rotate(-0.035); g.translate(-W / 2, -Y); let k = 0;
  f.lines.forEach((l, i) => { const ly = Y - f.h / 2 + f.lead * (i + 0.5), ty = ly + f.size * 0.04; let x = W / 2 - g.measureText(l).width / 2, rest = l;
    while (rest && k < cur.words.length) { const q = cur.words[k], w = says(q), at = rest.indexOf(w); if (at < 0) break; x += g.measureText(rest.slice(0, at)).width; const ww = g.measureText(w).width, said = t >= q.a - 0.03, on = t >= q.a && (k === cur.words.length - 1 || t < cur.words[k + 1].a), jump = back((t - q.a) / 0.16), strong = q.key ? HOT : hi;
      const write = (color, line = 18, edge = 'rgba(0,0,0,.92)') => { g.strokeStyle = edge; g.lineWidth = line * u; if (line) g.strokeText(w, x, ty); g.fillStyle = color; g.fillText(w, x, ty); }, turned = (k, fn, dy = 0) => { g.save(); g.translate(x + ww / 2, ly + dy); g.scale(k, k); g.translate(-x - ww / 2, -ly); fn(); g.restore(); };
      if (style === 'box' && on) { g.fillStyle = hi; roundRect(g, x - 14 * u, ly - f.lead * 0.5, ww + 28 * u, f.lead, 18 * u); g.fill(); g.fillStyle = '#111'; g.fillText(w, x, ty); }
      else if (style === 'hype') turned(on ? 1 + 0.07 * jump : 1, () => write(on || q.key ? strong : '#fff', 24), on ? -10 * u * jump : 0);
      else if (style === 'build') { if (said) turned(0.6 + 0.4 * jump, () => write(q.key ? HOT : on ? hi : '#fff')); }
      else if (style === 'tiles') turned(on ? 0.94 + 0.08 * jump : 0.94, () => { g.fillStyle = on ? hi : p.card; roundRect(g, x - 10 * u, ly - f.size * 0.66, ww + 20 * u, f.size * 1.32, 20 * u); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 18 * u; g.shadowOffsetY = 6 * u; g.fill(); g.shadowColor = 'transparent'; g.fillStyle = on ? '#111' : p.on; g.fillText(w, x, ty); });
      else if (style === 'fill') { write('#fff'); const part = clamp((t - q.a) / Math.max(0.08, q.b - q.a), 0, 1); if (part > 0) { g.save(); g.beginPath(); g.rect(x - 2, ly - f.lead, ww * part + 2, f.lead * 2); g.clip(); g.fillStyle = strong; g.fillText(w, x, ty); g.restore(); } }
      else if (style === 'shine') turned(on ? 1.06 : 1, () => { const c = g.createLinearGradient(0, ly - f.size * 0.45, 0, ly + f.size * 0.45); c.addColorStop(0, on ? '#fff' : hi); c.addColorStop(0.55, on ? hi : '#fff'); c.addColorStop(1, on ? hi : '#fff'); write(c, 22, 'rgba(12,8,30,.95)'); });
      else turned(style === 'grow' && on ? 1.09 : 1, () => { if (style === 'neon') { g.shadowColor = hi; g.shadowBlur = 34 * u; } write((style === 'pop' || style === 'grow') && on ? hi : style === 'neon' && !on ? hi : '#fff', style === 'neon' ? 10 : 18, style === 'neon' ? 'rgba(10,8,30,.9)' : undefined); });
      x += ww; rest = rest.slice(at + w.length); k++; } });
  g.restore();
}
export const bar = (g, p, W, H, look) => { const c = (LOOKS[look] || LOOKS.night).hi; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, W, 14); g.fillStyle = c; g.fillRect(0, 0, W * clamp(p, 0, 1), 14); };
export function headline(g, str, t, W, H, { y = 0.17, look = 'night', secs = 0 } = {}) { if (!str || (secs && t > secs)) return; const k = secs ? clamp((secs - t) / 0.25, 0, 1) : 1, p = LOOKS[look] || LOOKS.night; text(g, str, { x: W / 2, y: H * y, w: W * 0.8, h: H * 0.2, size: Math.min(W, H) * 0.074, color: p.on, bg: p.card, alpha: k, scale: 0.85 + 0.15 * back(t / 0.25), lead: 1.3 }); }
export function mark(g, W, H) { const u = Math.min(W, H) / 1080; text(g, 'made with norynta.com/video', { x: W / 2, y: H - 46 * u, w: W * 0.9, size: 30 * u, color: '#fff', bg: 'rgba(0,0,0,.5)', pad: 16 * u }); }
export { ease, back };
