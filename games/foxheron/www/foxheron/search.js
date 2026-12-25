/** The shared rules of the level games. A move is always "choose cell i", so tapping, hints and the solver use the same code. */
                                                                                                                                                                                                                                     
/** The shortest way to finish, as cells to choose. Null when there is none, or when the search is too big. */
export function solve      (q             , l   , from   , cap = 60000)                  {
  if (q.won(l, from)) return [];
  const seen = new Set([q.key(from)]), list                                    = [{ s: from, up: -1, m: -1 }];
  for (let k = 0; k < list.length && list.length < cap; k++) for (const [m, s] of q.moves(l, list[k] .s)) {
    const id = q.key(s); if (seen.has(id)) continue; seen.add(id); list.push({ s, up: k, m });
    if (q.won(l, s)) { const o           = []; for (let j = list.length - 1; j > 0; j = list[j] .up) o.unshift(list[j] .m); return o; }
  }
  return null;
}
/** A level whose shortest solution is in range. Keeps the closest one if none is. */
export function build      (q             , r              , level        )    {
  const [lo, hi] = q.range(level); let near           = null, gap = 1e9;
  for (let t = 0; t < 400 || !near; t++) { if (t > 5000) throw new Error('no level found'); const l = q.make(r, level), p = solve(q, l, q.first(l)); if (!p || !p.length) continue; const d = p.length < lo ? lo - p.length : p.length > hi ? p.length - hi : 0; if (!d) return l; if (d < gap) { gap = d; near = l; } }
  return near;
}
/** Neighbours up, down, left and right on a board w wide with n cells. */
export const near4 = (i        , w        , n        ) => [i - w, i + w, i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1].filter(j => j >= 0 && j < n);
