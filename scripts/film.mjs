// Entwicklungswerkzeug: nimmt eine Bildfolge auf. Aufruf:
//   node scripts/film.mjs <url> <prefix> <breite> <höhe> '<schritte als JSON>'
// Schritte: {"wait":ms} | {"shot":"name"} | {"scroll":y} | {"click":"selector"} | {"hover":"selector"} | {"eval":"js"} | {"key":"Tab"}
import { chromium } from 'playwright';
const [url, prefix, w, h, stepsJson, reduced] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, reducedMotion: reduced === 'reduced' ? 'reduce' : 'no-preference', hasTouch: +w < 600, isMobile: +w < 600 });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/ReadPixels/.test(m.text())) logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
await page.goto(url);
for (const s of JSON.parse(stepsJson)) {
  if (s.wait) await page.waitForTimeout(s.wait);
  if (s.shot) await page.screenshot({ path: `${prefix}_${s.shot}.png` });
  if (s.scroll !== undefined) await page.evaluate((y) => window.scrollTo(0, y), s.scroll);
  if (s.click) await page.click(s.click, { timeout: 5000 });
  if (s.hover) await page.hover(s.hover);
  if (s.key) await page.keyboard.press(s.key);
  if (s.eval) console.log(JSON.stringify(await page.evaluate(s.eval)));
}
if (logs.length) console.log([...new Set(logs)].slice(0, 15).join('\n'));
await browser.close();
