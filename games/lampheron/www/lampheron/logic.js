/** An idle game about a dark coast. Eight lamps make glow. The keeper stands at one lamp: it and its neighbours shine twice as bright. */
export const LAMPS = 8, REST = 12 * 3600; export const COASTS = ['Gull Shore', 'Amber Sound', 'Whistling Reef', 'Long Mist Bay', 'The Quiet Cape'];
                                                                                          
export const fresh = (coast = 0, at = 0)    => ({ coast, lv: new Array(LAMPS).fill(0), glow: coast ? 0 : 10, keeper: 0, at });
/** Every 25 levels a lamp gets a bigger lens, which doubles it. */ export const lens = (lv        ) => Math.floor(lv / 25);
export const lampRate = (s   , k        ) => s.lv[k]  * 7 ** k * 2 ** lens(s.lv[k] ) * 1.6 ** s.coast * (Math.abs(k - s.keeper) <= 1 ? 2 : 1);
export const rate = (s   ) => s.lv.reduce((n, _, k) => n + lampRate(s, k), 0);
export const cost = (s   , k        ) => Math.ceil(10 * 11 ** k * 2.2 ** s.coast * 1.13 ** s.lv[k] );
/** A lamp can be built once the one before it burns. */ export const open = (s   , k        ) => k === 0 || s.lv[k - 1]  > 0;
export function buy(s   , k        )           { const c = cost(s, k); return open(s, k) && s.glow >= c ? { ...s, glow: s.glow - c, lv: s.lv.map((v, j) => j === k ? v + 1 : v) } : null; }
/** Glow gathered by hand from driftwood: a little of what the lamps make. */ export const gather = (s   )    => ({ ...s, glow: s.glow + Math.max(1, rate(s) * .1) });
/** Time passes, also while the page is closed, up to 12 hours. A clock set back gives nothing. */
export function pass(s   , now        )                        { const t = Math.min(REST, Math.max(0, (now - s.at) / 1000)), got = rate(s) * t; return { s: { ...s, glow: s.glow + got, at: now }, got }; }
/** The coast is safe when every lamp has its first lens. */ export const safe = (s   ) => s.lv.every(v => v >= 25);
export const next = (s   )    => fresh(s.coast + 1, s.at);
/** The best place for the keeper right now. */ export const post = (s   ) => s.lv.map((_, k) => rate({ ...s, keeper: k })).reduce((b, v, k, a) => v > a[b]  ? k : b, 0);
const U = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];
export function show(n        )         { if (n < 1000) return String(n < 10 ? Math.floor(n * 10) / 10 : Math.floor(n)); let u = 0; while (n >= 1000 && u < U.length - 1) { n /= 1000; u++; } return (n < 100 ? (Math.floor(n * 10) / 10).toFixed(1) : String(Math.floor(n))) + U[u]; }
