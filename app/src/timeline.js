// Transcript times refer to the untrimmed sources in import order. Keep that
// coordinate system stable when the user trims, removes or reorders a clip.
export function clip(file, m, origin = 0) {
  if (!(Number.isFinite(m.dur) && m.dur > 0)) throw Error('This clip has no duration.');
  return { file, m, origin, from: 0, to: m.dur };
}

export function trim(c, edge, seconds) {
  const gap = Math.min(0.1, c.m.dur);
  if (!Number.isFinite(seconds)) return;
  if (edge === 'from') c.from = Math.max(0, Math.min(c.to - gap, seconds));
  else c.to = Math.min(c.m.dur, Math.max(c.from + gap, seconds));
}

export function shift(words, delta, duration = Infinity) {
  return words.map(({ w, a, b }) => ({
    w, a: Math.max(0, a + delta), b: Math.min(duration, b + delta)
  })).filter(w => w.b > w.a);
}

export async function transcript(clips, listen, options) {
  const result = [];
  for (const c of [...clips].sort((a, b) => a.origin - b.origin)) {
    if (!c.m.a) continue;
    const words = await listen(c.file, options);
    result.push(...shift(words, c.origin, c.origin + c.m.dur));
  }
  return result;
}

export function sequence(edits) {
  let dur = 0;
  const videos = [], audio = [], words = [];
  for (const { m, e, ws } of edits) {
    const start = dur, end = start + e.dur;
    videos.push({ m, start, end, at: t => t >= start && t < end ? e.at(t - start) : null });
    for (const item of e.audio) {
      if (!item.m || item.m.a) audio.push({ ...item, at: start + (item.at || 0) });
    }
    words.push(...shift(ws, start, end));
    dur = end;
  }
  return { dur, videos, audio, words };
}
