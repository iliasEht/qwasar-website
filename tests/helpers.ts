import { expect, type Page } from '@playwright/test';

/** Sammelt unbehandelte Fehler; Tests prüfen am Ende, dass keine aufgetreten sind. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', (r) => errors.push('request: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
  return errors;
}

/** Wiederkehrender Besucher: Das Intro gilt als gesehen. */
export const seen = (page: Page) => page.addInitScript(() => { try { localStorage.setItem('qwasar:intro', '1'); } catch { /* gesperrt */ } });

/** Öffnet eine Seite mit niedriger Grafikstufe (Software-Rendering im Testbrowser) und wartet auf die Szene. */
export async function open(page: Page, path: string) {
  const [p, hash = ''] = path.split('#');
  await page.goto(`${p}${p.includes('?') ? '&' : '?'}q=low${hash ? '#' + hash : ''}`);
  await expect(page.locator('body')).toHaveClass(/gl-ready/, { timeout: 60_000 });
}

export const view = (page: Page) => page.evaluate(() => document.body.dataset.view);
export const expectView = (page: Page, name: string) => expect.poll(() => view(page), { timeout: 60_000 }).toBe(name);
export const noOverflow = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
};

/** Scrollt die Geschichte an einen Zeitpunkt der Erzählung (Sekunden). */
export const storyTo = (page: Page, t: number) => page.evaluate((time) => window.scrollTo(0, time * 80), t);
/** Anzahl der gleichzeitig deutlich lesbaren Textblöcke der Geschichte. */
export const liveBeats = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.chapter > .beat')].filter((b) => Number(getComputedStyle(b).opacity) > 0.5).length);

/** Wechselt die Dimension über die Navigation (breit: Reiter, schmal: Menü). */
export async function go(page: Page, to: 'story' | 'qwasar' | 'gateway') {
  const tab = page.locator(to === 'gateway' ? '.site-nav > .to-rift' : `.tabs a[data-go="${to}"]`);
  await page.evaluate(() => window.scrollTo(0, 0));
  if (await tab.isVisible()) await tab.click();
  else { await page.locator('.menu-toggle').click(); await page.locator(`.menu-dims a[data-go="${to}"]`).click(); }
  await expectView(page, to);
  await expect(page.locator('body')).not.toHaveClass(/in-flight/, { timeout: 60_000 });
}

/** Der Textblock der Geschichte, zu dem das Element gehört, ist deutlich sichtbar. */
export const beatShown = (page: Page, sel: string) => expect.poll(() => page.locator(sel).first().evaluate((el) => Number((el.closest('.beat') as HTMLElement).style.opacity || 0)), { timeout: 20_000 }).toBeGreaterThan(0.9);
