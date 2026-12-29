import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE } from './glsl';
import type { SceneState } from '../core/state';
import type { Quality } from '../core/quality';
import { LIGHTS } from '../core/state';
import { clamp } from '../core/math';

const UV_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const ADD = { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true } as const;

const GLARE_FRAG = /* glsl */ `
precision highp float; uniform vec3 uCol; uniform float uI; varying vec2 vUv;
void main(){
  vec2 c = vUv - 0.5; float r = length(c);
  float core = 0.0035 / (r*r + 0.0035) * smoothstep(0.5, 0.1, r);
  float spikes = (exp(-abs(c.x)*70.0)*exp(-abs(c.y)*7.0) + exp(-abs(c.y)*70.0)*exp(-abs(c.x)*7.0)) * 0.8;
  float halo = exp(-r*10.0) * 0.38;
  vec3 col = uCol*(halo + spikes) + mix(uCol, vec3(1.0), 0.75)*core;
  gl_FragColor = vec4(col * uI * smoothstep(0.5, 0.4, r), 1.0);
}`;
const LINE_FRAG = /* glsl */ `
precision highp float; uniform float uP, uTime; varying vec2 vUv;
void main(){
  float across = abs(vUv.y - 0.5) * 2.0;
  float body = exp(-across*across*18.0) * 0.55 + exp(-across*across*400.0);
  float head = exp(-pow((vUv.x - uP) * 14.0, 2.0)) * step(0.001, uP) * step(uP, 0.999);
  float flow = 0.8 + 0.2*sin(vUv.x*30.0 - uTime*2.0);
  float vis = step(vUv.x, uP);
  vec3 col = mix(vec3(0.35, 1.0, 0.72), vec3(1.0, 0.86, 0.5), vUv.x*0.6);
  gl_FragColor = vec4((col*body*flow*vis + vec3(1.0, 0.95, 0.8)*head*exp(-across*across*30.0)*1.6), 1.0);
}`;
const ROCK_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){
  vec4 wp = modelMatrix * instanceMatrixOr(position);
  vP = position;
  vN = normalize(mat3(modelMatrix) * instanceNormalOr(normal));
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const ROCK_FRAG = /* glsl */ `
precision highp float; uniform vec3 uRim; uniform float uHot, uVis; varying vec3 vN; varying vec3 vV; varying vec3 vP;
${NOISE}
void main(){
  vec3 n = normalize(vN);
  float dif = clamp(dot(n, normalize(vec3(-0.5, 0.7, 0.6))), 0.0, 1.0);
  float grain = vnoise(vP.xy*4.0 + vP.z*3.0)*0.6 + vnoise(vP.yz*11.0 + vP.x*7.0)*0.4;
  // Dunkles Gestein mit hellem Saum und feinen Lichtadern in der Farbe der Umgebung.
  vec3 base = mix(vec3(0.012, 0.014, 0.026), vec3(0.085, 0.09, 0.13), dif) * (0.5 + 1.0*grain) + uRim*0.035;
  float fr = pow(1.0 - clamp(dot(n, vV), 0.0, 1.0), 2.5);
  float vein = smoothstep(0.035, 0.0, abs(vnoise(vP.xz*2.3 + vP.y*1.7) - 0.5));
  float fine = smoothstep(0.02, 0.0, abs(vnoise(vP.xy*5.1 + vP.z*3.3 + 9.0) - 0.5));
  vec3 col = base + uRim*fr*(0.55 + uHot*0.25) + uRim*(vein*0.3 + fine*0.12)*(1.0 - uHot)
           + vec3(1.0, 0.38, 0.1)*uHot*(vein*1.5 + smoothstep(0.74, 0.95, grain)*0.4);
  gl_FragColor = vec4(col*uVis, 1.0);
}`;
const rockShader = (instanced: boolean) =>
  ROCK_VERT
    .replace('instanceMatrixOr(position)', instanced ? 'instanceMatrix * vec4(position, 1.0)' : 'vec4(position, 1.0)')
    .replace('instanceNormalOr(normal)', instanced ? 'mat3(instanceMatrix) * normal' : 'normal');

const BURST_VERT = /* glsl */ `
attribute vec3 aDir; attribute float aSpd, aSeed; uniform float uAge, uPower, uPx; uniform vec3 uOrigin; varying float vA; varying float vSeed;
void main(){
  float e = 1.0 - exp(-uAge * (1.4 + aSeed));
  vec3 p = uOrigin + aDir * aSpd * e * uPower * 5.0 + vec3(0.0, -0.25, 0.0) * uAge * uAge;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp((0.08 + aSeed*0.22) * uPower * uPx / max(-mv.z, 0.1), 1.0, 30.0);
  vA = step(0.0, uAge) * exp(-uAge * (0.7 + aSeed*0.9)); vSeed = aSeed;
}`;
const BURST_FRAG = /* glsl */ `
precision mediump float; varying float vA; varying float vSeed;
void main(){
  float a = pow(smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)), 2.0);
  vec3 c = mix(vec3(1.0, 0.72, 0.3), vec3(0.4, 1.0, 0.75), step(0.6, vSeed));
  gl_FragColor = vec4(c*a*vA, 1.0);
}`;
const SHOCK_FRAG = /* glsl */ `
precision highp float; uniform float uAge, uPower; uniform vec3 uCol; varying vec2 vUv;
void main(){
  float r = length(vUv - 0.5) * 2.0;
  float R = 1.0 - exp(-uAge * 1.5);
  float w = 0.008 + 0.03*R;
  float ring = exp(-pow((r - R) / w, 2.0)) + 0.25*exp(-pow((r - R*0.82) / (w*2.5), 2.0));
  float fade = step(0.0, uAge) * exp(-uAge * 1.6) * 0.7 * smoothstep(1.0, 0.85, r);
  gl_FragColor = vec4(mix(uCol, vec3(1.0), 0.45) * ring * fade * uPower, 1.0);
}`;
const AURA_VERT = /* glsl */ `
attribute vec3 aDir; attribute float aSeed; uniform vec3 uCenter; uniform float uGather, uTime, uPx; varying float vA; varying float vSeed;
void main(){
  float f = fract(aSeed + uTime * (0.3 + aSeed*0.25));
  vec3 swirl = cross(aDir, vec3(0.0, 1.0, 0.0)) * sin(f*6.283) * 0.6;
  vec3 p = uCenter + (aDir + swirl*(1.0-f)) * (0.5 + 7.0*(1.0-f)*(1.0-f));
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp((0.07 + 0.12*f) * uPx / max(-mv.z, 0.1), 1.0, 22.0);
  vA = uGather * smoothstep(0.0, 0.25, f) * smoothstep(1.0, 0.9, f); vSeed = aSeed;
}`;
const PORTAL_FRAG = /* glsl */ `
precision highp float; uniform float uOpen, uTime, uTone; varying vec2 vUv;
${NOISE}
void main(){
  vec2 c = (vUv - 0.5) * 2.6; float r = length(c); float ang = atan(c.y, c.x);
  float R = uOpen;
  vec3 rimA = vec3(0.3, 1.0, 0.72), rimB = vec3(1.0, 0.84, 0.45);
  vec3 inA = mix(vec3(0.07, 0.1, 0.4), vec3(0.01, 0.2, 0.15), uTone);
  vec3 inB = mix(vec3(0.5, 0.3, 0.9), vec3(0.2, 0.95, 0.62), uTone);
  vec3 inC = mix(vec3(1.0, 0.85, 0.7), vec3(1.0, 0.85, 0.5), uTone);
  rimA = mix(vec3(0.55, 0.5, 1.0), rimA, uTone);
  float sw = ang + (R - r)*3.5 + uTime*0.5;
  float n = fbm(vec2(sw*1.3, r*4.0 - uTime*0.6));
  float arms = pow(0.5 + 0.5*sin(sw*2.0 + r*7.0), 3.0);
  float inside = smoothstep(R, R - 0.05, r) * step(0.01, R);
  vec3 col = (inA*0.7 + inB*n*arms*0.75 + inC*exp(-r*r*30.0/max(R*R, 0.01))*0.55) * inside;
  float wob = 0.035*(fbm(vec2(ang*3.0 + uTime*0.7, 2.0)) - 0.5);
  float rim = exp(-pow((r - R - wob) / 0.045, 2.0)) * step(0.01, R);
  float glow = exp(-max(r - R, 0.0) * 5.0) * step(0.01, R) * 0.35;
  col += mix(rimA, rimB, 0.5 + 0.5*sin(ang*3.0 - uTime*1.2)) * (rim*1.1 + glow*0.7);
  float alpha = clamp(inside + rim + glow, 0.0, 1.0) * smoothstep(0.0, 0.08, R);
  gl_FragColor = vec4(col, alpha);
}`;


const CORE_FRAG = /* glsl */ `
precision highp float; uniform vec3 uCol; uniform float uI, uTime; varying vec2 vUv;
${NOISE}
void main(){
  vec2 c = (vUv - 0.5)*2.0; float r = length(c); float ang = atan(c.y, c.x);
  float body = smoothstep(0.34, 0.3, r);
  float sw = fbm(vec2(ang*1.6 + r*7.0 - uTime*0.6, r*5.0 + uTime*0.2));
  float limb = pow(clamp(r/0.33, 0.0, 1.0), 3.0);
  vec3 col = mix(vec3(1.0), uCol, 0.35 + 0.5*limb) * body * (0.65 + 0.8*sw);
  float corona = exp(-max(r - 0.3, 0.0)*7.0) * (0.5 + 0.7*pow(fbm(vec2(ang*3.0, uTime*0.3 + r*2.0)), 2.0));
  col += uCol * corona * (1.0 - body) * 0.9 + uCol*0.012/(r*r + 0.02);
  gl_FragColor = vec4(col * uI * smoothstep(1.0, 0.7, r), 1.0);
}`;
const MIRROR_FRAG = /* glsl */ `
precision highp float; uniform float uVis, uTime; varying vec2 vUv;
${NOISE}
void main(){
  vec2 c = (vUv - 0.5)*2.0; c.x *= 1.45; float r = length(c);
  float wob = 0.02*(fbm(vec2(atan(c.y, c.x)*2.0, uTime*0.2)) - 0.5);
  float frame = exp(-pow((r - 0.9 - wob)/0.022, 2.0));
  float glow = exp(-abs(r - 0.9)*9.0)*0.3;
  float inside = smoothstep(0.9, 0.84, r);
  float shimmer = fbm(c*2.2 + vec2(uTime*0.05, -uTime*0.08));
  float sweep = exp(-pow((c.x + c.y*0.5 - sin(uTime*0.35)*1.2)/0.18, 2.0));
  vec3 col = vec3(0.72, 0.8, 1.0)*(frame*1.2 + glow) + vec3(0.2, 0.26, 0.5)*inside*(0.12 + 0.2*shimmer + 0.18*sweep);
  gl_FragColor = vec4(col*uVis, 1.0);
}`;
const SHARD_VERT = /* glsl */ `
attribute float aSeed; uniform float uTime, uAxis;
varying vec3 vN; varying vec3 vV; varying float vSide; varying float vSeed;
void main(){
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  vSide = smoothstep(-0.4, 0.4, mix(wp.x, -wp.y, uAxis)); vSeed = aSeed;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const SHARD_FRAG = /* glsl */ `
precision highp float; uniform float uVis, uTime; varying vec3 vN; varying vec3 vV; varying float vSide; varying float vSeed;
void main(){
  vec3 n = normalize(vN); if (dot(n, vV) < 0.0) n = -n;
  vec3 rim = mix(vec3(0.56, 0.36, 1.0), vec3(0.12, 1.0, 0.68), vSide);
  float fr = pow(1.0 - clamp(dot(n, vV), 0.0, 1.0), 2.0);
  float facet = pow(clamp(dot(n, normalize(vec3(-0.3, 0.6, 0.7))), 0.0, 1.0), 12.0);
  float pulse = 0.75 + 0.25*sin(uTime*0.9 + vSeed*30.0);
  vec3 col = vec3(0.012, 0.014, 0.03) + rim*(fr*0.9*pulse + facet*0.8) + vec3(1.0)*facet*0.25;
  gl_FragColor = vec4(col*uVis, 1.0);
}`;

function rockGeometry(detail: number, seed: number): THREE.BufferGeometry {
  const raw = new THREE.IcosahedronGeometry(1, detail);
  raw.deleteAttribute('uv'); raw.deleteAttribute('normal');
  const g = mergeVertices(raw, 1e-4);
  raw.dispose();
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 1.7) * 0.22 + Math.sin(v.z * 5.3 + v.x * 4.1 + seed) * 0.1 + Math.cos(v.y * 8 + seed) * 0.05;
    v.multiplyScalar(1 + n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const BG_METEORS = 14;
const FIELD = 150;
const SHARDS = 46;
const FBOX = [84, 50, 84] as const;

/** Alle Szenenobjekte außer Drache, Himmel und Galaxie. */
export class Props {
  private d: { dispose(): void }[] = [];
  private glares: { mesh: THREE.Mesh; u: { uCol: { value: THREE.Vector3 }; uI: { value: number } } }[] = [];
  private lines: { mesh: THREE.Mesh; u: { uP: { value: number }; uTime: { value: number } } }[] = [];
  private rock: THREE.Mesh; private rockU = { uRim: { value: new THREE.Vector3(0.3, 0.4, 0.9) }, uHot: { value: 0 }, uVis: { value: 1 } };
  private field: THREE.InstancedMesh; private fieldU = { uRim: { value: new THREE.Vector3(0.3, 0.4, 0.9) }, uHot: { value: 0 }, uVis: { value: 1 } };
  private fieldDefs: { p: THREE.Vector3; size: number; spin: THREE.Vector3; seed: number; stretch: THREE.Vector3 }[] = [];
  private met: THREE.InstancedMesh; private metU = { uRim: { value: new THREE.Vector3(1, 0.5, 0.25) }, uHot: { value: 0.7 }, uVis: { value: 1 } };
  private trails: THREE.InstancedMesh;
  private shards: THREE.InstancedMesh; private shardU = { uVis: { value: 0 }, uTime: { value: 0 }, uAxis: { value: 0 } };
  private shardDefs: { along: number; across: number; z: number; size: THREE.Vector3; spin: THREE.Vector3; seed: number }[] = [];
  private bursts: { pts: THREE.Points; u: Record<string, THREE.IUniform> }[] = [];
  private shocks: { mesh: THREE.Mesh; u: { uAge: { value: number }; uPower: { value: number }; uCol: { value: THREE.Vector3 } } }[] = [];
  private aura: THREE.Points; private auraU = { uCenter: { value: new THREE.Vector3() }, uGather: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1000 } };
  private portal: THREE.Mesh; private portalU = { uOpen: { value: 0 }, uTime: { value: 0 }, uTone: { value: 1 } };
  private core: THREE.Mesh; private coreU = { uCol: { value: new THREE.Vector3() }, uI: { value: 0 }, uTime: { value: 0 } };
  private mirror: THREE.Mesh; private mirrorU = { uVis: { value: 0 }, uTime: { value: 0 } };
  private bgDefs: { start: THREE.Vector3; vel: THREE.Vector3; t0: number; size: number; spin: number }[] = [];
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private v2 = new THREE.Vector3(); private sc = new THREE.Vector3();
  private e = new THREE.Euler();
  private readonly back = new THREE.Vector3(1, 0, 0);

  constructor(private scene: THREE.Scene, q: Quality) {
    const plane = new THREE.PlaneGeometry(1, 1); this.d.push(plane);
    for (let i = 0; i < LIGHTS; i++) {
      const u = { uCol: { value: new THREE.Vector3(1, 1, 1) }, uI: { value: 0 } };
      const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: UV_VERT, fragmentShader: GLARE_FRAG, ...ADD, depthTest: true });
      const mesh = new THREE.Mesh(plane, m); mesh.visible = false; scene.add(mesh);
      this.glares.push({ mesh, u }); this.d.push(m);
    }
    for (let i = 0; i < LIGHTS - 2; i++) {
      const u = { uP: { value: 0 }, uTime: { value: 0 } };
      const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: UV_VERT, fragmentShader: LINE_FRAG, ...ADD });
      const mesh = new THREE.Mesh(plane, m); mesh.visible = false; scene.add(mesh);
      this.lines.push({ mesh, u }); this.d.push(m);
    }
    const mkRock = (u: Record<string, THREE.IUniform>, inst: boolean) => {
      const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: rockShader(inst), fragmentShader: ROCK_FRAG, defines: { OCT: 3 } });
      this.d.push(m); return m;
    };
    const rg = rockGeometry(4, 1.3); rg.scale(2.9, 1.25, 2.1); this.d.push(rg);
    this.rock = new THREE.Mesh(rg, mkRock(this.rockU, false)); scene.add(this.rock);
    let s = 99;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

    // Asteroidenfeld: umgibt die Kamera und wiederholt sich nahtlos, damit Flüge beliebig lang sein können.
    const fg = rockGeometry(q.tier === 'low' ? 1 : 2, 4.1); this.d.push(fg);
    const fc = Math.round(FIELD * (0.4 + 0.6 * q.particles));
    this.field = new THREE.InstancedMesh(fg, mkRock(this.fieldU, true), fc);
    this.field.frustumCulled = false; scene.add(this.field);
    for (let i = 0; i < fc; i++)
      this.fieldDefs.push({
        p: new THREE.Vector3(rnd() * FBOX[0], rnd() * FBOX[1], rnd() * FBOX[2]), size: 0.25 + Math.pow(rnd(), 3) * 2.6,
        spin: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), seed: rnd(), stretch: new THREE.Vector3(0.7 + rnd() * 0.7, 0.6 + rnd() * 0.6, 0.7 + rnd() * 0.7),
      });

    const mg = rockGeometry(1, 2.2); this.d.push(mg);
    this.met = new THREE.InstancedMesh(mg, mkRock(this.metU, true), BG_METEORS);
    this.met.frustumCulled = false; scene.add(this.met);
    const cone = new THREE.ConeGeometry(0.5, 1, 10, 1, true); cone.rotateZ(Math.PI / 2); cone.translate(0.5, 0, 0); this.d.push(cone);
    const tm = new THREE.ShaderMaterial({
      vertexShader: 'varying float vX; void main(){ vX = position.x; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'precision mediump float; varying float vX; void main(){ gl_FragColor = vec4(mix(vec3(1.0,0.75,0.4), vec3(0.8,0.2,0.25), vX) * pow(1.0 - vX, 2.0) * 0.5, 1.0); }',
      ...ADD, side: THREE.DoubleSide,
    }); this.d.push(tm);
    this.trails = new THREE.InstancedMesh(cone, tm, BG_METEORS); this.trails.frustumCulled = false; scene.add(this.trails);
    for (let i = 0; i < BG_METEORS; i++) {
      const far = i % 3 !== 0;
      this.bgDefs.push({
        start: new THREE.Vector3(28 + rnd() * 10, far ? 4 + (rnd() - 0.3) * 16 : (rnd() < 0.5 ? -1 : 1) * (5 + rnd() * 3), far ? -8 - rnd() * 18 : -3 + rnd() * 2),
        vel: new THREE.Vector3(-(10 + rnd() * 7), -1.5 - rnd() * 2.4, 0), t0: rnd() * 6, size: 0.3 + rnd() * 0.6, spin: rnd() * 2,
      });
    }

    // Fragmente am Dimensionsriss.
    const sg = new THREE.OctahedronGeometry(1, 0); this.d.push(sg);
    const seeds = new Float32Array(SHARDS);
    for (let i = 0; i < SHARDS; i++) {
      seeds[i] = rnd();
      const near = Math.pow(rnd(), 1.6);
      this.shardDefs.push({
        along: (rnd() * 2 - 1) * 8.5, across: (rnd() < 0.5 ? -1 : 1) * (0.25 + near * 3.2), z: -5 + rnd() * 9,
        size: new THREE.Vector3(0.05 + rnd() * 0.13, 0.14 + rnd() * 0.42, 0.02 + rnd() * 0.05).multiplyScalar(1.3 - near * 0.6), spin: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), seed: rnd(),
      });
    }
    sg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    const shm0 = new THREE.ShaderMaterial({ uniforms: this.shardU, vertexShader: SHARD_VERT, fragmentShader: SHARD_FRAG, side: THREE.DoubleSide }); this.d.push(shm0);
    this.shards = new THREE.InstancedMesh(sg, shm0, SHARDS); this.shards.frustumCulled = false; scene.add(this.shards);

    const mkPoints = (n: number, vert: string, frag: string, u: Record<string, THREE.IUniform>) => {
      const dir = new Float32Array(n * 3), spd = new Float32Array(n), seed = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const a = rnd() * 2 - 1, ph = rnd() * 6.283, sq = Math.sqrt(1 - a * a);
        dir[i * 3] = sq * Math.cos(ph); dir[i * 3 + 1] = a; dir[i * 3 + 2] = sq * Math.sin(ph);
        spd[i] = 0.25 + rnd(); seed[i] = rnd();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
      g.setAttribute('aSpd', new THREE.BufferAttribute(spd, 1));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, ...ADD });
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
      this.d.push(g, m);
      return pts;
    };
    for (const n of [320, 900]) {
      const u = { uAge: { value: -1 }, uPower: { value: 1 }, uPx: { value: 1000 }, uOrigin: { value: new THREE.Vector3() } };
      this.bursts.push({ pts: mkPoints(Math.round(n * q.particles), BURST_VERT, BURST_FRAG, u), u });
    }
    this.aura = mkPoints(Math.round(420 * q.particles), AURA_VERT, BURST_FRAG, this.auraU);
    for (let i = 0; i < 2; i++) {
      const u = { uAge: { value: -1 }, uPower: { value: 1 }, uCol: { value: new THREE.Vector3() } };
      const shm = new THREE.ShaderMaterial({ uniforms: u, vertexShader: UV_VERT, fragmentShader: SHOCK_FRAG, ...ADD, depthTest: false }); this.d.push(shm);
      const mesh = new THREE.Mesh(plane, shm); scene.add(mesh);
      this.shocks.push({ mesh, u });
    }
    const pm = new THREE.ShaderMaterial({ uniforms: this.portalU, vertexShader: UV_VERT, fragmentShader: PORTAL_FRAG, defines: { OCT: 3 }, transparent: true, depthWrite: false, side: THREE.DoubleSide }); this.d.push(pm);
    this.portal = new THREE.Mesh(plane, pm); scene.add(this.portal);
    const cm = new THREE.ShaderMaterial({ uniforms: this.coreU, vertexShader: UV_VERT, fragmentShader: CORE_FRAG, defines: { OCT: 3 }, ...ADD }); this.d.push(cm);
    this.core = new THREE.Mesh(plane, cm); scene.add(this.core);
    const mm = new THREE.ShaderMaterial({ uniforms: this.mirrorU, vertexShader: UV_VERT, fragmentShader: MIRROR_FRAG, defines: { OCT: 3 }, ...ADD, side: THREE.DoubleSide }); this.d.push(mm);
    this.mirror = new THREE.Mesh(plane, mm); this.mirror.renderOrder = 3; scene.add(this.mirror);
  }

  update(s: SceneState, time: number, cam: THREE.PerspectiveCamera, h: number, portrait: boolean) {
    const px = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
    // Lichtpunkte und ihre Verbindungen.
    for (let i = 0; i < LIGHTS; i++) {
      const l = s.lights[i], g = this.glares[i];
      const it = l.i * (0.9 + 0.1 * Math.sin(time * 1.5 + i * 2.1));
      g.mesh.visible = it > 0.003;
      if (!g.mesh.visible) continue;
      g.mesh.position.fromArray(l.pos); g.mesh.quaternion.copy(cam.quaternion); g.mesh.scale.setScalar(l.size);
      g.u.uCol.value.fromArray(l.col); g.u.uI.value = it;
    }
    for (let i = 0; i < this.lines.length; i++) {
      const l = this.lines[i];
      const p = clamp(s.links - i);
      l.mesh.visible = p > 0.001;
      if (!l.mesh.visible) continue;
      const a = s.lights[i + 1].pos, b = s.lights[i + 2].pos;
      this.v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const len = this.v.length();
      // Band entlang der Verbindung, zur Kamera gedreht.
      this.v.divideScalar(len || 1);
      this.v2.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      const toCam = this.sc.copy(cam.position).sub(this.v2).normalize();
      const up = new THREE.Vector3().crossVectors(toCam, this.v).normalize();
      const nz = new THREE.Vector3().crossVectors(this.v, up);
      this.m4.makeBasis(this.v, up, nz);
      l.mesh.quaternion.setFromRotationMatrix(this.m4);
      l.mesh.position.copy(this.v2);
      l.mesh.scale.set(len, 0.5, 1);
      l.u.uP.value = p; l.u.uTime.value = time;
    }
    const rim = this.v.set(s.env.colA[0] * 1.6 + s.env.colC[0] * 0.25 + 0.05, s.env.colA[1] * 1.6 + s.env.colC[1] * 0.25 + 0.05, s.env.colA[2] * 1.6 + s.env.colC[2] * 0.25 + 0.1);
    // Asteroid, auf dem der Drache liegt.
    this.rock.visible = s.rock.vis > 0.01;
    if (this.rock.visible) {
      this.rock.position.fromArray(s.rock.pos); this.rock.scale.setScalar(s.rock.scale);
      this.rock.rotation.set(0.1, 0.4 + time * 0.01, -0.05);
      this.rockU.uVis.value = s.rock.vis; this.rockU.uHot.value = s.rock.crack; this.rockU.uRim.value.copy(rim);
    }
    // Asteroidenfeld.
    this.field.visible = s.field.vis > 0.01;
    if (this.field.visible) {
      this.fieldU.uVis.value = s.field.vis; this.fieldU.uHot.value = s.field.hot; this.fieldU.uRim.value.copy(rim);
      const dr = s.env.drift, cp = cam.position;
      const count = this.fieldDefs.length, shown = Math.round(count * clamp(s.field.density));
      for (let i = 0; i < count; i++) {
        const f = this.fieldDefs[i];
        const wrap = (v: number, c: number, b: number) => ((((v - c + b / 2) % b) + b) % b) - b / 2;
        const x = wrap(f.p.x + dr[0], cp.x, FBOX[0]), y = wrap(f.p.y + dr[1] + s.field.rise * (2 + f.seed * 9), cp.y, FBOX[1]), z = wrap(f.p.z + dr[2], cp.z, FBOX[2]);
        const dist = Math.hypot(x, y, z);
        // Nah an der Kamera und am Rand des Felds ausblenden (kein Aufploppen, keine Kollision mit dem Blick).
        const k = i < shown ? clamp((dist - 5) / 5) * clamp((FBOX[0] / 2 - Math.max(Math.abs(x), Math.abs(z))) / 8) * clamp((FBOX[1] / 2 - Math.abs(y)) / 6) : 0;
        this.e.set(time * f.spin.x * 0.3 + f.seed * 6, time * f.spin.y * 0.3, time * f.spin.z * 0.3);
        this.q.setFromEuler(this.e);
        this.m4.compose(this.v2.set(cp.x + x, cp.y + y, cp.z + z), this.q, this.sc.copy(f.stretch).multiplyScalar(Math.max(1e-4, f.size * k)));
        this.field.setMatrixAt(i, this.m4);
      }
      this.field.instanceMatrix.needsUpdate = true;
    }
    // Meteoriten (relativ zum Blickziel der Kamera).
    const mv = s.meteors.vis;
    this.met.visible = this.trails.visible = mv > 0.01;
    if (this.met.visible) {
      this.metU.uVis.value = mv;
      const c = s.meteors.clock;
      this.bgDefs.forEach((dfn, k) => {
        const local = (((c - dfn.t0) % 7) + 7) % 7;
        const pos = this.v2.copy(dfn.vel).multiplyScalar(local).add(dfn.start).add(this.sc.fromArray(s.cam.look));
        const size = c < dfn.t0 ? 0.0001 : dfn.size * mv;
        this.e.set(local * dfn.spin * 1.1, local * dfn.spin * 0.7, local * dfn.spin * 1.3);
        this.q.setFromEuler(this.e);
        this.m4.compose(pos, this.q, this.sc.setScalar(size));
        this.met.setMatrixAt(k, this.m4);
        this.q.setFromUnitVectors(this.back, this.v.copy(dfn.vel).normalize().negate());
        this.m4.compose(pos, this.q, this.sc.set(size * 9, size * 1.7, size * 1.7));
        this.trails.setMatrixAt(k, this.m4);
      });
      this.met.instanceMatrix.needsUpdate = true; this.trails.instanceMatrix.needsUpdate = true;
    }
    // Fragmente am Riss.
    this.shards.visible = s.shards.vis > 0.01;
    if (this.shards.visible) {
      this.shardU.uVis.value = s.shards.vis; this.shardU.uTime.value = time; this.shardU.uAxis.value = portrait ? 1 : 0;
      const open = 0.4 + 0.6 * s.env.split;
      this.shardDefs.forEach((f, i) => {
        const bob = Math.sin(time * 0.3 + f.seed * 20) * 0.25;
        const across = f.across * open + Math.sin(time * 0.17 + f.seed * 9) * 0.12, along = f.along + bob;
        const hov = f.across < 0 ? s.env.hoverA : s.env.hoverB;
        const push = 1 + hov * 0.18;
        if (portrait) this.v2.set(along * 0.55, -across * push * 0.8, f.z); else this.v2.set(across * push, along * 0.62, f.z);
        this.e.set(time * f.spin.x * 0.5 + f.seed * 6, time * f.spin.y * 0.5 + f.seed * 3, time * f.spin.z * 0.4);
        this.q.setFromEuler(this.e);
        this.m4.compose(this.v2, this.q, this.sc.copy(f.size).multiplyScalar(s.shards.vis));
        this.shards.setMatrixAt(i, this.m4);
      });
      this.shards.instanceMatrix.needsUpdate = true;
    }
    // Partikel, Druckwellen, Energie.
    [s.burstA, s.burstB].forEach((b, i) => {
      const o = this.bursts[i];
      o.pts.visible = b.age >= 0 && b.age < 8;
      o.u.uAge.value = b.age; o.u.uPower.value = b.power; o.u.uPx.value = px; (o.u.uOrigin.value as THREE.Vector3).fromArray(b.pos);
    });
    [s.shock, s.shock2].forEach((sh, i) => {
      const o = this.shocks[i];
      o.mesh.visible = sh.age >= 0 && sh.age < 5;
      if (!o.mesh.visible) return;
      o.mesh.position.fromArray(sh.pos); o.mesh.quaternion.copy(cam.quaternion);
      o.mesh.scale.setScalar(34 * sh.power);
      o.u.uAge.value = sh.age; o.u.uPower.value = Math.min(1.4, sh.power * 1.2); o.u.uCol.value.fromArray(sh.col);
    });
    this.aura.visible = s.aura.gather > 0.01;
    this.auraU.uCenter.value.fromArray(s.dragon.pos); this.auraU.uGather.value = s.aura.gather; this.auraU.uTime.value = time; this.auraU.uPx.value = px;
    this.portal.visible = s.portal.open > 0.005;
    if (this.portal.visible) {
      this.portal.position.fromArray(s.portal.pos); this.portal.rotation.set(0, s.portal.yaw, 0);
      this.portal.scale.setScalar(7.5 * s.portal.scale);
      this.portalU.uOpen.value = s.portal.open; this.portalU.uTime.value = time; this.portalU.uTone.value = s.portal.tone;
    }
    this.core.visible = s.core.vis > 0.005;
    if (this.core.visible) {
      this.core.position.fromArray(s.core.pos); this.core.quaternion.copy(cam.quaternion); this.core.scale.setScalar(s.core.scale * 6);
      this.coreU.uCol.value.fromArray(s.core.col); this.coreU.uI.value = s.core.vis; this.coreU.uTime.value = time;
    }
    this.mirror.visible = s.mirror.vis > 0.005;
    if (this.mirror.visible) {
      this.mirror.position.fromArray(s.mirror.pos); this.mirror.rotation.set(0, s.mirror.yaw, 0);
      this.mirror.scale.set(s.mirror.scale * 5.2, s.mirror.scale * 7.5, 1);
      this.mirrorU.uVis.value = s.mirror.vis; this.mirrorU.uTime.value = time;
    }
  }

  dispose() { this.d.forEach((x) => x.dispose()); void this.scene; }
}
