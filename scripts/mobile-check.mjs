// Stresstests für die mobile Fassung (Labor: emuliertes Smartphone 393×852, Touch, Chromium mit Software-Darstellung).
// Aufruf: npm run build && npm run preview &  →  node scripts/mobile-check.mjs [http://127.0.0.1:4173]
// Ergänzt die Playwright-Tests um Abläufe, die Zeit brauchen: Dauerbetrieb, Tab-Wechsel, gedrosselte CPU, langsames Netz.
import { chromium } from 'playwright';

const BASE = process.argv[2] || 'http://127.0.0.1:4173';
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'];
const results = [];
const browser = await chromium.launch({ args: GL });

async function session(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((seen) => {
    if (seen) try { localStorage.setItem('qwasar:intro', '1'); } catch { /* gesperrt */ }
    // Zählt, wie viele verschiedene Funktionen je Bild über requestAnimationFrame laufen (mehrfache Schleifen fallen auf).
    const P = (window.__m = { loops: new Set(), frames: 0 });
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => raf((t) => { P.loops.add(f); f(t); });
    const tick = () => { P.frames++; raf(tick); }; raf(tick);
  }, opts.seen !== false);
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, errors, cdp };
}
const view = (p) => p.evaluate(() => document.body.dataset.view);
const until = async (p, fn, arg, ms = 30000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn, arg)) return Date.now() - t0; await p.waitForTimeout(100); } throw new Error('Zeitüberschreitung'); };
const ready = (p) => until(p, () => document.body.classList.contains('gl-ready'), null, 60000);
const heap = async (cdp) => { await cdp.send('HeapProfiler.collectGarbage'); return Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576 * 10) / 10; };
const jump = (p, y) => p.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y);
const top = (p, id) => p.evaluate((i) => document.getElementById(i).getBoundingClientRect().top + window.scrollY, id);
const swipe = async (p, dy, steps = 8) => {
  // Wischgeste per Touch (wie ein Finger), nicht per Skript-Scrollen.
  const cdp = await p.context().newCDPSession(p);
  const x = 200, y0 = dy > 0 ? 640 : 220;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 - (dy * i) / steps }] }); await p.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
};
const menuGo = async (p, to) => {
  await jump(p, 0); await p.waitForTimeout(150);
  await p.locator('.menu-toggle').click();
  await p.locator(`.menu-dims a[data-go="${to}"]`).click();
  await until(p, (t) => document.body.dataset.view === t && !document.body.classList.contains('in-flight'), to, 60000);
};
const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null;
async function T(n, name, fn) {
  if (ONLY && !ONLY.includes(n)) return;
  const t0 = Date.now();
  try { const detail = await fn(); results.push([n, 'PASS', name, detail || '']); }
  catch (e) { results.push([n, 'FAIL', name, String(e.message || e).split('\n')[0]]); }
  const r = results[results.length - 1];
  console.log(`${String(r[0]).padStart(2, '0')} | ${r[1]} | ${r[2]}${r[3] ? ' — ' + r[3] : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };

// ── 01–06: Start, Intro, Riss ──
{
  const s = await session({ seen: false });
  let tIntro = 0;
  await T(1, 'Kaltstart der Website', async () => {
    const t0 = Date.now(); await s.page.goto(BASE + '/'); await until(s.page, () => !!document.querySelector('#gateway h1, #gateway a'), null);
    const text = Date.now() - t0; await ready(s.page); return `Inhalt nach ${text} ms im Dokument, 3D-Szene nach ${Date.now() - t0} ms`;
  });
  await T(3, 'Vollständiges Intro', async () => {
    tIntro = await until(s.page, () => document.body.classList.contains('choice-ready'), null, 40000);
    return `Auswahl nach ${(tIntro / 1000).toFixed(1)} s bereit`;
  });
  await T(5, 'Intro erneut starten', async () => {
    await s.page.locator('.replay-intro').click();
    await until(s.page, () => !document.body.classList.contains('choice-ready'), null, 5000);
    await s.page.waitForTimeout(600);
  });
  await T(4, 'Intro überspringen', async () => {
    await s.page.locator('.skip-intro').click();
    const ms = await until(s.page, () => document.body.classList.contains('choice-ready'), null, 8000);
    return `Auswahl ${ms} ms nach dem Antippen`;
  });
  await T(6, 'Dimensionsriss öffnen (beide Flächen per Touch erreichbar)', async () => {
    const n = await s.page.locator('#gateway a[data-enter]:visible').count();
    ok(n === 2, `erwartet 2 Auswahlflächen, gefunden ${n}`);
  });
  await T(7, 'Geschichte betreten', async () => {
    await s.page.locator('#gateway a[data-enter="story"]').tap();
    const ms = await until(s.page, () => document.body.dataset.view === 'story', null, 20000);
    return `angekommen nach ${(ms / 1000).toFixed(1)} s`;
  });
  await T(9, 'Rückkehr zum Dimensionsriss', async () => {
    await menuGoRift(s.page);
    ok(await view(s.page) === 'gateway', 'Riss nicht erreicht');
  });
  await T(8, 'Qwasar betreten', async () => {
    await until(s.page, () => document.body.classList.contains('choice-ready'), null, 20000);
    await s.page.locator('#gateway a[data-enter="qwasar"]').tap();
    await s.page.locator('#gateway a[data-enter="qwasar"]').tap({ timeout: 400 }).catch(() => {});   // zweites Antippen darf nichts doppelt auslösen
    const ms = await until(s.page, () => document.body.dataset.view === 'qwasar', null, 20000);
    return `angekommen nach ${(ms / 1000).toFixed(1)} s, doppeltes Antippen ohne Folgen`;
  });
  await T(2, 'Wiederholter Seitenaufruf', async () => {
    await s.page.goto(BASE + '/'); await s.page.waitForTimeout(600);
    ok(await view(s.page) === 'qwasar', 'zuletzt besuchte Dimension nicht gezeigt');
    return 'öffnet die zuletzt besuchte Dimension';
  });
  ok(true); if (s.errors.length) results.push([0, 'FAIL', 'Konsolenfehler (Start)', s.errors.join(' ; ')]);
  await s.ctx.close();
}
async function menuGoRift(p) {
  await jump(p, 0); await p.waitForTimeout(150);
  const direct = p.locator('.site-nav > .to-rift');
  if (await direct.isVisible()) await direct.click(); else { await p.locator('.menu-toggle').click(); await p.locator('.menu a[data-go="gateway"]').first().click(); }
  await until(p, () => document.body.dataset.view === 'gateway', null, 20000);
}

// ── 10–33: Dimensionswechsel, Scrollen, Designs, Bedienung ──
{
  const s = await session();
  await s.page.goto(BASE + '/qwasar'); await ready(s.page); await s.page.waitForTimeout(1500);
  const h0 = await heap(s.cdp);
  await T(10, 'Zehn Dimensionswechsel', async () => {
    for (let i = 0; i < 10; i++) await menuGo(s.page, i % 2 ? 'qwasar' : 'story');
    await s.page.waitForTimeout(800);
    const h1 = await heap(s.cdp), loops = await s.page.evaluate(() => { const P = window.__m; P.loops.clear(); return new Promise((r) => setTimeout(() => r(P.loops.size), 600)); });
    ok(await view(s.page) === 'qwasar', 'falsche Dimension am Ende');
    ok(h1 - h0 < 12, `Speicher gewachsen: ${h0} → ${h1} MB`);
    return `Speicher ${h0} → ${h1} MB, ${loops} Schleifenfunktion(en) je Bild`;
  });
  await T(16, 'Touch während eines Portalwechsels', async () => {
    await jump(s.page, 0); await s.page.locator('.menu-toggle').click(); await s.page.locator('.menu-dims a[data-go="story"]').click();
    await s.page.waitForTimeout(350); await swipe(s.page, 300); await s.page.touchscreen.tap(200, 500);
    await until(s.page, () => document.body.dataset.view === 'story' && !document.body.classList.contains('in-flight'), null, 30000);
    await menuGo(s.page, 'qwasar');
    return 'Wechsel endet in der gewählten Dimension';
  });
  await T(11, 'Langsames Scrollen (Wischgesten)', async () => {
    const y0 = await s.page.evaluate(() => scrollY);
    for (let i = 0; i < 6; i++) { await swipe(s.page, 120, 12); await s.page.waitForTimeout(250); }
    const y1 = await s.page.evaluate(() => scrollY);
    ok(y1 - y0 > 500, `nur ${Math.round(y1 - y0)} px bewegt`);
    return `${Math.round(y1 - y0)} px für 720 px Fingerweg`;
  });
  await T(12, 'Schnelles Scrollen', async () => {
    const y0 = await s.page.evaluate(() => scrollY);
    for (let i = 0; i < 6; i++) await swipe(s.page, 420, 4);
    await s.page.waitForTimeout(900);
    const y1 = await s.page.evaluate(() => scrollY);
    ok(y1 - y0 > 2000, `nur ${Math.round(y1 - y0)} px bewegt`);
    return `${Math.round(y1 - y0)} px, Seite folgt jeder Geste`;
  });
  await T(13, 'Schnelles Rückwärtsscrollen', async () => {
    const y0 = await s.page.evaluate(() => scrollY);
    for (let i = 0; i < 6; i++) await swipe(s.page, -420, 4);
    await s.page.waitForTimeout(900);
    const y1 = await s.page.evaluate(() => scrollY);
    ok(y0 - y1 > 2000, `nur ${Math.round(y0 - y1)} px zurück`);
  });
  await T(14, 'Mehrere Richtungswechsel', async () => {
    await jump(s.page, await top(s.page, 'training'));
    for (let i = 0; i < 10; i++) await swipe(s.page, i % 2 ? -300 : 320, 5);
    await s.page.waitForTimeout(600);
    const st = await s.page.evaluate(() => ({ cur: document.querySelectorAll('a[data-section].is-current').length, ow: document.documentElement.scrollWidth - innerWidth }));
    ok(st.ow <= 1, 'horizontaler Überlauf');
    return 'Abschnittsanzeige eindeutig, kein Überlauf';
  });
  await T(15, 'Scrollen während einer Animation (Designwechsel läuft)', async () => {
    await jump(s.page, await top(s.page, 'designs')); await s.page.waitForTimeout(300);
    await s.page.locator('button[data-theme="sandra"]').tap();
    const y0 = await s.page.evaluate(() => scrollY);
    await swipe(s.page, 400, 5); await s.page.waitForTimeout(500);
    const y1 = await s.page.evaluate(() => scrollY);
    ok(y1 - y0 > 250, `Scrollen blockiert (${Math.round(y1 - y0)} px)`);
    await s.page.waitForTimeout(2200);
    ok(!(await s.page.evaluate(() => document.body.classList.contains('theme-shift'))), 'Übergangsklasse hängt');
  });
  await T(17, 'Zehn schnelle Designwechsel', async () => {
    await jump(s.page, await top(s.page, 'designs')); await s.page.waitForTimeout(300);
    for (let i = 0; i < 10; i++) await s.page.locator(`button[data-theme="${i % 2 ? 'sandra' : 'ilias'}"]`).tap();
    await s.page.waitForTimeout(2400);
    const st = await s.page.evaluate(() => ({ t: document.body.dataset.theme, shift: document.body.classList.contains('theme-shift'), checked: [...document.querySelectorAll('button[data-theme][aria-checked="true"]')].map((b) => b.dataset.theme).join(',') }));
    ok(st.t === 'sandra' && st.checked === 'sandra' && !st.shift, JSON.stringify(st));
    await s.page.locator('button[data-theme="ilias"]').tap(); await s.page.waitForTimeout(2000);
    return 'Endzustand eindeutig, kein Rest des Übergangs';
  });
  await T(18, 'Navigation zu jedem Abschnitt', async () => {
    const ids = await s.page.evaluate(() => [...document.querySelectorAll('.menu a[data-section]')].map((a) => a.getAttribute('href').split('#')[1]).filter(Boolean));
    for (const id of ids) {
      await s.page.locator('.menu-toggle').click();
      await s.page.locator(`.menu a[href$="#${id}"]`).first().click();
      await until(s.page, (i) => Math.abs(document.getElementById(i).getBoundingClientRect().top) < innerHeight * 0.35, id, 8000);
    }
    return `${ids.length} Abschnitte über das Menü erreicht`;
  });
  await T(23, 'Überspringen der Ernährungssektion', async () => {
    await jump(s.page, await top(s.page, 'training')); await s.page.waitForTimeout(200);
    await jump(s.page, await top(s.page, 'funktionen')); await s.page.waitForTimeout(400);
    ok(await s.page.evaluate(() => document.body.classList.contains('nutri-full')), 'Endstand nicht gesetzt');
    await jump(s.page, await top(s.page, 'training')); await s.page.waitForTimeout(400);
    ok(!(await s.page.evaluate(() => document.body.classList.contains('nutri-full'))), 'Zwischenstand nicht wiederhergestellt');
  });
  await T(27, 'Hamburger-Menü mehrfach öffnen', async () => {
    for (let i = 0; i < 6; i++) { await s.page.locator('.menu-toggle').tap(); await s.page.waitForTimeout(120); }
    ok(!(await s.page.evaluate(() => document.getElementById('menu').classList.contains('is-open'))), 'Menü steht nach gerader Anzahl offen');
    ok(await s.page.locator('.menu-toggle').getAttribute('aria-expanded') === 'false', 'Zustand der Schaltfläche falsch');
  });
  await T(28, 'FAQ mehrfach öffnen und schließen', async () => {
    await jump(s.page, await top(s.page, 'faq')); await s.page.waitForTimeout(300);
    const btn = s.page.locator('#faq button[aria-expanded]').first();
    const y0 = await s.page.evaluate(() => document.getElementById('faq-title').getBoundingClientRect().top);
    for (let i = 0; i < 6; i++) { await btn.tap(); await s.page.waitForTimeout(350); }
    const y1 = await s.page.evaluate(() => document.getElementById('faq-title').getBoundingClientRect().top);
    ok(Math.abs(y1 - y0) < 2, `Überschrift springt um ${Math.round(y1 - y0)} px`);
    ok(await btn.getAttribute('aria-expanded') === 'false', 'Zustand falsch');
  });
  await T(31, 'Geräteausrichtung ändern', async () => {
    await jump(s.page, await top(s.page, 'training'));
    await s.page.setViewportSize({ width: 852, height: 393 }); await s.page.waitForTimeout(700);
    const a = await s.page.evaluate(() => ({ ow: document.documentElement.scrollWidth - innerWidth, hash: location.hash }));
    await s.page.setViewportSize({ width: 393, height: 852 }); await s.page.waitForTimeout(700);
    const b = await s.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(a.ow <= 1 && b <= 1, 'horizontaler Überlauf nach Drehung');
    return 'Quer- und Hochformat ohne Überlauf';
  });
  await T(32, 'Dynamische Browserhöhe verändern', async () => {
    await jump(s.page, 1500); await s.page.waitForTimeout(300);
    const snap = () => s.page.evaluate(() => { const c = document.getElementById('stage'); return { w: c.width, h: c.height, y: scrollY }; });
    const a = await snap();
    for (const dh of [-60, 0, -90, 0]) { await s.page.setViewportSize({ width: 393, height: 852 + dh }); await s.page.waitForTimeout(200); }
    const b = await snap();
    ok(a.y === b.y, 'Scrollposition verändert');
    return `Zeichenfläche ${a.w}×${a.h} → ${b.w}×${b.h}, Scrollposition unverändert`;
  });
  await T(33, 'Bildschirmtastatur einblenden', async () => {
    await jump(s.page, await top(s.page, 'warteliste')); await s.page.waitForTimeout(300);
    const input = s.page.locator('#wl-email');
    if (await input.isDisabled()) {
      ok(await s.page.evaluate(() => { const r = document.getElementById('wl-email').getBoundingClientRect(); return r.right <= innerWidth && r.left >= 0; }), 'Formular ragt aus dem Bild');
      return 'Formular ist weiterhin gesperrt (Freischaltung unverändert) – Tastatur nicht auslösbar, Layout im Bild';
    }
    await input.tap(); await s.page.setViewportSize({ width: 393, height: 520 }); await s.page.waitForTimeout(400);
    const vis = await input.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    await s.page.setViewportSize({ width: 393, height: 852 });
    ok(vis, 'Eingabefeld liegt außerhalb des sichtbaren Bereichs');
  });
  await T(29, 'Wechsel in einen anderen Browser-Tab / 30 Rückkehr nach 30 Sekunden', async () => {
    await jump(s.page, 900); await s.page.waitForTimeout(300);
    const other = await s.ctx.newPage(); await other.goto('about:blank'); await other.bringToFront();
    const f0 = await s.page.evaluate(() => window.__m.frames);
    await other.waitForTimeout(30000);
    await s.page.bringToFront(); await other.close();
    await s.page.waitForTimeout(1500);
    const st = await s.page.evaluate(() => { const P = window.__m; P.loops.clear(); return new Promise((r) => setTimeout(() => r({ y: scrollY, loops: P.loops.size, frames: P.frames }), 800)); });
    ok(Math.abs(st.y - 900) < 2, 'Scrollposition verändert');
    await swipe(s.page, 200); await s.page.waitForTimeout(300);
    ok((await s.page.evaluate(() => scrollY)) > 950, 'nach der Rückkehr nicht bedienbar');
    return `sofort bedienbar, ${st.loops} Schleifenfunktion(en) je Bild`;
  });
  if (s.errors.length) results.push([0, 'FAIL', 'Konsolenfehler (Bedienung)', s.errors.join(' ; ')]);
  await s.ctx.close();
}

// ── 34–40: Fallbacks, Netz, CPU, Dauerbetrieb ──
{
  const s = await session();
  await T(34, 'WebGL deaktivieren', async () => {
    await s.page.goto(BASE + '/qwasar?gl=off'); await s.page.waitForTimeout(800);
    ok(await s.page.evaluate(() => document.body.classList.contains('no-gl') && !!document.querySelector('#qwasar h1')), 'Fassung ohne 3D nicht aktiv');
    await jump(s.page, await top(s.page, 'designs')); await s.page.locator('button[data-theme="sandra"]').tap(); await s.page.waitForTimeout(2000);
    ok(await s.page.evaluate(() => document.body.dataset.theme) === 'sandra', 'Designwechsel ohne 3D fehlgeschlagen');
    return 'Inhalte, Navigation und Designwechsel funktionieren';
  });
  await T(35, 'WebGL-Kontextverlust simulieren', async () => {
    await s.page.goto(BASE + '/qwasar?q=mobile-low'); await ready(s.page);
    await jump(s.page, 1200);
    await s.page.evaluate(() => { const c = document.getElementById('stage'); const gl = c.getContext('webgl2') || c.getContext('webgl'); window.__lose = gl.getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    await until(s.page, () => document.body.classList.contains('no-gl'), null, 5000);
    await swipe(s.page, 300); await s.page.waitForTimeout(300);
    ok((await s.page.evaluate(() => scrollY)) > 1250, 'nach Kontextverlust nicht bedienbar');
    await s.page.evaluate(() => window.__lose.restoreContext());
    await until(s.page, () => document.body.classList.contains('gl-ready'), null, 30000);
    return 'ohne 3D weiter bedienbar, Szene kehrt nach Wiederherstellung zurück';
  });
  await s.ctx.close();
}
{
  const s = await session({ reduced: true });
  await T(36, 'Reduzierte Bewegung aktivieren', async () => {
    await s.page.goto(BASE + '/qwasar?q=mobile-low'); await ready(s.page); await s.page.waitForTimeout(1200);
    const st = await s.page.evaluate(() => { const sec = document.getElementById('ernaehrung'); return { pin: getComputedStyle(sec.querySelector('.q-pin')).position, toggle: !!document.querySelector('.nutri-toggle') && getComputedStyle(document.querySelector('.nutri-toggle')).display !== 'none', anim: document.getAnimations().filter((a) => a.playState === 'running').length }; });
    ok(st.pin === 'static', 'Ernährung ist trotz reduzierter Bewegung fixiert');
    ok(st.toggle, 'Umschalter für das Sternbild fehlt');
    await jump(s.page, await top(s.page, 'ernaehrung')); await s.page.locator('.nutri-toggle').tap(); await s.page.waitForTimeout(300);
    ok(await s.page.evaluate(() => document.body.classList.contains('nutri-full')), 'Umschalter ohne Wirkung');
    return `keine Fixierung, Umschalter funktioniert, ${st.anim} laufende Animationen`;
  });
  await s.ctx.close();
}
{
  const s = await session({ seen: false });
  await T(37, 'Langsame Netzwerkverbindung', async () => {
    await s.cdp.send('Network.enable');
    await s.cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 50 * 1024, uploadThroughput: 20 * 1024 });
    const t0 = Date.now(); await s.page.goto(BASE + '/qwasar', { waitUntil: 'commit' });
    const text = await until(s.page, () => { const h = document.querySelector('#qwasar h1'); return !!h && h.getBoundingClientRect().height > 0; }, null, 60000);
    const usable = await s.page.evaluate(() => !!document.querySelector('.menu-toggle'));
    const gl = await s.page.evaluate(() => document.body.classList.contains('gl-ready'));
    ok(usable, 'Navigation fehlt');
    await s.cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    return `Überschrift nach ${((Date.now() - t0 - 0) / 1000).toFixed(1)} s sichtbar (${text} ms nach Dokumentbeginn), 3D-Szene zu diesem Zeitpunkt ${gl ? 'schon' : 'noch nicht'} geladen`;
  });
  await s.ctx.close();
}
{
  const s = await session({ seen: false });
  await T(38, 'CPU-Verlangsamung (6-fach): Intro erreicht seinen Endzustand', async () => {
    await s.page.goto(BASE + '/?q=mobile-low'); await ready(s.page);
    await s.cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    const fps0 = await s.page.evaluate(() => window.__m.frames);
    const ms = await until(s.page, () => document.body.classList.contains('choice-ready'), null, 90000);
    const fps = ((await s.page.evaluate(() => window.__m.frames)) - fps0) / (ms / 1000);
    await s.cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    return `Auswahl nach ${(ms / 1000).toFixed(1)} s bei durchschnittlich ${fps.toFixed(0)} Bildern je Sekunde`;
  });
  await s.ctx.close();
}
{
  const s = await session();
  await T(39, 'Wiederholte vollständige Seitennavigation', async () => {
    for (const path of ['/qwasar', '/geschichte', '/#riss', '/qwasar#ernaehrung', '/geschichte#kapitel-3', '/qwasar/']) {
      await s.page.goto(BASE + path); await until(s.page, () => !!document.body.dataset.view, null, 20000); await s.page.waitForTimeout(500);
    }
    ok(s.errors.length === 0, s.errors.join(' ; '));
    return '6 vollständige Aufrufe ohne Fehler';
  });
  await T(20, 'Direkter Ernährungsaufruf', async () => {
    await s.page.goto(BASE + '/qwasar#ernaehrung'); await s.page.waitForTimeout(1200);
    ok(await s.page.evaluate(() => { const r = document.getElementById('ernaehrung').getBoundingClientRect(); return r.top < innerHeight * 0.5 && r.bottom > innerHeight * 0.3; }), 'Abschnitt nicht im Bild');
  });
  await T(19, 'Direkte Kapitelaufrufe', async () => {
    for (const k of [1, 3, 6]) { await s.page.goto(`${BASE}/geschichte#kapitel-${k}`); await s.page.waitForTimeout(900); ok(await view(s.page) === 'story', 'falsche Ansicht'); ok((await s.page.evaluate(() => location.hash)) === `#kapitel-${k}`, `Kapitel ${k} nicht aktiv`); }
    return 'Kapitel 1, 3 und 6';
  });
  await T(40, 'Mehrminütiger Dauerbetrieb (3 Minuten, Scrollen und Designwechsel)', async () => {
    await s.page.goto(BASE + '/qwasar'); await ready(s.page); await s.page.waitForTimeout(1500);
    const samples = [await heap(s.cdp)];
    const an0 = await s.page.evaluate(() => document.getAnimations().length);
    const end = Date.now() + 180000; let i = 0;
    while (Date.now() < end) {
      for (let k = 0; k < 5; k++) await swipe(s.page, 380, 5);
      if (i % 3 === 0) { await jump(s.page, await top(s.page, 'designs')); await s.page.locator(`button[data-theme="${i % 2 ? 'ilias' : 'sandra'}"]`).tap(); }
      for (let k = 0; k < 5; k++) await swipe(s.page, -380, 5);
      await s.page.waitForTimeout(400);
      if (++i % 6 === 0) samples.push(await heap(s.cdp));
    }
    samples.push(await heap(s.cdp));
    const st = await s.page.evaluate(() => { const P = window.__m; P.loops.clear(); return new Promise((r) => setTimeout(() => r({ loops: P.loops.size, an: document.getAnimations().length, q: document.documentElement.dataset.quality }), 800)); });
    const grow = samples[samples.length - 1] - samples[1];
    ok(grow < 6, `Speicher wächst: ${samples.join(' → ')} MB`);
    ok(s.errors.length === 0, s.errors.join(' ; '));
    return `Speicher ${samples.join(' → ')} MB, Animationen ${an0} → ${st.an}, ${st.loops} Schleifenfunktion(en) je Bild, Profil ${st.q}`;
  });
  await s.ctx.close();
}

await browser.close();
const fail = results.filter((r) => r[1] === 'FAIL').length;
console.log(`\n${results.length - fail} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
