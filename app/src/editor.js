import * as L from './logic.js';
import * as D from './draw.js';
import { T } from './i18n.js';
import { clip, trim, shift, transcript, sequence } from './timeline.js';

function mount({ v, el, io, refresh, say, busy }, isVideo) {
  const rows = el('div'), total = el('strong'), add = el('input', {
    type: 'file', multiple: true, accept: 'video/*'
  });
  const panel = el('section', { hidden: true }, el('h2', { text: T('Trim and merge') }),
    rows, total, el('label', {}, T('Add clips'), add),
    el('p', { class: 'src', text: T('Caption times use the original clips in import order. Run captions again after adding clips.') }));
  let source, clips, next;
  const summary = () => {
    total.textContent = T('Selected: {0} s', clips.reduce((s, c) => s + c.to - c.from, 0).toFixed(2));
  };
  function render() {
    rows.replaceChildren();
    clips.forEach((c, i) => {
      const row = el('div', { class: 'pickfile' },
        el('strong', { text: `${i + 1}. ${c.file.name}`, style: 'overflow-wrap:anywhere' }),
        el('p', { class: 'src', text: T('Transcript starts at {0}', L.clock(c.origin)) }));
      for (const edge of ['from', 'to']) {
        const label = edge === 'from' ? T('Start') : T('End');
        const out = el('b'), slider = el('input', { type: 'range', min: 0, max: c.m.dur, step: 0.01 });
        const sync = () => {
          slider.value = c[edge];
          out.textContent = c[edge].toFixed(2) + ' s';
        };
        slider.oninput = () => {
          if (!busy()) {
            trim(c, edge, +slider.value);
            v.trimTarget = { index: i, edge };
            summary();
            refresh(100);
          }
          sync();
        };
        sync();
        row.append(el('label', {}, el('span', {}, label + ' ', out), slider));
      }
      const buttons = el('div', { class: 'btns' });
      function button(text, fn) {
        buttons.append(el('button', { type: 'button', class: 'btn secondary small', text: T(text),
          onclick: () => { if (!busy()) { fn(); delete v.trimTarget; render(); refresh(0); } } }));
      }
      if (i) button('Earlier', () => clips.splice(i - 1, 0, ...clips.splice(i, 1)));
      if (i < clips.length - 1) button('Later', () => clips.splice(i + 1, 0, ...clips.splice(i, 1)));
      button('Reset trim', () => { c.from = 0; c.to = c.m.dur; });
      if (clips.length > 1) button('Remove', () => clips.splice(i, 1));
      row.append(buttons);
      rows.append(row);
    });
    summary();
  }
  add.onchange = async () => {
    const files = [...add.files], original = source;
    add.value = '';
    if (busy() || !files.length) return;
    add.disabled = true;
    try {
      const pending = [];
      let origin = next;
      for (const file of files) {
        const m = isVideo(await io.open(file));
        pending.push(clip(file, m, origin));
        origin += m.dur;
      }
      if (original !== v.file || busy()) return;
      next = origin;
      clips.push(...pending);
      render();
      refresh(0);
    } catch (error) { say(error.message, 1); }
    finally { add.disabled = false; }
  };
  v.timeline = async () => {
    const file = v.file;
    if (!clips || source !== file) {
      panel.hidden = true;
      const m = isVideo(await io.open(file));
      if (file !== v.file) throw Error(T('Video changed.'));
      if (source !== file) {
        delete v.trimTarget;
        clips = [clip(file, m)];
        next = m.dur;
        source = file;
        render();
      }
      panel.hidden = false;
    }
    return clips.map(c => ({ ...c }));
  };
  return panel;
}

export function upgrade(tool, { edit, read, native, music, place, cap, isVideo }) {
  tool.fields.splice(1, 0, { type: 'timeline', mount: ctx => mount(ctx, isVideo) });
  const style = tool.fields.find(f => f.k === 'style');
  style.options = [['pulse', 'Pulse: lift each spoken word'], ...style.options];
  style.def = 'pulse';
  tool.fields.push(
    { k: 'accent', type: 'select', label: 'Word highlight', options: [
      ['', 'Match theme'], ['#ffda45', 'Sunflower'], ['#57f2e0', 'Mint'], ['#ff85b4', 'Rose'], ['#c5ff57', 'Lime']] },
    { k: 'attack', type: 'range', label: 'Pulse duration', min: 60, max: 400, def: 180, unit: ' ms' },
    { k: 'offset', type: 'range', label: 'Caption timing (− earlier, + later)', min: -2000, max: 2000, def: 0, unit: ' ms' }
  );
  for (const job of tool.fields.filter(f => f.type === 'job')) {
    const run = job.run;
    job.run = async (v, io) => {
      const file = v.file, clips = await v.timeline();
      const result = await run(v, { ...io, listen: (_, options) => transcript(clips, io.listen, options) });
      if (file !== v.file) throw Error(T('Video changed. Run captions again.'));
      return result;
    };
  }
  tool.build = async (v, io) => {
    const clips = await v.timeline(), original = read(v), edits = [];
    const [W, H] = native(clips[0].m);
    for (const { m, origin, from, to } of clips) {
      const local = L.cutWords(original, [[origin, origin + m.dur]]);
      const e = await edit({ ...v, music: 'none' }, io, m, local, from, to);
      edits.push({ m, e, ws: e.ws || L.cutWords(local, e.cut) });
    }
    const { dur, videos, audio, words } = sequence(edits);
    const target = v.trimTarget;
    delete v.trimTarget;
    const focus = target && videos[target.index];
    const trimPreview = focus && (target.edge === 'from' ? focus.start : Math.max(focus.start, focus.end - 0.04));
    const timed = shift(words, (v.offset || 0) / 1000, dur);
    const groups = cap(timed, v.style, v.emo);
    audio.push(...music(v, dur, 0.24, groups.map(g => [g.a, g.b])));
    return { W, H, dur, videos, audio, trimPreview, srt: timed.length ? L.toSrt(timed) : '',
      note: T('Final length: {0} s', dur.toFixed(2)),
      draw(g, t, frames) {
        const i = videos.findIndex(video => t >= video.start && t < video.end);
        if (i < 0) return;
        const { e, m } = edits[i];
        const { start } = videos[i];
        e.over(g, t - start, W, H, () => place(g, frames[i], W, H,
          Math.abs(m.w / m.h - W / H) > 0.01 ? 'blur' : 'crop'));
        D.headline(g, v.title, t, W, H, { look: v.look, secs: 3.5, y: H > W ? 0.2 : 0.17 });
        D.captions(g, null, t, W, H, { groups, style: v.style, look: v.look, y: v.y / 100,
          accent: v.accent, attack: v.attack });
        if (v.bar) D.bar(g, t / dur, W, H, v.look);
      }
    };
  };
}
