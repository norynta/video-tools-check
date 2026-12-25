// Everything that is painted. Sizes are for a 1080-wide picture; the engine scales it.
import { clamp, ease, back, groupWords, rand, tokens, join } from './logic.js';
export const LOOKS = {
  night: { name: 'Night', bg: ['#12101f', '#2b1b4d', '#0d3b4f'], ink: '#ffffff', hi: '#ffd23f', card: '#ffffff', on: '#17132b' },
  lime: { name: 'Lime', bg: ['#0c1a12', '#14402a', '#2f5d1e'], ink: '#ffffff', hi: '#c6ff4d', card: '#f4ffe2', on: '#10240f' },
  coral: { name: 'Coral', bg: ['#4a1030', '#b3324a', '#e8743b'], ink: '#ffffff', hi: '#ffe45c', card: '#fff4ec', on: '#3b0f22' },
  ocean: { name: 'Ocean', bg: ['#04263f', '#075e86', '#0b8c8c'], ink: '#ffffff', hi: '#7cf5e0', card: '#effdff', on: '#04263f' },
  paper: { name: 'Paper', bg: ['#f4efe4', '#eadfca', '#f9f6ee'], ink: '#1d1a14', hi: '#d4351c', card: '#1d1a14', on: '#ffffff' },
  mono: { name: 'Black', bg: ['#050505', '#141414', '#0a0a0a'], ink: '#ffffff', hi: '#ff3b5c', card: '#ffffff', on: '#050505' } };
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
  if (kind === 'balls') return balls(g, t, W, H, p); if (kind === 'hop') return hop(g, t, W, H, p); if (kind === 'rings') return rings(g, t, W, H, p);
  g.fillStyle = p.ink; for (let i = 0; i < 26; i++) { const v = 24 + 60 * rand('v', i), y = H - ((t * v + rand('y', i) * H) % (H + 40)) + 20; g.globalAlpha = 0.05 + 0.12 * rand('a', i); g.beginPath(); g.arc(W * rand('x', i) + 20 * Math.sin(t + i), y, 3 + 9 * rand('s', i), 0, 7); g.fill(); } g.globalAlpha = 1;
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
export const STYLES = { pop: 'Pop: spoken word in color', box: 'Box: spoken word in a box', grow: 'Grow: spoken word gets bigger', neon: 'Neon: glowing letters', clean: 'Clean: white on dark', one: 'One word at a time' };
export function captions(g, words, t, W, H, { style = 'pop', y = 0.72, look = 'night', groups } = {}) {
  const gs = groups || groupWords(words, style === 'clean' ? 34 : style === 'one' ? 1 : 16, 0.6, style === 'clean' ? 7 : style === 'one' ? 1 : 3), cur = gs.find(x => t >= x.a - 0.03 && t < x.until); if (!cur) return;
  if (cur.emoji) { const v = Math.min(W, H * 0.8) / 1080, k = back((t - cur.a) / 0.18); g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.translate(W / 2, H * y - (style === 'one' ? 190 : 210) * v); g.scale(k, k); font(g, 130 * v); g.fillStyle = '#fff'; g.fillText(cur.emoji, 0, 0); g.restore(); }
  const p = LOOKS[look] || LOOKS.night, hi = look === 'paper' ? '#ffd23f' : p.hi, str = join(cur.words.map(w => w.w)), u = Math.min(W, H * 0.8) / 1080, Y = H * y, S = W * 0.86;
  if (style === 'clean') return void text(g, str, { x: W / 2, y: Y, w: S, h: 260 * u, size: 62 * u, bg: 'rgba(0,0,0,.72)', lead: 1.35 });
  if (style === 'one') return void text(g, str.toUpperCase(), { x: W / 2, y: Y, w: S, h: 260 * u, size: 170 * u, fam: 'tall', color: hi, stroke: 22 * u, scale: 0.8 + 0.2 * back((t - cur.a) / 0.12) });
  const f = fit(g, str, S, 330 * u, 104 * u, 40 * u, 'bold', 1.2); g.save(); font(g, f.size); g.textBaseline = 'middle'; g.lineJoin = 'round'; g.textAlign = 'left';
  const sc = 0.92 + 0.08 * back((t - cur.a) / 0.14); g.translate(W / 2, Y); g.scale(sc, sc); g.translate(-W / 2, -Y); let k = 0;
  f.lines.forEach((l, i) => { const ly = Y - f.h / 2 + f.lead * (i + 0.5); let x = W / 2 - g.measureText(l).width / 2, rest = l;
    while (rest && k < cur.words.length) { const w = cur.words[k].w, at = rest.indexOf(w); if (at < 0) break; x += g.measureText(rest.slice(0, at)).width; const ww = g.measureText(w).width, on = t >= cur.words[k].a && (k === cur.words.length - 1 || t < cur.words[k + 1].a);
      if (style === 'box' && on) { g.fillStyle = hi; roundRect(g, x - 14 * u, ly - f.lead * 0.5, ww + 28 * u, f.lead, 18 * u); g.fill(); g.fillStyle = '#111'; g.fillText(w, x, ly + f.size * 0.04); }
      else { const big = style === 'grow' && on ? 1.16 : 1; g.save(); if (big > 1) { g.translate(x + ww / 2, ly); g.scale(big, big); g.translate(-x - ww / 2, -ly); } if (style === 'neon') { g.shadowColor = hi; g.shadowBlur = 34 * u; } g.strokeStyle = style === 'neon' ? 'rgba(10,8,30,.9)' : 'rgba(0,0,0,.92)'; g.lineWidth = (style === 'neon' ? 10 : 18) * u; g.strokeText(w, x, ly + f.size * 0.04); g.fillStyle = (style === 'pop' || big > 1) && on ? hi : style === 'neon' && !on ? hi : '#fff'; g.fillText(w, x, ly + f.size * 0.04); g.restore(); }
      x += ww; rest = rest.slice(at + w.length); k++; } });
  g.restore();
}
export const bar = (g, p, W, H, look) => { const c = (LOOKS[look] || LOOKS.night).hi; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, W, 14); g.fillStyle = c; g.fillRect(0, 0, W * clamp(p, 0, 1), 14); };
export function headline(g, str, t, W, H, { y = 0.17, look = 'night', secs = 0 } = {}) { if (!str || (secs && t > secs)) return; const k = secs ? clamp((secs - t) / 0.25, 0, 1) : 1, p = LOOKS[look] || LOOKS.night; text(g, str, { x: W / 2, y: H * y, w: W * 0.8, h: H * 0.2, size: Math.min(W, H) * 0.074, color: p.on, bg: p.card, alpha: k, scale: 0.85 + 0.15 * back(t / 0.25), lead: 1.3 }); }
export function mark(g, W, H) { const u = Math.min(W, H) / 1080; text(g, 'made with norynta.com/video', { x: W / 2, y: H - 46 * u, w: W * 0.9, size: 30 * u, color: '#fff', bg: 'rgba(0,0,0,.5)', pad: 16 * u }); }
export { ease, back };
