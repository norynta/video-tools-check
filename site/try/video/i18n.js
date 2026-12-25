// Page language. English is the key; lang/<code>.json holds the rest. {0}, {1} are filled in.
export let LANG = 'en'; let dict = {};
export const T = (s, ...a) => { const x = (s && dict[s]) || s; return a.length ? String(x).replace(/\{(\d)\}/g, (_, i) => a[i]) : x; };
export function use(lang, words) { LANG = lang; dict = words || {}; }
export async function ready() { const l = document.documentElement.lang.slice(0, 2); if (l === 'en') return; try { const r = await fetch(new URL(`./lang/${l}.json`, import.meta.url)); if (r.ok) use(l, await r.json()); } catch { /* English still works */ } }
