// Text to speech with Supertonic 3 by Supertone (code MIT, model OpenRAIL-M). The web page runs it in a worker; the phone app runs the same steps on the phone's own engine.
import { sentences, speakable } from './logic.js';
export const HUB = 'https://huggingface.co/'; const Q4 = 'nadare/supertonic-3-onnx-q4/resolve/0831a17d4f7de14ade46364ec447d50e24ff1f82/', INT8 = 'soniqo/Supertonic-3-ONNX-INT8/resolve/11f5965fd0bc7dfb191a16d83772fc658a3c03d8/', STEPS = 5;
// open(path, note) gives a model with run(inputs); json(path) gives a small file; Tensor is the engine's own class
export function makeVoice({ open, json, Tensor }) {
  const keep = new Map(), once = (k, make) => { if (!keep.has(k)) keep.set(k, make().catch(e => { keep.delete(k); throw e; })); return keep.get(k); };
  const F = (d, data) => new Tensor('float32', data || new Float32Array(d.reduce((a, b) => a * b)).fill(1), d);
  const engine = note => once('voice', async () => {
    const [pace, read, shape, wave, cfg, map] = await Promise.all([open(INT8 + 'onnx/duration_predictor.onnx', note), open(INT8 + 'onnx/text_encoder.onnx', note), open(Q4 + 'onnx/vector_estimator.onnx', note), open(Q4 + 'onnx/vocoder.onnx', note), json(INT8 + 'onnx/tts.json'), json(INT8 + 'onnx/unicode_indexer.json')]); return { pace, read, shape, wave, cfg, map }; });
  const style = v => once('v' + v, async () => { const s = await json(`${INT8}voice_styles/${v}.json`), t = x => new Tensor('float32', Float32Array.from(x.data.flat(9)), x.dims); return { ttl: t(s.style_ttl), dp: t(s.style_dp) }; });
  async function speak(m, st, text, lang, speed) {
    const s = `<${lang}>${speakable(text)}</${lang}>`, ids = Array.from({ length: s.length }, (_, i) => m.map[s.charCodeAt(i)] ?? -1).filter(i => i >= 0), n = ids.length, text_ids = new Tensor('int64', BigInt64Array.from(ids, BigInt), [1, n]), text_mask = F([1, 1, n]);
    const secs = (await m.pace.run({ text_ids, style_dp: st.dp, text_mask })).duration.data[0] / speed, { text_emb } = await m.read.run({ text_ids, style_ttl: st.ttl, text_mask });
    const { ae, ttl } = m.cfg, size = ae.base_chunk_size * ttl.chunk_compress_factor, len = Math.max(1, Math.ceil(secs * ae.sample_rate / size)), dim = ttl.latent_dim * ttl.chunk_compress_factor;
    let x = F([1, dim, len], Float32Array.from({ length: dim * len }, () => Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random()))); const latent_mask = F([1, 1, len]), total_step = F([1], new Float32Array([STEPS]));
    for (let i = 0; i < STEPS; i++) x = (await m.shape.run({ noisy_latent: x, text_emb, style_ttl: st.ttl, latent_mask, text_mask, current_step: F([1], new Float32Array([i])), total_step })).denoised_latent;
    const w = (await m.wave.run({ latent: x })).wav_tts.data.slice(0, Math.floor(secs * ae.sample_rate)); let a = 0, b = w.length; while (a < b && Math.abs(w[a]) < 0.008) a++; while (b > a && Math.abs(w[b - 1]) < 0.008) b--;
    return { pcm: w.slice(Math.max(0, a - 1200), Math.min(w.length, b + 2400)), rate: ae.sample_rate };
  }
  return async function talk(items, lang, note, say, speed = 1.05) { // items: [{ text, voice }]. Each comes back with its sound and the time of each sentence.
    const m = await engine(note), out = [], all = items.reduce((n, x) => n + x.text.length, 0); let read = 0;
    for (const { text, voice } of items) {
      const st = await style(voice), list = sentences(text, /ja|ko/.test(lang) ? 110 : 220), got = [], marks = []; let at = 0, rate = 44100;
      for (const s of list) { say(['Reading aloud: {0}%', Math.round(read / all * 100)]); const r = await speak(m, st, s, lang, speed); rate = r.rate; marks.push({ text: s, a: at, b: at + r.pcm.length / rate }); const gap = new Float32Array(Math.round(rate * (/[,;:、]$/.test(s) ? 0.06 : 0.16))); got.push(r.pcm, gap); at += (r.pcm.length + gap.length) / rate; read += s.length; }
      const pcm = new Float32Array(got.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of got) { pcm.set(x, o); o += x.length; } out.push({ pcm, rate, marks });
    }
    return out;
  }
}
