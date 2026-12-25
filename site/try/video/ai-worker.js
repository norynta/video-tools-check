// Speech to text (Whisper, Apache-2.0) and text to speech (Supertonic 3 by Supertone, code MIT, model OpenRAIL-M), both on the
// visitor's own device. The model files come from huggingface.co once and are kept by the browser. Sound and text never leave the page.
import { pipeline, env, InferenceSession, Tensor } from './vendor/ai.js';
import { loudness, splitParts } from './logic.js';
import { makeVoice, HUB } from './voice.js';
env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = { mjs: new URL('./vendor/ort-wasm-simd-threaded.mjs', import.meta.url).href, wasm: new URL('./vendor/ort-wasm-simd-threaded.wasm', import.meta.url).href };
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1;
const keep = new Map(), once = (k, make) => { if (!keep.has(k)) keep.set(k, make().catch(e => { keep.delete(k); throw e; })); return keep.get(k); };
const loading = (id, what) => { const size = {}; return p => { if (p.status !== 'progress' || !p.total) return; size[p.file] = [p.loaded, p.total]; const v = Object.values(size), a = v.reduce((n, x) => n + x[0], 0), b = v.reduce((n, x) => n + x[1], 0); if (b > 2e6) postMessage({ id, say: ['Loading {0}, first time only: {1} of {2} MB', what, Math.round(a / 1e6), Math.round(b / 1e6)] }); }; };

async function listen(id, { pcm, lang, better }) {
  const model = `onnx-community/whisper-${better ? 'base' : 'tiny'}${lang === 'en' ? '.en' : ''}_timestamped`;
  const run = await once(model, () => pipeline('automatic-speech-recognition', model, { device: 'wasm', dtype: 'q8', progress_callback: loading(id, '~the listener') }));
  const dur = pcm.length / 16000, db = loudness(pcm, 16000), parts = splitParts(dur, 25, db), words = [];
  for (const [a, b] of parts) {
    postMessage({ id, say: ['Listening: {0}%', Math.round(a / dur * 100)] });
    const s = pcm.subarray(Math.floor(a * 16000), Math.ceil(b * 16000)); if (s.length < 1600 || !s.some(x => Math.abs(x) > 0.003)) continue;
    const r = await run(s, { return_timestamps: 'word', ...(lang === 'en' ? {} : { language: lang, task: 'transcribe' }) });
    for (const c of r.chunks || []) { const w = c.text.trim(), x = c.timestamp[0], y = c.timestamp[1] ?? x + 0.3; if (!w || /^[\[(♪].*/.test(w) || x == null) continue; const p = words.at(-1), from = Math.max(p ? p.b : 0, a + x); words.push({ w, a: from, b: Math.min(dur, Math.max(from + 0.05, a + y)) }); }
  }
  return { words };
}
async function file(path, note) { // kept in the browser, so the voice also works without a connection
  const url = HUB + path; let box = null; try { box = await caches.open('models-voice-3'); const hit = await box.match(url); if (hit) return hit.arrayBuffer(); } catch { /* private window: load each time */ }
  const r = await fetch(url); if (!r.ok) throw new Error('fetch ' + r.status); const total = +r.headers.get('content-length') || 0, rd = r.body.getReader(), got = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; got.push(value); n += value.length; note?.({ status: 'progress', file: path, loaded: n, total: Math.max(total, n) }); }
  const all = new Uint8Array(n); let o = 0; for (const x of got) { all.set(x, o); o += x.length; } try { await box?.put(url, new Response(all, { headers: { 'content-length': n } })); } catch { /* no space left */ } return all.buffer;
}
const talk = makeVoice({ Tensor, json: async p => JSON.parse(new TextDecoder().decode(await file(p))), open: async (p, note) => InferenceSession.create(await file(p, note), { executionProviders: ['wasm'] }) });
let line = Promise.resolve();
onmessage = ({ data: { id, job, ...a } }) => { line = line.then(async () => { try { postMessage({ id, done: job === 'talk' ? await talk(a.items, a.lang, loading(id, '~the voice'), say => postMessage({ id, say })) : await listen(id, a) }); } catch (e) { postMessage({ id, error: String(e?.message || e) }); } }); };
