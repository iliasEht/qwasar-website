import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { seen, open, noOverflow, storyTo, beatShown, liveBeats } from './helpers';

/** 36 Hoch- und Querformat sowie alle geforderten Bildschirmgrößen (emuliert in Chromium). */
const SIZES: [number, number][] = [[320, 568], [360, 640], [360, 800], [375, 667], [375, 812], [390, 844], [393, 852], [402, 874], [412, 915], [430, 932], [440, 956], [768, 1024], [820, 1180], [1024, 1366], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440], [844, 390]];
const OUT = 'reports/viewports';
mkdirSync(OUT, { recursive: true });

/** Liegt das Element vollständig im sichtbaren Bereich? */
const inside = async (page: import('@playwright/test').Page, sel: string) => {
  const b = await page.locator(sel).first().boundingBox();
  const vp = page.viewportSize()!;
  expect(b, sel).not.toBeNull();
  expect(b!.x, sel).toBeGreaterThanOrEqual(-1); expect(b!.y, sel).toBeGreaterThanOrEqual(-1);
  expect(b!.x + b!.width, sel).toBeLessThanOrEqual(vp.width + 1); expect(b!.y + b!.height, sel).toBeLessThanOrEqual(vp.height + 1);
  // Auch der Inhalt des Elements darf nicht aus dem Bild ragen.
  const inner = await page.locator(sel).first().evaluate((el) => { let bottom = 0, right = 0; el.querySelectorAll('*').forEach((c) => { const r = c.getBoundingClientRect(); if (r.width && r.height) { bottom = Math.max(bottom, r.bottom); right = Math.max(right, r.right); } }); return { bottom, right }; });
  expect(inner.bottom, sel + ' (Inhalt)').toBeLessThanOrEqual(vp.height + 1); expect(inner.right, sel + ' (Inhalt)').toBeLessThanOrEqual(vp.width + 1);
};

for (const [w, h] of SIZES) {
  test(`36 Darstellung ${w}×${h}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'läuft einmal, mit eigenen Größen');
    test.setTimeout(300_000);
    await page.setViewportSize({ width: w, height: h });
    await seen(page);
    const shot = (name: string) => page.screenshot({ path: `${OUT}/${w}x${h}-${name}.png` });

    await open(page, '/#riss');
    await expect(page.locator('body')).toHaveClass(/choice-ready/, { timeout: 90_000 });
    await inside(page, '.half-story .half-text'); await inside(page, '.half-qwasar .half-text');
    await noOverflow(page); await shot('riss');

    await open(page, '/geschichte');
    await inside(page, '#story-title'); await noOverflow(page); await shot('geschichte-prolog');
    for (const [name, t, sel] of [['k1', 14 + 14, '#kapitel-1 .beat-mark'], ['k4-zeitstrahl', 98 + 23.5, '#kapitel-4 .beat-timeline'], ['k6-finale', 180, '#kapitel-6 .beat-final']] as const) {
      await storyTo(page, t);
      await beatShown(page, `${sel} > *`);
      await page.waitForTimeout(1200);
      expect(await liveBeats(page), 'gleichzeitig lesbare Textblöcke').toBe(1);
      await inside(page, sel); await noOverflow(page); await shot(`geschichte-${name}`);
      const gap = await page.evaluate((q) => { let b = 0; document.querySelectorAll(q + ' *').forEach((c) => { const r = c.getBoundingClientRect(); if (r.height) b = Math.max(b, r.bottom); }); return document.querySelector('.read-more')!.getBoundingClientRect().top - b; }, sel);
      expect(gap, `${sel} überdeckt die Schaltfläche „Geschichte weiterlesen“`).toBeGreaterThanOrEqual(0);
    }
    await storyTo(page, 126 + 17);
    await page.waitForTimeout(1500);
    for (let i = 1; i <= 7; i++) await inside(page, `.constellations li:nth-child(${i})`);
    await shot('geschichte-k5');

    await open(page, '/qwasar');
    await inside(page, '#q-title'); await inside(page, '#ueberblick .btn-primary'); await noOverflow(page); await shot('qwasar-hero');
    for (const id of ['onboarding', 'designs', 'training', 'ernaehrung', 'funktionen', 'faq', 'warteliste', 'ursprung']) {
      await page.evaluate((s) => document.getElementById(s)!.scrollIntoView(), id);
      await page.waitForTimeout(900);
      await expect(page.locator(`#${id} h2`)).toBeInViewport();
      await noOverflow(page); await shot(`qwasar-${id}`);
    }
  });
}
