// The screen of a level game: board, moves, undo, hint. The rules come from the app's logic.ts.
import { h } from './kit.js'; import { arena, cells, sound } from './game.js'; import { build, solve } from './search.js';                                          
                                                                
                                                                                                                                                                                                                                      
export function quest      (q             , o            ) {
  arena({
    modes: [['main', 'Levels']], levels: { total: 300, free: 40 }, clock: false, how: o.how,
    start(a, saved) {
      const l = build(q, a.r, a.level), past      = []; let s = (saved            ) ?? q.first(l), tip = -1;
      const line = h('p', { class: 'qline' }), go = (i        ) => {
        const m = q.moves(l, s).find(x => x[0] === i); if (!m) { sound('bad'); a.note(o.no); return; }
        past.push(s); s = m[1]; tip = -1; a.note(''); sound('tap'); a.keep(s); draw(); if (q.won(l, s)) a.end('win', o.win, { line: `${past.length} moves.` });
      };
      const g = cells(o.w, o.n, { cls: 'quest', tap: go, key: (_, k) => { const p = o.at?.(s), d = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -o.w, ArrowDown: o.w }                          )[k]; if (p === undefined || !d) return false; const t = p + d; if (Math.abs(d) === 1 && Math.floor(p / o.w) !== Math.floor(t / o.w)) return true; go(t); return true; } });
      const draw = () => { const can = new Set(q.moves(l, s).map(m => m[0])); line.textContent = o.line(l, s); g.at.forEach((e, i) => { const f = o.face(l, s, i); e.className = `${f.cls}${can.has(i) ? ' can' : ''}${tip === i ? ' tip' : ''}`; e.innerHTML = f.art ? `<svg viewBox="0 0 40 40" aria-hidden="true">${f.art}</svg>` : ''; e.setAttribute('aria-label', `Row ${Math.floor(i / o.w) + 1}, column ${i % o.w + 1}, ${f.label}`); }); };
      a.box.append(line, g.box); draw();
      return { undo: () => { const p = past.pop(); if (p) { s = p; tip = -1; a.note(''); draw(); a.keep(s); } }, hint: () => { const p = solve(q, l, s); if (p?.length) { tip = p[0] ; draw(); a.note(`${p.length} more ${p.length === 1 ? 'move' : 'moves'} from here.`); } else a.note('This can not be finished from here. Press Undo or Restart.'); } };
    },
  });
}
