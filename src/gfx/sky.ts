import * as THREE from 'three';
import { NOISE } from './glsl';
import type { SceneState } from '../core/state';
import { PALETTE } from '../core/state';
import { MOBILE, type Quality } from '../core/quality';

/**
 * Hintergrund: gestaffelte Nebel mit Staubbahnen, feine Sterne, Lichtstrahlen, Nebeldecke,
 * Raumverzerrung (schwarzes Loch, Druckwelle) und der Dimensionsriss.
 * Der Riss ist keine Kurve, sondern eine aufgebrochene Öffnung mit zwei unterschiedlich
 * gezackten Kanten, einem hellen Kern, Tiefe im Inneren und abzweigenden Blitzen.
 */
const BG_FRAG = /* glsl */ `
precision highp float;
uniform vec2 uRes; uniform float uTime;
uniform vec3 uColA, uColB, uColC, uA1, uA2, uA3, uB1, uB2, uB3;
uniform float uNebula, uStars, uWarp, uSplit, uSpread, uShift, uRiftGlow, uHoverA, uHoverB, uAxis, uCloud, uLift;
uniform vec2 uPar; uniform vec3 uLens, uRay, uRipple;
${NOISE}
float h11(float x){ return fract(sin(x*127.1)*43758.5453); }
/** Stückweise lineares Rauschen: erzeugt Knicke statt Wellen. */
float jag(float x){ float i = floor(x); return mix(h11(i), h11(i + 1.0), fract(x))*2.0 - 1.0; }
float crack(float a){ return 0.1*jag(a*1.9 + 3.0) + 0.055*jag(a*4.7 + 11.0) + 0.026*jag(a*11.3 + 7.0) + 0.011*jag(a*27.0 + 2.0); }

void main(){
  vec2 p = (gl_FragCoord.xy - 0.5*uRes) / uRes.y;
  float along = mix(p.y, p.x, uAxis);
  float across = mix(p.x, -p.y, uAxis);
  vec2 nrm = mix(vec2(1.0, 0.0), vec2(0.0, -1.0), uAxis);

  // ── Geometrie des Risses ──
  float reach = uSplit*1.7;
  float taper = smoothstep(reach, reach - 0.3, abs(along)) * step(0.001, uSplit);
  float c = crack(along) * (0.35 + 0.65*uSplit);
  float wBase = uSplit * (0.008 + 0.022*exp(-along*along*5.0) + 0.012*(jag(along*6.1 + 40.0) + 1.0)) * taper;
  float eL = c - wBase*(0.6 + 0.5*(jag(along*13.0 + 80.0)*0.5 + 0.5)) + uShift;
  float eR = c + wBase*(0.6 + 0.5*(jag(along*15.0 + 21.0)*0.5 + 0.5)) + uShift;
  float d = across - c - uShift;
  float inside = step(eL, across) * step(across, eR) * taper;
  float dEdge = min(abs(across - eL), abs(across - eR));
  float side = smoothstep(-0.004, 0.004, d);

  float sided = (1.0 - smoothstep(uSpread*2.4 - 0.35, uSpread*2.4, abs(d))) * taper * step(0.001, uSpread);
  vec3 cA = mix(uColA, mix(uA1, uB1, side), sided);
  vec3 cB = mix(uColB, mix(uA2, uB2, side), sided);
  vec3 cC = mix(uColC, mix(uA3, uB3, side), sided);

  // ── Raumverzerrung: Riss, schwarzes Loch, Druckwelle ──
  vec2 q = p + nrm * sign(d) * 0.085 * exp(-dEdge*9.0) * taper * (1.0 - inside);
  vec2 ld = p - uLens.xy; float lr = length(ld);
  q -= ld / (lr + 0.001) * uLens.z * uLens.z / (lr + 0.03) * 0.6;
  if (uRipple.z >= 0.0) {
    vec2 rd = p - uRipple.xy; float rr = length(rd);
    float R = 1.0 - exp(-uRipple.z*1.1);
    q += rd / (rr + 0.001) * exp(-pow((rr - R*1.6)/0.07, 2.0)) * 0.05 * exp(-uRipple.z*0.9);
  }

  // ── Nebel: ferne Wolken, Staubbahnen, nahe Filamente mit stärkerer Parallaxe ──
  vec2 q1 = q*1.25 + uPar*0.55;
  float n1 = fbm(q1 + vec2(0.0, uTime*0.004));
  float n2 = fbm(q1*1.9 + n1*1.7 + 7.3 + uPar*0.35);
  float n3 = fbm(q*3.3 + uPar*1.7 + vec2(n2*1.3, 4.0));
  float dust = smoothstep(0.42, 0.72, fbm(q*1.6 + 21.0 + uPar*1.15));
  float boost = 1.0 + sided*(0.75*uHoverA*(1.0 - side) + 0.75*uHoverB*side);
  vec3 col = vec3(0.008, 0.011, 0.022);
  col += (cA*pow(n1, 2.2)*1.6 + cB*pow(n2, 2.0)*1.3 + cC*pow(n1*n3, 2.4)*2.1) * uNebula * boost * (1.0 - 0.62*dust);
  col += mix(cA, cB, 0.5 + 0.5*p.y) * uLift * (0.3 + 0.28*n1 - 0.25*dot(p, p));
  #if OCT >= 4
  // Lichtschleier: feine, geschwungene Fäden im Nebel und einzelne weiche Lichtinseln (nur auf stärkeren Geräten).
  float f1 = fbm(q*1.7 + vec2(n1*2.2, -n2*1.6) + uPar*0.9 + 13.0);
  float f2 = fbm(q*2.9 + vec2(-n2*1.8, n1*2.4) + uPar*1.3 + 31.0);
  float veil = pow(clamp(1.0 - abs(f1*2.0 - 1.0)*1.6, 0.0, 1.0), 9.0) + 0.6*pow(clamp(1.0 - abs(f2*2.0 - 1.0)*1.9, 0.0, 1.0), 12.0);
  col += mix(cB, cC, 0.55) * veil * 0.42 * uNebula * (0.35 + 0.65*n1) * (1.0 - 0.7*dust);
  col += cC * pow(n2*n3, 3.0) * 0.9 * uNebula * (1.0 - dust);
  #endif

  // Ferne, sehr feine Sterne in zwei Größenordnungen.
  for (int k = 0; k < 2; k++) {
    float sc = k == 0 ? 78.0 : 34.0;
    vec2 sg = (q + uPar*(k == 0 ? 0.3 : 0.5)) * sc; vec2 si = floor(sg); vec2 sf = fract(sg) - 0.5;
    float sh = hash21(si + float(k)*17.0);
    vec2 so = (vec2(hash21(si + 1.7), hash21(si + 5.3)) - 0.5)*0.7;
    float tw = 0.72 + 0.28*sin(uTime*(0.6 + sh*1.5) + sh*40.0);
    float star = smoothstep(k == 0 ? 0.982 : 0.992, 1.0, sh) * smoothstep(0.2, 0.0, length(sf - so));
    col += mix(vec3(0.8, 0.88, 1.0), cC, 0.25) * star * tw * uStars * (k == 0 ? 0.85 : 1.5) * (1.0 - 0.5*dust);
  }

  // Lichtstrahlen einer Lichtquelle.
  if (uRay.z > 0.002) {
    vec2 rv = p - uRay.xy; float rl = length(rv); float ra = atan(rv.y, rv.x);
    float shafts = pow(vnoise(vec2(ra*9.0, 1.3)) * vnoise(vec2(ra*23.0 + 4.0, uTime*0.05)), 1.5);
    col += cC * (shafts*2.2*exp(-rl*2.4) + 0.2*exp(-rl*5.0)) * uRay.z;
  }

  // Nebeldecke, durch die die Kamera steigt.
  if (uCloud > 0.002) {
    float cl = fbm(vec2(q.x*1.5 + 3.0, q.y*1.1 + uPar.y*6.0)) * 0.65 + fbm(vec2(q.x*4.0, q.y*3.0 + uPar.y*11.0) + 9.0) * 0.35;
    vec3 cc = mix(cA, cC, cl) * (0.35 + 1.1*cl);
    col = mix(col, cc, uCloud * smoothstep(0.2, 0.75, cl + uCloud*0.45));
  }

  // Geschwindigkeitslinien (Portalflug, Rückblende).
  float ang = atan(p.y, p.x), rr0 = length(p);
  float streak = pow(vnoise(vec2(ang*46.0, rr0*1.5 - uTime*5.0)), 7.0) * smoothstep(0.08, 0.55, rr0);
  col += cC * streak * uWarp * 1.6;

  // ── Energie des Risses ──
  if (uSplit > 0.001) {
    float g = taper;
    vec3 colS = vec3(0.56, 0.36, 1.0), colQ = vec3(0.12, 1.0, 0.68);
    vec3 riftCol = mix(colS, colQ, side);
    float hov = uHoverA*(1.0 - side) + uHoverB*side;
    // Das Innere: Tiefe statt Fläche – dunkler Raum mit strömendem Plasma und weißglühendem Kern.
    vec2 iq = vec2(along*3.0 - uPar.x*2.0, d*60.0);
    float plasma = fbm(iq + vec2(uTime*0.12, 0.0)) * fbm(iq*2.3 - vec2(uTime*0.2, 3.0));
    float depth = clamp(1.0 - dEdge/max(wBase, 0.0005), 0.0, 1.0);
    vec3 inner = mix(vec3(0.02, 0.01, 0.05), mix(colS, colQ, 0.5 + 0.5*sin(along*7.0 + uTime*0.3))*0.5, plasma*1.6) + vec3(1.0, 0.97, 0.92)*0.0022/(abs(d) + 0.0022)*uSplit;
    col = mix(col, inner, inside*(0.55 + 0.45*depth));
    // Kanten: heller Saum, farbiger Schein je Dimension, feine Fasern.
    float rim = g * 0.0012 / (dEdge + 0.0012) * (1.0 - 0.88*inside);
    float halo = g * exp(-dEdge*13.0) * 0.34 * (1.0 - inside);
    float fil = g * exp(-dEdge*24.0) * pow(fbm(vec2(along*9.0 + side*5.0, uTime*0.25 + dEdge*30.0)), 2.0) * 2.2 * (1.0 - inside);
    // Energieimpulse, die den Riss entlanglaufen.
    float run = fract(uTime*0.11) * 2.6 - 1.3;
    float impulse = exp(-pow((along - run)/0.11, 2.0)) + 0.6*exp(-pow((along + run*0.8 - 0.2)/0.08, 2.0));
    // Abzweigende Blitze: wachsen von der Kante weg und pulsieren langsam (kein Stroboskop).
    float bolts = 0.0;
    for (int k = 0; k < 6; k++) {
      float fk = float(k);
      float a0 = (h11(fk*3.7 + 1.0)*2.0 - 1.0) * min(reach, 0.62);
      float sgn = mod(fk, 2.0) < 0.5 ? -1.0 : 1.0;
      float s = sgn > 0.0 ? across - eR : eL - across;
      float len = 0.1 + 0.16*h11(fk*5.1 + 2.0);
      float life = 0.25 + 0.75*pow(0.5 + 0.5*sin(uTime*(0.45 + 0.2*h11(fk)) + fk*2.3), 2.0);
      float pathA = a0 + s*(h11(fk + 9.0) - 0.5)*1.6 + 0.02*jag(s*46.0 + fk*13.0) + 0.008*jag(s*140.0 + fk);
      float on = step(0.0, s) * smoothstep(len*life, len*life*0.55, s) * sign(sgn*d);
      bolts += max(on, 0.0) * exp(-abs(along - pathA)*150.0) * (0.6 + 1.6*life) * (1.0 + 1.4*hov);
    }
    col += (riftCol*(halo + fil + bolts*1.1) + mix(riftCol, vec3(1.0), 0.75)*min(rim, 1.4)) * (0.55 + uRiftGlow + 0.45*hov + 0.6*impulse*(0.3 + hov));
  }

  col *= 1.0 - 0.34*dot(p, p);
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`;

const STAR_VERT = /* glsl */ `
attribute float aSize; attribute float aSeed;
uniform vec3 uCam, uDrift, uPullPos; uniform float uBox, uPull, uPx, uTime;
varying float vA; varying float vSeed; varying float vBig;
void main(){
  vec3 p = mod(position + uDrift - uCam + uBox*0.5, uBox) - uBox*0.5 + uCam;
  float w = smoothstep(70.0, 8.0, distance(p, uPullPos));
  p = mix(p, uPullPos, uPull * w * aSeed);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float dist = -mv.z;
  gl_Position = projectionMatrix * mv;
  float sz = aSize * uPx / max(dist, 0.1);
  gl_PointSize = clamp(sz, 1.0, 46.0);
  float tw = 0.7 + 0.3*sin(uTime*(0.5 + aSeed*2.0) + aSeed*90.0);
  vA = smoothstep(3.0, 12.0, dist) * smoothstep(uBox*0.5, uBox*0.32, dist) * tw * min(1.0, sz);
  vSeed = aSeed; vBig = smoothstep(7.0, 16.0, sz);
}`;
const STAR_FRAG = /* glsl */ `
precision mediump float;
uniform float uBright; uniform vec3 uWarm;
varying float vA; varying float vSeed; varying float vBig;
void main(){
  vec2 c = gl_PointCoord - 0.5; float d = length(c);
  float a = pow(smoothstep(0.5, 0.0, d), 2.6);
  // Größere Sterne erhalten feine Beugungsstrahlen.
  a += vBig * (exp(-abs(c.x)*46.0)*exp(-abs(c.y)*7.0) + exp(-abs(c.y)*46.0)*exp(-abs(c.x)*7.0)) * 0.5 * smoothstep(0.5, 0.3, d);
  float k = fract(vSeed*7.31);
  vec3 col = k < 0.55 ? vec3(0.74, 0.84, 1.0) : k < 0.8 ? vec3(1.0, 0.96, 0.9) : uWarm;
  col = mix(col, vec3(1.0), 0.3);
  gl_FragColor = vec4(col * a * vA * uBright, 1.0);
}`;

export class Sky {
  readonly bg: THREE.Mesh;
  readonly stars: THREE.Points;
  private bgU: Record<string, THREE.IUniform>;
  private stU: Record<string, THREE.IUniform>;
  private tmp = new THREE.Vector3();
  private count = 0;

  /** Detailstufe ohne Neuaufbau ändern: Anzahl gezeichneter Sterne und Oktaven des Nebels. */
  setDetail(stars: number, oct: number) {
    this.stars.geometry.setDrawRange(0, Math.min(this.count, Math.round(stars)));
    const m = this.bg.material as THREE.ShaderMaterial;
    if (m.defines!.OCT !== oct) { m.defines!.OCT = oct; m.needsUpdate = true; }
  }

  constructor(scene: THREE.Scene, q: Quality) {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const v3 = (c: readonly number[]) => new THREE.Vector3(c[0], c[1], c[2]);
    this.bgU = {
      uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 },
      uColA: { value: new THREE.Vector3() }, uColB: { value: new THREE.Vector3() }, uColC: { value: new THREE.Vector3() },
      uA1: { value: v3(PALETTE.storyA) }, uA2: { value: v3(PALETTE.storyB) }, uA3: { value: v3(PALETTE.storyC) },
      uB1: { value: v3(PALETTE.qwA) }, uB2: { value: v3(PALETTE.qwB) }, uB3: { value: v3(PALETTE.qwC) },
      uNebula: { value: 1 }, uStars: { value: 1 }, uWarp: { value: 0 }, uSplit: { value: 0 }, uSpread: { value: 0 },
      uShift: { value: 0 }, uRiftGlow: { value: 0 }, uHoverA: { value: 0 }, uHoverB: { value: 0 }, uAxis: { value: 0 },
      uCloud: { value: 0 }, uLift: { value: 0 },
      uPar: { value: new THREE.Vector2() }, uLens: { value: new THREE.Vector3(0, 0, 0) },
      uRay: { value: new THREE.Vector3(0, 0, 0) }, uRipple: { value: new THREE.Vector3(0, 0, -1) },
    };
    this.bg = new THREE.Mesh(tri, new THREE.ShaderMaterial({
      uniforms: this.bgU,
      defines: { OCT: q.oct },
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: BG_FRAG, depthTest: false, depthWrite: false,
    }));
    this.bg.frustumCulled = false;
    this.bg.renderOrder = -1000;
    scene.add(this.bg);

    // Smartphones: Platz für das höchste mobile Profil anlegen, gezeichnet wird der Anteil des aktuellen.
    const n = q.mobile ? Math.max(q.stars, MOBILE.high.stars) : q.stars;
    this.count = n;
    const pos = new Float32Array(n * 3), size = new Float32Array(n), seed = new Float32Array(n);
    let s = 1337;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < n; i++) {
      pos[i * 3] = rnd() * 200; pos[i * 3 + 1] = rnd() * 200; pos[i * 3 + 2] = rnd() * 200;
      size[i] = 0.09 + Math.pow(rnd(), 6) * 0.75;
      seed[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.stU = {
      uCam: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3() }, uPullPos: { value: new THREE.Vector3() },
      uBox: { value: 200 }, uPull: { value: 0 }, uPx: { value: 1000 }, uTime: { value: 0 }, uBright: { value: 1 },
      uWarm: { value: new THREE.Vector3(1, 0.85, 0.65) },
    };
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.stU, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    }));
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -900;
    scene.add(this.stars);
    this.setDetail(q.stars, q.oct);
  }

  /** Weltposition → Koordinaten des Hintergrund-Shaders. */
  private toScreen(pos: readonly number[], cam: THREE.PerspectiveCamera, out: THREE.Vector3) {
    this.tmp.set(pos[0], pos[1], pos[2]).project(cam);
    const front = this.tmp.z < 1 ? 1 : 0;
    return out.set(this.tmp.x * 0.5 * cam.aspect, this.tmp.y * 0.5, front);
  }

  update(s: SceneState, time: number, cam: THREE.PerspectiveCamera, w: number, h: number, portrait: boolean, lens: THREE.Vector3) {
    const b = this.bgU, e = s.env;
    b.uRes.value.set(w, h); b.uTime.value = time;
    b.uColA.value.fromArray(e.colA); b.uColB.value.fromArray(e.colB); b.uColC.value.fromArray(e.colC);
    b.uNebula.value = e.nebula; b.uStars.value = e.stars; b.uWarp.value = e.warp;
    b.uSplit.value = e.split; b.uSpread.value = e.spread; b.uShift.value = e.shift; b.uRiftGlow.value = e.riftGlow;
    b.uHoverA.value = e.hoverA; b.uHoverB.value = e.hoverB; b.uAxis.value = portrait ? 1 : 0;
    b.uCloud.value = e.cloud; b.uLift.value = e.lift;
    // Parallaxe des Nebels: Kamerabewegung und Flugstrecke, stark gedämpft (weit entfernt).
    b.uPar.value.set((cam.position.x - e.drift[0]) * 0.012, (cam.position.y - e.drift[1]) * 0.012 + (cam.position.z - e.drift[2]) * 0.004);
    b.uLens.value.copy(lens);
    const ray = b.uRay.value as THREE.Vector3;
    this.toScreen(e.rayPos, cam, ray); ray.z *= e.ray;
    const rip = b.uRipple.value as THREE.Vector3;
    if (e.ripple >= 0 && e.ripple < 6) { this.toScreen(s.shock.pos, cam, rip); rip.z = e.ripple; } else rip.z = -1;
    const u = this.stU;
    u.uCam.value.copy(cam.position); u.uDrift.value.fromArray(e.drift);
    u.uPull.value = e.pull; u.uPullPos.value.fromArray(e.pullPos);
    u.uPx.value = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
    u.uTime.value = time; u.uBright.value = e.stars;
    (u.uWarm.value as THREE.Vector3).set(e.colC[0] * 0.6 + 0.4, e.colC[1] * 0.6 + 0.35, e.colC[2] * 0.6 + 0.3);
  }

  dispose() {
    for (const o of [this.bg, this.stars]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
  }
}
