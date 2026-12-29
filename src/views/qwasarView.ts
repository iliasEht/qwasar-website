import type { SceneState, Viewport } from '../core/state';
import { clamp, easeOut, invLerp, lerp, smooth, smoother } from '../core/math';
import { qwasarState, INTRO_DUR } from '../directors/qwasar';
import { SCREENS, screen, srcOf, srcsetOf, type ScreenName } from '../config/appScreens';
import { glyph, SPORTS } from '../ui/glyphs';
import type { Host, View, Via } from './types';

type Theme = 'ilias' | 'sandra';
/** Haltung des begleitenden Smartphones je Abschnitt: Drehung um Hoch-, Quer- und Blickachse, Größe. */
const POSE: [ry: number, rx: number, rz: number, sc: number][] = [[-18, 6, 1.5, 1], [15, 3, -1, 0.97], [0, 0, 0, 1.03], [-12, 4, 1, 0.92], [0, 0, 0, 1.05]];
const STACK: ScreenName[] = ['home-ilias', 'home-sandra', 'onboarding', 'training', 'nutrition-50'];

/** Die Produktdimension: Die App steht im Mittelpunkt, der Drache begleitet sie im Hintergrund. */
export class QwasarView implements View {
  readonly name = 'qwasar';
  readonly el = document.getElementById('qwasar')!;
  private sections = [...this.el.querySelectorAll<HTMLElement>('[data-stop]')];
  private tops: number[] = []; private heights: number[] = [];
  private device = document.getElementById('device')!;
  private tilt = this.device.querySelector<HTMLElement>('.device-tilt')!;
  private imgs = new Map<string, HTMLImageElement>();
  private shown: ScreenName | '' = '';
  private active = false;
  private deviceOn = false;
  private intro = 1;
  private theme: Theme = 'ilias';
  private themeK = 0;
  private full = false;
  private themeAt = -1;
  private shiftTimer = 0;
  private arriveTimer = 0;
  private ins: number[] = [];
  private time = 0;
  private index = -1;
  private pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  private nutriV = '';
  private near: boolean[] = [];
  private shiftRaf = 0;
  private wide = false;
  /** Ernährung auf schmalen Bildschirmen: passt die Szene nicht in den sichtbaren Bereich, läuft sie im normalen Dokumentfluss. */
  private nutriFlow = false;
  private nutriSec = this.el.querySelector<HTMLElement>('#ernaehrung')!;
  private nutriPin = this.nutriSec.querySelector<HTMLElement>('.q-pin')!;
  private nutriFig = this.nutriSec.querySelector<HTMLElement>('[data-nutri]')!;
  private figTop = 0; private figH = 0;
  private nutriAlt: { base: HTMLImageElement | null; rest: HTMLImageElement | null; a: string; b: string } = { base: null, rest: null, a: '', b: '' };
  private vars = new Map<string, string>();

  constructor(private host: Host) {
    // Begleitendes Smartphone: dieselben Bilder wie in den Abschnitten, übereinander gestapelt.
    const stack = this.device.querySelector<HTMLElement>('[data-stack]')!;
    const add = (name: ScreenName, cls: string, key: string = name) => {
      const m = screen(name), img = document.createElement('img');
      img.srcset = srcsetOf(name); img.sizes = '330px'; img.src = srcOf(name, 540);
      img.width = m.width; img.height = m.height; img.alt = ''; img.decoding = 'async'; img.loading = 'lazy'; img.className = cls;
      stack.append(img); this.imgs.set(key, img);
    };
    STACK.forEach((n) => add(n, ''));
    add('nutrition-100', 'nutri-band', 'band'); add('nutrition-100', 'nutri-rest', 'rest');
    stack.insertAdjacentHTML('beforeend', '<span class="nutri-edge" aria-hidden="true"></span>');
    this.el.querySelectorAll<HTMLElement>('[data-nutri] .phone-screen').forEach((sc) => sc.insertAdjacentHTML('beforeend', '<span class="nutri-edge" aria-hidden="true"></span>'));
    this.el.querySelectorAll<HTMLElement>('[data-themed], .device-tilt').forEach((h) => h.insertAdjacentHTML('beforeend', '<span class="theme-wave" aria-hidden="true"></span>'));
    this.device.querySelector('.orbiters')!.innerHTML = `<i class="chain"></i><ul class="is-drawn">${SPORTS.map(([g, label]) => `<li>${glyph(g)}<span>${label}</span></li>`).join('')}</ul>`;
    this.el.querySelectorAll<HTMLElement>('.phone[data-flow]').forEach((p) => p.insertAdjacentHTML('afterbegin', '<span class="flow" aria-hidden="true"></span>'));
    this.tilt.insertAdjacentHTML('afterbegin', '<span class="flow" aria-hidden="true"></span>');

    // Designwechsel.
    const radios = [...this.el.querySelectorAll<HTMLButtonElement>('[data-theme]')];
    const pick = (t: Theme, focus = false) => {
      if (t !== this.theme) {
        // Übergang (ca. 1,5 s): Sammeln, Lichtimpuls, Farbwelt. Ein erneuter Wechsel währenddessen kehrt ihn sauber um.
        this.themeAt = this.time;
        // Neustart der Übergangsanimation ohne erzwungene Layoutberechnung: Klasse entfernen, im nächsten Bild setzen.
        const cl = document.body.classList;
        cl.remove('theme-shift');
        cancelAnimationFrame(this.shiftRaf); window.clearTimeout(this.shiftTimer);
        this.shiftRaf = requestAnimationFrame(() => { if (this.active) cl.add('theme-shift'); });
        this.shiftTimer = window.setTimeout(() => cl.remove('theme-shift'), 1750);
      }
      this.theme = t; document.body.dataset.theme = t;
      radios.forEach((r) => { const on = r.dataset.theme === t; r.setAttribute('aria-checked', String(on)); r.tabIndex = on ? 0 : -1; if (on && focus) r.focus(); });
    };
    radios.forEach((r) => {
      r.addEventListener('click', () => pick(r.dataset.theme as Theme));
      r.addEventListener('keydown', (e) => {
        if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) { e.preventDefault(); pick(this.theme === 'ilias' ? 'sandra' : 'ilias', true); }
      });
    });

    // Ernährung ohne Scroll-Animation (reduzierte Bewegung): Umschalter zwischen beiden Ständen.
    const toggle = this.el.querySelector<HTMLButtonElement>('.nutri-toggle');
    toggle?.addEventListener('click', () => { this.setFull(!this.full); toggle.textContent = this.full ? 'Zwischenstand zeigen' : 'Tagesende zeigen'; });

    const fig = this.nutriFig;
    this.nutriAlt.base = fig.querySelector<HTMLImageElement>('img:not(.nutri-band):not(.nutri-rest)');
    this.nutriAlt.rest = fig.querySelector<HTMLImageElement>('img.nutri-rest');
    this.nutriAlt.a = this.nutriAlt.base?.alt ?? ''; this.nutriAlt.b = this.nutriAlt.rest?.alt ?? '';
    if (this.nutriAlt.rest) this.nutriAlt.rest.alt = '';
    new ResizeObserver(() => this.measure()).observe(this.el);
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { this.pointer.x = e.clientX / window.innerWidth - 0.5; this.pointer.y = e.clientY / window.innerHeight - 0.5; } }, { passive: true });
  }

  /** Die Ansicht, die das begleitende Smartphone gerade zeigt (für die vergrößerte Darstellung). */
  currentScreen(): ScreenName { return this.shown === 'nutrition-50' && this.full ? 'nutrition-100' : this.shown || 'home-ilias'; }

  private measure() {
    if (!this.active) return;
    const wide = window.innerWidth >= 900 && window.innerWidth / window.innerHeight >= 0.85;
    this.wide = wide;
    this.deviceOn = wide && !this.host.reduced;
    const cl = document.body.classList;
    cl.toggle('device-on', this.deviceOn);
    cl.toggle('nutri-static', this.host.reduced);
    // Ernährung: Passt die fixierte Szene nicht vollständig in den sichtbaren Bereich (kleine Bildschirme, große Schrift),
    // wird sie nicht fixiert. Gemessen wird die natürliche Höhe des Inhalts gegen die kleinste sichtbare Höhe.
    if (!wide && !this.host.reduced) {
      this.nutriSec.classList.remove('nutri-flow');
      const room = Math.min(window.innerHeight, document.documentElement.clientHeight);
      const need = [...this.nutriPin.children].reduce((h, c) => h + (c as HTMLElement).offsetHeight, 0) + parseFloat(getComputedStyle(this.nutriPin).paddingTop) + parseFloat(getComputedStyle(this.nutriPin).paddingBottom) + 24;
      this.nutriFlow = need > room;
    } else this.nutriFlow = false;
    this.nutriSec.classList.toggle('nutri-flow', this.nutriFlow);
    const y = window.scrollY;
    this.tops = this.sections.map((s) => s.getBoundingClientRect().top + y);
    this.heights = this.sections.map((s) => s.offsetHeight);
    let ft = 0;
    for (let e: HTMLElement | null = this.nutriFig; e && e !== document.body; e = e.offsetParent as HTMLElement | null) ft += e.offsetTop;
    this.figTop = ft; this.figH = this.nutriFig.offsetHeight;
    // Partikelbahnen und Sportarten-Kreis hängen von der Breite des Smartphones ab – nur bei Änderung neu aufbauen.
    this.el.querySelectorAll<HTMLElement>('.flow').forEach((f) => {
      const w = f.parentElement!.offsetWidth; if (!w || f.dataset.w === String(w)) return;
      f.dataset.w = String(w);
      const h = w * 2.1, cx = 1.2 * w, cy = 0.3 * h + 0.45 * h;
      f.innerHTML = Array.from({ length: 10 }, (_, i) => {
        const left = i % 2 === 0, x0 = left ? 0.05 * w : 2.35 * w, y0 = (0.1 + 0.16 * i) * h;
        const mx = left ? 0.75 * w : 1.65 * w, my = y0 + (i % 3 - 1) * 0.12 * h;
        return `<i style="--d:${(i * 0.09).toFixed(2)};offset-path:path('M ${x0.toFixed(0)} ${y0.toFixed(0)} Q ${mx.toFixed(0)} ${my.toFixed(0)} ${cx.toFixed(0)} ${cy.toFixed(0)}')"></i>`;
      }).join('');
    });
    const pw = this.deviceOn ? this.tilt.offsetWidth : 0;
    if (pw && pw !== this.orbW) {
      this.orbW = pw;
      const orb = this.device.querySelector<HTMLElement>('.orbiters')!;
      orb.querySelectorAll<HTMLElement>('li').forEach((li, i) => {
        const side = i < 3 ? -1 : 1, row = (i % 3) - 1;
        li.style.setProperty('--ax', `${(side * (0.92 - Math.abs(row) * 0.1) * pw).toFixed(0)}px`);
        li.style.setProperty('--ay', `${(row * 0.62 * pw - 0.08 * pw).toFixed(0)}px`);
        li.style.setProperty('--bx', `${(0.86 * pw).toFixed(0)}px`);
        li.style.setProperty('--by', `${((i - 2.5) * 0.3 * pw - 0.08 * pw).toFixed(0)}px`);
      });
      orb.style.setProperty('--cx', `${(0.86 * pw).toFixed(0)}px`);
      orb.style.setProperty('--cy', `${(-2.5 * 0.3 * pw - 0.08 * pw).toFixed(0)}px`);
      orb.style.setProperty('--ch', `${(5 * 0.3 * pw).toFixed(0)}px`);
    }
  }

  /** Wechsel zwischen den beiden vollständigen Ansichten (Zahlen, Zielstatus, Makros, Mahlzeiten) – nie gemischt. */
  private setFull(full: boolean) {
    if (full === this.full) return;
    this.full = full;
    document.body.classList.toggle('nutri-full', full);
    // Beschreibungen folgen dem sichtbaren Stand.
    const n = this.nutriAlt;
    if (n.base) n.base.alt = full ? '' : n.a;
    if (n.rest) n.rest.alt = full ? n.b : '';
    if (this.shown === 'nutrition-50') this.device.setAttribute('aria-label', `App-Ansicht (Designvorschau): ${SCREENS[full ? 'nutrition-100' : 'nutrition-50'].label}`);
  }

  private show(name: ScreenName) {
    if (name === this.shown) return;
    const themed = name.startsWith('home') && this.shown.startsWith('home');
    this.shown = name;
    this.imgs.forEach((img, key) => { if (key !== 'band' && key !== 'rest') { img.classList.toggle('is-theme', themed); img.classList.toggle('is-on', key === name); img.alt = key === name ? SCREENS[name].alt : ''; } });
    this.device.classList.toggle('is-nutri', name === 'nutrition-50');
    this.device.classList.toggle('is-short', name === 'onboarding');
    this.device.classList.toggle('is-home', name.startsWith('home'));
    this.device.setAttribute('aria-label', `App-Ansicht (Designvorschau): ${SCREENS[name].label}`);
  }

  enter(via: Via, hash: string) {
    this.active = true; this.index = -1;
    this.intro = this.host.reduced || via === 'nav' ? 1 : 0;
    document.body.dataset.theme = this.theme;
    // Eröffnung: Umgebung, Smartphone-Silhouette, Display, Überschrift, Beschreibung, Schaltflächen.
    const cl = document.body.classList;
    window.clearTimeout(this.arriveTimer);
    if (!this.host.reduced && !hash) { cl.add('q-arrive'); this.arriveTimer = window.setTimeout(() => cl.remove('q-arrive'), 2600); }
    this.ins = []; this.near = []; this.vars.clear(); this.nutriV = '';
    window.scrollTo(0, 0);
    this.measure();
    if (hash) this.goHash(hash, true);
  }
  leave() {
    this.active = false;
    cancelAnimationFrame(this.shiftRaf); window.clearTimeout(this.shiftTimer); window.clearTimeout(this.arriveTimer);
    this.setFull(false);
    document.body.classList.remove('device-on', 'nutri-full', 'nutri-static', 'theme-shift', 'q-arrive');
    delete document.body.dataset.theme;
    this.full = false; this.themeAt = -1;
  }
  goHash(hash: string, instant = false) {
    const target = hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
    if (target && this.el.contains(target)) target.scrollIntoView({ behavior: instant || this.host.reduced ? 'auto' : 'smooth' });
  }
  resize() { this.measure(); }
  private orbW = 0;
  /** Eröffnung oder Designwechsel laufen: jedes Bild zeichnen. */
  get busy() { return this.intro < 1 || (this.themeK > 0 && this.themeK < 1) || (this.themeAt >= 0 && this.time - this.themeAt < 3); }
  /** CSS-Variable nur schreiben, wenn sich ihr Wert geändert hat. */
  private put(key: string, v: string) { if (this.vars.get(key) !== v) { this.vars.set(key, v); this.device.style.setProperty(key, v); } }

  frame(dt: number, vp: Viewport): SceneState {
    this.time += dt;
    if (this.intro < 1) this.intro = Math.min(1, this.intro + dt / INTRO_DUR);
    this.themeK = clamp(this.themeK + (this.theme === 'sandra' ? 1 : -1) * dt / 1.3);

    // Fortschritt in „Halten“: Die Bildmitte bestimmt, welcher Abschnitt gilt.
    const vh = window.innerHeight, y = window.scrollY, mid = y + vh * 0.5;
    let i = 0;
    for (let n = 0; n < this.tops.length; n++) if (mid >= this.tops[n]) i = n;
    const frac = this.heights[i] ? clamp((mid - this.tops[i]) / this.heights[i]) : 0.5;
    const p = clamp(i + frac - 0.5, 0, this.sections.length - 1);

    const idx = Math.min(7, i);
    if (idx !== this.index) {
      this.index = idx;
      document.querySelectorAll<HTMLElement>('a[data-section]').forEach((a) => {
        const cur = Number(a.dataset.section) === idx;
        a.classList.toggle('is-current', cur);
        if (cur) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
      });
      const hash = idx > 0 ? '#' + this.sections[idx].id : '';
      if (location.hash !== hash) history.replaceState(null, '', location.pathname + hash);
    }

    let nutri = 0;
    // Ernährung: Der Scrollweg durch den Abschnitt füllt das Sternbild; rückwärts leert es sich wieder.
    if (!this.host.reduced) {
      if (this.nutriFlow) {
        // Ohne Fixierung: Das Sternbild entwickelt sich, während das Smartphone durch das Bild wandert –
        // jede Wischbewegung verändert es sichtbar, rückwärts läuft es zurück.
        nutri = smooth(invLerp(this.figTop - vh * 0.72, this.figTop + this.figH * 0.5 - vh * 0.42, y));
      } else {
        const k = clamp((y - this.tops[4]) / Math.max(1, this.heights[4] - vh));
        // Schmale Bildschirme: kurze Fixierung, die Entwicklung füllt fast den ganzen Weg aus.
        nutri = this.wide ? smooth(invLerp(0.1, 0.62, k)) : smooth(invLerp(0.02, 0.86, k));
      }
      // Die Zahlen wechseln in einem Schritt, sobald das Sternbild überwiegend entwickelt ist (rückwärts ebenso).
      this.setFull(nutri > 0.55);
    } else nutri = this.full ? 1 : 0;
    const nv = nutri.toFixed(3);
    // Nur an den beiden Stellen setzen, die den Wert brauchen – nicht an der ganzen Seite.
    if (nv !== this.nutriV) { this.nutriV = nv; this.nutriSec.style.setProperty('--nutri', nv); if (this.deviceOn) this.device.style.setProperty('--nutri', nv); }
    const focus = smooth(invLerp(3.55, 3.95, p)) * (1 - smooth(invLerp(4.5, 4.85, p)));

    // Fortschritt jedes Abschnitts beim Eintritt ins Bild (0 = Oberkante am unteren Bildrand, 1 = angekommen):
    // treibt die abschnittseigene Inszenierung, vorwärts wie rückwärts.
    for (let n = 0; n < this.sections.length; n++) {
      const v = clamp((y + vh - this.tops[n]) / (vh * 0.82));
      const near = y + vh * 1.3 > this.tops[n] && y - vh * 0.3 < this.tops[n] + this.heights[n];
      if (Math.abs(v - (this.ins[n] ?? -1)) > 0.004) { this.ins[n] = v; this.sections[n].style.setProperty('--in', v.toFixed(3)); }
      if (near !== this.near[n]) { this.near[n] = near; this.sections[n].classList.toggle('is-near', near); }
    }

    if (this.deviceOn) {
      const s = Math.min(4, Math.round(p));
      const names: ScreenName[] = [`home-${this.theme}`, 'onboarding', `home-${this.theme}`, 'training', 'nutrition-50'];
      this.show(names[s]);
      const i0 = Math.min(4, Math.floor(p)), i1 = Math.min(4, i0 + 1), k = smoother(clamp((p - i0 - 0.18) / 0.64));
      const a = POSE[i0], b = POSE[i1], pt = this.pointer;
      pt.sx += (pt.x - pt.sx) * Math.min(1, dt * 4); pt.sy += (pt.y - pt.sy) * Math.min(1, dt * 4);
      const inn = easeOut(clamp(this.intro * 4 - 0.25));
      const ry = lerp(a[0], b[0], k) + pt.sx * 8 + Math.sin(this.time * 0.5) * 1.6 - (1 - inn) * 70;
      const rx = lerp(a[1], b[1], k) - pt.sy * 6 + Math.cos(this.time * 0.4) * 1;
      const st = this.device.style;
      this.put('--ry', `${ry.toFixed(2)}deg`); this.put('--rx', `${rx.toFixed(2)}deg`); this.put('--rz', `${lerp(a[2], b[2], k).toFixed(2)}deg`);
      this.put('--sc', (lerp(a[3], b[3], k) * (0.7 + 0.3 * inn)).toFixed(3));
      this.put('--ty', `${(Math.sin(this.time * 0.7) * 5).toFixed(1)}px`);
      this.put('--glare', `${(50 + ry * 2.2).toFixed(1)}%`);
      // Nach der Ernährung zieht sich das Smartphone in die Tiefe zurück und übergibt an die Übersicht.
      const away = smooth(invLerp(4.5, 4.9, p));
      const o = inn * (1 - away);
      this.put('--tz', `${(-420 * away - 260 * (1 - inn)).toFixed(0)}px`);
      this.put('--lit', smooth(clamp(this.intro * 5 - 0.9)).toFixed(3));
      this.put('--shx', `${(-ry * 1.4).toFixed(1)}px`);
      this.put('--dev-o', o.toFixed(3));
      const vis = o < 0.01 ? 'hidden' : 'visible';
      if (st.visibility !== vis) st.visibility = vis;
      this.put('--tr-o', (smooth(invLerp(2.5, 2.8, p)) * (1 - smooth(invLerp(3.32, 3.5, p)))).toFixed(3));
      this.put('--tk', smooth(invLerp(2.86, 3.2, p)).toFixed(3));
    }
    return qwasarState({ p, intro: this.intro, theme: this.themeK, themeAge: this.themeAt < 0 ? -1 : this.time - this.themeAt, focus, nutri, time: this.time }, vp);
  }
}
