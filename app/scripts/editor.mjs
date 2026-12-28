// Adapt the shared video kit only in the packaged app. Fail on incompatible kit changes.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';

export function installEditor(dir) {
  function patch(file, changes) {
    const path = dir + '/' + file;
    let source = readFileSync(path, 'utf8');
    for (const [anchor, replacement] of changes) {
      if (source.split(anchor).length !== 2) throw Error(`Unexpected ${file} hook: ${anchor}`);
      source = source.replace(anchor, () => replacement);
    }
    writeFileSync(path, source);
  }
  for (const file of ['editor.js', 'timeline.js']) copyFileSync('src/' + file, dir + '/' + file);
  patch('tools.js', [['export const TOOLS = {', "import { upgrade } from './editor.js';\nexport const TOOLS = {"]]);
  writeFileSync(dir + '/tools.js',
    "\nupgrade(TOOLS['auto-captions'], { edit, read, native, music, place, cap, isVideo });\n",
    { flag: 'a' });
  patch('app.js', [
    ["const look = new Set([", "const look = new Set(['accent', 'offset', 'attack', "],
    ['clearTimeout(refresh.t);', `if (slug === 'auto-captions' && !busy) {
      ++turn;
      $('#make').disabled = true;
    }
    clearTimeout(refresh.t);`],
    ['await show(first === true ?', 'await show(s.trimPreview ?? (first === true ?'],
    ['Math.min(1.2, s.dur * 0.3));', 'Math.min(1.2, s.dur * 0.3))); if (mine !== turn) return;'],
    ['function field(o) {', `function field(o) {
  if (o.type === 'timeline') return o.mount({ v, el, io, refresh, say, busy: () => busy });`],
  ]);
  patch('draw.js', [
    ["style = 'pop', y = 0.72", "accent, attack = 160, style = 'pop', y = 0.72"],
    ["hi = look === 'paper' ? '#ffd23f' : p.hi", "hi = accent || (look === 'paper' ? '#ffd23f' : p.hi)"],
    ['jump = back((t - q.a) / 0.16), strong = q.key ? HOT : hi',
      'jump = back((t - q.a) * 1000 / attack), strong = accent || (q.key ? HOT : hi)'],
    ["if (style === 'box' && on)", `if (style === 'pulse') {
        const active = on && t < q.b;
        const lift = active ? Math.sin(Math.PI * clamp((t - q.a) / Math.min(attack / 1000, q.b - q.a), 0, 1)) : 0;
        turned(1 + 0.1 * lift, () => write(active ? hi : '#fff', 19), -0.14 * f.size * lift);
      } else if (style === 'box' && on)`],
  ]);
}
