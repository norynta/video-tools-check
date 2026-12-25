// Sharing and invites for every page that loads kit.js.
//  1. After someone has used a tool, a small box under it offers to send the page to a friend.
//  2. ?from=<code> marks a visit from an invite link. When that visitor uses a tool, the inviter gets 7 days of the Tools Pass.
// A shared link is always the plain page address. Nothing typed into a tool, and nothing after # or ?, is ever added.
import { el, post, track } from './kit.js';
import { paid } from './pass.js';
import '../creators/link.js'; // notes a creator's link on every page that loads kit.js

const DAY = 864e5, CODE = /^[0-9a-f]{10}$/;
const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const call = async e => (await post('tools_invite', e)).json();

/** No box where a prompt to share would be tactless, or where there is nothing to share. */
export const QUIET = /^\/(soberlark|quitwren|moodlark|cyclewren|basalfinch|tummywren|feverwren|pillheron|drowseheron|hushheron|breathheron|try\/decoy|try\/ideas|pass|invite|creators|embed|next)\//;
export const mine = () => { const m = get('norynta_invite'); return m && CODE.test(m.code) ? m : null; };
export const shareLink = (path, code) => `https://norynta.com${path.replace(/index\.html$/, '')}?utm_source=share&utm_campaign=${code ? 'invite' : 'box'}${code ? '&from=' + code : ''}`;

export async function start() {
  const have = mine();
  if (have) return have;
  const r = await call({ a: 'new' });
  if (!r.ok) throw new Error('That did not work. Please try again in a minute.');
  const m = { code: r.code, key: r.key, until: 0, at: 0 };
  if (!set('norynta_invite', m)) throw new Error('This browser does not let us save your link. Turn off private mode and try again.');
  return m;
}
export async function refresh() {
  const m = mine();
  if (!m) return null;
  const r = await call({ a: 'status', code: m.code, key: m.key });
  if (!r.ok) return null;
  set('norynta_invite', { ...m, until: r.until ? Date.parse(r.until) : 0, at: Date.now() });
  return r;
}
/** The device share sheet, or the clipboard where there is none. Returns 'shared', 'copied' or ''. */
export async function send(link, title) {
  track('share_click');
  if (navigator.share) {
    try { await navigator.share({ title, url: link }); track('share_sent'); return 'shared'; } catch (e) { if (e.name === 'AbortError') return ''; }
  }
  try { await navigator.clipboard.writeText(link); track('share_sent'); return 'copied'; } catch { return ''; }
}

function box() {
  if (document.getElementById('share-box') || QUIET.test(location.pathname)) return;
  const host = el('aside', { id: 'share-box', 'aria-label': 'Share this page' }), root = host.attachShadow({ mode: 'open' });
  const m = mine(), link = shareLink(location.pathname, m?.code);
  const say = el('span', { role: 'status' });
  const btn = el('button', { type: 'button', text: 'Send this page', onclick: async () => {
    const r = await send(link, document.title);
    say.textContent = r === 'copied' ? 'Link copied.' : r === 'shared' ? 'Thank you.' : '';
    if (!r && !navigator.share) say.textContent = link;
  } });
  root.append(el('style', { text: ':host{display:block;max-width:720px;margin:28px auto;padding:0 16px;font:16px/1.5 system-ui,sans-serif}div{border-top:1px solid;border-bottom:1px solid;padding:16px 0}p{margin:0 0 10px}b{font-size:1.1em}button{font:inherit;font-weight:700;color:inherit;background:none;border:2px solid;border-radius:8px;padding:9px 18px;min-height:44px;cursor:pointer}span{margin-left:12px;overflow-wrap:anywhere}small{display:block;margin-top:10px;font-size:14px}a{color:inherit}:focus-visible{outline:3px solid;outline-offset:2px}@media print{:host{display:none}}' }),
    el('div', {}, el('p', {}, el('b', { text: 'Know someone who could use this?' })), btn, say,
      paid() ? null : el('small', {}, m ? 'Your invite link is used. ' : '', el('a', { href: '/invite/', text: m ? 'See your free days' : 'Invite friends and get 7 free days of the Tools Pass for each one' }))));
  const foot = document.querySelector('body > footer');
  foot ? foot.before(host) : document.body.append(host);
}

let timer = 0;
export function onTrack(name) {
  if (name !== 'try_use' && name !== 'try_export') return;
  const f = get('norynta_from');
  if (f && !f.done && Date.now() - f.at < 30 * DAY) {
    set('norynta_from', { ...f, done: true });
    call({ a: 'use', code: f.code, path: location.pathname }).catch(() => set('norynta_from', f));
  }
  // A result was saved or copied: ask now. A tool was only started: leave the person alone for a while.
  clearTimeout(timer);
  timer = setTimeout(box, name === 'try_export' ? 1200 : 45000);
}

/** Remembers an invite link once. The first link wins, and your own link does not count. */
export function arrive(search) {
  const code = new URLSearchParams(search).get('from') || '';
  if (!CODE.test(code) || code === mine()?.code || get('norynta_from')) return false;
  return set('norynta_from', { code, at: Date.now(), done: false });
}

if (location.hostname === 'norynta.com' && !navigator.webdriver) {
  addEventListener('norynta-track', e => onTrack(e.detail));
  if (arrive(location.search)) call({ a: 'open', code: get('norynta_from').code }).catch(() => {});
  const m = mine();
  if (m && Date.now() - (m.at || 0) > DAY) refresh().catch(() => {});
}
