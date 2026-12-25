// Pure helpers for /transcribe/: where to cut the sound, and how the text becomes files. No page code here, so node can test it.
export const FREE = { files: 1, minutes: 60 }, FULL = { files: 100, minutes: 180 };
export const RATE = 16000, WINDOW = 28; // the speech model hears at most 30 seconds at a time

// Cut at the quietest tenth of a second in the last 6 seconds, so that a word is not split in two.
export function cutAt(pcm, rate = RATE) {
  const n = Math.round(rate / 10), first = Math.max(n, pcm.length - 6 * rate); let best = pcm.length, low = Infinity;
  for (let i = first; i + n <= pcm.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += pcm[j] * pcm[j]; if (s < low) { low = s; best = i + (n >> 1); } }
  return best;
}
// Where the sound starts and ends in a window, or null when there is none. The model gives wrong times after a long silence, so it is cut off first.
export function sound(pcm, rate = RATE) {
  const n = Math.round(rate / 10), lv = []; let top = 0;
  for (let i = 0; i < pcm.length; i += n) { let s = 0, z = Math.min(pcm.length, i + n); for (let j = i; j < z; j++) s += pcm[j] * pcm[j]; lv.push(Math.sqrt(s / (z - i))); top = Math.max(top, lv.at(-1)); }
  if (top < 0.002) return null;
  const on = x => x > Math.max(0.0005, top * 0.02);
  return [Math.max(0, lv.findIndex(on) - 3) * n, Math.min(pcm.length, (lv.findLastIndex(on) + 4) * n)];
}

// Model output for one window → lines with times in the whole file.
export function place(chunks, at, len) {
  const out = [];
  for (const c of chunks || []) {
    const text = String(c.text || '').replace(/\s+/g, ' ').trim(); if (!text || /^[[(♪][^\])]*[\])♪]?$/.test(text)) continue; // [Music], (silence)
    const a = Math.min(len, Math.max(0, c.timestamp?.[0] ?? 0)), b = Math.min(len, Math.max(a + 0.1, c.timestamp?.[1] ?? len));
    out.push({ a: at + a, b: at + b, text });
  }
  return out;
}
// Speech models sometimes repeat one line many times over music or noise. Two right after each other can be real, more is not.
export function tidy(lines) {
  let n = 0; return lines.filter((l, i) => { const p = lines[i - 1]; n = p && p.text === l.text && l.a - p.b < 2 ? n + 1 : 0; return n < 2; });
}

const pad = (n, w = 2) => String(n).padStart(w, '0');
export function clock(t, dot = ',') { const ms = Math.round(t * 1000); return `${pad(Math.floor(ms / 36e5))}:${pad(Math.floor(ms / 6e4) % 60)}:${pad(Math.floor(ms / 1000) % 60)}${dot}${pad(ms % 1000, 3)}`; }
export const short = t => { const s = Math.round(t), h = Math.floor(s / 3600); return `${h ? h + ':' : ''}${h ? pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)}:${pad(s % 60)}`; };

// Subtitles: at most 84 letters each (two lines of 42). Languages without spaces are cut by letter.
export function cues(lines, max = 84) {
  const out = [];
  for (const l of lines) {
    const parts = []; let cur = '';
    for (const w of l.text.includes(' ') ? l.text.split(' ').map(x => x + ' ') : [...l.text]) { if (cur && (cur + w).trimEnd().length > max) { parts.push(cur.trim()); cur = ''; } cur += w; }
    if (cur.trim()) parts.push(cur.trim());
    const all = parts.reduce((n, p) => n + p.length, 0); let t = l.a;
    for (const p of parts) { const b = t + (l.b - l.a) * p.length / all; out.push({ a: t, b, text: p }); t = b; }
  }
  return out;
}
const wrap = s => { if (s.length <= 42 || !s.includes(' ')) return s; const mid = s.length / 2; let k = -1; for (let i = 0; i < s.length; i++) if (s[i] === ' ' && Math.abs(i - mid) < Math.abs(k - mid)) k = i; return k < 0 ? s : s.slice(0, k) + '\n' + s.slice(k + 1); };
export const srt = lines => cues(lines).map((c, i) => `${i + 1}\n${clock(c.a)} --> ${clock(c.b)}\n${wrap(c.text)}\n`).join('\n');
export const vtt = lines => 'WEBVTT\n\n' + cues(lines).map(c => `${clock(c.a, '.')} --> ${clock(c.b, '.')}\n${wrap(c.text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')}\n`).join('\n');
export function txt(lines) { // a new paragraph after a pause, or when a sentence ends in a long one
  let out = '', len = 0, last = null;
  for (const l of lines) { const stop = last && (l.a - last.b > 1.5 || (len > 500 && /[.!?。！？]$/.test(last.text))); out += (!last ? '' : stop ? '\n\n' : ' ') + l.text; len = stop ? l.text.length : len + l.text.length; last = l; }
  return out + (out ? '\n' : '');
}
export const timed = lines => lines.map(l => `[${short(l.a)}] ${l.text}\n`).join('');
export const json = (name, dur, lines) => JSON.stringify({ file: name, seconds: Math.round(dur * 100) / 100, lines: lines.map(l => ({ start: +l.a.toFixed(2), end: +l.b.toFixed(2), text: l.text })) }, null, 1);

// Same names must not overwrite each other in the ZIP.
export function names(list) { const seen = new Set(); return list.map(n => { const base = n.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|\0-\x1f]/g, '_').replace(/^\.+/, '') || 'recording'; let k = base; for (let i = 2; seen.has(k.toLowerCase()); i++) k = `${base} (${i})`; seen.add(k.toLowerCase()); return k; }); }
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = b => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(files) { // [name, text]: stored without compression
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0, size = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), d = enc.encode(text), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)), sum = crc(d);
    h.setUint32(0, 0x04034b50, true); c.setUint32(0, 0x02014b50, true);
    for (const [v, o] of [[h, 4], [c, 6]]) { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, sum, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, n.length, true); }
    c.setUint16(4, 20, true); c.setUint32(42, at, true);
    parts.push(new Uint8Array(h.buffer), n, d); dir.push(new Uint8Array(c.buffer), n); at += 30 + n.length + d.length; size += 46 + n.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
