import { $, el, track, copyButton, download } from '/try/kit.js';
import { active } from '/try/pass.js';
import { full, shop } from '/app-key-check/shop.js';
import { Input, ALL_FORMATS, BlobSource, AudioBufferSink } from '/try/video/vendor/media.js';
import * as L from './logic.js';
const open = full('transcribe') || active(), cap = open ? L.FULL : L.FREE, jobs = [], msg = $('#msg'), list = $('#list');
const say = (t, bad) => { msg.textContent = t; msg.className = bad ? 'msg err' : 'msg'; };
// Safari's engine crashes with many threads, so it gets fewer.
const safari = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent), cores = navigator.hardwareConcurrency || 2, THREADS = safari ? 1 : Math.min(8, Math.max(1, cores - 1));
const phone = safari && (/iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
let running = false, stop = false, worker = null, workerGpu = null, wait = null, next = 0, lock = null;

const LANGS = 'en zh es fr de pt it ja ko ru ar hi id tr vi th pl nl uk sv da no fi cs sk hu ro bg hr sr sl el he fa ur bn ta te ml mr ms tl et lv lt ca gl'.split(' ');
const label = c => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(c); } catch { return c; } };
$('#lang').append(...LANGS.map((c, i) => [c, label(c), i]).sort((a, b) => a[2] && b[2] ? a[1].localeCompare(b[1]) : a[2] - b[2]).map(([c, t]) => el('option', { value: c, text: t })));

function start() { worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => {
  if (data.load) return say(`Loading the listener, first time only: ${Math.round(data.load[0] / 1e6)} of ${Math.round(data.load[1] / 1e6)} MB`);
  if (wait?.id === data.id) { const w = wait; wait = null; data.error ? w.no(new Error(data.error)) : w.ok(data.chunks); }
}; worker.onerror = () => end('This browser could not start the listener. Update it, or use Chrome or Edge on a computer.'); }
function end(why) { worker?.terminate(); worker = null; const w = wait; wait = null; w?.no(new Error(why)); }
const listen = (pcm, o) => new Promise((ok, no) => { const g = o.mode === 'best'; if (worker && workerGpu !== g) { worker.terminate(); worker = null; } if (!worker) { workerGpu = g; start(); } wait = { id: ++next, ok, no }; worker.postMessage({ id: next, pcm, ...o }, [pcm.buffer]); });

async function read(file) {
  let t, dur; try { const i = new Input({ source: new BlobSource(file), formats: ALL_FORMATS }); t = await i.getPrimaryAudioTrack(); dur = await i.computeDuration(); } catch { throw new Error('This file could not be opened. Use MP3, M4A, WAV, FLAC, OGG, MP4, MOV or WebM.'); }
  if (!t) throw new Error('This file has no sound.');
  if (!(await t.canDecode())) throw new Error('This browser cannot read the sound in this file. Save it as MP3 or WAV and try again.');
  return { dur, sink: new AudioBufferSink(t) };
}
async function part(sink, from, to) { // one voice at 16 kHz; only this part is in memory, so long files are fine
  const out = new Float32Array(Math.round((to - from) * L.RATE));
  for await (const { buffer: b, timestamp } of sink.buffers(from, to)) {
    const ch = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)), k = b.sampleRate / L.RATE, n = Math.floor(b.length / k), o = Math.round((timestamp - from) * L.RATE);
    for (let i = Math.max(0, -o); i < n && o + i < out.length; i++) { let s = 0, c = 0; for (let j = Math.floor(i * k), z = Math.min(b.length, Math.max(j + 1, Math.floor((i + 1) * k))); j < z; j++) { for (const x of ch) s += x[j]; c++; } out[o + i] = s / (c * ch.length || 1); }
  }
  return out;
}
async function work(j) {
  const { dur, sink } = await read(j.file); j.dur = dur;
  if (dur > cap.minutes * 60 + 1) throw new Error(open ? `This recording is longer than ${L.FULL.minutes / 60} hours. Split it first.` : `This recording is longer than ${L.FREE.minutes} minutes. The full version takes ${L.FULL.minutes / 60} hours.`);
  const o = { lang: $('#lang').value, mode: $('#mode').value, threads: THREADS }, lines = []; let at = 0, t0 = 0, from = 0;
  while (at < dur - 0.05) {
    if (stop) throw new Error('Stopped.');
    let pcm = await part(sink, at, Math.min(dur, at + L.WINDOW)); if (at + L.WINDOW < dur) pcm = pcm.slice(0, L.cutAt(pcm));
    const len = pcm.length / L.RATE; if (!len) break;
    const w = L.sound(pcm); if (w) lines.push(...L.place(await listen(pcm.slice(...w), o), at + w[0] / L.RATE, (w[1] - w[0]) / L.RATE));
    at += len; if (!t0) { t0 = performance.now(); from = at; } // the first part also loads the model, so it does not count for the time left
    const left = at > from ? (dur - at) * (performance.now() - t0) / 1000 / (at - from) : 0;
    j.note(`${Math.min(99, Math.round(at / dur * 100))}%${left > 5 ? `, about ${left < 90 ? Math.ceil(left / 5) * 5 + ' seconds' : Math.ceil(left / 60) + ' minutes'} left` : ''}`); say(`Listening to ${j.file.name}`);
  }
  if (!lines.length) throw new Error('We heard no speech in this file.');
  j.lines = L.tidy(lines);
}
function done(j) {
  const base = L.names([j.file.name])[0], b = (t, f, type) => el('button', { type: 'button', class: 'btn secondary small', text: t, onclick: () => { j.saved = true; download(`${base}.${t.toLowerCase()}`, f(), type); } });
  j.box.append(el('details', { open: jobs.length === 1 }, el('summary', { text: 'Read the text' }), el('pre', { class: 'text', tabindex: '0', text: L.timed(j.lines) })),
    el('div', { class: 'btns' }, copyButton(() => { j.saved = true; return L.txt(j.lines); }, 'Copy text'), b('TXT', () => L.txt(j.lines)), b('SRT', () => L.srt(j.lines), 'application/x-subrip'), b('VTT', () => L.vtt(j.lines), 'text/vtt'), b('JSON', () => L.json(j.file.name, j.dur, j.lines), 'application/json')));
}
const ready = () => jobs.filter(j => j.lines);
$('#zip').onclick = () => {
  const js = ready(), n = L.names(js.map(j => j.file.name)), a = el('a', { download: 'transcripts.zip', href: URL.createObjectURL(L.zip(js.flatMap((j, i) => [[`${n[i]}.txt`, L.txt(j.lines)], [`${n[i]}.srt`, L.srt(j.lines)], [`${n[i]}.vtt`, L.vtt(j.lines)]]))) });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); js.forEach(j => { j.saved = true; }); track('try_export');
};
async function go() {
  if (running) return; running = true; stop = false; track('try_use'); say('Opening…'); $('#stop').hidden = false; $('#lang').disabled = $('#mode').disabled = true;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may go dark */ }
  for (let j; !stop && (j = jobs.find(x => !x.over));) {
    try { j.note('Opening…'); await work(j); j.note(`Done, ${L.short(j.dur)} of sound`); done(j); } catch (e) { j.note(e.message, 1); }
    j.over = true; $('#zip').hidden = !open || ready().length < 2;
  }
  if (stop) for (const j of jobs) if (!j.over) { j.over = true; j.note('Stopped.', 1); }
  running = false; $('#stop').hidden = true; $('#lang').disabled = $('#mode').disabled = false; lock?.release?.().catch(() => {}); lock = null;
  const n = ready().length; say(n ? `${n} of ${jobs.length} ${jobs.length === 1 ? 'file' : 'files'} ready. Your ${jobs.length === 1 ? 'recording' : 'recordings'} never left this device.` : 'No file could be transcribed.', !n);
}
$('#stop').onclick = () => { stop = true; end('Stopped.'); };
function add(files) {
  let fs = [...files]; if (!fs.length) return;
  if (!open && (running || fs.length > 1)) { say('The free version does one file at a time. The full version takes 100 files in one go.', 1); if (running) return; fs = fs.slice(0, 1); $('#shop').classList.remove('quietbox'); }
  if (!running) { if (ready().some(j => !j.saved) && !confirm('Remove the texts on this page? You have not saved all of them.')) return; jobs.length = 0; list.replaceChildren(); $('#zip').hidden = true; }
  const room = cap.files - jobs.length; if (fs.length > room) { say(`Only the first ${cap.files} files were added.`, 1); fs = fs.slice(0, room); }
  for (const file of fs) { const p = el('span', { text: 'Waiting' }), box = el('div', { class: 'panel job' }, el('div', { class: 'bar' }, el('h3', { text: file.name }), p)); jobs.push({ file, box, note: (t, bad) => { p.textContent = t; p.className = bad ? 'bad' : ''; } }); list.append(box); }
  go();
}
const pick = $('#file'), drop = $('#drop'); pick.multiple = open; pick.onchange = () => { add(pick.files); pick.value = ''; };
for (const t of ['dragover', 'dragleave', 'drop']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.toggle('over', t === 'dragover'); if (t === 'drop') add(e.dataTransfer.files); });
addEventListener('beforeunload', e => { if (running || ready().some(j => !j.saved)) e.preventDefault(); });
$('#limit').textContent = open ? `Full version: up to ${L.FULL.files} files at once, ${L.FULL.minutes / 60} hours each.` : `Free: one file at a time, up to ${L.FREE.minutes} minutes each, as many as you like.`;
// The large model needs a graphics card with 16-bit numbers, and a browser that lets the speech code wait for it.
(async () => { if (safari || !('Suspending' in WebAssembly)) return; const a = await navigator.gpu?.requestAdapter(); if (!a?.features.has('shader-f16') || a.info?.isFallbackAdapter || a.isFallbackAdapter) return; $('#mode').append(el('option', { value: 'best', text: 'Most accurate (graphics card, 560 MB download)' })); })().catch(() => {});
// Tried only on a simulated iPhone, and only on Normal: nothing is sold there. A buyer's own link still opens.
if (phone) { $('#mode option[value=better]').remove(); say('On an iPhone or iPad, start with a short recording and keep this page open.'); }
if (active() && !full('transcribe') || phone && !new URLSearchParams(location.search).has('ref')) $('#shop').hidden = true;
else shop({ slug: 'transcribe', price: 19, box: $('#shop'), track, lines: ['Up to 100 files in one go', 'Recordings of up to 3 hours each', 'All transcripts in one ZIP: TXT, SRT and VTT', 'No monthly limit on minutes, because your own computer does the work'] });
track('pageview');
