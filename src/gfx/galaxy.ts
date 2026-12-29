import * as THREE from 'three';
import { NOISE } from './glsl';
import type { SceneState } from '../core/state';
import { MOBILE, type Quality } from '../core/quality';

const G_VERT = /* glsl */ `
attribute float aR, aTh, aH, aBirth, aSeed; attribute vec3 aScatter;
uniform float uTime, uForm, uGrowth, uPx, uVis;
varying float vA; varying float vR; varying float vSeed;
void main(){
  float R = (0.14 + aR * mix(0.5, 1.0, uGrowth)) * 14.0;
  float th = aTh + uTime * 0.045 / (0.22 + aR);
  vec3 g = vec3(cos(th)*R, aH * (1.0 - aR*0.65) * 1.3, sin(th)*R);
  float f = smoothstep(aSeed*0.5, aSeed*0.5 + 0.5, uForm);
  vec3 p = mix(aScatter, g, f);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float born = smoothstep(aBirth - 0.05, aBirth + 0.05, uGrowth + 0.06);
  gl_PointSize = clamp((0.10 + aSeed*0.22 + (1.0-aR)*0.1) * uPx / max(-mv.z, 0.1), 1.0, 28.0);
  vA = born * uVis * (0.35 + 0.65*f) * smoothstep(1.0, 6.0, -mv.z);
  vR = aR; vSeed = aSeed;
}`;
const G_FRAG = /* glsl */ `
precision mediump float;
uniform float uWarm;
varying float vA; varying float vR; varying float vSeed;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = pow(smoothstep(0.5, 0.0, d), 2.0);
  vec3 core = vec3(1.0, 0.8, 0.42), arm = mix(vec3(0.07, 0.85, 0.42), vec3(1.0, 0.55, 0.14), uWarm), dust = mix(vec3(0.5, 0.3, 0.85), vec3(0.8, 0.2, 0.1), uWarm);
  vec3 c = mix(core, arm, smoothstep(0.0, 0.42, vR));
  c = mix(c, dust, step(0.86, vSeed) * 0.8);
  c = mix(c, vec3(1.0, 0.78, 0.36), step(vSeed, 0.09));
  gl_FragColor = vec4(c * a * vA * mix(0.22, 0.5, smoothstep(0.05, 0.3, vR)), 1.0);
}`;

const DISK_FRAG = /* glsl */ `
precision highp float;
uniform float uTime, uVis; varying vec2 vP;
${NOISE}
void main(){
  float r = length(vP); float ang = atan(vP.y, vP.x);
  float t = (r - 1.5) / 3.1;
  float sw = ang + uTime * 1.6 / (r*r*0.5 + 0.5);
  float n = fbm(vec2(sw*2.2, r*3.4)) * 0.6 + fbm(vec2(sw*7.0 + 3.0, r*9.0)) * 0.4;
  float band = smoothstep(0.0, 0.06, t) * pow(1.0 - clamp(t, 0.0, 1.0), 1.7);
  float doppler = 1.0 + 0.55 * cos(ang - 0.6);
  vec3 c = mix(vec3(1.0, 0.82, 0.5), vec3(0.08, 0.92, 0.5), smoothstep(0.05, 0.6, t));
  c = mix(c, vec3(0.95, 0.72, 0.3), smoothstep(0.55, 1.0, n) * 0.6);
  gl_FragColor = vec4(c * band * (0.16 + 0.95*n*n) * doppler * uVis, 1.0);
}`;
const HALO_FRAG = /* glsl */ `
precision highp float;
uniform float uVis; varying vec2 vUv;
void main(){
  vec2 c = (vUv - 0.5) * 5.0; float r = length(c); float ang = atan(c.y, c.x);
  float ring = exp(-pow((r - 1.045) / 0.03, 2.0));
  float lens = step(1.0, r) * exp(-(r - 1.0) * 4.2) * (0.25 + 0.75 * pow(abs(sin(ang)), 1.5));
  float glow = exp(-r * 1.5) * 0.25;
  vec3 col = vec3(1.0, 0.95, 0.8) * ring * 1.4 + vec3(0.3, 1.0, 0.68) * lens * 0.9 + vec3(0.1, 0.6, 0.4) * glow;
  gl_FragColor = vec4(col * uVis, 1.0);
}`;
const LINE_VERT = /* glsl */ `
attribute float aBirth; uniform float uGrowth, uVis; varying float vA;
void main(){ vA = smoothstep(aBirth, aBirth + 0.07, uGrowth) * uVis; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = 5.0; }`;

/** Die Qwasar-Galaxie mit dem schwarzen Loch im Zentrum. Wächst mit `growth`. */
export class Galaxy {
  readonly group = new THREE.Group();
  private gU: Record<string, THREE.IUniform>;
  private dU = { uTime: { value: 0 }, uVis: { value: 0 } };
  private hU = { uVis: { value: 0 } };
  private lU = { uGrowth: { value: 0 }, uVis: { value: 0 } };
  private hole = new THREE.Group();
  private halo: THREE.Mesh;
  private horizon: THREE.Mesh;
  private disposables: { dispose(): void }[] = [];

  constructor(scene: THREE.Scene, q: Quality) {
    const n = q.mobile ? Math.max(q.galaxy, MOBILE.high.galaxy) : q.galaxy;
    this.count = n;
    const aR = new Float32Array(n), aTh = new Float32Array(n), aH = new Float32Array(n);
    const aBirth = new Float32Array(n), aSeed = new Float32Array(n), aScatter = new Float32Array(n * 3);
    let s = 4242;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    for (let i = 0; i < n; i++) {
      const kind = rnd();
      let r: number, th: number, birth: number;
      if (kind < 0.16) { r = Math.pow(rnd(), 2) * 0.16; th = rnd() * 6.283; birth = 0; }
      else if (kind < 0.56) { const arm = i % 2; r = Math.pow(rnd(), 0.65); th = arm * Math.PI + r * 4.4 + gauss() * 0.38 * (1 - r * 0.5); birth = r * 0.28; }
      else if (kind < 0.84) { const arm = i % 2; r = 0.12 + Math.pow(rnd(), 0.7) * 0.88; th = arm * Math.PI + Math.PI / 2 + r * 4.4 + gauss() * 0.34; birth = 0.3 + r * 0.36; }
      else { r = 0.2 + rnd() * 0.8; th = rnd() * 6.283; birth = 0.55 + rnd() * 0.45; }
      aR[i] = r; aTh[i] = th; aH[i] = gauss() * 0.9; aBirth[i] = birth; aSeed[i] = rnd();
      const u = rnd() * 2 - 1, ph = rnd() * 6.283, rad = 18 + rnd() * 34, sq = Math.sqrt(1 - u * u);
      aScatter[i * 3] = sq * Math.cos(ph) * rad; aScatter[i * 3 + 1] = u * rad; aScatter[i * 3 + 2] = sq * Math.sin(ph) * rad;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    for (const [name, arr, sz] of [['aR', aR, 1], ['aTh', aTh, 1], ['aH', aH, 1], ['aBirth', aBirth, 1], ['aSeed', aSeed, 1], ['aScatter', aScatter, 3]] as const)
      g.setAttribute(name, new THREE.BufferAttribute(arr, sz));
    this.gU = { uTime: { value: 0 }, uForm: { value: 1 }, uGrowth: { value: 0 }, uPx: { value: 1000 }, uVis: { value: 0 }, uWarm: { value: 0 } };
    const gm = new THREE.ShaderMaterial({ uniforms: this.gU, vertexShader: G_VERT, fragmentShader: G_FRAG, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const pts = new THREE.Points(g, gm);
    this.pts = pts; this.setDetail(q.galaxy);
    pts.frustumCulled = false;
    this.group.add(pts);
    this.disposables.push(g, gm);

    // Sternbilder, die mit dem Universum des Nutzers entstehen.
    const lp: number[] = [], lb: number[] = [], np: number[] = [], nb: number[] = [];
    for (let k = 0; k < 8; k++) {
      const birth = 0.24 + k * 0.09;
      const a0 = k * 2.4 + 0.7, r0 = 9 + (k % 3) * 3.2;
      const c = new THREE.Vector3(Math.cos(a0) * r0, 2.2 + (k % 4) * 1.3, Math.sin(a0) * r0);
      const count = 4 + (k % 3);
      let prev: THREE.Vector3 | null = null;
      for (let j = 0; j < count; j++) {
        const p = c.clone().add(new THREE.Vector3((rnd() - 0.5) * 4.5, (rnd() - 0.5) * 2.6, (rnd() - 0.5) * 4.5));
        np.push(p.x, p.y, p.z); nb.push(birth + j * 0.012);
        if (prev) { lp.push(prev.x, prev.y, prev.z, p.x, p.y, p.z); lb.push(birth + j * 0.012, birth + j * 0.012); }
        prev = p;
      }
    }
    const mk = (pos: number[], birth: number[]) => {
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      bg.setAttribute('aBirth', new THREE.Float32BufferAttribute(birth, 1));
      this.disposables.push(bg);
      return bg;
    };
    const lm = new THREE.ShaderMaterial({ uniforms: this.lU, vertexShader: LINE_VERT, fragmentShader: 'precision mediump float; varying float vA; void main(){ gl_FragColor = vec4(vec3(0.45,1.0,0.78)*vA*0.14, 1.0); }', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const nm = new THREE.ShaderMaterial({ uniforms: this.lU, vertexShader: LINE_VERT, fragmentShader: 'precision mediump float; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(vec3(1.0,0.92,0.7)*vA*pow(smoothstep(0.5,0.0,d),2.0), 1.0); }', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const lines = new THREE.LineSegments(mk(lp, lb), lm); lines.frustumCulled = false;
    const nodes = new THREE.Points(mk(np, nb), nm); nodes.frustumCulled = false;
    this.group.add(lines, nodes);
    this.disposables.push(lm, nm);

    // Schwarzes Loch: Ereignishorizont, Akkretionsscheibe, gebeugter Lichtring.
    const sg = new THREE.SphereGeometry(1, 40, 28);
    const sm = new THREE.MeshBasicMaterial({ color: 0x000000 });
    this.horizon = new THREE.Mesh(sg, sm);
    const rg = new THREE.RingGeometry(1.5, 4.6, 128, 1);
    rg.rotateX(-Math.PI / 2);
    const dm = new THREE.ShaderMaterial({
      uniforms: this.dU, fragmentShader: DISK_FRAG, defines: { OCT: 4 },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    });
    const disk = new THREE.Mesh(rg, dm);
    const hg = new THREE.PlaneGeometry(5, 5);
    const hm = new THREE.ShaderMaterial({
      uniforms: this.hU, fragmentShader: HALO_FRAG,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.halo = new THREE.Mesh(hg, hm);
    this.hole.add(this.horizon, disk);
    this.group.add(this.hole);
    scene.add(this.group, this.halo);
    this.disposables.push(sg, sm, rg, dm, hg, hm);
  }

  private count = 0; private pts!: THREE.Points;
  /** Anzahl gezeichneter Galaxiepartikel ohne Neuaufbau ändern. */
  setDetail(n: number) { this.pts.geometry.setDrawRange(0, Math.min(this.count, Math.round(n))); }

  /** Bildschirmposition und scheinbare Größe des Lochs (für die Lichtbeugung im Hintergrund). */
  readonly lens = new THREE.Vector3();
  private tmp = new THREE.Vector3();

  update(s: SceneState, time: number, cam: THREE.PerspectiveCamera, h: number) {
    const gx = s.galaxy;
    this.group.visible = gx.vis > 0.002 || s.hole.vis > 0.002;
    this.halo.visible = s.hole.vis > 0.002;
    if (!this.group.visible) { this.lens.set(0, 0, 0); return; }
    this.group.position.fromArray(gx.pos);
    this.group.rotation.set(gx.tilt, 0, 0.32);
    this.group.scale.setScalar(gx.scale);
    this.gU.uTime.value = time; this.gU.uForm.value = gx.form; this.gU.uGrowth.value = gx.growth; this.gU.uVis.value = gx.vis; this.gU.uWarm.value = gx.warm;
    this.gU.uPx.value = (h / (2 * Math.tan((cam.fov * Math.PI) / 360))) * gx.scale;
    this.lU.uGrowth.value = gx.growth; this.lU.uVis.value = gx.vis;
    const hv = s.hole.vis, hs = Math.max(0.0001, s.hole.scale * hv);
    this.hole.visible = hv > 0.002;
    this.hole.scale.setScalar(hs);
    this.dU.uTime.value = time; this.dU.uVis.value = hv; this.hU.uVis.value = hv;
    this.halo.position.fromArray(gx.pos);
    this.halo.quaternion.copy(cam.quaternion);
    this.halo.scale.setScalar(hs * gx.scale);
    // Linse im Bildraum.
    this.tmp.fromArray(gx.pos).project(cam);
    const aspect = cam.aspect;
    const dist = cam.position.distanceTo(this.halo.position);
    const rad = (hs * gx.scale) / (dist * Math.tan((cam.fov * Math.PI) / 360) * 2);
    this.lens.set(this.tmp.x * 0.5 * aspect, this.tmp.y * 0.5, this.tmp.z < 1 ? rad * hv : 0);
  }

  dispose() { this.disposables.forEach((d) => d.dispose()); }
}
