// Speech to text on the visitor's own device (OpenAI Whisper, Apache-2.0). The model comes from huggingface.co once and the browser keeps it. Sound never leaves the page.
import { pipeline, env } from '/try/video/vendor/ai.js';
env.allowLocalModels = false;
const V = new URL('/try/video/vendor/', import.meta.url).href;
env.backends.onnx.wasm.wasmPaths = { mjs: V + 'ort-wasm-simd-threaded.mjs', wasm: V + 'ort-wasm-simd-threaded.wasm' };
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1;
let name = '', run = null;
async function load(want) {
  if (name === want && run) return run;
  await run?.dispose?.(); run = null; name = want; const size = {};
  run = await pipeline('automatic-speech-recognition', want, { device: 'wasm', dtype: 'q8', progress_callback: p => {
    if (p.status !== 'progress' || !p.total) return; size[p.file] = [p.loaded, p.total];
    const v = Object.values(size), all = v.reduce((n, x) => n + x[1], 0); if (all > 2e6) postMessage({ load: [v.reduce((n, x) => n + x[0], 0), all] });
  } });
  return run;
}
onmessage = async ({ data: { id, pcm, lang, better } }) => {
  try {
    const en = lang === 'en', m = await load(`onnx-community/whisper-${better ? 'small' : 'base'}${en ? '.en' : ''}_timestamped`);
    const r = await m(pcm, { return_timestamps: true, ...(en ? {} : { language: lang, task: 'transcribe' }) });
    postMessage({ id, chunks: r.chunks?.length ? r.chunks : [{ text: r.text, timestamp: [0, null] }] });
  } catch (e) { run = null; postMessage({ id, error: String(e?.message || e) }); }
};
