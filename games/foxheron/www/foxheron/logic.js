import { near4 } from './search.js';                                                   import { shuffle } from './rand.js';
export const W = 7, N = 49;                                                                                                                                                                                      
/** One fox step: sideways first if that brings it closer, otherwise up or down, otherwise it waits. */
export function step(l   , fox        , to        )         { const dx = to % W - fox % W, dy = Math.floor(to / W) - Math.floor(fox / W); for (const j of [dx ? fox + Math.sign(dx) : -1, dy ? fox + Math.sign(dy) * W : -1]) if (j >= 0 && !l.trees.includes(j) && j !== l.pond) return j; return fox; }
/** After each goose step the fox takes two. Mud ends its turn and holds it for two more turns. */
export function hunt(l   , s   )           { if (s.fox === s.at) return null; if (s.stuck) return { ...s, stuck: s.stuck - 1 }; let fox = s.fox; for (let k = 0; k < 2; k++) { const j = step(l, fox, s.at); if (j === s.at) return null; const moved = j !== fox; fox = j; if (moved && l.mud.includes(j)) return { ...s, fox, stuck: 2 }; } return { ...s, fox }; }
export const Q              = {
  make: (r, v) => { const p = shuffle(Array.from({ length: N }, (_, i) => i), r), e = v < 30 ? 1 : v < 130 ? 2 : 3; return { from: p[0] , fox: p[1] , pond: p[2] , eggs: p.slice(3, 3 + e), mud: p.slice(6, 9), trees: p.slice(9, 20 + Math.min(4, Math.floor(v / 60))) }; },
  first: l => ({ at: l.from, fox: l.fox, stuck: 0, got: 0 }),
  moves: (l, s) => [s.at, ...near4(s.at, W, N)].filter(i => !l.trees.includes(i) && i !== s.fox).flatMap(i => { const k = l.eggs.indexOf(i), t    = { ...s, at: i, got: k < 0 ? s.got : s.got | 1 << k }; if (Q.won(l, t)) return [[i, t]               ]; const n = hunt(l, t); return n ? [[i, n]               ] : []; }),
  won: (l, s) => s.at === l.pond && s.got === (1 << l.eggs.length) - 1, key: s => `${s.at},${s.fox},${s.stuck},${s.got}`, range: v => [Math.min(14, 5 + Math.floor(v / 20)), Math.min(32, 11 + Math.floor(v / 12))],
};
