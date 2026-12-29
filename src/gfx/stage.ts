import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { SceneState, Viewport } from '../core/state';
import { detectQuality, ResolutionGovernor, MobileGovernor, type Level, type Quality } from '../core/quality';
import { noise1, effFov } from '../core/math';
import { Sky } from './sky';
import { Galaxy } from './galaxy';
import { Props } from './props';
import { Dragon } from './dragon';

/** Die Bühne: stellt genau einen `SceneState` dar und besitzt alle Grafikressourcen. */
export class Stage {
  readonly quality: Quality;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private sky: Sky; private galaxy: Galaxy; private props: Props; private dragon: Dragon; private ghost: Dragon;
  private governor = new ResolutionGovernor();
  /** Smartphones: Leiter aus Profil, Auflösung und Partikelanteil, gesteuert von der gemessenen Bildzeit. */
  private mobileGov: MobileGovernor | null = null;
  private level: Level;
  private w = 0; private h = 0; private dpr = 0;
  private look = new THREE.Vector3();
  onContextLost: (() => void) | null = null;

  constructor(private canvas: HTMLCanvasElement, private veil: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    const detected = detectQuality(this.renderer.getContext());
    if (detected.mobile && !detected.forced) this.mobileGov = new MobileGovernor(detected);
    this.level = this.mobileGov ? this.mobileGov.level : { q: detected, scale: 1, frac: 1 };
    this.quality = this.level.q;
    this.renderer.setClearColor(0x03040a, 1);
    // Alle Shader liefern bereits darstellungsfertige Farben; keine zusätzliche Umrechnung.
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.sky = new Sky(this.scene, this.quality);
    this.galaxy = new Galaxy(this.scene, this.quality);
    this.props = new Props(this.scene, this.quality);
    this.dragon = new Dragon(this.scene, false, this.quality.mobile ? 0.5 : 1);
    this.ghost = new Dragon(this.scene, true, 0.5);
    if (this.quality.bloom) {
      // Kantenglättung trotz Nachbearbeitung: mehrfach abgetastetes Zwischenbild.
      const target = new THREE.WebGLRenderTarget(256, 256, { samples: this.quality.tier === 'high' ? 4 : 2, type: THREE.HalfFloatType });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.38, 0.6, 0.72);
      this.composer.addPass(this.bloom);
    }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.onContextLost?.(); });
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.level.q.maxDpr) * (this.mobileGov ? this.level.scale : this.governor.scale);
    // Unveränderte Größe: nichts neu anlegen (jede Größenänderung baut die Zeichenfläche neu auf).
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(dpr);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
  }

  viewport(reduced: boolean): Viewport {
    const aspect = this.w / this.h;
    return { aspect, portrait: aspect < 0.85, mobile: Math.min(this.w, this.h) < 600, reduced };
  }

  /** Aktuelles Profil und Renderauflösung (für die Leistungsanzeige `?perf=1`). */
  get info() { return { profile: this.level.q.profile, scale: this.mobileGov ? this.level.scale : this.governor.scale, calls: this.renderer.info.render.calls, points: this.renderer.info.render.points, triangles: this.renderer.info.render.triangles }; }

  /** Messung kurz aussetzen (Ansichtswechsel, Größenänderung, Rückkehr in den Tab). */
  settle() { this.mobileGov?.pause(); }

  /**
   * Leistungssteuerung für Smartphones, je Bild mit dem echten Bildabstand aufgerufen.
   * @returns 'off', wenn selbst die leichteste Stufe das Gerät dauerhaft überfordert.
   */
  tick(frameMs: number): 'off' | null {
    if (!this.mobileGov) return null;
    const r = this.mobileGov.sample(frameMs);
    if (r === 'level') {
      this.level = this.mobileGov.level;
      const { q, frac } = this.level;
      this.sky.setDetail(q.stars * frac, q.oct);
      this.galaxy.setDetail(q.galaxy * frac);
      this.resize();
      document.documentElement.dataset.quality = q.profile;
    }
    return r === 'off' ? 'off' : null;
  }

  render(s: SceneState, dt: number, time: number) {
    if (!this.quality.mobile && this.governor.sample(Math.min(0.05, dt))) this.resize();
    const cam = this.camera, c = s.cam;
    // Schmale Bildschirme: horizontalen Bildwinkel halten, damit die Komposition im Bild bleibt.
    const fov = effFov(c.fov, cam.aspect);
    cam.fov = fov;
    const sh = c.shake;
    cam.position.set(c.pos[0] + noise1(time * 21) * sh * 0.35, c.pos[1] + noise1(time * 19 + 40) * sh * 0.35, c.pos[2]);
    cam.up.set(Math.sin(c.roll + noise1(time * 17 + 80) * sh * 0.03), Math.cos(c.roll), 0);
    cam.lookAt(this.look.fromArray(c.look));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    const dpr = this.renderer.getPixelRatio();
    const portrait = cam.aspect < 0.85;
    this.galaxy.update(s, time, cam, this.h * dpr);
    this.sky.update(s, time, cam, this.w * dpr, this.h * dpr, portrait, this.galaxy.lens);
    this.props.update(s, time, cam, this.h * dpr, portrait);
    this.dragon.update(s.dragon, dt, time, s.env, cam, this.h * dpr);
    this.ghost.update(s.ghost, dt, time, s.env, cam, this.h * dpr);
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, cam);

    const v = s.env.veil;
    this.veil.style.opacity = v < 0.004 ? '0' : v.toFixed(3);
    if (v >= 0.004) this.veil.style.backgroundColor = `rgb(${s.env.veilCol.map((x) => Math.round(Math.min(1, x) * 255)).join(',')})`;
  }

  dispose() {
    this.sky.dispose(); this.galaxy.dispose(); this.props.dispose(); this.dragon.dispose(); this.ghost.dispose();
    this.bloom?.dispose(); this.composer?.dispose(); this.renderer.dispose();
  }
}
