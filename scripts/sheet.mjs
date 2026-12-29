// Kontaktbogen aus mehreren Laboraufnahmen: node scripts/sheet.mjs <ausgabe.png> <breite> <höhe> "<query1>" "<query2>" …
import { chromium } from 'playwright';
import sharp from 'sharp';
const [, , out, w, h, ...queries] = process.argv;
const W = +w, H = +h, base = process.env.BASE ?? 'http://127.0.0.1:5173/lab.html';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const shots = await Promise.all(queries.map(async (query) => {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', (e) => console.log('PAGEERROR', query, e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', query, m.text().slice(0, 300)); });
  await p.goto(`${base}?q=${process.env.Q ?? 'mid'}&${query}`);
  await p.waitForFunction(() => (window.__frames ?? 0) > 5, null, { timeout: 90000 });
  const buf = await p.screenshot();
  await p.close();
  return buf;
}));
await b.close();
const cols = Math.min(shots.length, +(process.env.COLS ?? 3)), rows = Math.ceil(shots.length / cols);
const tw = Math.round(1800 / cols), th = Math.round((tw * H) / W);
const tiles = await Promise.all(shots.map((s) => sharp(s).resize(tw, th).toBuffer()));
await sharp({ create: { width: tw * cols, height: th * rows, channels: 3, background: '#000' } })
  .composite(tiles.map((input, i) => ({ input, left: (i % cols) * tw, top: Math.floor(i / cols) * th }))).png().toFile(out);
