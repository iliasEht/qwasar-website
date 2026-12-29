// Standbilder der sieben Abschnitte der Geschichte für die Fassung ohne 3D-Grafik.
// Voraussetzung: laufender Entwicklungsserver (npm run dev). Aufruf: npm run posters
import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:5173/lab.html';
const SHOTS = [['prolog', 5], ['kapitel-1', 36.5], ['kapitel-2', 52], ['kapitel-3', 93], ['kapitel-4', 124.5], ['kapitel-5', 143], ['kapitel-6', 178.5]];
const out = new URL('../public/assets/qwasar/poster/', import.meta.url);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
for (const [name, t] of SHOTS) {
  await p.goto(`${BASE}?q=high&scene=story&t=${t}`);
  await p.waitForFunction(() => (window.__frames ?? 0) > 6, null, { timeout: 90000 });
  const png = await p.screenshot();
  await sharp(png).resize(960, 540).webp({ quality: 78 }).toFile(new URL(`${name}.webp`, out).pathname);
  console.log('poster', name);
}
await b.close();
