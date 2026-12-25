/** A number from a text, the same on every device. */
export const hash = (t        ) => { let x = 2166136261; for (const c of t) x = Math.imul(x ^ c.codePointAt(0) , 16777619); return x >>> 0; };
