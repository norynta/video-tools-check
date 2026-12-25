// What people search today, by country, and ready text made from it. One public feed, nothing about the visitor is sent except the language.
import { el } from '../kit.js';
import { T, LANG } from './i18n.js';
const URL_ = 'https://vvrlxzbngxfxddywidoq.supabase.co/rest/v1/rpc/video_trends_get', KEY = 'sb_publishable_OwXT7OfwIGkuIn420mavVA_MsAkzZGf', FEEDS = [['en', 'United States'], ['es', 'Mexico'], ['pt', 'Brazil'], ['fr', 'France'], ['de', 'Germany'], ['it', 'Italy'], ['ja', 'Japan'], ['ko', 'South Korea'], ['hi', 'India'], ['id', 'Indonesia'], ['zh', 'Taiwan']];
const got = {};
export const trends = lang => got[lang] ||= fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify({ p_lang: lang }) }).then(r => r.ok ? r.json() : null).catch(() => null);
// Puts the page language into text that shared files wrote in English
export function tr(root) { if (LANG === 'en' || !root) return root; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const t = w.currentNode.data, k = t.trim(); if (k) w.currentNode.data = t.replace(k, T(k)); } return root; }
const chips = d => el('p', { class: 'chips' }, ...(d.items || []).slice(0, 8).map(x => el('span', { text: `${x.t} ${x.n || ''}`.trim(), title: x.h?.[0] || '' })));
export async function ideaBox(box, use, can) {
  const d = await trends(LANG), ok = x => { try { return Object.values(can(x)).some(Boolean); } catch { return false; } }; if (!d?.items?.length) return;
  const row = el('div', { class: 'btns' }); if (d.ideas && ok(d.ideas)) row.append(el('button', { type: 'button', class: 'btn secondary small', text: T("Use today's idea"), onclick: () => use(d.ideas) }));
  box.replaceChildren(el('b', { text: T('Trending in {0} today', T(FEEDS.find(f => f[0] === LANG)?.[1] || 'United States')) }), chips(d), row); box.hidden = false;
  if (d.ideas && ok(d.ideas) && new URLSearchParams(location.search).has('idea')) use(d.ideas);
}
// The start page: today's searches, and the tools that already have an idea for them
export async function trendHome(box, tools, prefix) {
  const pick = el('select', { 'aria-label': T('Country') }, ...FEEDS.map(([k, n]) => el('option', { value: k, text: T(n) }))), body = el('div'); pick.value = FEEDS.some(f => f[0] === LANG) ? LANG : 'en';
  const draw = async () => { const lang = pick.value, d = await trends(lang); if (lang !== pick.value) return; body.replaceChildren(); if (!d?.items?.length) return body.append(el('p', { text: T('No list for this country right now.') })); body.append(chips(d)); const i = d.ideas; if (i && lang === LANG) body.append(el('p', { text: T('Ready to make, from these searches:') }), el('ul', { class: 'ideas' }, ...[['quiz-video', i.quiz?.title], ['story-video', i.story?.script?.split(/(?<=[.!?。！？।])/)[0]], ['would-you-rather', i.either?.text?.split('\n')[0].replace('|', '/')], ['post-story', i.post?.title], ['top-list', i.top?.title], ['emoji-quiz', i.emoji?.title], ['true-or-false', i.fact?.title]].filter(x => x[1]).map(([k, t]) => el('li', {}, el('a', { href: `${prefix}${k}/${window.nativeApp ? 'index.html' : ''}?idea=1`, text: t }), ` (${tools[k] || k})`)))); };
  pick.onchange = draw; await draw(); if (body.childElementCount) { box.append(el('div', { class: 'bar' }, el('h2', { text: T('Trending today') }), pick), body, el('p', { class: 'src', text: T('Source: Google Trends, updated through the day. Ideas are written by AI once a day.') })); box.hidden = false; }
}
