/**
 * Adaptive Darstellungsqualität. Die Stufe richtet sich nach den tatsächlichen
 * Fähigkeiten des Geräts (Grafikeinheit, Speicher, Kerne, gemessene Bildrate) –
 * nicht nach der Bildschirmgröße.
 */
export type Tier = 'high' | 'mid' | 'low';
export interface Quality { tier: Tier; stars: number; galaxy: number; bloom: boolean; maxDpr: number; particles: number }

const TIERS: Record<Tier, Quality> = {
  high: { tier: 'high', stars: 9000, galaxy: 26000, bloom: true, maxDpr: 2, particles: 1 },
  mid: { tier: 'mid', stars: 5000, galaxy: 13000, bloom: true, maxDpr: 1.5, particles: 0.6 },
  low: { tier: 'low', stars: 2400, galaxy: 5500, bloom: false, maxDpr: 1, particles: 0.35 },
};

export function detectQuality(gl: WebGLRenderingContext | WebGL2RenderingContext): Quality {
  const forced = new URLSearchParams(location.search).get('q');
  if (forced === 'high' || forced === 'mid' || forced === 'low') return TIERS[forced];
  let renderer = '';
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  if (ext) renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
  const software = /swiftshader|llvmpipe|software|basic render/i.test(renderer);
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const mem = nav.deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  if (software || mem <= 2 || cores <= 2 || nav.connection?.saveData) return TIERS.low;
  const weakGpu = /mali-4|mali-t|adreno \(tm\) [2-5]\d\d|powervr|intel.*(hd|uhd) graphics [2-6]\d\d\b/i.test(renderer);
  if (weakGpu || mem <= 4 || cores <= 4) return TIERS.mid;
  return TIERS.high;
}

/**
 * Dynamische Renderauflösung: misst die Bildzeit und senkt bzw. hebt die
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
