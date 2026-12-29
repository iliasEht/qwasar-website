import type { SceneState } from './state';
import type { Vec3 } from './math';

/**
 * Zentrale Kameraführung. Jede Regie liefert weiterhin ihre Zielkamera; dieses Gestell folgt ihr
 * mit Trägheit (weiches Anfahren und Abbremsen, keine harten Richtungswechsel) und ergänzt zwei
 * dezente Bewegungen: ein seitliches Mitgehen mit dem Mauszeiger und ein leichtes Nachgeben beim
 * Scrollen. Beides kehrt von selbst in die Ruhelage zurück. Die Scrollposition wird nie verändert.
 */
export class CameraRig {
  private pos: Vec3 | null = null;
  private look: Vec3 = [0, 0, 0];
  private fov = 42;
  private px = 0; private py = 0; private tx = 0; private ty = 0;
  private sv = 0; private lastY = 0;
  private fresh = true;

  constructor() {
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.tx = e.clientX / window.innerWidth - 0.5; this.ty = e.clientY / window.innerHeight - 0.5;
    }, { passive: true });
    document.addEventListener('pointerleave', () => { this.tx = 0; this.ty = 0; });
  }

  /** Nächstes Bild ohne Nachziehen übernehmen (harter Schnitt, Ansichtswechsel). */
  snap() { this.fresh = true; }

  apply(s: SceneState, dt: number, o: { follow: number; parallax: number }) {
    const c = s.cam;
    const y = window.scrollY;
    if (this.fresh || !this.pos) {
      this.pos = [...c.pos]; this.look = [...c.look]; this.fov = c.fov; this.sv = 0; this.lastY = y; this.fresh = false;
    }
    // Sprünge über große Distanzen (Kapitelsprung) werden nicht nachgezogen.
    const jump = Math.hypot(c.pos[0] - this.pos[0], c.pos[1] - this.pos[1], c.pos[2] - this.pos[2]);
    const k = jump > 40 ? 1 : 1 - Math.exp(-dt / Math.max(0.001, o.follow));
    const kl = jump > 40 ? 1 : 1 - Math.exp(-dt / Math.max(0.001, o.follow * 0.8));
    for (let i = 0; i < 3; i++) {
      this.pos[i] += (c.pos[i] - this.pos[i]) * k;
      this.look[i] += (c.look[i] - this.look[i]) * kl;
    }
    this.fov += (c.fov - this.fov) * k;

    const e = 1 - Math.exp(-dt / 0.35);
    this.px += (this.tx - this.px) * e; this.py += (this.ty - this.py) * e;
    const v = dt > 0 ? (y - this.lastY) / dt / Math.max(1, window.innerHeight) : 0;
    this.lastY = y;
    this.sv += (Math.max(-2.5, Math.min(2.5, v)) - this.sv) * (1 - Math.exp(-dt / 0.28));

    const dist = Math.hypot(this.pos[0] - this.look[0], this.pos[1] - this.look[1], this.pos[2] - this.look[2]);
    const amp = o.parallax * Math.min(1.6, dist / 16);
    c.pos = [this.pos[0] + this.px * 0.9 * amp, this.pos[1] - this.py * 0.55 * amp - this.sv * 0.12 * o.parallax, this.pos[2]];
    c.look = [this.look[0] + this.px * 0.25 * amp, this.look[1] - this.py * 0.15 * amp - this.sv * 0.3 * o.parallax, this.look[2]];
    c.fov = this.fov + Math.abs(this.sv) * 0.5 * o.parallax;
  }
}
