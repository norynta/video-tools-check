// Reads the visitor's files, mixes the sound and writes the MP4, all in the browser (WebCodecs).
import { Input, ALL_FORMATS, BlobSource, CanvasSink, AudioBufferSink, Output, Mp4OutputFormat, BufferTarget, CanvasSource, VideoSampleSource, VideoSample, AudioBufferSource, getFirstEncodableVideoCodec, canEncodeAudio } from './vendor/media.js';
import { rand, follow } from './logic.js';
import { T } from './i18n.js';
import { mark } from './draw.js';
export const RATE = 48000;
export const able = () => typeof VideoEncoder !== 'undefined' && typeof OfflineAudioContext !== 'undefined';
const kept = new WeakMap();
export function open(file) { if (!kept.has(file)) kept.set(file, load(file).catch(e => { kept.delete(file); throw e; })); return kept.get(file); }
async function load(file) {
  if (/^image\//.test(file.type)) { const img = new Image(); img.src = URL.createObjectURL(file); try { await img.decode(); } catch { throw new Error(T('{0} could not be opened. Use JPG, PNG or WebP.', file.name)); } return { kind: 'image', img, w: img.naturalWidth, h: img.naturalHeight, name: file.name }; }
  let input, v, a, dur; try { input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS }); [v, a] = [await input.getPrimaryVideoTrack(), await input.getPrimaryAudioTrack()]; dur = await input.computeDuration(); } catch { throw new Error(T('{0} could not be opened. Use an MP4, MOV, WebM, MP3, M4A or WAV file.', file.name)); }
  if (!v && !a) throw new Error(T('{0} has no picture or sound we can read.', file.name));
  if (v && !(await v.canDecode())) throw new Error(T('This browser cannot read the video format in {0}. Save it as H.264 MP4 and try again.', file.name));
  if (a && !(await a.canDecode())) a = null;
  const m = { kind: v ? 'video' : 'audio', name: file.name, size: file.size, dur, v, a };
  if (v) { m.w = await v.getDisplayWidth(); m.h = await v.getDisplayHeight(); }
  return m;
}
export async function buffer(m, from = 0, to = m.dur) { // stereo at 48 kHz for one part of a file
  const len = Math.max(1, Math.round((to - from) * RATE)), ctx = new OfflineAudioContext(2, len, RATE); if (!m.a) return ctx.createBuffer(2, len, RATE);
  const t0 = await m.a.getFirstTimestamp();
  for await (const { buffer: b, timestamp } of new AudioBufferSink(m.a).buffers(Math.max(from, t0), to)) { const n = ctx.createBufferSource(); n.buffer = b; n.connect(ctx.destination); const at = timestamp - from; if (at >= 0) n.start(at); else if (-at < b.duration) n.start(0, -at); }
  return ctx.startRendering();
}
export async function voice16(m, say = () => {}) { // mono at 16 kHz for listening and loudness
  if (m.pcm16) return m.pcm16; if (!m.a) throw new Error(T('This file has no sound.'));
  const out = new Float32Array(Math.ceil(m.dur * 16000) + 1); let shown = 0;
  for await (const { buffer: b, timestamp } of new AudioBufferSink(m.a).buffers()) {
    const ch = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)), k = b.sampleRate / 16000, n = Math.floor(b.length / k), o = Math.round(timestamp * 16000);
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.floor(i * k); j < Math.min(b.length, Math.max(Math.floor(i * k) + 1, Math.floor((i + 1) * k))); j++) { for (const x of ch) s += x[j]; c++; } if (o + i >= 0 && o + i < out.length) out[o + i] = s / (c * ch.length || 1); }
    if (timestamp - shown > 20) { shown = timestamp; say(T('Reading the sound: {0}%', Math.round(timestamp / m.dur * 100))); }
  }
  return (m.pcm16 = out);
}

// ---- sounds made here, so there is no music licence to worry about
const tone = (secs, f) => { const o = new Float32Array(Math.round(secs * RATE)); for (let i = 0; i < o.length; i++) o[i] = f(i / RATE, i); return o; };
const TAU = Math.PI * 2, noise = i => { const x = Math.sin(i * 12.9898) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
export const SFX = {
  tick: () => tone(0.05, t => 0.5 * Math.sin(TAU * 1400 * t) * Math.exp(-t * 90)), ding: () => tone(0.9, t => (0.35 * Math.sin(TAU * 1046 * t) + 0.25 * Math.sin(TAU * 1568 * t)) * Math.exp(-t * 5)),
  pop: () => tone(0.12, t => 0.5 * Math.sin(TAU * (420 + 2600 * t) * t) * Math.exp(-t * 34)), beep: s => tone(s, t => 0.22 * Math.sin(TAU * 1000 * t) * Math.min(1, t * 200, (s - t) * 200)),
  whoosh: () => { let y = 0; return tone(0.45, (t, i) => { const e = Math.sin(Math.PI * t / 0.45) ** 2; y += (noise(i) - y) * (0.04 + 0.3 * e); return y * e * 0.7; }); } };
export const BEATS = { none: 'No music', calm: 'Calm', drive: 'Driving', tense: 'Tense', happy: 'Happy', lofi: 'Relaxed', dark: 'Dark' };
export function beat(style, secs) { // four bars, repeated
  const set = { calm: { bpm: 84, root: [220, 174.61, 261.63, 196], kick: [0, 8], hat: 4, minor: false }, drive: { bpm: 122, root: [110, 130.81, 87.31, 98], kick: [0, 4, 8, 12], hat: 2, minor: true }, tense: { bpm: 96, root: [73.42, 73.42, 77.78, 65.41], kick: [0, 3, 10], hat: 8, minor: true }, happy: { bpm: 128, root: [130.81, 98, 110, 87.31], kick: [0, 4, 8, 12], hat: 2, minor: false }, lofi: { bpm: 76, root: [174.61, 164.81, 146.83, 130.81], kick: [0, 7, 10], hat: 4, minor: true }, dark: { bpm: 140, root: [55, 55, 65.41, 51.91], kick: [0, 6, 12], hat: 2, minor: true } }[style]; if (!set) return null;
  const soft = style === 'calm' || style === 'lofi', st = 15 / set.bpm, len = Math.round(64 * st * RATE), o = new Float32Array(len), put = (at, d, f) => { const s = Math.round(at * RATE); for (let i = 0; i < d * RATE; i++) o[(s + i) % len] += f(i / RATE, s + i); };
  for (let b = 0; b < 4; b++) { const r = set.root[b], at = b * 16 * st;
    for (const k of set.kick) put(at + k * st, 0.28, t => 0.55 * Math.sin(TAU * (48 * t + 9 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 11));
    for (let k = set.hat / 2; k < 16; k += set.hat) { let y = 0; put(at + k * st, 0.05, (t, i) => { const n = noise(i), v = n - y; y = n; return 0.05 * v * Math.exp(-t * 70); }); }
    for (const k of style === 'drive' || style === 'happy' ? [0, 2, 3, 6, 8, 10, 11, 14] : [0, 6, 8]) put(at + k * st, st * 1.8, t => 0.2 * Math.sin(TAU * r / 2 * t + 0.8 * Math.sin(TAU * r / 2 * t)) * Math.min(1, t * 200) * Math.exp(-t * 5));
    for (const [n, q] of [[0, 1], [1, set.minor ? 1.189 : 1.26], [2, 1.498], [3, 2]]) put(at + (soft ? n * 2 * st : 0), 16 * st, t => 0.035 * Math.sin(TAU * r * 2 * q * t + 0.4 * Math.sin(TAU * 0.3 * t)) * Math.min(1, t * 6) * Math.exp(-t * (soft ? 0.9 : 0.5)));
    if (soft) for (let k = 0; k < 8; k++) put(at + k * 2 * st, 0.6, t => 0.05 * Math.sin(TAU * r * 4 * [1, 1.26, 1.498, 2][Math.floor(4 * rand('n', b * 8 + k))] * t) * Math.exp(-t * 6)); }
  const all = new Float32Array(Math.round(secs * RATE)), fade = Math.min(1.2, secs / 4) * RATE; for (let i = 0; i < all.length; i++) all[i] = o[i % len] * Math.min(1, (all.length - i) / fade); return all;
}
export const beatBpm = { calm: 84, drive: 122, tense: 96, happy: 128, lofi: 76, dark: 140 };

// ---- a scene: { W, H, dur, draw(g, t, frames), videos: [{ m, at(t) }], audio: [...] }
// audio items: { m, parts: [[from, to]], at, gain, mutes } from a file, or { pcm, rate, at, gain, loop } made here
export async function mix(scene) {
  if (scene.mixed) return scene.mixed; if (!scene.audio?.length) return null;
  const ctx = new OfflineAudioContext(2, Math.ceil(scene.dur * RATE), RATE), limit = ctx.createDynamicsCompressor(); limit.threshold.value = -6; limit.ratio.value = 12; limit.connect(ctx.destination);
  for (const x of scene.audio) {
    const gain = ctx.createGain(); gain.gain.value = x.gain ?? 1; gain.connect(limit);
    for (const [a, b] of x.mutes || []) { gain.gain.setValueAtTime(x.gain ?? 1, Math.max(0, a - 0.01)); gain.gain.linearRampToValueAtTime(0, Math.max(0.001, a)); gain.gain.setValueAtTime(0, b); gain.gain.linearRampToValueAtTime(x.gain ?? 1, b + 0.01); }
    let at = x.at || 0;
    for (const [a, b] of x.m ? x.parts || [[0, x.m.dur]] : [[0, 0]]) {
      if (at >= scene.dur) break; const n = ctx.createBufferSource(), rate = x.speed || 1; let d;
      if (x.m) { n.buffer = await buffer(x.m, a, Math.min(b, a + (scene.dur - at) * rate)); d = (b - a) / rate; } else { if (!x.pcm.length) continue; n.buffer = ctx.createBuffer(1, x.pcm.length, x.rate || RATE); n.buffer.copyToChannel(x.pcm, 0); n.loop = !!x.loop; d = x.pcm.length / (x.rate || RATE); }
      n.playbackRate.value = rate; const f = ctx.createGain(); n.connect(f); f.connect(gain);
      if (x.m && x.parts?.length > 1) { f.gain.setValueAtTime(0, at); f.gain.linearRampToValueAtTime(1, at + 0.008); f.gain.setValueAtTime(1, Math.max(at + 0.009, at + d - 0.008)); f.gain.linearRampToValueAtTime(0, at + d); }
      n.start(at); at += d;
    }
  }
  return (scene.mixed = await ctx.startRendering());
}
function reader(v, W, H, times) { // frames in order, one for each moment asked for
  const s = Math.min(1, Math.max(W, H) * 1.2 / Math.max(v.m.w, v.m.h)), sink = new CanvasSink(v.m.v, { width: Math.max(2, Math.round(v.m.w * s)), height: Math.max(2, Math.round(v.m.h * s)), fit: 'fill', poolSize: 4 });
  return sink.canvasesAtTimestamps(times);
}
export const inside = (m, t) => Math.max(0, Math.min(m.dur - 0.05, t));
export async function still(scene, t) { return Promise.all((scene.videos || []).map(async v => { const x = v.at(t); if (x == null) return null; if (v.m.kind === 'image') return v.m.img; const it = reader(v, scene.W, scene.H, [inside(v.m, x)]); const r = await it.next(); await it.return?.(); return r.value?.canvas || null; })); }
export function paint(cv, scene, t, frames, free) { const g = cv.getContext('2d', { alpha: false }); g.setTransform(cv.width / scene.W, 0, 0, cv.height / scene.H, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, scene.W, scene.H); scene.draw(g, t, frames); if (free) mark(g, scene.W, scene.H); }
// Without a graphics chip Safari cannot turn a normal canvas into a frame ("Canvas has no frame"). A canvas kept in plain memory works; copying the pixels is the last way.
const canFrame = (cv, o) => { if (globalThis.rawFrames > (o ? 1 : 0)) return false; try { cv.getContext('2d', { alpha: false, ...o }).fillRect(0, 0, 1, 1); new VideoFrame(cv, { timestamp: 0 }).close(); return true; } catch { return false; } };
const plain = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const even = n => Math.max(2, Math.round(n / 2) * 2);
// A phone's video encoder can stop in the middle, for example when another app takes it. One new try is usually enough.
// Safari reports it as an encoding error or as "The object is in an invalid state", depending on the moment.
export const again = e => /encod|invalid ?state/i.test(`${e?.name} ${e?.message}`) && !/cannot write video/.test(e?.message);
export async function make(scene, o) { try { return await once(scene, o); } catch (e) { if (o.stop?.() || !again(e)) throw e; console.warn('Video: new try after', e?.name, e?.message); await new Promise(r => setTimeout(r, 800)); return once(scene, o); } }
async function once(scene, { free, short = 1080, onProgress = () => {}, stop = () => false }) {
  const k = Math.min(1, short / Math.min(scene.W, scene.H)), w = even(scene.W * k), h = even(scene.H * k), fps = scene.fps || 30, bitrate = scene.bitrate || Math.round(w * h * fps * 0.11);
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: w, height: h, bitrate }); if (!codec) throw new Error(T('This browser cannot write video at this size. Try a current Chrome, Edge or Safari.'));
  onProgress(0, T('Mixing the sound')); const sound = await mix(scene); let acodec = 'aac';
  if (sound && !(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: RATE, bitrate: scene.audioRate || 160e3 }))) (await import('./vendor/aac.js')).registerAacEncoder();
  let cv = plain(w, h), direct = canFrame(cv); if (!direct) { cv = plain(w, h); direct = canFrame(cv, { willReadFrequently: true }); } const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const how = { codec, bitrate, keyFrameInterval: 2 }, vs = direct ? new CanvasSource(cv, how) : new VideoSampleSource(how), push = async (t, d) => { if (direct) return vs.add(t, d); const f = new VideoSample(cv.getContext('2d').getImageData(0, 0, w, h).data, { format: 'RGBA', codedWidth: w, codedHeight: h, timestamp: t, duration: d }); await vs.add(f); f.close(); }, as = sound && new AudioBufferSource({ codec: acodec, bitrate: scene.audioRate || 160e3 }); out.addVideoTrack(vs, { frameRate: fps }); if (as) out.addAudioTrack(as); await out.start();
  const n = Math.max(1, Math.round(scene.dur * fps)), vids = scene.videos || [], need = vids.map(v => Array.from({ length: n }, (_, i) => v.at(i / fps))), its = vids.map((v, j) => v.m.kind === 'image' ? null : reader(v, w, h, need[j].filter(x => x != null).map(x => inside(v.m, x)))), last = vids.map(() => null); let heard = 0;
  try {
    for (let i = 0; i < n; i++) {
      if (stop()) { await out.cancel(); return null; }
      for (let j = 0; j < vids.length; j++) { if (need[j][i] == null) { last[j] = null; continue; } if (!its[j]) { last[j] = vids[j].m.img; continue; } const r = await its[j].next(); if (r.value) last[j] = r.value.canvas; }
      paint(cv, scene, i / fps, last, free); await push(i / fps, 1 / fps);
      while (as && heard < sound.length && heard / RATE <= i / fps + 0.5) heard = await send(as, sound, heard);
      if (i % 6 === 0) { onProgress(i / n, T('Making the video: {0}%', Math.round(i / n * 100))); await new Promise(r => setTimeout(r)); }
    }
    while (as && heard < sound.length) heard = await send(as, sound, heard); await out.finalize();
  } catch (e) { try { await out.cancel(); } catch { /* already closed */ } throw e; } finally { for (const it of its) it?.return?.(); }
  return { blob: new Blob([out.target.buffer], { type: 'video/mp4' }), w, h, codec, fps };
}
async function send(as, all, from) { const n = Math.min(RATE, all.length - from), b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: RATE }); for (let c = 0; c < 2; c++) b.copyToChannel(all.getChannelData(c).subarray(from, from + n), c); await as.add(b); return from + n; }
export function play(cv, scene, free, from, onTime, ended) { // live preview; skips frames when the device is slow
  let on = true, ctx, node; const vids = scene.videos || [];
  (async () => {
    const sound = await mix(scene); if (!on) return; ctx = new AudioContext(); await ctx.resume(); let t0 = ctx.currentTime + 0.05; if (sound) { node = ctx.createBufferSource(); node.buffer = sound; node.connect(ctx.destination); node.start(t0, from); }
    const now = () => Math.max(from, from + ctx.currentTime - t0); let t = from; const last = vids.map(() => null);
    const its = vids.map(v => v.m.kind === 'image' ? null : reader(v, cv.width, cv.height, (async function* () { let p = -1; while (on) { let x = v.at(Math.min(scene.dur - 0.001, now() + 0.06)); if (x == null) x = p < 0 ? 0 : p; p = x; yield inside(v.m, x); } })()));
    while (on && t < scene.dur) { t = now(); for (let j = 0; j < vids.length; j++) last[j] = vids[j].at(Math.min(t, scene.dur - 0.001)) == null ? null : its[j] ? (await its[j].next()).value?.canvas || last[j] : vids[j].m.img; if (!on) break; paint(cv, scene, Math.min(t, scene.dur), last, free); onTime(t); await new Promise(r => requestAnimationFrame(r)); }
    for (const it of its) it?.return?.(); if (on) { on = false; ctx.close(); ended(); }
  })().catch(e => { on = false; ended(e); });
  return () => { on = false; try { node?.stop(); } catch { /* not started */ } if (ctx?.state !== 'closed') ctx?.close(); };
}

export async function track(m, say = () => {}) { // where the movement is, twice a second: returns t => 0 (left) … 1 (right)
  if (m.track) return m.track; const w = 48, h = 27, gap = Math.max(0.5, m.dur / 600), times = Array.from({ length: Math.max(1, Math.ceil(m.dur / gap)) }, (_, i) => inside(m, i * gap)), sink = new CanvasSink(m.v, { width: w, height: h, fit: 'fill', poolSize: 2 }), got = [];
  for await (const r of sink.canvasesAtTimestamps(times)) { if (r) { const d = r.canvas.getContext('2d').getImageData(0, 0, w, h).data, g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10; got.push(g); } else if (got.length) got.push(got.at(-1)); if (got.length % 20 === 0) say(T('Following the movement: {0}%', Math.round(got.length / times.length * 100))); }
  const x = follow(got, w, h); return (m.track = t => { const p = Math.max(0, Math.min(x.length - 1, t / gap)), i = Math.floor(p), j = Math.min(i + 1, x.length - 1); return (x[i] ?? 0.5) + ((x[j] ?? 0.5) - (x[i] ?? 0.5)) * (p - i); });
}
