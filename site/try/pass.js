// The $49 Norynta Tools Pass on the tool pages: saved projects, branded PDF and bigger lists.
// The payment reference is the pass. It is checked with the payment provider about once a day.
import { $, el, track } from './kit.js';
const FN = 'https://vvrlxzbngxfxddywidoq.supabase.co/functions/v1/tools-pass';
const DAY = 864e5, get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

export async function call(body) {
  const r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Payment is not reachable right now. Please try again in a minute.');
  return j;
}
export const stored = () => get('norynta_pass', null);
// A failed connection never locks a paying customer out: a good check lasts 30 days.
export const paid = () => { const p = stored(); return !!p && p.ok === true && Date.now() - p.at < 30 * DAY; };
// Days earned by inviting friends (/invite/). loop.js keeps the end date up to date.
export const invited = () => (get('norynta_invite', null)?.until || 0) > Date.now();
export const active = () => paid() || invited();
export async function verify(ref) {
  const { state } = await call({ action: 'check', ref });
  if (state === 'paid') set('norynta_pass', { ref, ok: true, at: Date.now() });
  else if (stored()?.ref === ref) set('norynta_pass', { ref, ok: false, at: Date.now() });
  return state;
}
const p = stored();
if (p?.ok && Date.now() - p.at > DAY) verify(p.ref).catch(() => {});

// Free runs take the first `free` lines. The pass takes up to `max`.
export function lines(rows, free, max) {
  const cap = active() ? max : free;
  return { rows: rows.slice(0, cap), cut: rows.length > cap ? rows.length - cap : 0, cap };
}
export const offer = text => el('p', {}, text + ' ', el('a', { href: '/pass/', text: 'Get the pass: $49 once, all tools' }));

export function report(title, source) {
  const b = get('norynta_brand', {}), copy = source.cloneNode(true);
  const typed = source.querySelectorAll('textarea');
  copy.querySelectorAll('textarea').forEach((t, i) => t.replaceWith(el('pre', { text: typed[i].value })));
  copy.querySelectorAll('button,iframe,script').forEach(n => n.remove());
  $('#report')?.remove();
  const box = el('div', { id: 'report' }, el('div', { class: 'rhead' }, b.logo ? el('img', { src: b.logo, alt: '' }) : null, el('strong', { text: b.name || '' }), el('span', { text: new Date().toLocaleDateString() })), el('h1', { text: title }), copy);
  document.body.append(box);
  document.body.classList.add('printing');
  addEventListener('afterprint', () => { document.body.classList.remove('printing'); box.remove(); }, { once: true });
  const img = box.querySelector('.rhead img');
  (img ? img.decode().catch(() => {}) : Promise.resolve()).then(() => window.print());
  track('try_export');
}

// options: title, out (element to print), inputs (name to field, for saved projects)
export function extras(slug, { title, out, inputs }) {
  const box = el('section', { class: 'panel', id: 'extras' });
  out.after(box);
  if (!active()) {
    box.append(offer(`${inputs ? 'Save projects and put' : 'Put'} your logo on PDF reports.`));
    return;
  }
  const brand = get('norynta_brand', {}), msg = el('p', { class: 'msg', role: 'status' }), say = t => { msg.textContent = t; };
  const name = el('input', { value: brand.name || '', maxlength: 80 }), logo = el('input', { type: 'file', accept: 'image/png,image/jpeg' });
  name.onchange = () => { brand.name = name.value.trim(); set('norynta_brand', brand); };
  logo.onchange = () => {
    const f = logo.files[0];
    if (!f) return;
    if (!/^image\/(png|jpeg)$/.test(f.type) || f.size > 500_000) return say('Use a PNG or JPG under 500 KB.');
    const rd = new FileReader();
    rd.onload = () => { brand.logo = rd.result; say(set('norynta_brand', brand) ? 'Logo saved in this browser.' : 'This browser has no space left for the logo.'); };
    rd.readAsDataURL(f);
  };
  box.append(el('h3', { text: 'Your pass' }), el('label', {}, 'Company name on reports', name), el('label', {}, 'Logo', logo),
    el('div', { class: 'btns' }, el('button', { type: 'button', class: 'btn small', text: 'PDF with your logo', onclick: () => out.textContent.trim() ? report(title, out) : say('Run the tool first.') })));
  if (inputs) {
    const key = 'norynta_saved_' + slug, all = get(key, {}), pick = el('select', {}), label = el('input', { maxlength: 60 });
    const draw = () => pick.replaceChildren(...Object.keys(all).map(k => el('option', { value: k, text: k })));
    const button = (text, onclick) => el('button', { type: 'button', class: 'btn secondary small', text, onclick });
    draw();
    box.append(el('label', {}, 'Name this project', label), el('div', { class: 'btns' }, button('Save', () => {
      const k = label.value.trim(); if (!k) return say('Type a name first.');
      all[k] = Object.fromEntries(Object.entries(inputs).filter(([, n]) => n.type !== 'password').map(([f, n]) => [f, n.value]));
      if (!set(key, all)) { delete all[k]; return say('This browser has no space left.'); }
      draw(); pick.value = k; say('Saved in this browser.');
    })), el('label', {}, 'Saved projects', pick), el('div', { class: 'btns' }, button('Open', () => {
      const v = all[pick.value]; if (!v) return say('Nothing saved yet.');
      for (const f in v) if (inputs[f]) inputs[f].value = v[f];
      say('Opened.');
    }), button('Delete', () => { if (!all[pick.value]) return; delete all[pick.value]; set(key, all); draw(); say('Deleted.'); })));
  }
  box.append(msg);
}
