/**
 * Adaptive Darstellungsqualität. Die Stufe richtet sich nach den tatsächlichen
 * Fähigkeiten des Geräts (Grafikeinheit, Speicher, Kerne) und danach nach der
 * gemessenen Bildzeit. Smartphones erhalten eigene, leichtere Profile derselben Szene.
 */
export type Tier = 'high' | 'mid' | 'low';
export type Profile = 'desktop-high' | 'desktop-mid' | 'desktop-low' | 'mobile-high' | 'mobile-balanced' | 'mobile-low';
export interface Quality {
  tier: Tier; profile: Profile; mobile: boolean;
  /** Sterne und Galaxiepartikel, die für dieses Profil gezeichnet werden. */
  stars: number; galaxy: number;
  bloom: boolean; maxDpr: number; particles: number;
  /** Nur Smartphones: Auflösung des Nebelhintergrunds. Er ist weich und wird gröber gezeichnet als Drache und Sterne. */
  bgDpr?: number;
  /** Oktaven des Nebelrauschens im Hintergrund. */
  oct: number;
  /** true: ausdrücklich per Adresse gewählt (`?q=`), keine automatische Anpassung. */
  forced: boolean;
  /** Software-Darstellung oder sehr schwaches Gerät: beginnt auf der leichtesten Stufe. */
  weak?: boolean;
}

const base = { forced: false };
const DESKTOP: Record<Tier, Quality> = {
  high: { ...base, tier: 'high', profile: 'desktop-high', mobile: false, stars: 9000, galaxy: 26000, bloom: true, maxDpr: 2, particles: 1, oct: 5 },
  mid: { ...base, tier: 'mid', profile: 'desktop-mid', mobile: false, stars: 5000, galaxy: 13000, bloom: true, maxDpr: 1.5, particles: 0.6, oct: 4 },
  low: { ...base, tier: 'low', profile: 'desktop-low', mobile: false, stars: 2400, galaxy: 5500, bloom: false, maxDpr: 1, particles: 0.35, oct: 3 },
};
/** Smartphone-Profile: gleiche Szene, weniger Partikel, niedrigere Auflösung, keine Nachbearbeitung.
 * Der teure Nebel wird in `bgDpr` gezeichnet, alles Feine (Drache, Sterne, Partikel) schärfer in `maxDpr`. */
export const MOBILE: Record<'high' | 'balanced' | 'low', Quality> = {
  high: { ...base, tier: 'low', profile: 'mobile-high', mobile: true, stars: 2600, galaxy: 5200, bloom: false, maxDpr: 2.25, bgDpr: 1.5, particles: 0.4, oct: 4 },
  balanced: { ...base, tier: 'low', profile: 'mobile-balanced', mobile: true, stars: 1600, galaxy: 3200, bloom: false, maxDpr: 1.875, bgDpr: 1.25, particles: 0.4, oct: 3 },
  low: { ...base, tier: 'low', profile: 'mobile-low', mobile: true, stars: 800, galaxy: 1500, bloom: false, maxDpr: 1.5, bgDpr: 1, particles: 0.4, oct: 2 },
};

/** Smartphone oder kleines Tablet: Bedienung per Finger und kleiner Bildschirm (nicht der Name des Browsers). */
export function isHandheld(): boolean {
  const coarse = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  return coarse && Math.min(window.screen.width, window.screen.height) <= 900;
}

export function detectQuality(gl: WebGLRenderingContext | WebGL2RenderingContext): Quality {
  const forced = new URLSearchParams(location.search).get('q');
  if (forced === 'high' || forced === 'mid' || forced === 'low') return { ...DESKTOP[forced], forced: true };
  if (forced === 'mobile-high' || forced === 'mobile-balanced' || forced === 'mobile-low') return { ...MOBILE[forced.slice(7) as 'high'], forced: true };
  let renderer = '';
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  if (ext) renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
  const software = /swiftshader|llvmpipe|software|basic render/i.test(renderer);
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const mem = nav.deviceMemory, cores = navigator.hardwareConcurrency;
  const weak = software || (mem !== undefined && mem <= 2) || (cores !== undefined && cores <= 2) || !!nav.connection?.saveData;
  if (isHandheld()) {
    // Unbekannte Hardware beginnt mit dem ausgewogenen Profil; die Messung entscheidet danach.
    return weak ? { ...MOBILE.low, weak: true } : MOBILE.balanced;
  }
  if (weak) return DESKTOP.low;
  const weakGpu = /mali-4|mali-t|adreno \(tm\) [2-5]\d\d|powervr|intel.*(hd|uhd) graphics [2-6]\d\d\b/i.test(renderer);
  if (weakGpu || (mem ?? 8) <= 4 || (cores ?? 8) <= 4) return DESKTOP.mid;
  return DESKTOP.high;
}

/**
 * Dynamische Renderauflösung (Desktop): misst die Bildzeit und senkt bzw. hebt die
 * Auflösung in kleinen Schritten, damit die Darstellung stabil bleibt.
 */
export class ResolutionGovernor {
  scale = 1;
  private acc = 0;
  private frames = 0;
  constructor(private min = 0.55) {}
  /** @returns true, wenn sich die Skalierung geändert hat. */
  sample(dt: number): boolean {
    this.acc += dt; this.frames++;
    if (this.acc < 1.2) return false;
    const avg = this.acc / this.frames;
    this.acc = 0; this.frames = 0;
    const before = this.scale;
    if (avg > 1 / 45) this.scale = Math.max(this.min, this.scale - 0.12);
    else if (avg < 1 / 57 && this.scale < 1) this.scale = Math.min(1, this.scale + 0.06);
    return this.scale !== before;
  }
}

/** Eine Stufe der mobilen Leiter: Profil, Anteil der Renderauflösung, Anteil der gezeichneten Partikel. */
export interface Level { q: Quality; scale: number; frac: number }
export const MOBILE_LADDER: Level[] = [
  { q: MOBILE.high, scale: 1, frac: 1 },
  { q: MOBILE.balanced, scale: 1, frac: 1 },
  { q: MOBILE.balanced, scale: 0.8, frac: 1 },
  { q: MOBILE.low, scale: 1, frac: 1 },
  { q: MOBILE.low, scale: 0.75, frac: 1 },
  { q: MOBILE.low, scale: 0.6, frac: 0.6 },
];
const KEY = 'qwasar:gfx';

/**
 * Leistungssteuerung für Smartphones. Sie misst die echten Bildabstände in Fenstern von zwei
 * Sekunden und geht bei anhaltender Überlastung eine Stufe hinunter: erst Auflösung, dann
 * Partikel und Nebeldetail, zuletzt die Fassung ohne 3D. Hinauf geht es nur nach langer stabiler
 * Phase und nie zurück auf eine Stufe, die schon einmal überlastet war – so pendelt nichts.
 */
export class MobileGovernor {
  index: number;
  /** Niedrigster Index, der noch erlaubt ist (Stufen darüber waren bereits überlastet). */
  private ceiling = 0;
  private sum = 0; private n = 0; private slow = 0;
  private bad = 0; private good = 0; private dead = 0;
  private hold = 2.5;
  constructor(start: Quality) {
    let i = MOBILE_LADDER.findIndex((l) => l.q.profile === start.profile);
    if (i < 0) i = 1;
    if (start.weak) { i = MOBILE_LADDER.length - 1; this.ceiling = 3; }
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { i: number; c: number } | null;
      if (saved && saved.i >= i && saved.i < MOBILE_LADDER.length) { i = saved.i; this.ceiling = saved.c; }
    } catch { /* kein Speicher verfügbar */ }
    this.index = i;
  }
  get level(): Level { return MOBILE_LADDER[this.index]; }
  /** Hat diese Sitzung die 3D-Szene bereits wegen Überlastung abgeschaltet? */
  static gaveUp(): boolean { try { return sessionStorage.getItem(KEY) === '"off"'; } catch { return false; } }
  private save(off = false) { try { sessionStorage.setItem(KEY, off ? '"off"' : JSON.stringify({ i: this.index, c: this.ceiling })); } catch { /* ohne Speicher */ } }
  /** Nach Ansichtswechsel, Größenänderung oder Rückkehr in den Tab: Messung kurz aussetzen. */
  pause(seconds = 1.5) { this.hold = Math.max(this.hold, seconds); this.sum = 0; this.n = 0; this.slow = 0; }

  /**
   * @param ms echter Abstand zum vorherigen Bild
   * @returns 'level' bei Stufenwechsel, 'off' wenn auf die Fassung ohne 3D gewechselt werden soll
   */
  sample(ms: number): 'level' | 'off' | null {
    if (ms > 400) { this.pause(1); return null; }
    if (this.hold > 0) { this.hold -= ms / 1000; return null; }
    this.sum += ms; this.n++; if (ms > 34) this.slow++;
    if (this.sum < 2000) return null;
    const avg = this.sum / this.n, share = this.slow / this.n;
    this.sum = 0; this.n = 0; this.slow = 0;
    const overloaded = avg > 24 || share > 0.25;
    this.bad = overloaded ? this.bad + 1 : 0;
    this.good = avg < 17.6 && share < 0.03 ? this.good + 1 : 0;
    this.dead = avg > 50 ? this.dead + 1 : 0;
    const last = MOBILE_LADDER.length - 1;
    if (this.index === last && this.dead >= 3) { this.save(true); return 'off'; }
    // Deutliche Überlastung (unter 20 Bildern je Sekunde) überspringt eine Stufe.
    if ((this.bad >= 2 || avg > 45) && this.index < last) {
      this.ceiling = this.index + 1;
      this.index = Math.min(last, this.index + (avg > 50 ? 2 : 1));
      this.bad = 0; this.good = 0; this.dead = 0; this.pause(2); this.save();
      return 'level';
    }
    if (this.good >= 5 && this.index > this.ceiling) {
      this.index--; this.good = 0; this.pause(2); this.save();
      return 'level';
    }
    return null;
  }
}
