// The shared parts of the games: a puzzle for each day, streaks, sounds, a result to share, and the bar around the board.
import { APP, $, copy, full, h, load, save, say, shop, track, upsell } from './kit.js'; import { rng } from './rand.js';
import { hash } from './hash.js'; export { hash };
export const clock = (s        ) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const ZERO = Date.UTC(2026, 11, 1);
export const dayOf = (d = new Date()) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - ZERO) / 864e5) + 1;
export const dayName = (n        ) => new Date(ZERO + (n - 1) * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const wait = (ms        ) => new Promise      (ok => { setTimeout(ok, matchMedia('(prefers-reduced-motion:reduce)').matches ? Math.min(ms, 40) : ms); });

let ac                      = null, loud = load('sound', true);
export function tone(f        , d = .12, type                 = 'sine', v = .07, at = 0) { if (!loud) return; try { ac ??= new AudioContext(); const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); } catch { /* no sound here */ } }
export const sound = (n                                ) => { if (n === 'tap') tone(420, .05, 'triangle'); else if (n === 'good') { tone(520, .1); tone(780, .16, 'sine', .07, .07); } else if (n === 'bad') tone(160, .18, 'square', .03); else [523, 659, 784, 1047].forEach((f, i) => tone(f, .3, 'triangle', .07, i * .11)); };

/** A small window over the page. The first button is the main one. */
export function ask(title        , body                          , buttons                            = [['Close']]) {
  const d = h('dialog', { class: 'dlg' }, h('h2', { text: title }), ...body.filter(b => b !== null).map(b => typeof b === 'string' ? h('p', { text: b }) : b), h('div', { class: 'row' }, ...buttons.map(([t, f], i) => h('button', { type: 'button', class: i ? 'quiet' : null, text: t, onclick: () => { d.close(); d.remove(); f?.(); } }))));
  d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); return d;
}
export async function share(text        , b                   , path = '') { const t = `${text}\nhttps://norynta.com/${APP.slug}/${path}`; track('try_export'); if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ text: t }); return; } catch (e) { if ((e         ).name === 'AbortError') return; } } await copy(t, b); }

                                                                                                                                                                                                                                                                      
/** A board of buttons: tap, long press, drag over cells, and arrow keys. */
export function cells(w        , n        , o       ) {
  const at = Array.from({ length: n }, (_, i) => h('button', { type: 'button', tabindex: i ? -1 : 0, 'data-i': i, 'aria-label': o.label?.(i) })), box = h('div', { class: `cells ${o.cls ?? ''}`, style: `--w:${w};${o.over ? 'touch-action:none' : ''}` }, ...at);
  const under = (e              ) => { const t = document.elementFromPoint(e.clientX, e.clientY)?.closest             ('[data-i]'); return t && box.contains(t) ? Number(t.dataset.i) : -1; }; let from = -1, cur = -1, skip = false, held = 0;
  box.addEventListener('pointerdown', e => { const i = under(e); skip = false; if (i < 0 || e.button) return; from = cur = i; o.start?.(i); if (o.tap) held = window.setTimeout(() => { if (from === i && cur === i) { skip = true; navigator.vibrate?.(15); o.tap (i, true); } }, 420); });
  box.addEventListener('pointermove', e => { if (from < 0) return; const i = under(e); if (i >= 0 && i !== cur) { clearTimeout(held); cur = i; if (o.over) { skip = true; o.over(i, from); } } });
  const up = () => { clearTimeout(held); if (from >= 0) { const [a, b] = [cur, from]; from = -1; o.end?.(a, b); } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  box.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(held); const t = (e.target           ).closest             ('[data-i]'); if (t && !skip && (e                ).pointerType !== 'touch') { from = -1; o.tap?.(Number(t.dataset.i), true); } });
  box.addEventListener('click', e => { const t = (e.target           ).closest             ('[data-i]'); if (!t) return; if (skip) { skip = false; return; } o.tap?.(Number(t.dataset.i), false); });
  box.addEventListener('keydown', e => { const i = Number((e.target               ).dataset.i); if (Number.isNaN(i)) return; if (o.key?.(i, e.key)) { e.preventDefault(); return; } const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -w, ArrowDown: w }[e.key]; if (!d) return; e.preventDefault(); const j = i + d; if (at[j] && !(Math.abs(d) === 1 && Math.floor(i / w) !== Math.floor(j / w))) { at[i] .tabIndex = -1; at[j] .tabIndex = 0; at[j] .focus(); } });
  return { box, at };
}

                                                                                                                                                                                                                                                                                                                         
                                                                                                                      
                                                                                                                                                                                            
                     
                                                                                                                                                                                                                                                                                                                                                                                                                 
                                                                                                                                                    
  
/** Everything around the board. The game itself is `start`, which draws into `a.box`. */
export function arena(o       ) {
  let word = o.word ?? 'puzzle'; const T = dayOf(), box = h('div', { class: 'pbox' }), what = h('strong'), time = h('span', { class: 'pclock' }), note = h('p', { class: 'pnote', role: 'status' }), acts = h('div', { class: 'row pacts' }), stats = h('dl', { class: 'pstats' }), pickM = h('select', { 'aria-label': 'Which kind' }), pickL = h('select', { 'aria-label': `Which ${o.levels?.word ?? 'level'}` });
  let cur     , play       = {}, tick = 0; const st = () => load                      ('stats', {}), open = (m        ) => full() || !o.freeModes || o.freeModes.includes(m), days = () => load                        ('days', {}), reached = () => load('level', 1);
  const put = () => save('cur', cur), label = (m        ) => o.modes.find(x => x[0] === m)?.[1] ?? m;
  /** The kind to go on with: a daily game can be of a kind that belongs to the full version. */
  const next = () => cur && open(cur.mode) ? cur.mode : o.pickMode && open(o.pickMode) ? o.pickMode : o.freeModes?.[0] ?? o.modes[0] [0];
  function go(c                                       ) {
    play.stop?.(); cur = { secs: 0, ...c }; word = o.words?.[c.mode] ?? o.word ?? 'puzzle'; newB.textContent = `New ${word}`; box.replaceChildren(); note.textContent = ''; what.textContent = o.levels && (cur.level || !cur.day) ? `${(o.levels.word ?? 'level')[0] .toUpperCase()}${(o.levels.word ?? 'level').slice(1)} ${cur.level}` : cur.day ? `${cur.day === T ? `Today, ${dayName(T)}` : dayName(cur.day)}${o.modes.length > 1 ? `, ${/[a-z][A-Z]|[a-z] [A-Z]/.test(label(cur.mode)) ? label(cur.mode) : label(cur.mode).toLowerCase()}` : ''}` : label(cur.mode); pickM.value = next(); pickL.value = String(cur.level); show();
    const saved = c.state; cur.state = saved; play = o.start({ box, mode: cur.mode, seed: cur.seed, day: cur.day, level: cur.level, r: rng(cur.seed), end, note: t => { note.textContent = t; }, keep: s => { if (!cur.done) { if (cur.state === undefined) track('try_use'); cur.state = s; put(); } }, secs: () => cur.secs }, saved);
    const b = (t        , f                          ) => f && h('button', { type: 'button', class: 'quiet', text: t, onclick: () => { if (!cur.done || t === 'Restart') f(); } }); acts.replaceChildren(...[b('Undo', play.undo), b('Hint', play.hint), b('Restart', play.again ?? (() => { go({ ...cur, state: undefined, done: false, secs: 0 }); }))].filter(x => !!x)                 , ...(play.extra ?? []));
    if (what.isConnected && what.getBoundingClientRect().top < 0) what.parentElement .scrollIntoView({ block: 'start' });
  }
  const fresh = (mode = cur?.mode ?? o.pickMode ?? o.modes[0] [0]) => {
    if (!open(mode)) { upsell(label(mode)); if (cur) { pickM.value = next(); return; } mode = o.freeModes [0] ; }
    if (o.freeGames && !full()) { const k = load                          ('today', { d: T, n: 0 }), n = k.d === T ? k.n : 0; if (n >= o.freeGames) { upsell(`More than ${o.freeGames} extra games a day`); return; } save('today', { d: T, n: n + 1 }); }
    go({ mode, seed: Math.floor(Math.random() * 2 ** 32), day: null, level: 0 }); put();
  };
  const daily = (n        ) => { go({ mode: o.daily (n), seed: hash(`${APP.slug}-${n}`), day: n, level: 0 }); put(); }, level = (n        ) => { const L = o.levels ; if (n > L.total) n = 1; if (n > L.free && !full()) { if (cur) pickL.value = String(cur.level); upsell(`${(L.word ?? 'level')[0] .toUpperCase()}${(L.word ?? 'level').slice(1)} ${L.free + 1} and later`); return; } go({ mode: o.modes[0] [0], seed: hash(`${APP.slug}-L${n}`), day: null, level: n }); put(); };
  function end(how                         , title        , e                                                    = {}) {
    if (cur.done) return; cur.done = true; delete cur.state; put(); for (const x of acts.children) if (/^(Undo|Hint)$/.test(x.textContent )) (x                     ).disabled = true; sound(how === 'win' ? 'win' : how === 'draw' ? 'good' : 'bad'); const all = st(), key = o.levels ? 'levels' : cur.mode, m = all[key] ??= { w: 0, l: 0, d: 0 }, v = e.score ?? (o.best === 'time' ? cur.secs : undefined); let record = false;
    m[how === 'win' ? 'w' : how === 'loss' ? 'l' : 'd']++; if (v !== undefined && o.best && (how === 'win' || o.best === 'high') && (m.best === undefined || (o.best === 'high' ? v > m.best : v < m.best))) { record = m.best !== undefined; m.best = v; } save('stats', all);
    if ((how === 'win' || o.tally) && cur.day) save('days', { ...days(), [cur.day]: Math.round(cur.secs) }); if (how === 'win' && o.levels && cur.level >= reached()) save('level', Math.min(o.levels.total, cur.level + 1)); show();
    const run = streak(), text = e.share ?? `${APP.name}, ${cur.day ? dayName(cur.day) : what.textContent}: ${title}`, sh = h('button', { type: 'button', class: 'quiet', text: 'Share the result', onclick: () => void share(text + (cur.day === T && run > 1 ? `, ${run} days in a row` : ''), sh) });
    setTimeout(() => ask(title, [e.line ?? null, record ? 'That is your best so far.' : null, cur.day === T && run > 1 ? `${run} days in a row.` : null, how === 'win' ? sh : null], [[how === 'win' && o.levels ? 'Next' : how === 'loss' ? 'Try again' : `New ${word}`, () => how === 'win' && o.levels ? level(cur.level ? cur.level + 1 : reached()) : how === 'loss' ? go({ ...cur, state: undefined, done: false, secs: 0 }) : fresh(next())], ['Look at the board']]), 350);
  }
  const streak = () => { const d = days(); let n = d[T] !== undefined ? T : T - 1, k = 0; while (d[n] !== undefined) { k++; n--; } return k; };
  function show() {
    pickM.replaceChildren(...o.modes.map(([v, t]) => h('option', { value: v, text: open(v) ? t : `${t} (full version)`, selected: v === (cur ? next() : null) }))); if (o.levels && pickL.options.length !== o.levels.total) pickL.replaceChildren(...Array.from({ length: o.levels.total }, (_, i) => h('option', { value: i + 1, text: `${i + 1}` })));
    const s = st()[o.levels ? 'levels' : cur?.mode ?? ''], v = (x        ) => o.best === 'time' ? clock(x) : `${x}${o.unit ? ` ${o.unit}` : ''}`, item = (k        , t        ) => h('div', {}, h('dt', { text: k }), h('dd', { text: t }));
    stats.replaceChildren(...(s || (o.daily && streak()) ? [...(s?.best !== undefined ? [item('Best', v(s.best))] : []), ...(o.levels ? [item('Reached', String(reached()))] : s ? [item(o.tally ?? (s.l || s.d || /game|deal|run/.test(word) ? 'Won' : 'Solved'), String(o.tally ? s.w + s.l + s.d : s.w))] : []), ...(!o.levels && !o.tally && s?.l ? [item('Lost', String(s.l))] : []), ...(!o.tally && s?.d ? [item('Drawn', String(s.d))] : []), ...(o.daily ? [item('Days in a row', String(streak()))] : [])] : []));
    past.hidden = !o.daily || !full(); if (nowB) nowB.hidden = !o.daily || cur?.day === T;
  }
  const nowB = o.daily ? h('button', { type: 'button', class: 'quiet', text: `Today's ${word}`, onclick: () => daily(T) }) : null, day = h('input', { type: 'date', 'aria-label': 'A past day', min: '2026-12-01', onchange: () => { const n = Math.floor((Date.parse(day.value + 'T00:00:00Z') - ZERO) / 864e5) + 1; if (n >= 1 && n <= T) daily(n); else say(`Pick a day from Dec 1, 2026 to today.`, true); } }), past = h('label', { text: 'Play a past day' }, day);
  const newB = h('button', { type: 'button', text: `New ${word}`, onclick: () => fresh(pickM.value || o.modes[0] [0]) }), mute = h('button', { type: 'button', class: 'link', text: loud ? 'Sound is on' : 'Sound is off', onclick: () => { loud = !loud; save('sound', loud); mute.textContent = loud ? 'Sound is on' : 'Sound is off'; sound('tap'); } }), how = h('details', { class: 'phow', open: load('seen', false) ? null : true }, h('summary', { text: 'How to play' }), h('ul', {}, ...o.how.map(t => h('li', { text: t }))));
  pickM.addEventListener('change', () => fresh(pickM.value)); pickL.addEventListener('change', () => level(Number(pickL.value)));
  $('app').append(h('div', { class: 'play' }, h('section', { class: 'pmain' }, h('div', { class: 'pbar' }, what, o.clock === false ? null : time), note, box, acts), h('section', { class: 'pside' }, stats, nowB, o.levels ? h('div', { class: 'pair' }, h('label', { text: `Go to ${o.levels.word ?? 'level'}` }, pickL), h('button', { type: 'button', class: 'quiet', text: 'Next', onclick: () => level(cur.level ? cur.level + 1 : reached()) })) : h('div', { class: o.modes.length > 1 ? 'pair' : null }, o.modes.length > 1 ? pickM : null, newB), past, how, mute)));
  save('seen', true); const c = load            ('cur', null); if (c && !c.done && (c.day === null || c.day === T || c.state) && o.modes.some(m => m[0] === c.mode)) go(c); else if (o.levels) { const n = Math.min(reached(), full() ? 1e9 : o.levels.free); go({ mode: o.modes[0] [0], seed: hash(`${APP.slug}-L${n}`), day: null, level: n }); } else if (o.daily && days()[T] === undefined) daily(T); else go({ mode: c?.mode && open(c.mode) ? c.mode : o.pickMode ?? o.modes[0] [0], seed: Math.floor(Math.random() * 2 ** 32), day: null, level: 0 });
  tick = window.setInterval(() => { if (document.hidden || cur.done) return; cur.secs++; time.textContent = clock(cur.secs); if (cur.secs % 10 === 0 && cur.state !== undefined) put(); }, 1000); time.textContent = clock(cur .secs); void tick;
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && play.undo && !cur.done) { e.preventDefault(); play.undo(); } }); shop(show); return { go, fresh, cur: () => cur };
}
