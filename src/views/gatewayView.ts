import type { SceneState, Viewport } from '../core/state';
import { damp } from '../core/math';
import { store } from '../core/store';
import { gatewayState, INTRO_END, READY_AT, ENTER_DUR, type Side } from '../directors/gateway';
import type { Host, View, Via } from './types';

/** Gemeinsame Zwischenwelt: Intro, Dimensionsriss, Auswahl. */
export class GatewayView implements View {
  readonly name = 'gateway';
  readonly el = document.getElementById('gateway')!;
  private t = 0;
  private hover = { a: 0, b: 0, ta: 0, tb: 0 };
  private entering: { side: Side; k: number } | null = null;
  private arrived = false;

  constructor(private host: Host) {
    this.el.querySelectorAll<HTMLAnchorElement>('[data-enter]').forEach((a) => {
      const side = a.dataset.enter as Side;
      const set = (v: number) => { if (side === 'story') this.hover.ta = v; else this.hover.tb = v; };
      a.addEventListener('pointerenter', () => set(1));
      a.addEventListener('pointerleave', () => set(0));
      a.addEventListener('pointerdown', () => set(1));
      a.addEventListener('focus', () => set(1));
      a.addEventListener('blur', () => set(0));
      a.addEventListener('click', (e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault(); this.choose(side);
      });
    });
    this.el.querySelector('.skip-intro')!.addEventListener('click', () => {
      if (this.t < READY_AT) { this.host.cut(); this.t = INTRO_END; (this.el.querySelector('[data-enter]') as HTMLElement).focus({ preventScroll: true }); }
    });
    this.el.querySelector('.replay-intro')!.addEventListener('click', () => {
      if (this.entering) return;
      this.host.cut(); this.t = 0;
      document.body.classList.remove('choice-ready');
    });
  }

  private choose(side: Side) {
    if (this.entering) return;
    if (!this.host.glReady || this.host.reduced) { this.arrived = true; this.host.arrive(side); return; }
    this.entering = { side, k: 0 };
    document.body.classList.add('is-entering');
  }

  enter(via: Via) {
    this.entering = null; this.arrived = false;
    this.hover = { a: 0, b: 0, ta: 0, tb: 0 };
    document.body.classList.remove('is-entering', 'choice-ready');
    // Erster Besuch: das ganze Intro. Danach beginnt die Szene kurz vor der Auswahl.
    const first = via === 'load' && !store.get('intro');
    this.t = this.host.reduced ? INTRO_END : first ? 0 : READY_AT - 1.4;
    window.scrollTo(0, 0);
  }
  leave() { document.body.classList.remove('is-entering', 'choice-ready', 'intro-playing'); }
  goHash() { /* keine Abschnitte */ }
  get busy() { const h = this.hover; return this.t < INTRO_END || !!this.entering || Math.abs(h.a - h.ta) + Math.abs(h.b - h.tb) > 0.01; }
  resize() { if (this.host.reduced) this.t = INTRO_END; }

  frame(dt: number, vp: Viewport): SceneState {
    // Ohne Grafik steht die Auswahl sofort bereit; mit Grafik läuft die Zeit erst, wenn sie sichtbar ist.
    if (this.host.glFailed) this.t = INTRO_END; else if (this.host.glReady) this.t = Math.min(INTRO_END, this.t + dt * (this.t < 8.6 ? 1.4 : 1));
    const ready = this.t >= READY_AT && !this.entering;
    const cl = document.body.classList;
    if (ready && !cl.contains('choice-ready')) { cl.add('choice-ready'); store.set('intro', '1'); }
    cl.toggle('intro-playing', this.host.glReady && this.t < READY_AT);
    const h = this.hover;
    h.a = damp(h.a, h.ta, 5, dt); h.b = damp(h.b, h.tb, 5, dt);
    if (this.entering) {
      this.entering.k += dt;
      if (this.entering.k >= ENTER_DUR && !this.arrived) { this.arrived = true; this.host.arrive(this.entering.side); }
    }
    return gatewayState(this.t, h.a, h.b, this.entering, vp);
  }
}
