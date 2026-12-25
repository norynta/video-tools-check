// Pure helpers for logbooks. A row is one entry, all values are text as typed; a ticked box is "yes".
import { num } from './units.js';
                                         
                                                 
/** A number from an entry. NaN when it is empty. */
export const n = (r     , k        )         => { const t = r[k]; return t === undefined || t.trim() === '' ? NaN : num(t) ?? NaN; };
export const nums = (l       , k        ) => l.map(r => n(r, k)).filter(x => !Number.isNaN(x));
export const sum = (a          ) => a.reduce((x, y) => x + y, 0);
export const avg = (a          ) => a.length ? sum(a) / a.length : NaN;
export const addDays = (iso        , d        ) => new Date(Date.parse(iso + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10);
export const days = (from        , to        ) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5);
/** Entries of the last `d` days, today included. */
export const last = (l       , today        , d        ) => l.filter(r => r.date && r.date <= today && days(r.date, today) < d);
export const groups = (l       , k        ) => { const m = new Map               (); for (const r of l) { const v = (r[k] ?? '').trim(); if (v) m.set(v, [...m.get(v) ?? [], r]); } return m; };
/** Newest first. */
export const byDate = (a     , b     ) => (b.date ?? '').localeCompare(a.date ?? '') || (b.time ?? '').localeCompare(a.time ?? '') || (b.id ?? '').localeCompare(a.id ?? '');
export function parseCsv(t        )             { const out             = []; let row           = [], cell = '', q = false; t = t.replace(/^\uFEFF/, ''); for (let i = 0; i < t.length; i++) { const c = t[i] ; if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; } else cell += c; } if (cell || row.length) { row.push(cell); out.push(row); } return out.filter(r => r.some(x => x.trim())); }
/** An all-day calendar file with a reminder at 9 in the morning. */
export function ics(list       , name        , stamp        )         { const esc = (t        ) => t.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'), fold = (l        ) => { const o           = []; let s = ''; for (const c of l) { if (new TextEncoder().encode(s + c).length > 73) { o.push(s); s = ' '; } s += c; } return [...o, s].join('\r\n'); }, d = (iso        ) => iso.replaceAll('-', ''); return ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//Norynta//${name}//EN`, ...list.flatMap((e, i) => ['BEGIN:VEVENT', `UID:${stamp}-${i}@${name.toLowerCase()}.norynta.com`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d(e.date)}`, `DTEND;VALUE=DATE:${d(addDays(e.date, 1))}`, `SUMMARY:${esc(e.text)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.text)}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'; }
