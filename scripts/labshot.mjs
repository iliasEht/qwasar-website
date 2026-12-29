// Aufnahme einer Laboransicht: node scripts/labshot.mjs "<query>" <datei> [breite] [höhe]
import { chromium } from 'playwright';
const [, , query = '', out = 'lab.png', w = 1280, h = 720, base = 'http://127.0.0.1:5173/lab.html'] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
p.on('console', (m) => { if (m.type() === 'error' || /ERROR|WARNING: 0:|THREE/.test(m.text())) console.log('CONSOLE', m.text().slice(0, 600)); });
await p.goto(`${base}?q=high&${query}`);
await p.waitForFunction(() => (window.__frames ?? 0) > 6, null, { timeout: 60000 });
await p.screenshot({ path: out });
await b.close();
