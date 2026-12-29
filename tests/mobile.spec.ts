import { test, expect } from '@playwright/test';
import { MobileGovernor, MOBILE, MOBILE_LADDER } from '../src/core/quality';
import { trackErrors, seen, noOverflow } from './helpers';

/** Mobile 1.0: Leistung, Scrollen und Stabilität auf dem Smartphone (emuliert, kein echtes Gerät). */

const toQwasar = async (page: import('@playwright/test').Page, query = '?gl=off', hash = '') => {
  await seen(page);
  await page.goto(`/qwasar${query}${hash}`);
  await expect.poll(() => page.evaluate(() => document.body.dataset.view)).toBe('qwasar');
  await page.waitForTimeout(500);
};
const sectionTop = (page: import('@playwright/test').Page, id: string) => page.evaluate((i) => document.getElementById(i)!.getBoundingClientRect().top + window.scrollY, id);
const frames = (page: import('@playwright/test').Page, n = 3) => page.evaluate((k) => new Promise<void>((res) => { const f = () => (--k > 0 ? requestAnimationFrame(f) : res()); requestAnimationFrame(f); }), n);

test.describe('Leistungssteuerung (Logik)', () => {
  const run = (g: MobileGovernor, ms: number, seconds: number) => {
    const out: string[] = [];
    for (let t = 0; t < seconds * 1000; t += ms) { const r = g.sample(ms); if (r) out.push(r); }
    return out;
  };
  test('M01 stabile Bildrate: die Stufe bleibt; anhaltende Überlastung senkt sie schrittweise bis zur Fassung ohne 3D', () => {
    const g = new MobileGovernor(MOBILE.balanced);
    expect(g.level.q.profile).toBe('mobile-balanced');
    // 30 Sekunden mit etwa 50 Bildern je Sekunde: weder hinauf noch hinunter.
    expect(run(g, 20, 30)).toEqual([]);
    // Anhaltend rund 15 Bilder je Sekunde: Stufe für Stufe hinunter, zuletzt ohne 3D.
    const steps = run(g, 66, 120);
    expect(steps.filter((s) => s === 'level').length).toBeGreaterThanOrEqual(2);
    expect(steps[steps.length - 1]).toBe('off');
    expect(g.index).toBe(MOBILE_LADDER.length - 1);
  });
  test('M02 kein Pendeln: nach einer Überlastung geht es nie zurück auf die überlastete Stufe', () => {
    const g = new MobileGovernor(MOBILE.balanced);
    run(g, 16.7, 60);
    expect(g.level.q.profile).toBe('mobile-high');
    run(g, 40, 20);
    const after = g.index;
    expect(after).toBeGreaterThan(0);
    // Wieder lange stabil: die Stufe bleibt, weil die höhere bereits überlastet war.
    expect(run(g, 16.7, 120)).toEqual([]);
    expect(g.index).toBe(after);
  });
  test('M03 einzelne Aussetzer und Tab-Wechsel lösen keinen Stufenwechsel aus', () => {
    const g = new MobileGovernor(MOBILE.balanced);
    const out: string[] = [];
    for (let i = 0; i < 2000; i++) { const r = g.sample(i % 120 === 0 ? 900 : i % 40 === 0 ? 60 : 18); if (r) out.push(r); }
    expect(out).toEqual([]);
  });
});

test('M04 Animationen außerhalb des sichtbaren Bereichs sind angehalten', async ({ page }) => {
  const errors = trackErrors(page);
  await toQwasar(page);
  const offscreen = () => page.evaluate(() => document.getAnimations().filter((a) => {
    // Gemeint sind Dauer-Animationen (Funkeln, Lichtschein, Linien), keine einmaligen Übergänge.
    if (a.playState !== 'running' || !(a instanceof CSSAnimation)) return false;
    const t = (a.effect as KeyframeEffect | null)?.target; if (!t) return false;
    const sec = t.closest('.q-section'); if (!sec) return false;
    const r = sec.getBoundingClientRect();
    return r.bottom < -innerHeight * 0.4 || r.top > innerHeight * 1.4;
  }).length);
  expect(await offscreen()).toBe(0);
  await page.evaluate(async (y) => window.scrollTo({ top: y, behavior: 'instant' }), await sectionTop(page, 'training'));
  await frames(page, 6);
  expect(await offscreen()).toBe(0);
  // Sichtbar laufen die Animationen des Abschnitts weiter.
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('M05 Ernährung: nichts abgeschnitten, jede Scrollbewegung wirkt, Zahlen und Beschreibungen passen zum sichtbaren Stand', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'nur schmale Bildschirme');
  const errors = trackErrors(page);
  for (const size of [{ width: 375, height: 667 }, { width: 393, height: 852 }]) {
    await page.setViewportSize(size);
    await toQwasar(page);
    const info = await page.evaluate(() => {
      const sec = document.getElementById('ernaehrung')!;
      return { flow: sec.classList.contains('nutri-flow'), h: sec.offsetHeight, vh: innerHeight };
    });
    // Kurze Szene statt 230 % der Bildschirmhöhe.
    expect(info.h).toBeLessThanOrEqual(info.vh * 1.7);
    const top = await sectionTop(page, 'ernaehrung');
    const seenValues: number[] = [];
    for (let y = top - info.vh * 0.5; y < top + info.h - info.vh * 0.4; y += 90) {
      await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y);
      await frames(page, 4);
      const st = await page.evaluate(() => {
        const sec = document.getElementById('ernaehrung')!, pin = sec.querySelector('.q-pin')!, btn = sec.querySelector<HTMLElement>('[data-zoom]')!;
        const stuck = !sec.classList.contains('nutri-flow') && Math.abs(pin.getBoundingClientRect().top) < 2;
        const fig = sec.querySelector('[data-nutri]')!;
        const base = fig.querySelector<HTMLImageElement>('img:not(.nutri-band):not(.nutri-rest)')!, rest = fig.querySelector<HTMLImageElement>('img.nutri-rest')!;
        return { n: Number(sec.style.getPropertyValue('--nutri') || 0), full: document.body.classList.contains('nutri-full'), stuck, btnBottom: btn.getBoundingClientRect().bottom, vh: innerHeight, restO: getComputedStyle(rest).opacity, baseAlt: base.alt, restAlt: rest.alt };
      });
      seenValues.push(st.n);
      // Während der Fixierung liegt die Schaltfläche zum Vergrößern im Bild.
      if (st.stuck) expect(st.btnBottom).toBeLessThanOrEqual(st.vh + 1);
      // Ganze Ansicht oder gar nicht – nie halb; die Beschreibung nennt den sichtbaren Stand.
      expect(['0', '1']).toContain(st.restO);
      expect(st.full ? st.restAlt : st.baseAlt).not.toBe('');
      expect(st.full ? st.baseAlt : st.restAlt).toBe('');
    }
    expect(seenValues[0]).toBe(0);
    expect(Math.max(...seenValues)).toBe(1);
    // Mehrere Zwischenwerte: Die Entwicklung reagiert auf einzelne Wischbewegungen.
    expect(seenValues.filter((v) => v > 0.02 && v < 0.98).length).toBeGreaterThanOrEqual(2);
    // Rückwärts läuft sie zurück.
    await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), top - info.vh);
    await frames(page, 4);
    expect(await page.evaluate(() => document.body.classList.contains('nutri-full'))).toBe(false);
    await noOverflow(page);
  }
  expect(errors).toEqual([]);
});

test('M06 Vergrößerte Ansicht: ganzes Bild im sichtbaren Bereich, Zoom, Schließen stellt Fokus und Scrollposition wieder her', async ({ page }) => {
  const errors = trackErrors(page);
  await toQwasar(page);
  const y = await sectionTop(page, 'training');
  for (let round = 0; round < 3; round++) {
    await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y);
    await frames(page, 3);
    const btn = page.locator('#training [data-zoom]:visible, .device-cap [data-zoom-current]:visible').first();
    await btn.scrollIntoViewIfNeeded();
    await frames(page, 3);
    const before = await page.evaluate(() => window.scrollY);
    await btn.click();
    const dlg = page.locator('#lightbox');
    await expect(dlg).toHaveAttribute('open', '');
    await expect.poll(() => page.evaluate(() => (document.getElementById('lightbox-img') as HTMLImageElement).complete && (document.getElementById('lightbox-img') as HTMLImageElement).naturalWidth > 0)).toBe(true);
    await page.waitForTimeout(450);
    const box = await page.evaluate(() => { const r = document.getElementById('lightbox-img')!.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight }; });
    expect(box.l).toBeGreaterThanOrEqual(-0.5); expect(box.t).toBeGreaterThanOrEqual(-0.5);
    expect(box.r).toBeLessThanOrEqual(box.w + 0.5); expect(box.b).toBeLessThanOrEqual(box.h + 0.5);
    expect(box.b - box.t).toBeGreaterThan(box.h * 0.5);
    // Antippen vergrößert, erneutes Antippen passt wieder ein.
    await page.locator('#lightbox-img').click();
    await expect(dlg).toHaveClass(/is-zoomed/);
    await page.keyboard.press('Escape');
    await expect(dlg).not.toHaveAttribute('open', '');
    await frames(page, 3);
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.activeElement?.matches('[data-zoom], [data-zoom-current]'))).toBe(true);
    // Keine bleibende Scrollsperre.
    await page.evaluate(() => window.scrollBy({ top: 200, behavior: 'instant' }));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 100);
  }
  expect(errors).toEqual([]);
});

test('M07 Ein- und Ausfahren der Browserleiste baut nichts neu auf', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'nur Touchgeräte');
  const errors = trackErrors(page);
  await seen(page);
  await page.goto('/qwasar?q=mobile-low');
  await expect(page.locator('body')).toHaveClass(/gl-ready/, { timeout: 60_000 });
  const vp = page.viewportSize()!;
  await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), 1200);
  await frames(page, 4);
  const snap = () => page.evaluate(() => {
    const c = document.getElementById('stage') as HTMLCanvasElement;
    return { cw: c.width, ch: c.height, y: window.scrollY, flows: [...document.querySelectorAll('.flow')].map((f) => f.childElementCount).join(','), doc: document.documentElement.scrollHeight };
  });
  await page.evaluate(() => { (window as unknown as { __mark: Element | null }).__mark = document.querySelector('.flow i'); });
  const a = await snap();
  for (const dh of [-56, 0, -80, 0]) {
    await page.setViewportSize({ width: vp.width, height: vp.height + dh });
    await page.waitForTimeout(250);
  }
  const b = await snap();
  expect(b.cw).toBe(a.cw); expect(b.ch).toBe(a.ch);
  expect(b.y).toBe(a.y);
  expect(b.flows).toBe(a.flows);
  // Die Partikelbahnen wurden nicht neu erzeugt: dasselbe Element ist noch im Dokument.
  expect(await page.evaluate(() => { const m = (window as unknown as { __mark: Element | null }).__mark; return !m || m.isConnected; })).toBe(true);
  expect(errors).toEqual([]);
});

test('M08 Zehn schnelle Designwechsel: eindeutiger Endzustand, keine hängende Übergangsklasse', async ({ page }) => {
  const errors = trackErrors(page);
  await toQwasar(page);
  await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), await sectionTop(page, 'designs'));
  await frames(page, 4);
  for (let i = 0; i < 10; i++) await page.locator(`button[data-theme="${i % 2 ? 'ilias' : 'sandra'}"]`).click({ delay: 10 });
  expect(await page.evaluate(() => document.body.dataset.theme)).toBe('ilias');
  await expect(page.locator('button[data-theme="ilias"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('button[data-theme="sandra"]')).toHaveAttribute('aria-checked', 'false');
  await page.waitForTimeout(2300);
  await expect(page.locator('body')).not.toHaveClass(/theme-shift/);
  // Einmal mehr: jetzt gilt Sandra, wieder ohne Rest.
  await page.locator('button[data-theme="sandra"]').click();
  expect(await page.evaluate(() => document.body.dataset.theme)).toBe('sandra');
  // Der Übergang dauert rund 1,75 Sekunden; danach ist nichts mehr von ihm aktiv.
  await page.waitForTimeout(2300);
  await expect(page.locator('body')).not.toHaveClass(/theme-shift/);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && /theme|wave|gather/.test((a as CSSAnimation).animationName ?? '')).length)).toBe(0);
  expect(errors).toEqual([]);
});

test('M09 Bedienflächen sind auf dem Smartphone mindestens 44 Pixel groß', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'nur Touchgeräte');
  await toQwasar(page);
  const small = async () => page.evaluate(() => {
    const out: string[] = [];
    document.querySelectorAll<HTMLElement>('.menu-toggle, .btn, .zoom, button[data-theme], .faq button, .fan-btn, .lightbox-close, .menu a').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.height < 43.5 || r.width < 43.5) out.push(`${el.className || el.tagName} ${Math.round(r.width)}×${Math.round(r.height)}`);
    });
    return out;
  });
  expect(await small()).toEqual([]);
  await page.locator('.menu-toggle').click();
  expect(await small()).toEqual([]);
});

test('M10 Smartphone erhält ein eigenes Grafikprofil mit begrenzter Auflösung', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'nur Touchgeräte');
  const errors = trackErrors(page);
  await seen(page);
  await page.goto('/qwasar?perf=1');
  await expect(page.locator('body')).toHaveClass(/gl-ready/, { timeout: 60_000 });
  expect(await page.evaluate(() => document.documentElement.dataset.quality)).toMatch(/^mobile-/);
  // Die Zeichenfläche bleibt unter der Obergrenze des mobilen Profils (höchstens 1,5-fache Auflösung).
  const c = await page.evaluate(() => { const el = document.getElementById('stage') as HTMLCanvasElement; return { w: el.width, cw: el.clientWidth }; });
  expect(c.w).toBeLessThanOrEqual(Math.ceil(c.cw * 1.5));
  await expect.poll(() => page.evaluate(() => (window as unknown as { __qperf?: { profile: string } }).__qperf?.profile ?? ''), { timeout: 10_000 }).toMatch(/^mobile-/);
  expect(errors).toEqual([]);
});
