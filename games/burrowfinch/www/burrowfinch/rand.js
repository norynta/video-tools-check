/** Repeatable random numbers: the same seed always gives the same sheet. */
export function rng(seed        )               { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const pick = (r              , n        ) => Math.floor(r() * n);
export function shuffle   (l              , r              )      { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = pick(r, i + 1); [a[i], a[j]] = [a[j] , a[i] ]; } return a; }
/** One entry on each line, trimmed, without empty ones. */
export const lines = (t        ) => t.split('\n').map(x => x.trim()).filter(Boolean);
