import { test, expect } from '@playwright/test';
import { trackErrors, seen, open, noOverflow } from './helpers';

/** Prüfungen zur Inszenierung 2.1: Ernährung, Designwechsel, Abschnittsauftritte, Fassung ohne 3D, Kamera. */
test.beforeEach(async ({ page }) => { await seen(page); });

const toSection = (page: import('@playwright/test').Page, id: string, f = 0) =>
  page.evaluate(([i, k]) => { const s = document.getElementById(i as string)!; window.scrollTo(0, s.offsetTop + (s.offsetHeight - innerHeight) * (k as number)); }, [id, f] as const);
const cssVar = (page: import('@playwright/test').Page, name: string) => page.evaluate((n) => getComputedStyle(document.body).getPropertyValue(n).trim(), name);

test('C01 Ernährung: Zahlen und Zielstatus wechseln nur als ganze Ansicht, nie gemischt', async ({ page }) => {
  const errors = trackErrors(page);
  await open(page, '/qwasar');
  const probe = () => page.evaluate(() => {
    const vis = [...document.querySelectorAll<HTMLElement>('.nutri-rest')].filter((e) => e.offsetParent !== null || getComputedStyle(e).visibility !== 'hidden');
    const band = document.querySelector<HTMLElement>('.nutri-band')!;
    return { rest: vis.map((e) => getComputedStyle(e).opacity), clip: getComputedStyle(band).clipPath, full: document.body.classList.contains('nutri-full') };
  });
  for (const f of [0.02, 0.15, 0.3, 0.45, 0.6, 0.8, 0.95, 0.5, 0.2, 0.02]) {
    await toSection(page, 'ernaehrung', f);
    await page.waitForTimeout(350);
    const s = await probe();
    // Der Bereich mit Kalorienzahl, „übrig“/„über dem Ziel“, Makros und Mahlzeiten ist entweder ganz die eine oder ganz die andere Ansicht.
    for (const o of s.rest) expect(['0', '1']).toContain(o);
    // Das weich entwickelte Band beginnt unterhalb der Statuszeile (34,6 % der Höhe) und endet über den Makros.
    expect(s.clip).toMatch(/inset\(34\.6% 0(px)? 41%/);
    expect(await page.locator('.goal-ring').count()).toBe(0);
    await expect(page.locator('body')).not.toHaveClass(/nutri-pulse/);
  }
  await expect(page.locator('body')).not.toHaveClass(/nutri-full/);
  expect(errors).toEqual([]);
});

test('C02 Designwechsel ohne 3D: der ganze Hintergrund wechselt in die Goldwelt und zurück', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/qwasar?gl=off');
  await expect(page.locator('body')).toHaveClass(/no-gl/);
  await expect(page.locator('#backdrop')).toBeVisible();
  await expect.poll(() => cssVar(page, '--n1'), { timeout: 5000 }).toBe('rgb(0, 185, 124)');
  await toSection(page, 'designs');
  await page.locator('button[data-theme="sandra"]').click();
  await expect(page.locator('body')).toHaveClass(/theme-shift/);
  await expect.poll(() => cssVar(page, '--n1'), { timeout: 5000 }).toBe('rgb(217, 149, 43)');
  await expect.poll(() => cssVar(page, '--accent'), { timeout: 5000 }).toBe('rgb(243, 207, 134)');
  // Kein grüner Grundverlauf mehr hinter den Ebenen.
  expect(await page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage)).not.toMatch(/0, 214, 143/);
  await expect(page.locator('body')).not.toHaveClass(/theme-shift/, { timeout: 5000 });
  await toSection(page, 'training');
  expect(await cssVar(page, '--n1')).toBe('rgb(217, 149, 43)');
  // Für „Sandra“ fehlende Ansichten sind als Design Ilias gekennzeichnet.
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#training .proto')!, '::after').content)).toContain('Design Ilias');
  await toSection(page, 'designs');
  await page.locator('button[data-theme="ilias"]').click();
  await expect.poll(() => cssVar(page, '--n1'), { timeout: 5000 }).toBe('rgb(0, 185, 124)');
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test('C03 Mehrfacher Designwechsel, auch während der Animation, endet in einem eindeutigen Zustand', async ({ page }) => {
  const errors = trackErrors(page);
  await open(page, '/qwasar#designs');
  const s = page.locator('button[data-theme="sandra"]'), i = page.locator('button[data-theme="ilias"]');
  await s.click(); await page.waitForTimeout(250);
  await i.click(); await page.waitForTimeout(150);
  await s.click(); await page.waitForTimeout(300);
  await i.click(); await s.click(); await i.click();
  await expect(page.locator('body')).toHaveAttribute('data-theme', 'ilias');
  await expect(i).toHaveAttribute('aria-checked', 'true');
  await expect(s).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('body')).not.toHaveClass(/theme-shift/, { timeout: 6000 });
  await expect.poll(() => cssVar(page, '--accent'), { timeout: 6000 }).toBe('rgb(103, 255, 209)');
  const y = await page.evaluate(() => scrollY);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  expect(errors).toEqual([]);
});

test('C04 Abschnitte treten gekoppelt an den Scrollweg auf und laufen rückwärts zurück', async ({ page }) => {
  await open(page, '/qwasar');
  const inOf = (id: string) => page.evaluate((i) => parseFloat(document.getElementById(i)!.style.getPropertyValue('--in') || '0'), id);
  const shown = (sel: string) => page.evaluate((s) => Number(getComputedStyle(document.querySelector(s)!).opacity), sel);
  await expect.poll(() => inOf('training')).toBe(0);
  expect(await shown('#tr-title')).toBe(0);
  await toSection(page, 'training');
  await expect.poll(() => inOf('training')).toBe(1);
  await expect.poll(() => shown('#tr-title')).toBe(1);
  await expect.poll(() => shown('#training .planned')).toBe(1);
  await page.evaluate(() => { const s = document.getElementById('training')!; window.scrollTo(0, s.offsetTop - innerHeight * 0.75); });
  await expect.poll(() => inOf('training')).toBeLessThan(0.5);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => inOf('training')).toBe(0);
  // Direkter Aufruf: der Inhalt steht sofort vollständig da.
  await open(page, '/qwasar#funktionen');
  await expect.poll(() => shown('#fn-title'), { timeout: 20_000 }).toBe(1);
});

test('C05 Reduzierte Bewegung: keine Auftritte, keine Ebenenbewegung, alle Inhalte sofort lesbar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/qwasar?gl=off');
  await expect(page.locator('body')).toHaveClass(/reduced/);
  await expect(page.locator('body')).not.toHaveClass(/q-arrive/);
  for (const sel of ['#q-title', '#ob-title', '#tr-title', '#nu-title', '#fn-title', '#re-title']) {
    expect(await page.evaluate((s) => Number(getComputedStyle(document.querySelector(s)!).opacity), sel)).toBe(1);
  }
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.bd-neb')!).animationName)).toBe('none');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.kinetic')!).display)).toBe('none');
  await page.locator('button[data-theme="sandra"]').click();
  await expect.poll(() => cssVar(page, '--n1')).toBe('rgb(217, 149, 43)');
});

test('C06 Kamera und Ebenen verändern nie die Scrollposition; Tab-Wechsel und Größenänderung bleiben stabil', async ({ page, isMobile }) => {
  const errors = trackErrors(page);
  await open(page, '/qwasar');
  await toSection(page, 'onboarding');
  const y0 = await page.evaluate(() => scrollY);
  if (!isMobile) { await page.mouse.move(200, 200); await page.mouse.move(1200, 700, { steps: 8 }); }
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => scrollY)).toBe(y0);
  // Tab verlassen und zurückkehren.
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.querySelectorAll('canvas').length)).toBe(1);
  // Größe und Ausrichtung wechseln.
  const vp = page.viewportSize()!;
  await page.setViewportSize({ width: vp.height, height: vp.width });
  await page.waitForTimeout(700);
  await noOverflow(page);
  await page.setViewportSize(vp);
  await page.waitForTimeout(700);
  await noOverflow(page);
  await expect(page.locator('html')).toHaveAttribute('data-scene', 'qwasar');
  expect(errors).toEqual([]);
});

test('C07 Ohne 3D bewegen sich die Hintergrundebenen beim Scrollen unterschiedlich schnell', async ({ page }) => {
  await page.goto('/qwasar?gl=off');
  await expect(page.locator('body')).toHaveClass(/no-gl/);
  await page.evaluate(() => window.scrollTo(0, 1000));
  await expect.poll(() => page.evaluate(() => document.getElementById('backdrop')!.style.getPropertyValue('--sy'))).toBe('1000');
  const t = await page.evaluate(() => ['.bd-stars.far', '.bd-stars.near', '.bd-dust'].map((s) => getComputedStyle(document.querySelector(s)!).translate));
  expect(new Set(t).size).toBe(3);
});
