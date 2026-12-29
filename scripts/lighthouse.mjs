// Lighthouse-Messung gegen den Produktionsbuild (vorher: npm run build && npm run preview).
// Aufruf: node scripts/lighthouse.mjs [basis-url]   → schreibt reports/lighthouse-*.json und eine Zusammenfassung.
import { mkdirSync, writeFileSync } from 'node:fs';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

const base = process.argv[2] || 'http://127.0.0.1:4173';
const chromePath = process.env.CHROME_PATH || '/opt/pw-browsers/chromium';
const pages = [['riss', '/#riss'], ['geschichte', '/geschichte'], ['qwasar', '/qwasar']];
mkdirSync(new URL('../reports/', import.meta.url), { recursive: true });
const only = process.env.LH_ONLY; // z. B. LH_ONLY=qwasar:mobile
const summary = [];
for (const form of ['mobile', 'desktop']) {
  for (const [name, path] of pages) {
    if (only && only !== `${name}:${form}`) continue;
    const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ['--headless=new', '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.LH_NOGL ? ['--disable-3d-apis'] : [])] });
    const desktop = form === 'desktop';
    const res = await lighthouse(base + path, {
      port: chrome.port, output: 'json', logLevel: 'error',
      onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
      formFactor: form,
      screenEmulation: desktop ? { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false } : undefined,
      throttling: desktop ? { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 1, requestLatencyMs: 0, downloadThroughputKbps: 0, uploadThroughputKbps: 0 } : undefined,
    });
    await chrome.kill();
    const l = res.lhr, a = l.audits;
    const row = {
      seite: name, geraet: form,
      performance: Math.round(l.categories.performance.score * 100), barrierefreiheit: Math.round(l.categories.accessibility.score * 100),
      bestPractices: Math.round(l.categories['best-practices'].score * 100), seo: Math.round(l.categories.seo.score * 100),
      FCP: a['first-contentful-paint'].displayValue, LCP: a['largest-contentful-paint'].displayValue, TBT: a['total-blocking-time'].displayValue, CLS: a['cumulative-layout-shift'].displayValue,
      auffaellig: Object.values(a).filter((x) => x.score !== null && x.score < 0.9 && x.scoreDisplayMode !== 'informative' && x.scoreDisplayMode !== 'manual' && x.scoreDisplayMode !== 'notApplicable').map((x) => x.id),
    };
    summary.push(row);
    console.log(JSON.stringify(row));
  }
}
if (!only) writeFileSync(new URL('../reports/lighthouse-summary.json', import.meta.url), JSON.stringify(summary, null, 2));
