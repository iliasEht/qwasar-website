import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { trackErrors, seen, open, view, expectView, noOverflow, storyTo, liveBeats, go, beatShown } from './helpers';

const CH = [0, 14, 40, 68, 98, 126, 152];
const TITLES = ['Meine Geschichte', 'Der Tiefpunkt', 'Die Entscheidung', 'Als alles zerbrach', 'Der Wiederaufstieg', 'Ein neues Ziel', 'Warum Qwasar entstand'];
const isMobile = (name: string) => name === 'mobile';

test.describe('Einstieg und Dimensionen', () => {
  test('01 Erstaufruf zeigt das Intro, 02 das Intro läuft vollständig bis zur Auswahl', async ({ page }) => {
    const errors = trackErrors(page);
    await open(page, '/');
    expect(await view(page)).toBe('gateway');
    await expect(page.locator('body')).toHaveClass(/intro-playing/);
    await expect(page.locator('.skip-intro')).toBeVisible();
    await expect(page.locator('body')).not.toHaveClass(/choice-ready/);
    await expect(page.locator('body')).toHaveClass(/choice-ready/, { timeout: 150_000 });
    const vp = page.viewportSize()!;
    for (const sel of ['.half-story', '.half-qwasar']) {
      const box = (await page.locator(sel).boundingBox())!;
      expect(box.width * box.height).toBeGreaterThan(vp.width * vp.height * 0.4);
    }
    await expect(page.locator('.replay-intro')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('03 Intro überspringen und erneut ansehen', async ({ page }) => {
    await open(page, '/');
    await page.locator('.skip-intro').click();
    await expect(page.locator('body')).toHaveClass(/choice-ready/, { timeout: 20_000 });
    await page.locator('.replay-intro').click();
    await expect(page.locator('body')).toHaveClass(/intro-playing/);
    await expect(page.locator('.skip-intro')).toBeVisible();
  });

  test('04 Geschichte und 05 Qwasar auswählen, 07 zurück zum Riss, 28 Browser-Zurück', async ({ page }) => {
    const errors = trackErrors(page);
    await seen(page);
    await open(page, '/');
    await expect(page.locator('body')).toHaveClass(/choice-ready/, { timeout: 60_000 });
    await page.locator('.half-story').click();
    await expectView(page, 'story');
    expect(new URL(page.url()).pathname).toBe('/geschichte');
    await expect(page.locator('#story-title')).toBeVisible();
    await go(page, 'gateway');
    expect(new URL(page.url()).hash).toBe('#riss');
    await expect(page.locator('body')).toHaveClass(/choice-ready/, { timeout: 60_000 });
    await page.locator('.half-qwasar').click();
    await expectView(page, 'qwasar');
    await expect(page.locator('#q-title')).toBeVisible();
    await page.goBack();
    await expectView(page, 'gateway');
    await page.goBack();
    await expectView(page, 'story');
    await page.goForward();
    await expectView(page, 'gateway');
    expect(errors).toEqual([]);
  });

  test('06 Wechsel in beide Richtungen, 38 wiederholte Wechsel, 39 Ressourcen bleiben stabil', async ({ page }) => {
    test.setTimeout(400_000);
    const errors = trackErrors(page);
    await seen(page);
    await open(page, '/geschichte');
    const cdp = await page.context().newCDPSession(page);
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6; };
    await go(page, 'qwasar'); await go(page, 'story');
    const before = await heap();
    for (let i = 0; i < 3; i++) { await go(page, 'qwasar'); await go(page, 'story'); }
    const after = await heap();
    console.log(`Speicher (JS-Heap) vor/nach 6 weiteren Wechseln: ${before.toFixed(1)} MB / ${after.toFixed(1)} MB`);
    expect(after - before).toBeLessThan(25);
    expect(await page.locator('canvas').count()).toBe(1);
    await expect(page.locator('#story-title')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('08 Wiederaufruf führt in die zuletzt besuchte Dimension, der Riss bleibt erreichbar', async ({ page }) => {
    await seen(page);
    await open(page, '/qwasar');
    await open(page, '/');
    expect(await view(page)).toBe('qwasar');
    await open(page, '/#riss');
    expect(await view(page)).toBe('gateway');
  });

  test('41 Pfad /qwasar/ mit Schrägstrich und 29 direkte Abschnittslinks', async ({ page }) => {
    const errors = trackErrors(page);
    await open(page, '/qwasar/');
    expect(await view(page)).toBe('qwasar');
    await open(page, '/qwasar#faq');
    await expect(page.locator('#faq-title')).toBeInViewport();
    await open(page, '/geschichte#kapitel-4');
    await beatShown(page, '#k4-title');
    await expect(page.locator('#k4-title')).toBeInViewport();
    expect(errors).toEqual([]);
  });
});

test.describe('Meine Geschichte', () => {
  test('09 alle Kapitel vorwärts, 10 rückwärts, jeweils genau ein lesbarer Textblock', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await open(page, '/geschichte');
    const visit = async (i: number) => {
      await storyTo(page, CH[i] + (i ? 2.4 : 0));
      const sel = i ? `#k${i}-title` : '#story-title';
      await beatShown(page, sel);
      await expect(page.locator(sel)).toHaveText(TITLES[i]);
      await expect(page.locator(`.dots[data-for="story"] a[data-chapter="${i}"]`)).toHaveClass(/is-current/);
      await expect.poll(() => liveBeats(page)).toBe(1);
    };
    for (let i = 0; i < 7; i++) await visit(i);
    await storyTo(page, 181);
    await beatShown(page, '#kapitel-6 .beat-final a');
    for (let i = 6; i >= 0; i--) await visit(i);
    expect(errors).toEqual([]);
  });

  test('11 Kapitel direkt anwählen', async ({ page }) => {
    await open(page, '/geschichte');
    await page.locator('.menu-toggle').click();
    await page.locator('.menu-list[data-for="story"] a[data-chapter="3"]').click();
    await beatShown(page, '#k3-title');
    await expect(page).toHaveURL(/#kapitel-3$/);
    await expect(page.locator('.menu')).not.toHaveClass(/is-open/);
  });

  test('12 ausführliche Geschichte öffnen und schließen', async ({ page }) => {
    await open(page, '/geschichte');
    await storyTo(page, CH[2] + 8);
    await page.locator('.read-more').click();
    const dlg = page.locator('#reader');
    await expect(dlg).toBeVisible();
    await expect(page.locator('#reader-title')).toHaveText('Kapitel 2: Die Entscheidung');
    const words = (await page.locator('#reader-body').innerText()).split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(100); expect(words).toBeLessThanOrEqual(180);
    const y = await page.evaluate(() => window.scrollY);
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    expect(await page.evaluate(() => window.scrollY)).toBe(y);
  });

  test('13 Zeitstrahl bedienen', async ({ page }) => {
    await open(page, '/geschichte');
    await storyTo(page, CH[4] + 23.5);
    const ms = page.getByRole('button', { name: '105 kg' });
    await beatShown(page, '.ms');
    await ms.click();
    await expect(ms).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.ms-note')).toContainText('Zwischenwert');
    await expect(page.locator('.ms[aria-pressed="true"]')).toHaveCount(1);
    expect(await page.locator('.ms').count()).toBe(7);
  });

  test('14 schnelles und 15 sehr langsames Scrollen', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await open(page, '/geschichte');
    for (const t of [30, 150, 5, 181, 70, 100, 0, 126]) { await storyTo(page, t); await page.waitForTimeout(120); }
    await storyTo(page, CH[5] + 2.4);
    await beatShown(page, '#k5-title');
    await expect.poll(() => liveBeats(page)).toBe(1);
    // Langsam: kleine Schritte durch einen Textwechsel – nie sind zwei Blöcke gleichzeitig deutlich lesbar.
    await storyTo(page, CH[1] + 9);
    await page.mouse.move(200, 300);
    for (let i = 0; i < 30; i++) {
      await page.evaluate(() => window.scrollBy(0, 12));
      await page.waitForTimeout(90);
      expect(await liveBeats(page)).toBeLessThanOrEqual(1);
    }
    expect(errors).toEqual([]);
  });
});

test.describe('Qwasar', () => {
  test('17 Maus und 16 Touch: Auswahl reagiert, 18/19 Designs Ilias und Sandra', async ({ page }, info) => {
    await open(page, '/qwasar#designs');
    const sandra = page.getByRole('radio', { name: /Design Sandra/ }), ilias = page.getByRole('radio', { name: /Design Ilias/ });
    await expect(ilias).toHaveAttribute('aria-checked', 'true');
    if (isMobile(info.project.name)) await sandra.tap(); else { await sandra.hover(); await sandra.click(); }
    await expect(sandra).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'sandra');
    const shown = isMobile(info.project.name) ? page.locator('#designs .phone-wrap[data-for-theme="sandra"]') : page.locator('#device img.is-on');
    if (isMobile(info.project.name)) await expect(shown).toHaveCSS('opacity', '1');
    else await expect(shown).toHaveAttribute('src', /home-sandra/);
    if (isMobile(info.project.name)) await ilias.tap(); else await ilias.click();
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'ilias');
    if (!isMobile(info.project.name)) {
      await expect(page.locator('#device img.is-on')).toHaveAttribute('src', /home-ilias/);
      // Das Smartphone folgt der Maus mit einer leichten Drehung.
      const ry = () => page.evaluate(() => parseFloat(document.getElementById('device')!.style.getPropertyValue('--ry')));
      await page.mouse.move(100, 450); await page.waitForTimeout(1500); const a = await ry();
      await page.mouse.move(1300, 450); await page.waitForTimeout(1500); const b = await ry();
      expect(Math.abs(b - a)).toBeGreaterThan(2);
    }
  });

  test('20 Onboarding- und 21 Trainingsbild: geladen, unverzerrt, ein Rahmen', async ({ page }) => {
    await open(page, '/qwasar');
    for (const [id, name] of [['onboarding', 'onboarding'], ['training', 'training'], ['ueberblick', 'home-ilias']]) {
      const img = page.locator(`#${id} .phone-screen img`).first();
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBeGreaterThan(100);
      // Scharf: Die geladene Fassung hat mindestens so viele Bildpunkte, wie das Gerät darstellt (oder ist das Original).
      const sharp = await img.evaluate((el: HTMLImageElement) => ({ file: Number(/-(\d+)\.webp/.exec(el.currentSrc)?.[1]), need: el.getBoundingClientRect().width * devicePixelRatio }));
      expect(sharp.file).toBeGreaterThanOrEqual(Math.min(1206, sharp.need * 0.95));
      const m = await img.evaluate((el: HTMLImageElement) => {
        const fe = el.parentElement!, frame = { width: fe.offsetWidth, height: fe.offsetHeight };   // Layoutgröße, unabhängig von der Auftrittsbewegung
        return { src: el.currentSrc, natural: el.naturalWidth / el.naturalHeight, attr: el.width / el.height, box: frame.width / frame.height, fit: getComputedStyle(el).objectFit, alt: el.alt };
      });
      expect(m.src).toContain(name);
      expect(Math.abs(m.natural - m.attr)).toBeLessThan(0.01);
      expect(Math.abs(m.box - m.natural)).toBeLessThan(0.02);   // Rahmen hat das Seitenverhältnis des Bildes: nichts wird beschnitten
      expect(m.fit).toBe('contain');
      expect(m.alt.length).toBeGreaterThan(10);
      expect(await page.locator(`#${id} .phone-body`).count()).toBe(1);
    }
  });

  test('22 Ernährung füllt sich beim Scrollen, 23 und leert sich rückwärts wieder', async ({ page }) => {
    await open(page, '/qwasar');
    // Fixierte Szene: Anteil des Scrollwegs durch den Abschnitt. Ohne Fixierung (kleine Bildschirme): Anteil des Wegs,
    // auf dem das Smartphone durch das Bild wandert.
    const pos = (k: number) => page.evaluate((f) => {
      const s = document.getElementById('ernaehrung')!;
      if (!s.classList.contains('nutri-flow')) return window.scrollTo(0, s.offsetTop + (s.offsetHeight - innerHeight) * f);
      const fig = s.querySelector<HTMLElement>('[data-nutri]')!;
      const top = fig.getBoundingClientRect().top + window.scrollY, range = fig.offsetHeight * 0.5 + innerHeight * 0.3;
      window.scrollTo(0, top - innerHeight * 0.72 - 30 + f * range * 1.3);
    }, k);
    const nutri = () => page.evaluate(() => parseFloat(document.getElementById('ernaehrung')!.style.getPropertyValue('--nutri')));
    await pos(0.02);
    await expect.poll(nutri).toBe(0);
    await expect(page.locator('body')).not.toHaveClass(/nutri-full/);
    await pos(0.26);
    await expect.poll(nutri).toBeGreaterThan(0.1);
    expect(await nutri()).toBeLessThan(1);
    await expect(page.locator('body')).not.toHaveClass(/nutri-full/);   // Zahlen wechseln erst am Ziel, nie doppelt lesbar
    await pos(0.9);
    await expect(page.locator('body')).toHaveClass(/nutri-full/);
    await expect.poll(nutri).toBe(1);
    await expect(page.locator('body')).not.toHaveClass(/nutri-pulse/);   // kein Belohnungseffekt beim Überschreiten des Ziels
    await pos(0.05);
    await expect(page.locator('body')).not.toHaveClass(/nutri-full/);
    await expect.poll(nutri).toBe(0);
    await expect(page.locator('#nu-title')).toBeInViewport();
  });

  test('24 App-Bilder vergrößern', async ({ page }) => {
    await open(page, '/qwasar#funktionen');
    await page.locator('.fan-btn[data-zoom="training"]').click();
    const dlg = page.locator('#lightbox');
    await expect(dlg).toBeVisible();
    const img = page.locator('#lightbox-img');
    await expect(img).toHaveAttribute('src', /training-1206/);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(300);
    await img.click();
    await expect(dlg).toHaveClass(/is-zoomed/);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.currentSrc)).toContain('training-1206');
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
  });

  test('25 FAQ öffnen und schließen', async ({ page }) => {
    await open(page, '/qwasar#faq');
    expect(await page.locator('.faq-item').count()).toBe(9);
    const q = page.getByRole('button', { name: 'Wann erscheint Qwasar?' });
    const a = page.locator('#faq-7');
    await expect(a).toBeHidden();
    await q.click();
    await expect(q).toHaveAttribute('aria-expanded', 'true');
    await expect(a).toBeVisible();
    await expect(a).toContainText('Einen Termin gibt es noch nicht');
    await q.click();
    await expect(q).toHaveAttribute('aria-expanded', 'false');
    await expect(a).toBeHidden();
  });

  test('26 Warteliste mit Testdaten, 27 Fehlerzustände – Erfolg nur nach Bestätigung des Servers', async ({ page }) => {
    await open(page, '/qwasar#warteliste');
    const email = page.locator('#wl-email'), consent = page.locator('.wl-consent input'), submit = page.getByRole('button', { name: 'Auf die Warteliste' }), msg = page.locator('#wl-msg');
    // Ohne eingerichtete Empfangsadresse ist das Formular gesperrt und sagt das offen.
    await expect(email).toBeDisabled(); await expect(submit).toBeDisabled();
    await expect(msg).toContainText('noch nicht freigeschaltet');

    let status = 500; const bodies: string[] = [];
    await page.route('**/api/waitlist-test', async (route) => {
      bodies.push(route.request().postData() ?? '');
      if (status === 0) await route.abort(); else await route.fulfill({ status, contentType: 'application/json', body: '{}' });
    });
    await page.evaluate(() => { document.getElementById('waitlist')!.dataset.endpoint = '/api/waitlist-test'; });
    await expect(email).toBeEnabled();

    await email.fill('keine-adresse'); await submit.click();
    await expect(msg).toHaveAttribute('data-state', 'error'); await expect(msg).toContainText('gültige E-Mail-Adresse');
    await email.fill('test@example.com'); await submit.click();
    await expect(msg).toContainText('bestätige');
    expect(bodies).toHaveLength(0);                       // bis hier wurde nichts gesendet

    await consent.check(); await submit.click();          // Server antwortet mit Fehler
    await expect(msg).toContainText('nicht gespeichert');
    await expect(msg).toHaveAttribute('data-state', 'error');
    status = 0; await submit.click();                     // Verbindung bricht ab
    await expect.poll(() => bodies.length).toBe(2);
    await expect(msg).toHaveAttribute('data-state', 'error');
    await expect(page.locator('#waitlist')).not.toHaveClass(/is-done/);

    status = 200; await submit.click();                   // Server bestätigt
    await expect(msg).toHaveAttribute('data-state', 'success');
    await expect(msg).toContainText('Du stehst auf der Warteliste');
    expect(JSON.parse(bodies[2])).toEqual({ email: 'test@example.com', consent: true, source: 'website' });
  });
});

test.describe('Robustheit und Zugänglichkeit', () => {
  test('30 fehlende Bilddateien: Seite bleibt bedienbar, Layout stabil', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/assets/qwasar/app/**', (r) => r.abort());
    await open(page, '/qwasar');
    await expect(page.locator('#q-title')).toBeVisible();
    const box = (await page.locator('#ueberblick .phone-screen').boundingBox())!;
    expect(box.height / box.width).toBeGreaterThan(2);     // Platz bleibt reserviert, nichts springt
    await page.locator('#faq').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Was ist Qwasar?' }).click();
    await expect(page.locator('#faq-1')).toBeVisible();
    await noOverflow(page);
    expect(errors).toEqual([]);
  });

  test('31 ohne WebGL: nie ein leerer Bildschirm, alle Inhalte erreichbar', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?gl=off#riss');
    await expect(page.locator('body')).toHaveClass(/no-gl/);
    await expect(page.locator('.half-story')).toBeVisible(); await expect(page.locator('.half-qwasar')).toBeVisible();
    await page.locator('.half-story').click();
    await expectView(page, 'story');
    await expect(page.locator('#lesen-3')).toBeVisible();
    await expect(page.locator('#kapitel-3 .poster')).toBeVisible();
    await expect.poll(() => page.locator('#prolog .poster').evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(300);
    await page.goto('/qwasar?gl=off');
    await expect(page.locator('#q-title')).toBeVisible();
    await expect(page.locator('#ueberblick .phone-screen img, #device img.is-on').locator('visible=true').first()).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage)).toContain('gradient');
    expect(errors).toEqual([]);
  });

  test('32 Verlust des Grafikkontexts: Seite bleibt nutzbar und stellt die Szene wieder her', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, '/qwasar');
    await page.evaluate(() => {
      const c = document.getElementById('stage') as HTMLCanvasElement;
      const gl = (c.getContext('webgl2') ?? c.getContext('webgl'))!;
      (window as unknown as { __lose: WEBGL_lose_context }).__lose = gl.getExtension('WEBGL_lose_context')!;
      (window as unknown as { __lose: WEBGL_lose_context }).__lose.loseContext();
    });
    await expect(page.locator('body')).toHaveClass(/no-gl/);
    await expect(page.locator('#q-title')).toBeVisible();
    await page.evaluate(() => (window as unknown as { __lose: WEBGL_lose_context }).__lose.restoreContext());
    await expect(page.locator('body')).toHaveClass(/gl-ready/, { timeout: 60_000 });
    await expect(page.locator('body')).not.toHaveClass(/no-gl/);
    expect(errors).toEqual([]);
  });

  test('33 reduzierte Bewegung: kein Intro, Lesefassung, Umschalter statt Scroll-Animation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, '/');
    await expect(page.locator('body')).toHaveClass(/choice-ready/, { timeout: 30_000 });
    await expect(page.locator('.skip-intro')).toBeHidden();
    await page.locator('.half-story').click();
    await expectView(page, 'story');
    await expect(page.locator('body')).not.toHaveClass(/story-cine/);
    await expect(page.locator('#lesen-1')).toBeVisible();
    await go(page, 'qwasar');
    await expect(page.locator('body')).not.toHaveClass(/device-on/);
    const toggle = page.locator('.nutri-toggle');
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
    await expect(page.locator('body')).toHaveClass(/nutri-full/);
    await expect(toggle).toHaveText('Zwischenstand zeigen');
    await toggle.click();
    await expect(page.locator('body')).not.toHaveClass(/nutri-full/);
  });

  test('34 Tastaturbedienung', async ({ page }) => {
    await seen(page);
    await open(page, '/');
    await expect(page.locator('body')).toHaveClass(/choice-ready/, { timeout: 60_000 });
    await page.keyboard.press('Tab');
    await expect(page.locator('.skip-link')).toBeFocused();
    // Geschichte: Der Fokus auf ein Element eines späteren Textblocks fährt die Erzählung dorthin.
    await page.goto('/geschichte?q=low');
    await expect(page.locator('body')).toHaveClass(/story-cine/);
    await page.locator('.ms').first().focus();
    await beatShown(page, '.ms');
    await page.goto('/?q=low#riss');
    await expect(page.locator('body')).toHaveClass(/choice-ready/, { timeout: 60_000 });
    await page.locator('.half-qwasar').focus();
    await page.keyboard.press('Enter');
    await expectView(page, 'qwasar');
    await page.locator('#designs').scrollIntoViewIfNeeded();
    await page.getByRole('radio', { name: /Design Ilias/ }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: /Design Sandra/ })).toBeFocused();
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'sandra');
    const q = page.getByRole('button', { name: 'Was ist Qwasar?' });
    await q.focus(); await page.keyboard.press('Enter');
    await expect(page.locator('#faq-1')).toBeVisible();
    const menu = page.locator('.menu-toggle');
    await menu.focus(); await page.keyboard.press('Enter');
    await expect(page.locator('.menu')).toHaveClass(/is-open/);
    await page.keyboard.press('Escape');
    await expect(page.locator('.menu')).not.toHaveClass(/is-open/);
    await expect(menu).toBeFocused();
    // Jedes fokussierbare Element zeigt einen sichtbaren Fokusrahmen.
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe('none');
  });

  test('35 Navigation auf kleinen Displays', async ({ page }, info) => {
    test.skip(!isMobile(info.project.name), 'nur schmale Bildschirme');
    await open(page, '/qwasar');
    await expect(page.locator('.tabs')).toBeHidden();
    const toggle = page.locator('.menu-toggle');
    const tb = (await toggle.boundingBox())!;
    expect(tb.height).toBeGreaterThanOrEqual(44); expect(tb.x + tb.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await toggle.tap();
    for (const name of ['Meine Geschichte', 'Zurück zum Riss', 'Warteliste', 'FAQ']) {
      const link = page.locator('.menu').getByRole('link', { name, exact: true });
      await expect(link).toBeVisible();
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await page.locator('.menu').getByRole('link', { name: 'Warteliste', exact: true }).tap();
    await expect(page.locator('.menu')).not.toHaveClass(/is-open/);
    await expect(page.locator('#wl-title')).toBeInViewport();
    await noOverflow(page);
  });

  test('37 langsame Verbindung: Texte stehen, bevor die 3D-Szene geladen ist', async ({ page }) => {
    await page.route('**/*', async (route) => { await new Promise((r) => setTimeout(r, /stage-/.test(route.request().url()) ? 4000 : 250)); await route.continue(); });
    await page.goto('/qwasar?q=low');
    await expect(page.locator('#q-title')).toBeVisible();
    await expect(page.locator('body')).not.toHaveClass(/gl-ready/);
    expect(await page.evaluate(() => getComputedStyle(document.body, '::before').opacity)).toBe('1');
    await expect(page.locator('body')).toHaveClass(/gl-ready/, { timeout: 60_000 });
  });

  test('40 keine Konsolenfehler und keine fehlgeschlagenen Anfragen auf allen Seiten', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await seen(page);
    for (const path of ['/#riss', '/geschichte', '/qwasar']) {
      await open(page, path);
      const h = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < h; y += Math.round(h / 12)) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(150); }
      await noOverflow(page);
    }
    expect(errors).toEqual([]);
  });

  test('42 Produktionsbuild ist vollständig', async ({ request }) => {
    for (const f of ['index.html', 'geschichte/index.html', 'qwasar/index.html', 'robots.txt', '_headers']) expect(existsSync(`dist/${f}`), f).toBe(true);
    expect(existsSync('dist/lab.html')).toBe(false);
    const story = readFileSync('dist/geschichte/index.html', 'utf8');
    expect(story).toContain('<body data-view="story">');
    expect(story).toContain('Manchmal muss man alles verlieren, um sich selbst wiederzufinden.');
    expect(story).toMatch(/<title>Meine Geschichte – Qwasar<\/title>/);
    const q = readFileSync('dist/qwasar/index.html', 'utf8');
    for (const t of ['Become who you want to be.', 'Jeder Weg beginnt anders.', 'Dein Universum. Dein Stil.', 'Dein Training folgt deinem Leben.', 'Mach deinen Fortschritt sichtbar.', 'Alles verbunden. In deinem Universum.', 'Bereit für dein eigenes Universum?', 'Jede Idee hat einen Ursprung.']) expect(q).toContain(t);
    expect(q).not.toMatch(/app-phone|app-screen/);
    expect(q).not.toMatch(/Download|App Store|Google Play/i);
    expect((await request.get('/qwasar/')).status()).toBe(200);
    expect(readFileSync('dist/_headers', 'utf8')).toContain('Content-Security-Policy');
  });
});
