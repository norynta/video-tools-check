// node scripts/listing.mjs <out> : writes the store texts and pictures as fastlane reads them, <out>/play and <out>/apple. It stops when a text is too long or a picture has a size the store refuses.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import sharp from 'sharp';
const out = process.argv[2]; if (!out) throw new Error('Give a folder'); for (const d of ['play', 'apple']) rmSync(join(out, d), { recursive: true, force: true });
const { languages, ...en } = JSON.parse(readFileSync('store/listing.json', 'utf8')), all = { en, ...languages }, BG = '#17132b';
const play = { en: ['en-US'], es: ['es-ES', 'es-419'], pt: ['pt-BR'], fr: ['fr-FR'], de: ['de-DE'], it: ['it-IT'], id: ['id'], ja: ['ja-JP'], ko: ['ko-KR'], hi: ['hi-IN'], zh: ['zh-TW'] };
const apple = { en: ['en-US'], es: ['es-ES', 'es-MX'], pt: ['pt-BR'], fr: ['fr-FR'], de: ['de-DE'], it: ['it'], id: ['id'], ja: ['ja'], ko: ['ko'], hi: ['hi'], zh: ['zh-Hant'] };
const put = (dir, name, text, most) => { const n = [...(text || '')].length; if (!n || n > most) throw new Error(`${dir} ${name}: ${n} of ${most} characters`); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), text); };
for (const [k, x] of Object.entries(all)) {
  for (const c of play[k]) { const d = join(out, 'play', c); put(d, 'title.txt', en.name, 30); put(d, 'short_description.txt', x.short, 80); put(d, 'full_description.txt', x.description, 4000); }
  for (const c of apple[k]) { const d = join(out, 'apple/metadata', c); put(d, 'name.txt', en.name, 30); put(d, 'subtitle.txt', x.subtitle, 30); put(d, 'keywords.txt', x.keywords, 100); put(d, 'description.txt', x.description, 4000); put(d, 'privacy_url.txt', en.privacy, 255); put(d, 'support_url.txt', en.support, 255); }
}
put(join(out, 'apple/metadata'), 'primary_category.txt', en.category.apple, 50); put(join(out, 'apple/metadata'), 'copyright.txt', '2026 Norynta', 200);
const pics = join(out, 'play/en-US/images'), phone = join(pics, 'phoneScreenshots'), shots = join(out, 'apple/screenshots/en-US'), list = d => readdirSync(`store/shots/${d}`).filter(f => f.endsWith('.png')).sort(); mkdirSync(phone, { recursive: true }); mkdirSync(shots, { recursive: true });
const size = { iphone: ['1290x2796', '1320x2868'], ipad: ['2048x2732', '2064x2752'] };
for (const d of ['iphone', 'ipad']) for (const f of list(d)) { const m = await sharp(`store/shots/${d}/${f}`).metadata(); if (!size[d].includes(`${m.width}x${m.height}`) || m.hasAlpha) throw new Error(`${d}/${f} is ${m.width}x${m.height}, alpha ${m.hasAlpha}`); copyFileSync(`store/shots/${d}/${f}`, join(shots, `${d}-${f}`)); }
for (const f of list('android')) { const m = await sharp(`store/shots/android/${f}`).metadata(); if (Math.max(m.width, m.height) > 2 * Math.min(m.width, m.height) || Math.max(m.width, m.height) > 3840) throw new Error(`android/${f} is ${m.width}x${m.height}: Google allows at most 2 to 1`); copyFileSync(`store/shots/android/${f}`, join(phone, f)); }
const bird = n => sharp('assets/icon.svg', { density: 600 }).resize(n, n).png().toBuffer(), page = (w, h, layers) => sharp({ create: { width: w, height: h, channels: 3, background: BG } }).composite(layers).png();
await page(512, 512, [{ input: await bird(430) }]).toFile(join(pics, 'icon.png'));
const strip = await Promise.all(['1', '2', '3'].map(async (f, i) => ({ input: await sharp(`store/shots/android/${f}.png`).resize({ height: 440 }).png().toBuffer(), left: 330 + i * 235, top: 30 })));
await page(1024, 500, [{ input: await bird(230), left: 50, top: 135 }, ...strip]).toFile(join(pics, 'featureGraphic.png')); console.log(Object.keys(all).length, 'languages ready');
