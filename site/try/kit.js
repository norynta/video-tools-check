// Shared by the free tools under /try/. These pages do NOT load /m.js: its session replay would record what people paste.
// Only event names, the page path and a random per-load id are sent. Never pass anything a visitor typed to track().
const BASE = 'https://vvrlxzbngxfxddywidoq.supabase.co/rest/v1/rpc/';
const KEY = 'sb_publishable_OwXT7OfwIGkuIn420mavVA_MsAkzZGf';
const EVENTS = new Set(['pageview', 'try_use', 'try_export', 'try_vote_ok', 'pass_click', 'pass_open', 'share_click', 'share_sent', 'invite_start', 'creator_start']);

export const $ = (q, root = document) => root.querySelector(q);
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  n.append(...kids.filter(k => k != null));
  return n;
}

// Quoted fields, commas, tabs or semicolons (whichever the first line uses most).
export function parseCsv(text) {
  text = String(text).replace(/^\uFEFF/, '').trim();
  if (!text) return [];
  const first = text.split(/\r?\n/)[0];
  const sep = ['\t', ';', ','].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [[]];
  let cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"' && !cur.trim()) { q = true; cur = ''; }
    else if (c === sep) { rows.at(-1).push(cur.trim()); cur = ''; }
    else if (c === '\n') { rows.at(-1).push(cur.trim()); cur = ''; rows.push([]); }
    else if (c !== '\r') cur += c;
  }
  rows.at(-1).push(cur.trim());
  return rows.filter(r => r.some(Boolean));
}
// A cell starting with = + - @ can run as a formula in a spreadsheet, so it gets a leading apostrophe. Phone numbers are safe.
export function toCsv(rows) {
  return rows.map(r => r.map(v => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s().-]+$/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  }).join(',')).join('\r\n');
}

const sid = 't' + Math.random().toString(36).slice(2) + Date.now().toString(36);
const seen = new Set();
export function track(name) {
  if (!EVENTS.has(name) || seen.has(name) || navigator.webdriver || location.hostname !== 'norynta.com') return;
  seen.add(name);
  dispatchEvent(new CustomEvent('norynta-track', { detail: name })); // loop.js listens
  // Which of our own posts brought the visit, same shape as /m.js
  const q = new URLSearchParams(location.search), utm = q.get('utm_source');
  const src = utm ? { utm: utm.slice(0, 60), camp: (q.get('utm_campaign') || '').slice(0, 60) } : null;
  const ev = name === 'pageview' ? { k: 'pageview', n: document.title } : { k: 'event', n: name };
  post('mon_track', { site: 'norynta.com', sid, lang: navigator.language || '', ref: document.referrer.split('?')[0].slice(0, 300),
    mobile: /Mobi|Android|iPhone/i.test(navigator.userAgent), events: [{ ...ev, v: null, p: src, path: location.pathname }] }).catch(() => {});
}
export function post(fn, e) {
  return fetch(BASE + fn, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify({ e }) });
}

export async function vote(e) {
  try { const r = await (await post('idea_vote', e)).json(); if (r && r.ok) { track('try_vote_ok'); return true; } } catch { /* the caller shows the message */ }
  return false;
}

export function download(name, text, type = 'text/plain') { // text or a Blob
  const a = el('a', { href: URL.createObjectURL(text instanceof Blob ? text : new Blob([text], { type: type + ';charset=utf-8' })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  track('try_export');
}
export function copyButton(getText, label = 'Copy') {
  const b = el('button', { type: 'button', class: 'btn secondary small', text: label });
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(getText()); b.textContent = 'Copied'; track('try_export'); }
    catch { b.textContent = 'Copy failed. Select the text instead.'; }
    setTimeout(() => { b.textContent = label; }, 1800);
  };
  return b;
}
export function draft(title, text, rows) {
  const id = 'd' + Math.random().toString(36).slice(2);
  const ta = el('textarea', { id, rows: rows || Math.min(16, text.split('\n').length + 2) });
  ta.value = text;
  return el('div', { class: 'panel' }, el('div', { class: 'bar' }, el('label', { for: id, text: title }), copyButton(() => ta.value)), ta);
}

// The question at the end of every tool. Saved with the idea votes from /next/ (same function, same 12-month deletion).
export function askVote(slug) {
  const box = $('#ask');
  const msg = el('p', { class: 'msg', role: 'status' });
  const price = el('select', { name: 'price' }, ...[['', 'Choose one'], ['free', 'Only if it is free'], ['under20', 'Up to $20 a month'], ['20to49', '$20 to $49 a month'], ['50to199', '$50 to $199 a month'], ['200plus', '$200 a month or more']].map(([v, t]) => el('option', { value: v, text: t })));
  const note = el('textarea', { name: 'note', maxlength: 500, rows: 3 });
  const email = el('input', { type: 'email', name: 'email', maxlength: 200, autocomplete: 'email' });
  const hp = el('input', { name: 'website', tabindex: '-1', autocomplete: 'off' });
  const btn = el('button', { class: 'btn', type: 'submit', text: 'Send my answer' });
  const say = (t, bad) => { msg.textContent = t; msg.className = bad ? 'msg err' : 'msg'; };
  box.append(el('h2', { text: 'Should we build the full version?' }),
    el('form', { novalidate: true, onsubmit: async ev => {
      ev.preventDefault();
      const mail = email.value.trim();
      if (!price.value) return say('Choose what you would pay.', 1);
      if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(mail)) return say('That email address looks incomplete.', 1);
      btn.disabled = true; say('Sending…');
      try {
        const id = 'try-' + slug;
        if (!await vote({ picks: [id], top: id, price: price.value, email: mail, note: note.value, website: hp.value, from: 'try' })) throw 0;
        ev.target.reset(); say('Thank you. Your answer is saved.');
      } catch { say('That did not send. Please try again, or email hello@norynta.com.', 1); }
      btn.disabled = false;
    } },
      el('label', {}, 'What would you pay for a full version?', price),
      el('label', {}, 'What is missing? (optional)', note),
      el('label', {}, 'Email, if you want to hear about it (optional)', email),
      el('label', { class: 'hp', 'aria-hidden': 'true' }, 'Website', hp),
      el('p', { class: 'src' }, 'This form is sent to us. We delete answers after 12 months. ', el('a', { href: '/privacy', text: 'Privacy notice' })),
      el('div', {}, btn), msg));
}
export function start(slug) { track('pageview'); askVote(slug); }

// The share box and the invite count. Optional: a tool must work without it.
if (location.hostname === 'norynta.com') import('./loop.js').catch(() => {});
