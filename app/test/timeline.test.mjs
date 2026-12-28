import test from 'node:test';
import assert from 'node:assert/strict';
import { clip, trim, shift, transcript, sequence } from '../src/timeline.js';

test('trim keeps a nonempty interval, including sub-100ms videos', () => {
  const c = clip('a', { dur: 2 });
  trim(c, 'from', 9);
  assert.equal(c.from, 1.9);
  trim(c, 'to', -1);
  assert.equal(c.to, 2);
  const tiny = clip('b', { dur: 0.05 });
  trim(tiny, 'from', 1);
  assert.equal(tiny.from, 0);
  assert.throws(() => clip('c', { dur: Infinity }));
});

test('caption timing clips both boundaries and drops invisible words', () => {
  const words = [{ w: 'a', a: 0, b: 1 }, { w: 'b', a: 1, b: 2 }];
  assert.deepEqual(shift(words, -1.5, 2), [{ w: 'b', a: 0, b: 0.5 }]);
  assert.deepEqual(shift(words, 1.5, 2), [{ w: 'a', a: 1.5, b: 2 }]);
});

test('transcribe in original coordinates after reorder, skipping silent sources', async () => {
  const m = { a: true, dur: 3 };
  const clips = [clip('third', m, 6), clip('silent', { dur: 3 }, 3), clip('first', m)];
  assert.deepEqual(await transcript(clips, async w => [{ w, a: 1, b: 2 }]), [
    { w: 'first', a: 1, b: 2 }, { w: 'third', a: 7, b: 8 }
  ]);
});

test('half-open joins switch video, speech, source audio and effects together', () => {
  const edits = [4, 8].map(n => {
    const m = { a: true };
    return { m, e: { dur: 2, at: t => t + n, audio: [{ m }, { pcm: [1], at: 0.5 }] },
      ws: [{ w: String(n), a: 0, b: 1 }] };
  });
  const scene = sequence(edits);
  assert.equal(scene.dur, 4);
  assert.deepEqual(scene.videos.map(x => x.at(2)), [null, 8]);
  assert.deepEqual(scene.videos.map(x => x.at(1)), [5, null]);
  assert.deepEqual(scene.audio.map(x => x.at), [0, 0.5, 2, 2.5]);
  assert.deepEqual(scene.words[1], { w: '8', a: 2, b: 3 });
});
