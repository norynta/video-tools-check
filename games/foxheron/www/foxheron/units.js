/** Thrown for input a person can fix. The message is shown as it is. */
export class Bad extends Error {}
const VULGAR                         = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅓': '1/3', '⅔': '2/3' };
/** "3 1/2", "3-1/2", "3.5", "3,5", "1,250", "½". Null when it is not a number. */
export function num(text        )                {
  let t = text.trim().replace(/[½¼¾⅛⅜⅝⅞⅓⅔]/g, c => ' ' + VULGAR[c]).trim().replace(/−/g, '-');
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, ''); else t = t.replace(/^(-?\d*),(\d+)$/, '$1.$2');
  if (/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return Number(t);
  const m = /^(-?)(?:(\d+)[\s-]+)?(\d+)\s*\/\s*(\d+)$/.exec(t); if (!m || !Number(m[4])) return null;
  return (m[1] ? -1 : 1) * (Number(m[2] ?? 0) + Number(m[3]) / Number(m[4]));
}
/** A US length in inches: 12' 3 1/2", 12ft 3in, 12-3 1/2 is not accepted, a bare number is inches. */
export function inches(text        )                {
  const t = text.trim().toLowerCase().replace(/[′’]/g, "'").replace(/[″”“]|''/g, '"').replace(/feet|foot|ft\.?/g, "'").replace(/inches|inch|in\.?/g, '"');
  const m = /^(-?)\s*(?:([^'"]+)')?\s*-?\s*(?:([^'"]+)"?)?$/.exec(t); if (!m || (!m[2] && !m[3])) return null;
  const f = m[2] ? num(m[2]) : 0, i = m[3] ? num(m[3]) : 0; if (f === null || i === null || f < 0 || i < 0) return null;
  return (m[1] ? -1 : 1) * (f * 12 + i);
}
const gcd = (a        , b        )         => b ? gcd(b, a % b) : a;
/** 42.6875 becomes 42 11/16". */
export function frac(x        , den = 16, mark = '"')         {
  const s = x < 0 ? '-' : '', n = Math.round(Math.abs(x) * den), w = Math.floor(n / den), r = n % den; if (!r) return `${w ? s : ''}${w}${mark}`;
  const g = gcd(r, den); return `${s}${w ? w + ' ' : ''}${r / g}/${den / g}${mark}`;
}
/** 147.5 becomes 12' 3 1/2". */
export function feet(x        , den = 16)         {
  const n = Math.round(Math.abs(x) * den) / den, f = Math.floor(n / 12), i = n - f * 12; if (!f) return frac(x, den);
  return `${x < 0 ? '-' : ''}${f}'${i ? ' ' + frac(i, den) : ''}`;
}
/** Up to `d` decimals, no trailing zeros, thousands separated. */
export const show = (x        , d = 2) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toLocaleString('en-US', { maximumFractionDigits: d });
export const money = (x        ) => x.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const plural = (n        , w        , many = w + 's') => `${show(n)} ${n === 1 ? w : many}`;
export const RAD = Math.PI / 180;
/** Needs a value above zero (or at least `min`), with a message a person can act on. */
export function need(x        , what        , min = 0, max = Infinity)         {
  if (!(x > min || (min !== 0 && x === min))) throw new Bad(min ? `${what} must be at least ${show(min)}.` : `${what} must be more than zero.`); if (x > max) throw new Bad(`${what} is too large. The most this can work out is ${show(max)}.`); return x;
}
/** Whole dollars, or with cents. The minus sign goes before the dollar sign. */
export const usd = (v        , cents = 0) => `${v < 0 && Math.abs(v) >= .5 / 10 ** cents ? '−\u2060' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: cents, maximumFractionDigits: cents })}`;
/** A number typed in a list. An empty one gives `d`; without `d` the person is asked for it. */
export function amount(t                    , what        , d         )         { const x = (t ?? '').trim(); if (!x) { if (d !== undefined) return d; throw new Bad(`${what}: fill this in.`); } const v = num(x); if (v === null) throw new Bad(`${what}: “${x}” is not a number.`); return v; }
