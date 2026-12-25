// Speech to text on the visitor's own device (OpenAI Whisper, Apache-2.0). The model comes from huggingface.co once and the browser keeps it. Sound never leaves the page.
// Mode 'best' runs a larger model on the graphics card (WebGPU, in browsers with JSPI). Built from the public packages: esbuild with onnxruntime-web/webgpu = onnxruntime-web/jspi.
const MODEL = { normal: 'whisper-base', better: 'whisper-small', best: 'whisper-large-v3-turbo' };
let name = '', run = null, lib = null;
async function open(gpu, threads) {
  const { pipeline, env } = await import(gpu ? './vendor/ai-gpu.js' : '/try/video/vendor/ai.js'), base = new URL(gpu ? './vendor/' : '/try/video/vendor/', import.meta.url).href + `ort-wasm-simd-threaded.${gpu ? 'jspi.' : ''}`;
  env.allowLocalModels = false; env.backends.onnx.wasm.wasmPaths = { mjs: base + 'mjs', wasm: base + 'wasm' };
  env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? threads : 1; return pipeline;
}
async function load(want, gpu, threads) {
  if (name === want && run) return run;
  await run?.dispose?.(); run = null; name = want; lib ||= await open(gpu, threads); const size = {};
  run = await lib('automatic-speech-recognition', want, { ...(gpu ? { device: 'webgpu', dtype: 'q4f16' } : { device: 'wasm', dtype: 'q8' }), progress_callback: p => {
    if (p.status !== 'progress' || !p.total) return; size[p.file] = [p.loaded, p.total];
    const v = Object.values(size), all = v.reduce((n, x) => n + x[1], 0); if (all > 2e6) postMessage({ load: [v.reduce((n, x) => n + x[0], 0), all] });
  } });
  return run;
}
onmessage = async ({ data: { id, pcm, lang, mode, threads } }) => {
  try {
    const gpu = mode === 'best', en = lang === 'en' && !gpu, m = await load(`onnx-community/${MODEL[mode]}${en ? '.en' : ''}_timestamped`, gpu, threads);
    const r = await m(pcm, { return_timestamps: true, ...(en ? {} : { language: lang, task: 'transcribe' }) });
    postMessage({ id, chunks: r.chunks?.length ? r.chunks : [{ text: r.text, timestamp: [0, null] }] });
  } catch (e) { run = null; postMessage({ id, error: String(e?.message || e) }); }
};
