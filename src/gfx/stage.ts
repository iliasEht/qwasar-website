import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { SceneState, Viewport } from '../core/state';
import { detectQuality, ResolutionGovernor, type Quality } from '../core/quality';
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
  private w = 1; private h = 1;
  private look = new THREE.Vector3();
  onContextLost: (() => void) | null = null;

  constructor(private canvas: HTMLCanvasElement, private veil: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    this.quality = detectQuality(this.renderer.getContext());
    this.renderer.setClearColor(0x03040a, 1);
    // Alle Shader liefern bereits darstellungsfertige Farben; keine zusätzliche Umrechnung.
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.sky = new Sky(this.scene, this.quality);
    this.galaxy = new Galaxy(this.scene, this.quality);
    this.props = new Props(this.scene, this.quality);
    this.dragon = new Dragon(this.scene);
    this.ghost = new Dragon(this.scene, true);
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
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr) * this.governor.scale;
    this.w = w; this.h = h;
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

  render(s: SceneState, dt: number, time: number) {
    if (this.governor.sample(dt)) this.resize();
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
    this.dragon.update(s.dragon, dt, time, s.env, cam);
    this.ghost.update(s.ghost, dt, time, s.env, cam);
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
