// The bridge between the video tools and the phone: voice on the phone's own engine, gallery, share sheet, one purchase.
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Phone } from 'norynta-phone';
const PRODUCT = 'clipwren_pass', KEY = 'clipwren_pass';
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 32766) s += btoa(String.fromCharCode(...u8.subarray(i, i + 32766))); return s; };
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
class Tensor { constructor(type, data, dims) { this.type = type; this.data = data; this.dims = dims; } }
const pack = ([name, t]) => ({ name, type: t.type, dims: [...t.dims], data: (t.sent ||= b64(new Uint8Array(t.data.buffer, t.data.byteOffset, t.data.byteLength))) });

let voice; const notes = new Set(); Phone.addListener('progress', p => { for (const f of notes) f(p); });
const makeTalk = async () => { const { makeVoice, HUB } = await import('/try/video/voice.js'); return makeVoice({ Tensor, json: async p => JSON.parse((await Phone.text({ url: HUB + p })).text),
  open: async p => { const { id } = await Phone.open({ url: HUB + p }); return { run: async x => Object.fromEntries((await Phone.run({ id, inputs: Object.entries(x).map(pack) })).outputs.map(o => [o.name, new Tensor('float32', new Float32Array(bytes(o.data).buffer), o.dims)])) }; } }); };
async function talk(items, lang, say) {
  const size = {}, note = p => { size[p.file] = [p.loaded, p.total]; const v = Object.values(size), a = v.reduce((n, x) => n + x[0], 0), b = v.reduce((n, x) => n + x[1], 0); if (b > 2e6) say(['Loading {0}, first time only: {1} of {2} MB', '~the voice', Math.round(a / 1e6), Math.round(b / 1e6)]); }; notes.add(note);
  try { return await (await (voice ||= makeTalk()))(items, lang, null, say); } finally { notes.delete(note); }
}
// Large videos go over the bridge in parts, so memory stays low
async function put(blob, name) {
  const path = `out/${name}`, PART = 3 * 512 * 1024; await Filesystem.writeFile({ path, directory: Directory.Cache, data: b64(new Uint8Array(await blob.slice(0, PART).arrayBuffer())), recursive: true });
  for (let at = PART; at < blob.size; at += PART) await Filesystem.appendFile({ path, directory: Directory.Cache, data: b64(new Uint8Array(await blob.slice(at, at + PART).arrayBuffer())) });
  return (await Filesystem.getUri({ path, directory: Directory.Cache })).uri;
}
const share = async (blob, name) => { const uri = await put(blob, name); try { await Share.share({ files: [uri] }); } catch (e) { if (!/cancel/i.test(e?.message || '')) throw e; } };
async function save(blob, name) { if (!/^(video|image)/.test(blob.type)) { await share(blob, name); return ''; } const uri = await put(blob, name); await Phone.saveMedia({ path: uri, name, mime: blob.type }); return 'Saved to your photos.'; }

// One purchase, checked by the store on this phone
const pro = localStorage.getItem(KEY) === '1'; let store, item;
function ready() {
  const C = window.CdvPurchase; if (!C) return; store = C.store; const platform = window.Capacitor.getPlatform() === 'ios' ? C.Platform.APPLE_APPSTORE : C.Platform.GOOGLE_PLAY;
  store.register([{ id: PRODUCT, type: C.ProductType.NON_CONSUMABLE, platform }]);
  store.when().approved(t => t.verify()).verified(r => r.finish()).finished(own).productUpdated(own).receiptsReady(own); store.initialize([platform]).then(own).catch(() => {});
}
function own() { item = store.get(PRODUCT); const has = !!store.owned(PRODUCT); if (has !== (localStorage.getItem(KEY) === '1') && (has || item)) { localStorage.setItem(KEY, has ? '1' : '0'); if (has) location.reload(); } document.dispatchEvent(new Event('item')); }
let T = s => s; import('/try/video/i18n.js').then(m => { T = m.T; });
function offer(text) {
  const p = document.createElement('p'), b = document.createElement('button'), r = document.createElement('button'); p.append(text + ' ', b, ' ', r); b.type = r.type = 'button'; b.className = r.className = 'btn secondary small'; r.textContent = T('Restore purchase');
  const draw = () => { const o = item?.getOffer?.(), price = item?.pricing?.price; b.hidden = r.hidden = !(o && price); b.textContent = `Clipwren Pass · ${price}`; b.onclick = () => o.order(); r.onclick = () => store.restorePurchases(); }; draw(); document.addEventListener('item', draw); return p;
}
window.nativeApp = { pro, talk, share, save, offer }; document.addEventListener('deviceready', ready, { once: true });
