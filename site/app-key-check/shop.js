// The full version: one payment, no account. The payment reference is the key, checked about once a day. A failed connection never locks a buyer out.
const FN = 'https://vvrlxzbngxfxddywidoq.supabase.co/functions/v1/tools-pass', DAY = 864e5;
                                                     
export const refIn = (t        ) => /cs_live_[A-Za-z0-9]{10,200}/.exec(t)?.[0] ?? null;
const read = (slot        )              => { try { const p = JSON.parse(localStorage.getItem(slot) || 'null'); return p && refIn(p.ref) === p.ref && typeof p.ok === 'boolean' && typeof p.at === 'number' ? p : null; } catch { return null; } };
const write = (slot        , p      ) => { try { localStorage.setItem(slot, JSON.stringify(p)); } catch { /* private window */ } };
export const full = (slug        ) => { const p = read(`${slug}-pass`); return !!p?.ok && Date.now() - p.at < 30 * DAY; };
                                                                                                           
export function shop({ slug, price, lines, box, track }      ) {
  const slot = `${slug}-pass`, el =                                        (t   , text = '', cls = '') => { const e = document.createElement(t); e.textContent = text; if (cls) e.className = cls; return e; }, note = el('p'); note.setAttribute('role', 'status');
  const call = async (body        ) => { let r          ; const sorry = 'Payment is not reachable right now. Please try again in a minute.'; const ask = () => fetch(FN, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, product: slug }) }); try { r = await ask().catch(() => ask()); } catch { throw new Error(sorry); } const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || sorry); return j; };
  const verify = async (ref        )                  => { const { state } = await call({ action: 'check', ref }); if (state === 'paid') write(slot, { ref, ok: true, at: Date.now() }); else if (read(slot)?.ref === ref) write(slot, { ref, ok: false, at: Date.now() }); return state; };
  const busy = async (b                   , f                     ) => { b.disabled = true; note.textContent = 'One moment…'; try { await f(); } catch (e) { note.textContent = (e         ).message; } b.disabled = false; };
  const enter = async (t        ) => { const r = refIn(t); if (!r) throw new Error('That is not a link or reference from your receipt page.'); const st = await verify(r); if (st === 'paid') { track('pass_open'); setTimeout(() => location.reload(), 400); note.textContent = 'Your full version is open.'; } else note.textContent = st === 'pending' ? 'Your payment is still being processed. Open this link again in a few minutes.' : st === 'refunded' ? 'This payment was refunded.' : 'We could not find that payment. Write to hello@norynta.com and we will look.'; };
  if (full(slug)) {
    const link = `${location.origin}/${slug}/?ref=${read(slot) .ref}`, copy = el('button', 'Copy my link', 'quiet'); copy.type = 'button';
    copy.addEventListener('click', () => void navigator.clipboard.writeText(link).then(() => { copy.textContent = 'Copied'; }, () => { note.textContent = link; }));
    box.replaceChildren(el('h2', 'Full version is open'), el('p', 'Keep this link. Open it on another device to use the full version there.'), copy, note);
  } else {
    const list = el('ul'), buy = el('button', `Get the full version for $${price}`), more = el('details'), ref = el('input'), open = el('button', 'Open', 'quiet'); buy.type = open.type = 'button'; buy.id = 'buy';
    list.append(...lines.map(l => el('li', l))); ref.placeholder = 'Your link or payment reference'; ref.setAttribute('aria-label', ref.placeholder); ref.autocomplete = 'off'; more.append(el('summary', 'Already bought it?'), ref, open);
    buy.addEventListener('click', () => { track('pass_click'); void busy(buy, async () => { const country = await fetch('/cdn-cgi/trace', { signal: AbortSignal.timeout(5000) }).then(r => r.ok ? r.text() : '').then(t => /^loc=([A-Z]{2})$/m.exec(t)?.[1] ?? null).catch(() => null); location.href = (await call({ action: 'buy', country })).url; }); });
    open.addEventListener('click', () => void busy(open, () => enter(ref.value)));
    box.replaceChildren(el('h2', 'Full version'), list, buy, el('small', `$${price} once. No subscription and no account. You pay on Stripe's page. Not on sale in the EU yet.`), more, note);
  }
  box.hidden = false; const q = new URLSearchParams(location.search), r = q.get('ref'), p = read(slot);
  if (r) { history.replaceState(null, '', location.pathname); note.textContent = 'Checking your payment…'; enter(r).catch(e => { note.textContent = `${(e         ).message} Your payment is safe: open the link from your receipt page again.`; }); }
  else if (q.has('cancelled')) { history.replaceState(null, '', location.pathname); note.textContent = 'Nothing was charged.'; }
  else if (p?.ok && Date.now() - p.at > DAY) verify(p.ref).catch(() => {});
}
