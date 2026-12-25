import { Bad, inches, num, show } from './units.js'; import { ics } from './rows.js';                                           
export { Bad } from './units.js';
                                                             
                                     
function make(n         , p       , kids       ) {
  for (const [k, v] of Object.entries(p)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v                 ); else if (k === 'text') n.textContent = String(v);
    else if (k === 'value') (n                    ).value = String(v); else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, String(v));
  }
  n.append(...kids.filter(k => k !== null && k !== undefined && k !== false).map(k => typeof k === 'object' ? k         : String(k))); return n;
}
export const h =                                        (tag   , p        = {}, ...kids       ) => make(document.createElement(tag), p, kids)                            ;
export const s = (tag        , p        = {}, ...kids       ) => make(document.createElementNS('http://www.w3.org/2000/svg', tag), p, kids)              ;
export const $ =                                      (id        ) => document.getElementById(id)     ;

export const APP = JSON.parse($('app-data').textContent )                                                                                                                                                                                                                                ;
// Usage counts are optional: the app must work when the site script is missing. Nothing a visitor typed is ever sent.
let trackFn                               = null; const waiting           = [], siteKit = '/try/kit.js';
export const track = (n                                                                    ) => { if (trackFn) trackFn(n); else waiting.push(n); };
if (location.hostname === 'norynta.com') import(siteKit).then(k => { trackFn = k.track; track('pageview'); waiting.splice(0).forEach(n => trackFn (n)); }).catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

export function load   (key        , d   )    { try { return (JSON.parse(localStorage.getItem(`${APP.slug}-${key}`) ?? 'null')     ) ?? d; } catch { return d; } }
export function save(key        , v         )          { try { localStorage.setItem(`${APP.slug}-${key}`, JSON.stringify(v)); return true; } catch { return false; } }
export function say(text        , bad = false) { const n = $('msg'); n.textContent = text; n.className = bad ? 'bad' : ''; }
export function download(data               , name        , type = 'text/plain') {
  const a = h('a', { href: URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data), download: name.replace(/[\\/:*?"<>|]+/g, ' ') }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); track('try_export');
}
export async function copy(text        , b                   ) { const was = b.textContent; try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Could not copy'; } setTimeout(() => { b.textContent = was; }, 2000); }
const cell = (v         ) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t) && !/^[+-]?[\d\s().,-]+$/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; };
export const csv = (rows             ) => rows.map(r => r.map(cell).join(',')).join('\r\n');

// Full version: one payment, no account. The payment reference is the key, checked about once a day. A failed connection never locks a buyer out.
const FN = 'https://vvrlxzbngxfxddywidoq.supabase.co/functions/v1/tools-pass', DAY = 864e5;
                                                     
export const full = () => { if (APP.store) return load('owned', false); const p = load             ('pass', null); return !!p?.ok && Date.now() - p.at < 30 * DAY; };
async function call(body        ) {
  let r          ; const sorry = 'Payment is not reachable right now. Please try again in a minute.';
  try { r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, product: APP.slug }) }); } catch { throw new Error(sorry); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || sorry); return j;
}
async function verify(ref        )                  { const { state } = await call({ action: 'check', ref }); if (state === 'paid') save('pass', { ref, ok: true, at: Date.now() }); else if (load             ('pass', null)?.ref === ref) save('pass', { ref, ok: false, at: Date.now() }); return state; }
const refIn = (t        ) => /cs_live_[A-Za-z0-9]{10,200}|pay_[A-Za-z0-9]{6,60}/.exec(t)?.[0] ?? null;
let redraw = () => {};
/** What the phone app tells the page. Without `owned` the store gave no answer, so the last one stays. */
                                                                               
/** The offer inside the phone app. The app talks to the store and answers through window.till. The price is the store's own, in the buyer's currency; without it there is no buy button. */
function till(onOpen            ) {
                                                    const w = window                                                                                                               , port = w.NoryntaTill ?? w.webkit?.messageHandlers?.till, box = $('shop'), note = h('p', { role: 'status' }); let price = '', busy = false;
  const send = (t        ) => { if (busy) return; note.textContent = ''; busy = true; draw(); port?.postMessage(t); };
  const draw = () => {
    if (full()) { box.replaceChildren(h('h2', { text: 'Full version is open' }), h('p', { text: 'Thank you. It stays open on every phone that uses the same store account.' }), note); return; }
    box.replaceChildren(h('h2', { text: 'Full version' }), h('ul', {}, ...APP.full.map(t => h('li', { text: t }))), price ? h('button', { type: 'button', disabled: busy, text: `Get the full version for ${price}`, onclick: () => send('buy') }) : h('p', { text: 'The store is not reachable right now. Connect to the internet to see the price.' }),
      h('p', { class: 'small', text: 'You pay once. No subscription, no ads.' }), h('button', { type: 'button', class: 'quiet', disabled: busy, text: 'Restore purchase', onclick: () => send('restore') }), note);
  };
  w.till = d => { const was = full(); if (d.price) price = d.price; if (d.busy !== undefined) busy = d.busy; if (d.owned !== undefined) save('owned', d.owned); if (d.note !== undefined) note.textContent = d.note; draw(); if (full() !== was) onOpen(); };
  draw(); port?.postMessage('ready');
}
/** Draws the offer, or the buyer's link once it is open. `onOpen` runs when the full version opens. */
export function shop(onOpen             = () => {}) {
  if (APP.store) { till(onOpen); return; }
  if (!APP.price) return; const box = $('shop'), note = h('p', { role: 'status' });
  const busy = async (b                   , f                     ) => { b.disabled = true; note.textContent = 'One moment…'; try { await f(); } catch (e) { note.textContent = (e         ).message; } b.disabled = false; };
  redraw = () => {
    if (full()) { const link = `${location.origin}/${APP.slug}/?ref=${load      ('pass', null         ).ref}`; box.replaceChildren(h('h2', { text: 'Full version is open' }), h('p', { text: 'Keep this link. Open it on another device to use the full version there.' }), h('button', { type: 'button', class: 'quiet', text: 'Copy my link', onclick: (e       ) => void copy(link, e.currentTarget                     ) }), note); return; }
    const buy = h('button', { type: 'button', text: `Get the full version for $${APP.price}`, onclick: () => { track('pass_click'); void busy(buy, async () => {
      const country = await fetch('/cdn-cgi/trace').then(r => r.ok ? r.text() : '').then(t => /^loc=([A-Z]{2})$/m.exec(t)?.[1] ?? null).catch(() => null); location.href = (await call({ action: 'buy', country })).url; }); } });
    const ref = h('input', { 'aria-label': 'Your link or payment reference', placeholder: 'Your link or payment reference', autocomplete: 'off' }), open = h('button', { type: 'button', class: 'quiet', text: 'Open', onclick: () => void busy(open, () => enter(ref.value)) });
    box.replaceChildren(h('h2', { text: 'Full version' }), h('ul', {}, ...APP.full.map(t => h('li', { text: t }))), buy, h('p', { class: 'small', text: `$${APP.price} once. No subscription and no account. ${APP.eu ? "You pay on Stripe's page. In the EU you pay on the page of Dodo Payments, and VAT is added there." : "You pay on Stripe's page. Not on sale in the EU yet."}` }), h('details', {}, h('summary', { text: 'Already bought it?' }), h('div', { class: 'pair' }, ref, open)), note);
  };
  const enter = async (t        ) => { const r = refIn(t); if (!r) throw new Error('That is not a link or reference from your receipt page.'); const st = await verify(r); if (st === 'paid') { note.textContent = 'Your full version is open.'; redraw(); track('pass_open'); onOpen(); } else note.textContent = st === 'pending' ? 'Your payment is still being processed. Open this link again in a few minutes.' : st === 'refunded' ? 'This payment was refunded.' : 'We could not find that payment. Write to hello@norynta.com and we will look.'; };
  redraw(); const q = new URLSearchParams(location.search), /* Dodo comes back with payment_id and status */ r = q.get('ref') ?? q.get('payment_id'), p = load             ('pass', null);
  if (r && ['failed', 'cancelled'].includes(q.get('status') ?? '')) { history.replaceState(null, '', location.pathname); note.textContent = 'The payment did not go through.'; }
  else if (r) { history.replaceState(null, '', location.pathname); note.textContent = 'Checking your payment…'; enter(r).catch(e => { note.textContent = (e         ).message + ' Your payment is safe: open the link from your receipt page again.'; }); }
  else if (q.has('cancelled')) { history.replaceState(null, '', location.pathname); note.textContent = 'Nothing was charged.'; }
  else if (p?.ok && Date.now() - p.at > DAY) verify(p.ref).then(redraw).catch(() => {});
}
/** Tells a visitor that something belongs to the full version, and shows where to get it. */
export const upsell = (what        ) => { say(`${what} is part of the full version${APP.store ? '' : `, $${APP.price} once`}. See below.`); $('shop').scrollIntoView({ behavior: 'smooth', block: 'center' }); };

                                                                                                                                                                                                                                                                                                                                                                                    
                                                    
                                                                                                   
/** Typed access to what is in the form. Missing or unreadable values raise a message for the person. */
export class Data {
           v      ;          f         ; /** Lines of the growing list, when the page has one. */ list        = [];
  constructor(v      , f         ) { this.v = v; this.f = f; }
          label(id        ) { return this.f.find(x => x.id === id)?.label ?? id; }
  t(id        ) { return String(this.v[id] ?? '').trim(); }
  on(id        ) { return this.v[id] === true; }
  has(id        ) { return this.t(id) !== ''; }
  n(id        , d         )         { const t = this.t(id); if (!t) { if (d !== undefined) return d; throw new Empty(this.label(id)); } const x = num(t); if (x === null) throw new Bad(`“${t}” is not a number (${this.label(id)}).`); return x; }
  len(id        , d         )         { const t = this.t(id); if (!t) { if (d !== undefined) return d; throw new Empty(this.label(id)); } const x = inches(t); if (x === null) throw new Bad(`“${t}” is not a length I can read (${this.label(id)}). Try 12' 6 1/2" or 150.5.`); return x; }
}
export class Empty extends Error {}
/** The words for a chosen value, or for several. */ export const named = (f       , v        ) => v.split(',').filter(Boolean).map(x => f.options?.find(p => p[0] === x)?.[1] ?? x).join('; ');
/** The value for the words. */ export const unnamed = (f       , t        ) => t.split(';').map(x => x.trim().toLowerCase()).filter(Boolean).map(x => f.options?.find(p => p[1].toLowerCase() === x || p[0].toLowerCase() === x)?.[0]).filter(x => x !== undefined).join();
export function form(fields         , onChange            )       {
  const press = (row         ) => { const v = row.querySelector                  ('input[type=hidden]')?.value.split(','); if (v) row.querySelectorAll             ('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(v.includes(b.dataset.v )))); }, inputs = new Map                                                                    (), rows = new Map                     (), box = h('div', { class: 'fields' }); let group = '';
  for (const f of fields) {
    const tap = f.type === 'chips' || f.type === 'many', i = tap ? h('input', { type: 'hidden', id: 'f-' + f.id }) : f.type === 'select' ? h('select', { id: 'f-' + f.id }, ...(f.options ?? []).map(([v, t]) => h('option', { value: v, text: t }))) : f.type === 'area' ? h('textarea', { id: 'f-' + f.id, rows: 5, placeholder: f.hint }) : h('input', { id: 'f-' + f.id, type: f.type === 'check' ? 'checkbox' : f.type === 'date' || f.type === 'time' ? f.type : 'text', inputmode: f.type === 'number' || !f.type ? 'decimal' : null, placeholder: f.hint, autocomplete: 'off' });
    if (f.type === 'check') (i                    ).checked = f.value === true; else if (f.value !== undefined) i.value = String(f.value);
    if (f.group && f.group !== group) { group = f.group; box.append(h('h3', { text: group })); }
    const row = tap ? h('fieldset', { class: 'chips' }, h('legend', { text: f.label }), ...(f.options ?? []).map(([v, l]) => h('button', { type: 'button', 'data-v': v, text: l, onclick: () => { const c = i                    , on = c.value.split(',').filter(Boolean); c.value = f.type === 'many' ? (on.includes(v) ? on.filter(x => x !== v) : [...on, v]).join() : c.value === v && f.optional ? '' : v; press(row); hide(); i.dispatchEvent(new Event('input', { bubbles: true })); } })), i) : f.type === 'check' ? h('label', { class: 'check' }, i, f.label) : h('label', { class: f.type === 'area' || f.options?.some(o => o[1].length > 13) || (f.type === 'text' && (f.hint?.length ?? 0) > 12) ? 'wide' : null }, h('span', {}, f.label, f.unit ? h('small', { text: ` ${f.unit}` }) : null), i); inputs.set(f.id, i); rows.set(f.id, row); box.append(row); if (tap) press(row); else i.addEventListener('input', () => { hide(); onChange(); }); if (tap) i.addEventListener('input', () => onChange());
  }
  const raw = () => Object.fromEntries([...inputs].map(([k, i]) => [k, i instanceof HTMLInputElement && i.type === 'checkbox' ? i.checked : i.value]));
  const hide = () => { const v = raw(); for (const f of fields) if (f.when) rows.get(f.id) .hidden = !f.when(v); }; hide();
  return { box, raw, set: v => { for (const [k, i] of inputs) { const x = v[k]; if (x === undefined) continue; if (i instanceof HTMLInputElement && i.type === 'checkbox') i.checked = x === true; else if (typeof x === 'string' && (!(i instanceof HTMLSelectElement) || [...i.options].some(o => o.value === x))) i.value = x; if (i instanceof HTMLInputElement && i.type === 'hidden') press(rows.get(k) ); } hide(); }, read: () => new Data(raw(), fields) };
}

                                                                                                                                                                                                                                        
export function table(t                                                                 ) { return h('div', { class: 'scroll' }, t.title ? h('h3', { text: t.title }) : null, h('table', {}, h('thead', {}, h('tr', {}, ...t.head.map(x => h('th', { scope: 'col', text: x })))), h('tbody', {}, ...t.rows.map(r => h('tr', {}, ...r.map(c => h('td', { text: c, class: String(c).length > 14 ? 'wrap' : String(c).length < 9 ? 'nb' : null }))))))); }
export function results(o     )              {
  return h('div', { class: 'out' }, h('dl', { class: 'big' }, ...o.big.map(([k, v]) => h('div', {}, h('dt', { text: k }), h('dd', { text: v })))), ...(o.warn ?? []).map(t => h('p', { class: 'warn', text: t })), o.draw ? h('figure', {}, o.draw) : null, ...(o.tables ?? []).map(table), ...(o.notes ?? []).map(t => h('p', { class: 'small', text: t })));
}
/** Prints one element with a heading. The full version puts the owner's business name on top. With `own` the body brings its own heading. */
export function print(title        , body             , own                    = false) {
  document.getElementById('report')?.remove(); const who = full() ? load('brand', '') : '';
  const c = body.cloneNode(true)               ; c.querySelectorAll('button,.noprint').forEach(n => n.remove());
  const r = h('div', { id: 'report' }, own ? null : h('div', { class: 'rhead' }, h('strong', { text: who || APP.name }), h('span', { text: new Date().toLocaleDateString() })), own ? null : h('h1', { text: title }), c, who || own === 'pages' || (own && full()) ? null : h('p', { class: 'small', text: `Made with ${APP.name}, norynta.com/${APP.slug}` }));
  document.body.append(r); document.body.classList.add('printing'); addEventListener('afterprint', () => { document.body.classList.remove('printing'); r.remove(); }, { once: true }); window.print(); track('try_export');
}
                                                                    
/** A whole calculator page: form, live results, saved jobs, print. With `shuffle` the maker gets a seed and a button for a new one. `pages` in the result are printed one by one, and `cut` says what the free version left out. */
                                                                                       
export function calculator(o                                                                                                                                                                                                                                                                    ) {
  const word = o.job ?? 'job', out = h('div', { id: 'out', 'aria-live': 'polite' }), f = form(o.fields, () => { save('now', vals()); draw(); }), name = h('input', { 'aria-label': `Name this ${word}`, placeholder: `Name this ${word}`, maxlength: 60 }), list = h('ul', { class: 'jobs' }), brand = h('input', { 'aria-label': 'Business name on printed pages', placeholder: 'Your business name on printed pages', maxlength: 80, value: load('brand', '') }); let last                     = null, used = false, dates        = [], pages                = [], seed = Number(load      ('now', {})._seed) || 1; const grow = o.list?.make(() => { used = true; save('now', vals()); draw(); }), fill = (v      ) => { f.set(v); if (grow) { let l = o.list .start; try { if (typeof v._list === 'string') l = JSON.parse(v._list)         ; } catch { /* keep the start */ } grow.set(l); } }, vals = ()       => ({ ...f.raw(), ...(o.shuffle ? { _seed: String(seed) } : {}), ...(grow ? { _list: JSON.stringify(grow.read()) } : {}) }), again = o.shuffle ? h('button', { type: 'button', class: 'quiet', text: o.shuffle, onclick: () => { seed = Math.floor(Math.random() * 1e9) + 1; save('now', vals()); draw(); track('try_use'); } }) : null; const cal = h('button', { type: 'button', class: 'quiet', hidden: true, text: 'Put the dates in my calendar', onclick: () => download(ics(dates, APP.name, new Date().toISOString().replace(/[-:]|\.\d+/g, '')), 'dates.ics', 'text/calendar') });
  const draw = () => {
    try { const d = f.read(); if (grow) d.list = grow.read(); const r = o.run(d, seed); pages = r.pages ?? []; dates = r.dates ?? []; cal.hidden = !dates.length; last = results(r); if (pages.length) last.append(h('div', { class: 'sheets' }, ...pages.slice(0, 4).map(p => { p.classList.add('page'); if (!full()) p.append(h('p', { class: 'made', text: `norynta.com/${APP.slug}` })); return p.cloneNode(true)               ; })), ...(pages.length > 4 ? [h('p', { class: 'small', text: `And ${pages.length - 4} more pages in print.` })] : [])); if (r.cut && !full()) last.prepend(h('p', { class: 'example' }, `${r.cut} `, h('button', { type: 'button', class: 'link', text: `See the full version, $${APP.price}`, onclick: () => $('shop').scrollIntoView({ behavior: 'smooth', block: 'center' }) }))); out.replaceChildren(last); peek.replaceChildren(...(r.big[0] ? [h('span', { text: r.big[0][0] }), h('b', { text: r.big[0][1] })] : [])); say(''); if (used) track('try_use'); } catch (e) { last = null; if (e instanceof Empty) { out.replaceChildren(h('p', { class: 'empty', text: `Fill in: ${e.message.toLowerCase()}.` })); say(''); } else if (e instanceof Bad) { out.replaceChildren(h('p', { class: 'warn', text: e.message })); } else throw e; } tools.hidden = !last; glance(); };
  const jobs = () => load         ('jobs', []), put = (l         ) => { if (!save('jobs', l)) { say('This browser has no space left, so it was not saved.', true); return false; } show(); return true; };
  const show = () => { const l = jobs(); list.replaceChildren(...l.map(j => h('li', {}, h('button', { type: 'button', class: 'link', text: j.name, onclick: () => { fill(j.v); name.value = j.name; seed = Number(j.v._seed) || 1; save('now', vals()); draw(); scrollTo({ top: 0, behavior: 'smooth' }); } }), h('button', { type: 'button', class: 'link', 'aria-label': `Delete ${j.name}`, text: 'Delete', onclick: () => { if (confirm(`Delete “${j.name}”?`)) put(jobs().filter(x => x.id !== j.id)); } })))); brand.hidden = !full(); };
  const keep = () => { const n = name.value.trim(); if (!n) { say(`Type a name for this ${word} first.`, true); name.focus(); return; } const l = jobs(), at = l.findIndex(j => j.name === n); if (at < 0 && l.length >= 2 && !full()) { upsell(`Saving more than 2 ${word}s`); return; } const j = { id: at < 0 ? Date.now().toString(36) : l[at] .id, name: n, v: vals() }; if (put(at < 0 ? [j, ...l] : l.map((x, i) => i === at ? j : x))) say('Saved in this browser.'); };
  brand.addEventListener('input', () => save('brand', brand.value.trim()));
  // On a phone the result is below a long form, so its first line stays in sight while you type.
  const peek = h('button', { type: 'button', class: 'peek', hidden: true, onclick: () => out.scrollIntoView({ behavior: 'smooth', block: 'start' }) }); let below = false; const glance = () => { peek.hidden = !below || !last || !peek.childElementCount; }; if ('IntersectionObserver' in window) new IntersectionObserver(l => { const e = l.at(-1) ; below = !e.isIntersecting && e.boundingClientRect.top > 0; glance(); }).observe(out);
  const tools = h('div', { class: 'tools' }, h('div', { class: 'pair' }, name, h('button', { type: 'button', class: 'quiet', text: 'Save', onclick: keep })), brand, h('button', { type: 'button', text: 'Print or save as PDF', onclick: () => { if (pages.length) { pages.forEach(p => { p.classList.add('page'); }); if (!full()) pages.filter(p => !p.querySelector('.made')).forEach(p => p.append(h('p', { class: 'made', text: `norynta.com/${APP.slug}` }))); print(APP.name, h('div', {}, ...pages.map(p => p.cloneNode(true)               )), 'pages'); } else if (last) print(name.value.trim() || o.title?.(f.read()) || APP.name, h('div', {}, last.cloneNode(true)               , inputsOf())); } }), again, cal);
  const inputsOf = () => { const v = f.raw(), l = grow?.read() ?? []; return h('div', {}, l.length ? table({ title: o.list .title, head: o.list .cols.map(c => c.label), rows: l.map(r => o.list .cols.map(c => c.type === 'select' ? named(c, r[c.id] ?? '') : r[c.id] ?? '')) }) : null, table({ title: 'What was entered', head: ['', ''], rows: o.fields.filter(x => (!x.when || x.when(v)) && v[x.id] !== '' && v[x.id] !== false).map(x => [x.label + (x.unit ? ` (${x.unit})` : ''), x.type === 'select' || x.type === 'chips' || x.type === 'many' ? named(x, String(v[x.id])) : v[x.id] === true ? 'Yes' : String(v[x.id])]) })); };
  $('app').append(h('div', { class: 'two' }, h('section', { class: 'card' }, grow ? h('div', { style: 'margin-bottom:14px' }, h('h3', { style: 'margin-bottom:8px', text: o.list .title }), grow.box) : null, f.box), h('div', {}, out, tools, list)), peek);
  fill(load      ('now', {})); show(); draw(); f.box.addEventListener('input', () => { used = true; draw(); }, { once: true }); shop(show); return { draw, form: f };
}
export { show };
