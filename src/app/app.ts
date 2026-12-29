import { baseState, type SceneState, type Viewport } from '../core/state';
import { blend, smooth, easeIn, easeOut, clamp, lerp, type Vec3 } from '../core/math';
import { store } from '../core/store';
import { CameraRig } from '../core/camera';
import { isHandheld, MobileGovernor } from '../core/quality';
import type { Stage } from '../gfx/stage';
import type { Host, View, ViewName, Via } from '../views/types';
import { GatewayView } from '../views/gatewayView';
import { StoryView } from '../views/storyView';
import { QwasarView } from '../views/qwasarView';

const PATHS: Record<ViewName, string> = { gateway: '/', story: '/geschichte', qwasar: '/qwasar' };
const TITLES: Record<ViewName, string> = {
  gateway: 'Qwasar – Become who you want to be.',
  story: 'Meine Geschichte – Qwasar',
  qwasar: 'Qwasar – Become who you want to be.',
};
const viewOf = (path: string): ViewName => {
  const p = path.replace(/\/+$/, '').replace(/\/index\.html$/, '');
  return p.endsWith('/geschichte') ? 'story' : p.endsWith('/qwasar') ? 'qwasar' : 'gateway';
};

const FLIGHT_OUT = 1.3, FLIGHT_IN = 1.15;

/** Zentrale Steuerung: Ansichten, Routing, Übergänge, Bildschleife. */
export class App implements Host {
  glReady = false;
  glFailed = false;
  reduced: boolean;
  private stage: Stage | null = null;
  private veil = document.getElementById('veil')!;
  private views: Record<ViewName, View>;
  private qwasar: QwasarView;
  private current: View;
  private last = 0;
  private time = 0;
  private curtain = 0;
  private fade: { k: number; then: () => void } | null = null;
  private lastState: SceneState = baseState();
  private rig = new CameraRig();
  private bdY = -1;
  private backdrop = document.getElementById('backdrop');
  /** Smartphone oder kleines Tablet: Ruhezustand mit halber Bildrate, Browserleisten lösen keine Neuberechnung aus. */
  private handheld = isHandheld();
  private pending = 0;
  private seenY = -1;
  private activeUntil = 0;
  private scene = '';
  private perf: { el: HTMLElement; ms: number[]; at: number } | null = null;
  private blendFrom: { s: SceneState; k: number; dur: number } | null = null;
  private flight: { to: 'story' | 'qwasar'; hash: string; t: number; switched: boolean; from: SceneState } | null = null;

  constructor() {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = mq.matches;
    document.body.classList.toggle('reduced', this.reduced);
    mq.addEventListener('change', () => { this.reduced = mq.matches; document.body.classList.toggle('reduced', this.reduced); this.current.resize(); });
    this.qwasar = new QwasarView(this);
    this.views = { gateway: new GatewayView(this), story: new StoryView(this), qwasar: this.qwasar };

    // Wiederkehrende Besucher: zuletzt besuchte Dimension direkt zeigen (außer der Riss wird ausdrücklich gewünscht).
    let name = viewOf(location.pathname);
    const lastDim = store.get('last');
    if (name === 'gateway' && location.hash !== '#riss' && (lastDim === 'story' || lastDim === 'qwasar')) {
      name = lastDim;
      history.replaceState(null, '', PATHS[name]);
    }
    this.current = this.views[name];
    this.show(name, 'load', name === 'gateway' ? '' : location.hash);

    window.addEventListener('popstate', () => this.go(viewOf(location.pathname), { via: 'nav', hash: location.hash, push: false }));
    let rz = 0, lw = window.innerWidth, lh = window.innerHeight;
    window.addEventListener('resize', () => {
      const w = window.innerWidth, h = window.innerHeight;
      // Ein- und Ausfahren der Browserleisten (gleiche Breite, kleine Höhenänderung) baut nichts neu auf.
      if (this.handheld && w === lw && Math.abs(h - lh) < 160) return;
      lw = w; lh = h;
      cancelAnimationFrame(rz);
      rz = requestAnimationFrame(() => { this.stage?.resize(); this.stage?.settle(); this.current.resize(); this.wake(600); });
    });
    // Rückkehr in den Tab: Zeitbasis neu setzen, damit keine Animation springt.
    document.addEventListener('visibilitychange', () => { this.last = 0; this.pending = 0; this.stage?.settle(); this.wake(600); });
    for (const ev of ['pointerdown', 'pointermove', 'touchstart', 'keydown', 'wheel'] as const) window.addEventListener(ev, () => this.wake(500), { passive: true });
    if (new URLSearchParams(location.search).has('perf')) {
      const el = document.createElement('pre');
      el.id = 'perf'; el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;color:#bfe;background:rgba(0,0,0,.72);border-radius:8px;pointer-events:none;white-space:pre';
      document.body.append(el);
      this.perf = { el, ms: [], at: 0 };
    }
    requestAnimationFrame(this.loop);
  }

  /** Grafik nachladen, ohne den ersten Seitenaufbau zu blockieren. `?gl=off` zeigt die Fassung ohne 3D (zum Prüfen). */
  async initGraphics() {
    const canvas = document.getElementById('stage') as HTMLCanvasElement;
    try {
      const params = new URLSearchParams(location.search);
      if (params.get('gl') === 'off') throw new Error('3D-Grafik abgeschaltet');
      // Hat dieses Gerät die 3D-Szene in dieser Sitzung schon einmal dauerhaft überfordert, bleibt es bei der leichten Fassung.
      if (this.handheld && !params.has('q') && MobileGovernor.gaveUp()) { this.gaveUp = true; throw new Error('3D-Szene wegen anhaltender Überlastung pausiert'); }
      // Vorab prüfen, ob der Browser überhaupt 3D-Grafik anbietet – so entsteht kein Fehlereintrag in der Konsole.
      const probe = document.createElement('canvas');
      const ctx = probe.getContext('webgl2') ?? probe.getContext('webgl');
      if (!ctx) throw new Error('WebGL nicht verfügbar');
      ctx.getExtension('WEBGL_lose_context')?.loseContext();
      const { Stage } = await import('../gfx/stage');
      this.stage = new Stage(canvas, this.veil);
      // Geht der Grafikkontext verloren (z. B. Hintergrund-Tab auf dem Handy), bleibt die Seite ohne 3D nutzbar
      // und baut die Szene neu auf, sobald der Browser den Kontext zurückgibt.
      this.stage.onContextLost = () => {
        this.failGraphics();
        if (this.gaveUp) return;
        canvas.addEventListener('webglcontextrestored', () => { this.glFailed = false; document.body.classList.remove('no-gl'); void this.initGraphics(); }, { once: true });
      };
      this.glReady = true; this.glFailed = false;
      document.body.classList.add('gl-ready');
      document.documentElement.dataset.quality = this.stage.quality.mobile ? this.stage.quality.profile : this.stage.quality.tier;
      this.wake(1500);
    } catch (err) {
      console.info('Die Seite wird ohne 3D-Szene dargestellt:', (err as Error).message);
      this.failGraphics();
    }
    this.current.resize();
  }

  private gaveUp = false;
  /** Die nächsten Millisekunden mit voller Bildrate zeichnen (Eingabe, Übergang, Größenänderung). */
  private wake(ms: number) { this.activeUntil = Math.max(this.activeUntil, performance.now() + ms); }

  private failGraphics() {
    this.stage?.dispose(); this.stage = null;
    this.glReady = false; this.glFailed = true;
    document.body.classList.remove('gl-ready'); document.body.classList.add('no-gl');
    this.current.resize();
  }

  private show(name: ViewName, via: Via, hash: string) {
    for (const v of Object.values(this.views)) v.el.hidden = v.name !== name;
    document.body.dataset.view = name;
    document.title = TITLES[name];
    this.current = this.views[name];
    this.current.enter(via, hash);
    this.stage?.settle(); this.wake(1500);
    if (name !== 'gateway') store.set('last', name);
    document.querySelectorAll<HTMLElement>('.tabs a').forEach((a) => {
      if (a.dataset.go === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.getElementById('nav')!.classList.remove('is-hidden');
    document.getElementById('menu')!.classList.remove('is-open');
    if (via !== 'load') {
      const h = this.current.el.querySelector<HTMLElement>('h1');
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    }
  }

  cut() { this.curtain = 1; this.rig.snap(); this.wake(800); }
  currentScreen() { return this.qwasar.currentScreen(); }

  /** Ankunft aus dem Dimensionsriss: der Flug geht nahtlos in die gewählte Welt über. */
  arrive(view: 'story' | 'qwasar') {
    history.pushState(null, '', PATHS[view]);
    this.current.leave();
    if (this.glReady && !this.reduced) this.blendFrom = { s: structuredClone(this.lastState), k: 0, dur: 1.2 }; else this.cut();
    this.show(view, 'rift', '');
  }

  go(target: ViewName, o: { via: Via; hash?: string; push?: boolean }) {
    const hash = o.hash ?? '';
    if (target === this.current.name && !this.flight) {
      if (o.push !== false && hash !== location.hash) history.pushState(null, '', PATHS[target] + hash);
      if (hash) this.current.goHash(hash); else if (target !== 'gateway') this.current.goHash(target === 'story' ? '#prolog' : '#ueberblick');
      return;
    }
    if (o.push !== false) history.pushState(null, '', PATHS[target] + (target === 'gateway' ? '#riss' : hash));
    // Ein laufender Übergang wird sauber beendet, bevor ein neuer beginnt.
    this.flight = null; this.blendFrom = null;
    const filmic = o.via === 'portal' && this.glReady && !this.reduced && this.current.name !== 'gateway' && target !== 'gateway';
    if (filmic) {
      this.flight = { to: target as 'story' | 'qwasar', hash, t: 0, switched: false, from: structuredClone(this.lastState) };
      document.body.classList.add('in-flight');
    } else {
      this.fade = { k: 0, then: () => { this.current.leave(); this.show(target, o.via, hash); this.rig.snap(); } };
    }
  }

  /** Portalflug zwischen den Dimensionen: Der Drache öffnet ein Portal und fliegt hindurch, die Kamera folgt. */
  private flightFrame(dt: number, vp: Viewport): SceneState {
    const f = this.flight!;
    f.t += dt;
    const toQ = f.to === 'qwasar';
    const tint: Vec3 = toQ ? [0.03, 0.34, 0.24] : [0.13, 0.1, 0.36];
    if (f.t < FLIGHT_OUT) {
      const k = f.t / FLIGHT_OUT;
      const s = structuredClone(f.from);
      const d0 = f.from.dragon.pos;
      const P: Vec3 = [d0[0] * 0.35, d0[1] * 0.35 + 0.4, d0[2] - 10];
      const fly = easeIn(clamp((k - 0.22) / 0.78));
      // Steht in der Szene bereits ein Portal (Finale der Geschichte, Ursprung in Qwasar), fliegt der Drache durch genau dieses.
      const has = f.from.portal.open > 0.5;
      if (has) { P[0] = f.from.portal.pos[0]; P[1] = f.from.portal.pos[1]; P[2] = f.from.portal.pos[2]; }
      else s.portal = { open: easeOut(clamp(k / 0.45)), pos: P, scale: vp.portrait ? 0.7 : 0.95, yaw: 0, tone: toQ ? 1 : 0 };
      s.dragon.pos = [lerp(d0[0], P[0], fly), lerp(d0[1], P[1], fly), lerp(d0[2], P[2] - 2, fly)];
      s.dragon.yaw = lerp(f.from.dragon.yaw, 1.5708, smooth(clamp(k / 0.5)));
      s.dragon.roll = lerp(f.from.dragon.roll, 0, smooth(k)); s.dragon.pitch = 0.1 * (1 - k);
      s.dragon.scale = f.from.dragon.scale * (1 - 0.75 * fly);
      s.dragon.hold = f.from.dragon.hold * (1 - smooth(clamp(k / 0.3))); s.dragon.flapRate = 1.25; s.dragon.flapAmp = 0.9; s.dragon.headYaw = 0; s.dragon.headPitch = 0;
      const c = smooth(k) * easeIn(k);
      s.cam.pos = [lerp(f.from.cam.pos[0], P[0], c), lerp(f.from.cam.pos[1], P[1], c), lerp(f.from.cam.pos[2], P[2] + 5, c)];
      s.cam.look = [lerp(f.from.cam.look[0], P[0], smooth(k)), lerp(f.from.cam.look[1], P[1], smooth(k)), lerp(f.from.cam.look[2], P[2], smooth(k))];
      s.env.warp = k * 0.9; s.aura.gather = (1 - k) * 0.8;
      s.env.veil = smooth(clamp((k - 0.62) / 0.38)); s.env.veilCol = tint;
      return s;
    }
    if (!f.switched) {
      f.switched = true;
      this.current.leave();
      this.show(f.to, 'portal', f.hash);
    }
    const k = clamp((f.t - FLIGHT_OUT) / FLIGHT_IN);
    const s = this.current.frame(dt, vp);
    const arrive = 1 - easeOut(k);
    if (!toQ) { s.dragon.pos = [s.dragon.pos[0] - 9 * arrive, s.dragon.pos[1] + 3 * arrive, s.dragon.pos[2] - 5 * arrive]; s.dragon.flapRate = lerp(s.dragon.flapRate, 1.1, arrive); }
    s.env.warp = Math.max(s.env.warp, (1 - k) * 0.8);
    s.env.veil = Math.max(s.env.veil, 1 - smooth(clamp(k / 0.7))); s.env.veilCol = tint;
    if (k >= 1) { this.flight = null; document.body.classList.remove('in-flight'); }
    return s;
  }

  private loop = (now: number) => {
    requestAnimationFrame(this.loop);
    if (document.hidden) { this.last = 0; return; }
    // Echter Abstand zum vorherigen Bild. Die Leistungssteuerung misst ihn unverfälscht.
    const raw = this.last ? now - this.last : 16.7;
    this.last = now;
    if (this.stage && !this.reduced && this.stage.tick(raw) === 'off') {
      // Auch die leichteste Stufe überfordert das Gerät: weiter mit der Fassung ohne 3D, Scrollposition und Dimension bleiben.
      console.info('Die Seite wechselt zur Fassung ohne 3D-Szene (anhaltend niedrige Bildrate).');
      this.gaveUp = true; this.failGraphics();
    }
    if (this.perf) this.perfFrame(raw, now);

    // Aktiv (Scrollen, Eingabe, Übergänge): jedes Bild. Ruhe auf dem Smartphone: etwa 30 Bilder je Sekunde.
    // Reduzierte Bewegung: die Szene steht, gezeichnet wird nur bei Änderungen.
    const y = window.scrollY;
    if (y !== this.seenY) { this.seenY = y; this.wake(450); }
    const active = now < this.activeUntil || !!this.flight || !!this.fade || !!this.blendFrom || this.curtain > 0 || !!this.current.busy;
    this.pending += Math.min(250, raw);
    if (!active && this.pending < (this.reduced ? 500 : this.handheld ? 30 : 0)) return;
    // Zeitgesteuerte Abläufe laufen mit der wirklich vergangenen Zeit – auch bei niedriger Bildrate erreichen sie ihre Dauer.
    const dt = Math.min(0.25, this.pending / 1000);
    this.pending = 0;
    this.time += dt;
    const vp: Viewport = this.stage?.viewport(this.reduced) ?? {
      aspect: innerWidth / innerHeight, portrait: innerWidth / innerHeight < 0.85, mobile: Math.min(innerWidth, innerHeight) < 600, reduced: this.reduced,
    };
    let s = this.flight ? this.flightFrame(dt, vp) : this.current.frame(dt, vp);
    if (this.blendFrom) {
      const b = this.blendFrom;
      b.k += dt / b.dur;
      if (b.k >= 1) this.blendFrom = null;
      else {
        // Einmalige Ereignisse (Druckwelle, Partikel) werden nicht überblendet.
        const { shock, shock2, burstA, burstB } = s;
        s = blend(b.s, s, smooth(b.k));
        s.shock = shock; s.shock2 = shock2; s.burstA = burstA; s.burstB = burstB;
      }
    }
    if (this.fade) {
      this.fade.k += dt / 0.24;
      this.curtain = Math.min(1, this.fade.k);
      if (this.fade.k >= 1) { const then = this.fade.then; this.fade = null; then(); }
    } else if (this.curtain > 0) this.curtain = Math.max(0, this.curtain - dt / 0.6);
    if (this.curtain > s.env.veil) { s.env.veil = this.curtain; s.env.veilCol = [0.016, 0.02, 0.047]; }
    this.lastState = s;
    if (this.stage) {
      if (!this.reduced) {
        // Kamera mit Trägheit; im Flug und im Intro folgt sie straffer, damit Endpositionen präzise bleiben.
        const cine = this.flight || this.current.name === 'gateway';
        const c = s.cam, pos = c.pos, look = c.look, fov = c.fov;
        this.rig.apply(s, dt, { follow: cine ? 0.07 : 0.2, parallax: this.flight ? 0 : vp.mobile ? 0.5 : 1 });
        // Körperbewegung des Drachen: begrenzter Zeitschritt, damit sie auch nach einem Ruckler ruhig bleibt.
        this.stage.render(s, Math.min(0.1, dt), this.time);
        c.pos = pos; c.look = look; c.fov = fov;
      } else this.stage.render(s, 0, 40);
    } else {
      const o = this.curtain.toFixed(3);
      if (this.veil.style.opacity !== o) this.veil.style.opacity = o;
      // Ohne 3D: die Scrollposition treibt die Parallaxe der Hintergrundebenen.
      const ry = Math.round(y);
      // Die Variable sitzt am Hintergrund selbst, damit nicht die Stile der ganzen Seite neu berechnet werden.
      if (ry !== this.bdY) { this.bdY = ry; this.backdrop?.style.setProperty('--sy', String(ry)); }
    }
    const scene = this.flight ? 'flight' : this.current.name;
    if (scene !== this.scene) { this.scene = scene; document.documentElement.dataset.scene = scene; }
  };

  /** Leistungsanzeige (`?perf=1`): Bildabstände der letzten zwei Sekunden, Profil, Zeichenaufrufe, laufende Animationen. */
  private perfFrame(raw: number, now: number) {
    const p = this.perf!;
    p.ms.push(raw);
    if (now - p.at < 1000) return;
    p.at = now;
    const d = p.ms.splice(0).sort((a, b) => a - b), n = d.length || 1;
    const q = (k: number) => d[Math.min(n - 1, Math.floor(n * k))] ?? 0;
    const an = document.getAnimations().filter((a) => a.playState === 'running').length;
    const i = this.stage?.info;
    const stats = { fps: +(1000 * n / d.reduce((a, b) => a + b, 0)).toFixed(1), med: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), p99: +q(0.99).toFixed(1), over50: d.filter((x) => x > 50).length, anim: an, profile: i?.profile ?? 'ohne 3D', scale: i?.scale ?? 0, calls: i?.calls ?? 0 };
    (window as unknown as { __qperf: unknown }).__qperf = stats;
    p.el.textContent = `${stats.fps} B/s  med ${stats.med} ms  p95 ${stats.p95}  p99 ${stats.p99}\n>50 ms: ${stats.over50}  Animationen: ${an}\n${stats.profile}${i ? `  ×${i.scale.toFixed(2)}  ${i.calls} Aufrufe  ${i.points} Punkte` : ''}`;
  }
}
