// Bildschirmfotos der gebauten Seite (npm run preview). Mehrere Scrollpositionen ergeben ein Übersichtsblatt.
// node scripts/shot.mjs <pfad> <datei> [breite] [höhe] [positionen: "0,800,sec:3.5,#id"] [spalten] [reduced]
import { chromium } from 'playwright';
import sharp from 'sharp';
const [, , path = '/', out = 'shot.png', w = 1440, h = 900, pos = '0', cols = 4, mode = ''] = process.argv;
const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference', hasTouch: +w < 800, isMobile: +w < 800 });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)); });
if (process.env.SEEN !== '0') await p.addInitScript(() => { try { localStorage.setItem('qwasar:intro', '1'); } catch {} });
await p.goto(BASE + path, { waitUntil: 'load' });
await p.waitForTimeout(+(process.env.WAIT || 6000));
const shots = [];
for (const spec of pos.split(',')) {
  if (spec.startsWith('#')) await p.evaluate((id) => document.querySelector(id)?.scrollIntoView(), spec);
  else if (spec.startsWith('sec:')) await p.evaluate((t) => window.scrollTo(0, t * 80), +spec.slice(4));
  else if (spec.startsWith('wait:')) await p.waitForTimeout(+spec.slice(5));
  else if (spec.startsWith('click:')) await p.click(spec.slice(6));
  else await p.evaluate((y) => window.scrollTo(0, y), +spec);
  if (spec.startsWith('wait:') && shots.length) shots.pop();
  await p.waitForTimeout(+(process.env.SETTLE || 2500));
  shots.push(await p.screenshot());
}
await b.close();
if (shots.length === 1) await sharp(shots[0]).toFile(out);
else {
  const c = Math.min(+cols, shots.length), r = Math.ceil(shots.length / c), sw = Math.round(1600 / c), sh = Math.round(sw * h / w);
  const tiles = await Promise.all(shots.map((s) => sharp(s).resize(sw, sh).toBuffer()));
  await sharp({ create: { width: sw * c, height: sh * r, channels: 3, background: '#000' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % c) * sw, top: Math.floor(i / c) * sh }))).png().toFile(out);
}
console.log('ok', out);
