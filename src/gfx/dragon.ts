import * as THREE from 'three';
import type { DragonState } from '../core/state';
import { lerp, track, linear, clamp, smooth, damp } from '../core/math';
import { EYE_FRAG, EYE_VERT, EYEGLOW_FRAG, FLOW_VERT, LINK_FRAG, LINK_VERT, MANE_FRAG, MANE_VERT, SKIN_FRAG, SKIN_VERT, STAR_FRAG, STAR_VERT, TRAIL_FRAG, TRAIL_VERT, WING_FRAG, WING_VERT } from './dragonShaders';

/**
 * Der Drache: ein vollständig prozedurales, animierbares Modell eines chinesischen Blitzdrachen,
 * gestaltet nach dem Sternendrachen der App (Design Ilias): dunkler Körper, der von innen leuchtet,
 * Sternbild aus Punkten und Linien, Mähne und Schwingen aus Licht, Sternenstaub im Flug.
 *  - Wirbelsäule aus 72 Gelenken; Körper als Schlauch mit Schuppenmaterial, der jedem Gelenk folgt
 *  - Kopf aus geformten Querschnitten (Brauenwülste, Nasenkuppe), beweglicher Kiefer, Zähne,
 *    verzweigtes Geweih, Barteln, Augen mit Lidern, flammenartige Mähne
 *  - Vier Beine mit Klauen, Rückenkamm, Schweifquaste
 *  - Flügel aus Arm, vier Fingern und lichtdurchlässiger, nachfedernder Flughaut
 * Alle Posen entstehen aus den Parametern in `DragonState`; es gibt keine starren Posen.
 * Grenzen und Austausch gegen ein modelliertes Asset: siehe docs/ASSETS.md.
 */

const N = 72;            // Gelenke Kopf → Schweifspitze
const ROOT = 12;         // Brustkorb
const SEG = 0.17;        // Gelenkabstand
const RAD = 20;          // Punkte je Körperring
const WJ = ROOT + 2;     // Flügelansatz
const FL = ROOT + 3;     // Vorderbeine
const HL = ROOT + 25;    // Hinterbeine
const FV = 7;            // Stützpunkte je Flügelfinger
const SU = 5;            // Unterteilung der Flughaut zwischen zwei Fingern
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

const radius = track([
  [0, 0.21, linear], [0.06, 0.225, linear], [0.12, 0.32], [0.19, 0.43], [0.3, 0.4], [0.45, 0.37], [0.56, 0.33], [0.76, 0.19, linear], [0.92, 0.075, linear], [1, 0.016, linear],
]);

interface Ring { x: number; y: number; t: number; b: number; w: number; brow?: number; cheek?: number; sq?: number }

/** Körper aus geformten Querschnitten entlang der X-Achse (Schädel, Kiefer). */
function loft(rings: Ring[], radial = 28): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  rings.forEach((r, i) => {
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const e = r.sq ?? 0.86;
      const c = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), e), s = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), e);
      const fromTop = Math.abs(a > Math.PI ? a - Math.PI * 2 : a);
      const m = 1 + (r.brow ?? 0) * Math.exp(-Math.pow((fromTop - 0.92) / 0.3, 2)) + (r.cheek ?? 0) * Math.exp(-Math.pow((fromTop - 1.9) / 0.4, 2));
      pos.push(r.x, r.y + c * (c > 0 ? r.t : r.b) * m, s * r.w * m);
      uv.push(i / (rings.length - 1), j / radial);
    }
  });
  const row = radial + 1;
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Naht schließen: gleiche Normalen an den doppelten Nahtpunkten.
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < rings.length; i++) {
    const a = i * row, b = a + radial;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

/** Sich verjüngender Schlauch entlang einer Kurve (Geweih, Barteln). uv.x läuft von der Wurzel zur Spitze. */
function taperTube(pts: THREE.Vector3[], r0: number, r1: number, radial = 8, steps = 14): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const frames = curve.computeFrenetFrames(steps, false);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const p = curve.getPointAt(i / steps), r = lerp(r0, r1, Math.pow(i / steps, 0.8));
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const v = frames.normals[i].clone().multiplyScalar(Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r).add(p);
      pos.push(v.x, v.y, v.z); uv.push(i / steps, j / radial);
    }
  }
  const row = radial + 1;
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Flammenförmiges Blatt (Mähne, Rückenkamm): Wurzel im Ursprung, wächst entlang +Y und biegt sich nach −X. */
function bladeGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], side: number[] = [];
  const steps = 9;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = -0.62 * Math.pow(t, 1.7) + 0.05 * Math.sin(t * 9), w = 0.11 * Math.sin(Math.PI * Math.pow(t, 0.5)) * (1 - t * 0.4) + 0.003;
    pos.push(cx - w, t, 0, cx + w * 0.8, t, 0); side.push(-1, 1);
  }
  for (let i = 0; i < steps; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(idx);
  return g;
}

/** Ausrichtung aus Wuchsrichtung (lokales +Y) und Blattnormale (lokales +Z). */
function orient(dir: THREE.Vector3, normal: THREE.Vector3): THREE.Quaternion {
  const y = dir.clone().normalize();
  const z = normal.clone().addScaledVector(y, -normal.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** Sternpunkt des Sternbilds: an einem Gelenk (Winkel um den Körper, Abstand) oder am Kopf/Geweih (feste Lage). */
interface StarDef { joint: number; a: number; r: number; off?: THREE.Vector3; horn?: boolean }

interface ManeDef { joint: number; off: THREE.Vector3; q: THREE.Quaternion; size: number; grow: number }

export class Dragon {
  readonly group = new THREE.Group();
  private rig = new THREE.Group();
  private jp: THREE.Vector3[] = [];
  private jq: THREE.Quaternion[] = [];
  private body: THREE.BufferGeometry;
  private bodyPos: Float32Array; private bodyNrm: Float32Array;
  private wingGeo: THREE.BufferGeometry; private wingPos: Float32Array;
  private limbs: THREE.InstancedMesh; private knobs: THREE.InstancedMesh; private claws: THREE.InstancedMesh;
  private mane: THREE.InstancedMesh;
  private maneDefs: ManeDef[] = [];
  private head = new THREE.Group(); private jaw = new THREE.Group(); private horns = new THREE.Group();
  private eyeGlow: THREE.Mesh[] = [];
  private eyeGlowU = { uCol: { value: new THREE.Vector3(0.3, 1, 0.7) }, uI: { value: 1 } };
  private eyeLocal = [new THREE.Vector3(0.41, 0.205, 0.238), new THREE.Vector3(0.41, 0.205, -0.238)];
  private u = {
    uBack: { value: new THREE.Vector3() }, uBelly: { value: new THREE.Vector3() }, uGold: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3() },
    uLight: { value: new THREE.Vector3(-0.45, 0.7, 0.55).normalize() }, uAmbA: { value: new THREE.Vector3(0.2, 0.2, 0.3) }, uAmbB: { value: new THREE.Vector3(0.05, 0.05, 0.1) },
    uRim: { value: new THREE.Vector3(0.4, 1, 0.8) },
    uVit: { value: 1 }, uEnergy: { value: 1 }, uTime: { value: 0 }, uLit: { value: 1 }, uGoldAmt: { value: 1 }, uSheen: { value: -1 }, uPulse: { value: -1 },
    uHurt: { value: 0 }, uGhost: { value: 0 }, uWind: { value: 0.5 }, uOpen: { value: 1 }, uLook: { value: 0 },
  };
  private flap = 0; private swim = 0; private blinkAt = 3; private blink = 0;
  private lagYaw = 0; private lagPitch = 0; private lastYaw = 0; private turn = 0; private primed = false;
  private d: { dispose(): void }[] = [];
  // Arbeitsobjekte
  private q1 = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private e1 = new THREE.Euler();
  private v1 = new THREE.Vector3(); private v2 = new THREE.Vector3(); private v3 = new THREE.Vector3(); private v4 = new THREE.Vector3();
  private m4 = new THREE.Matrix4(); private sc = new THREE.Vector3();
  private limbIdx = 0; private knobIdx = 0; private clawIdx = 0;
  private fingers: THREE.Vector3[][] = [[], [], [], [], []];
  // Sternbild und Sternenstaub
  private starDefs: StarDef[] = [];
  private starPos!: Float32Array; private starGeo!: THREE.BufferGeometry;
  private linkPos!: Float32Array; private linkGeo!: THREE.BufferGeometry; private linkIdx: number[] = [];
  private lightU = { uCol: { value: new THREE.Vector3(0.3, 1, 0.7) }, uI: { value: 1 }, uTime: { value: 0 }, uPx: { value: 400 }, uS: { value: 1 } };
  private linkU = { uCol: this.lightU.uCol, uI: { value: 1 } };
  private trail: THREE.Points | null = null; private trailPos!: Float32Array; private trailBirth!: Float32Array;
  private trailU = { uCol: this.lightU.uCol, uI: { value: 1 }, uTime: this.lightU.uTime, uPx: this.lightU.uPx, uS: this.lightU.uS };
  private trailNext = 0; private trailDebt = 0; private rnd = 7;

  /** @param detail Anteil der Sternpunkte und des Sternenstaubs (Smartphones: weniger). */
  constructor(private scene: THREE.Scene, ghost = false, detail = 1) {
    for (let i = 0; i < N; i++) { this.jp.push(new THREE.Vector3()); this.jq.push(new THREE.Quaternion()); }
    this.u.uGhost.value = ghost ? 1 : 0;
    const shared = this.u;
    const mat = (vert: string, frag: string, extra: THREE.ShaderMaterialParameters = {}, uni: Record<string, THREE.IUniform> = {}) => {
      const m = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { ...shared, ...uni }, ...extra });
      this.d.push(m); return m;
    };
    const skin = (kind: number, tile: [number, number], belly = 0, extra: THREE.ShaderMaterialParameters = {}) =>
      mat(SKIN_VERT, SKIN_FRAG, extra, { uKind: { value: kind }, uTile: { value: new THREE.Vector2(...tile) }, uBellyAmt: { value: belly } });

    // ── Körper ──
    const vc = N * (RAD + 1);
    this.bodyPos = new Float32Array(vc * 3); this.bodyNrm = new Float32Array(vc * 3);
    const uv = new Float32Array(vc * 2); const idx: number[] = [];
    for (let i = 0; i < N; i++) for (let j = 0; j <= RAD; j++) { uv[(i * (RAD + 1) + j) * 2] = i / (N - 1); uv[(i * (RAD + 1) + j) * 2 + 1] = j / RAD; }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < RAD; j++) {
      const a = i * (RAD + 1) + j, b = a + 1, c = a + RAD + 1, dd = c + 1;
      idx.push(a, c, b, b, c, dd);
    }
    this.body = new THREE.BufferGeometry();
    this.body.setAttribute('position', new THREE.BufferAttribute(this.bodyPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.body.setAttribute('normal', new THREE.BufferAttribute(this.bodyNrm, 3).setUsage(THREE.DynamicDrawUsage));
    this.body.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.body.setIndex(idx);
    this.d.push(this.body);
    const bodyMesh = new THREE.Mesh(this.body, skin(0, [84, 13], 1));
    bodyMesh.frustumCulled = false;
    this.rig.add(bodyMesh);

    // ── Kopf ──
    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => { this.d.push(g); const mesh = new THREE.Mesh(g, m); parent.add(mesh); return mesh; };
    const headMat = skin(1, [22, 15], 0.9);
    add(this.head, loft([
      { x: -0.44, y: 0.03, t: 0.015, b: 0.015, w: 0.015 }, { x: -0.36, y: 0.03, t: 0.19, b: 0.17, w: 0.21 },
      { x: -0.2, y: 0.05, t: 0.28, b: 0.2, w: 0.31, cheek: 0.12 }, { x: 0.0, y: 0.06, t: 0.31, b: 0.19, w: 0.35, cheek: 0.16 },
      { x: 0.2, y: 0.07, t: 0.3, b: 0.13, w: 0.32, brow: 0.2, cheek: 0.08 }, { x: 0.38, y: 0.065, t: 0.265, b: 0.09, w: 0.285, brow: 0.3 },
      { x: 0.52, y: 0.04, t: 0.2, b: 0.075, w: 0.245, brow: 0.14 }, { x: 0.66, y: 0.01, t: 0.155, b: 0.07, w: 0.21 },
      { x: 0.82, y: 0.0, t: 0.16, b: 0.07, w: 0.2 }, { x: 0.98, y: 0.005, t: 0.2, b: 0.07, w: 0.215, brow: 0.1 },
      { x: 1.1, y: 0.01, t: 0.21, b: 0.066, w: 0.205, brow: 0.16 }, { x: 1.2, y: 0.0, t: 0.15, b: 0.058, w: 0.15 },
      { x: 1.26, y: -0.02, t: 0.012, b: 0.012, w: 0.012 },
    ]), headMat);
    add(this.jaw, loft([
      { x: -0.12, y: 0, t: 0.01, b: 0.01, w: 0.01 }, { x: 0.0, y: -0.02, t: 0.07, b: 0.13, w: 0.29, sq: 0.8 }, { x: 0.3, y: -0.02, t: 0.05, b: 0.115, w: 0.255 },
      { x: 0.68, y: -0.01, t: 0.04, b: 0.085, w: 0.19 }, { x: 0.96, y: 0.0, t: 0.035, b: 0.068, w: 0.155 }, { x: 1.1, y: 0.012, t: 0.03, b: 0.05, w: 0.115 },
      { x: 1.17, y: 0.02, t: 0.006, b: 0.006, w: 0.006 },
    ], 22), skin(1, [18, 12], 1));
    this.jaw.position.set(0.04, -0.1, 0);
    this.head.add(this.jaw);

    // Zähne: je Seite zwei Fangzähne oben, einer unten, dazu kleine Zähne.
    const cone = new THREE.ConeGeometry(1, 1, 7, 1); cone.translate(0, -0.5, 0); this.d.push(cone);   // Spitze zeigt nach −Y
    const ivory = skin(3, [1, 1]);
    const tooth = (parent: THREE.Object3D, x: number, y: number, z: number, len: number, r: number, up = false) => {
      const t = new THREE.Mesh(cone, ivory); t.position.set(x, y, z); t.scale.set(r, len, r);
      if (up) t.rotation.z = Math.PI;
      t.rotation.x = z > 0 ? -0.18 : 0.18;
      parent.add(t);
    };
    for (const s of [1, -1]) {
      tooth(this.head, 1.12, -0.045, s * 0.12, 0.19, 0.026); tooth(this.head, 0.96, -0.05, s * 0.155, 0.13, 0.022);
      for (let k = 0; k < 5; k++) tooth(this.head, 0.82 - k * 0.13, -0.055, s * (0.155 + k * 0.012), 0.065, 0.016);
      tooth(this.jaw, 1.0, 0.035, s * 0.1, 0.15, 0.023, true);
      for (let k = 0; k < 5; k++) tooth(this.jaw, 0.88 - k * 0.13, 0.04, s * (0.13 + k * 0.014), 0.055, 0.014, true);
    }

    // Geweih (verzweigt, an Blitze angelehnt), Barteln, Augen.
    const hornMat = skin(2, [1, 1]);
    const flowU = (side: number) => ({ uSide: { value: side }, uKind: { value: 2 }, uTile: { value: new THREE.Vector2(1, 1) }, uBellyAmt: { value: 0 } });
    const eyeGeo = new THREE.SphereGeometry(0.088, 20, 14); this.d.push(eyeGeo);
    const glowGeo = new THREE.PlaneGeometry(1, 1); this.d.push(glowGeo);
    const glowMat = new THREE.ShaderMaterial({ uniforms: this.eyeGlowU, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: EYEGLOW_FRAG, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.d.push(glowMat);
    for (const s of [1, -1]) {
      const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z * s);
      add(this.horns, taperTube([V(0.04, 0.27, 0.19), V(-0.3, 0.6, 0.33), V(-0.72, 0.8, 0.42), V(-1.2, 1.15, 0.42), V(-1.52, 1.68, 0.33)], 0.058, 0.006, 8, 18), hornMat);
      add(this.horns, taperTube([V(-0.3, 0.6, 0.33), V(-0.2, 0.9, 0.48), V(-0.27, 1.2, 0.56)], 0.042, 0.005), hornMat);
      add(this.horns, taperTube([V(-0.72, 0.8, 0.42), V(-0.95, 1.05, 0.62), V(-1.25, 1.18, 0.8)], 0.042, 0.005), hornMat);
      add(this.horns, taperTube([V(-1.2, 1.15, 0.42), V(-1.16, 1.5, 0.54), V(-1.0, 1.8, 0.57)], 0.034, 0.004), hornMat);
      add(this.horns, taperTube([V(-0.05, 0.12, 0.3), V(-0.4, 0.16, 0.52), V(-0.78, 0.3, 0.62)], 0.05, 0.005), hornMat);
      // Bartel
      const wg = taperTube([V(1.08, 0.0, 0.17), V(1.3, 0.05, 0.38), V(1.15, -0.2, 0.62), V(0.55, -0.42, 0.8), V(-0.45, -0.42, 0.9), V(-1.5, -0.18, 0.88)], 0.02, 0.003, 6, 30);
      const wm = mat(FLOW_VERT, SKIN_FRAG, {}, flowU(s)); wm.defines = { FLOW: '' };
      const whisker = add(this.head, wg, wm); whisker.frustumCulled = false;
      // Auge
      const em = mat(EYE_VERT, EYE_FRAG, {}, { uFwd: { value: new THREE.Vector3(0.42, 0.16, 0.89 * s).normalize() }, uUp: { value: new THREE.Vector3(0.25, 1, 0) } });
      const eye = new THREE.Mesh(eyeGeo, em); eye.position.copy(this.eyeLocal[s > 0 ? 0 : 1]); eye.scale.set(1.25, 0.95, 0.8);
      this.head.add(eye);
      const glow = new THREE.Mesh(glowGeo, glowMat); glow.frustumCulled = false; glow.renderOrder = 5;
      scene.add(glow); this.eyeGlow.push(glow);
    }
    this.head.add(this.horns);
    this.rig.add(this.head);

    // ── Flügel: zwei Seiten, je vier Sektoren Flughaut plus Armdreieck ──
    const perWing = 4 * SU * FV + 3;
    this.wingPos = new Float32Array(perWing * 2 * 3);
    const wuv = new Float32Array(perWing * 2 * 2); const widx: number[] = [];
    for (let w = 0; w < 2; w++) {
      const base = w * perWing;
      for (let k = 0; k < 4; k++) for (let a = 0; a < SU; a++) for (let v = 0; v < FV; v++) {
        const i = base + (k * SU + a) * FV + v;
        wuv[i * 2] = (k + a / (SU - 1)) / 4; wuv[i * 2 + 1] = v / (FV - 1);
        if (a < SU - 1 && v < FV - 1) { const b = i + FV; widx.push(i, b, i + 1, i + 1, b, b + 1); }
      }
      const t = base + 4 * SU * FV;
      wuv.set([0.9, 0, 0.9, 0.3, 0.95, 0.1], t * 2);
      widx.push(t, t + 1, t + 2);
    }
    this.wingGeo = new THREE.BufferGeometry();
    this.wingGeo.setAttribute('position', new THREE.BufferAttribute(this.wingPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.wingGeo.setAttribute('uv', new THREE.BufferAttribute(wuv, 2));
    this.wingGeo.setIndex(widx);
    this.d.push(this.wingGeo);
    const wings = new THREE.Mesh(this.wingGeo, mat(WING_VERT, WING_FRAG, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    wings.frustumCulled = false; wings.renderOrder = 2;
    this.rig.add(wings);

    // ── Gliedmaßen (instanziert): Segmente, Gelenkkugeln, Klauen ──
    const inst = (g: THREE.BufferGeometry, count: number, kinds: (i: number) => number, tile: [number, number]) => {
      const k = new Float32Array(count);
      for (let i = 0; i < count; i++) k[i] = kinds(i);
      g.setAttribute('aKind', new THREE.InstancedBufferAttribute(k, 1));
      this.d.push(g);
      const m = new THREE.InstancedMesh(g, skin(1, tile, 0, { defines: { INSTANCED: '' } }), count);
      m.frustumCulled = false; this.rig.add(m);
      return m;
    };
    const cyl = new THREE.CylinderGeometry(0.7, 1, 1, 10, 1); cyl.rotateZ(-Math.PI / 2); cyl.translate(0.5, 0, 0);
    const WING_LIMBS = 2 * (2 + 4 * 3), LEG_LIMBS = 4 * (3 + 4 * 2);
    this.limbs = inst(cyl, WING_LIMBS + LEG_LIMBS, (i) => (i < WING_LIMBS ? 2 : 1), [7, 10]);
    this.knobs = inst(new THREE.SphereGeometry(1, 12, 9), 4 * 3 + 4, (i) => (i < 4 ? 2 : 1), [5, 8]);
    const clawG = new THREE.ConeGeometry(1, 1, 7, 1); clawG.rotateZ(-Math.PI / 2); clawG.translate(0.5, 0, 0);
    this.claws = inst(clawG, 4 * 4 + 2, () => 3, [1, 1]);

    // ── Mähne, Rückenkamm, Schweifquaste ──
    const blade = bladeGeometry(); this.d.push(blade);
    const Z = new THREE.Vector3(0, 0, 1);
    // Halskrause hinter dem Schädel
    for (let k = 0; k < 22; k++) {
      const a = -2.5 + (k / 21) * 5.0;
      const dir = new THREE.Vector3(-0.9, Math.cos(a) * 0.6, Math.sin(a) * 0.6);
      const tangent = new THREE.Vector3(0, -Math.sin(a), Math.cos(a));
      this.maneDefs.push({ joint: -1, off: new THREE.Vector3(-0.22 - (k % 2) * 0.1, 0.05 + Math.cos(a) * 0.24, Math.sin(a) * 0.3), q: orient(dir, tangent), size: 0.75 + ((k * 7) % 5) * 0.11, grow: 0.5 });
    }
    // Brauen und Kinnbart
    for (const s of [1, -1]) for (let k = 0; k < 3; k++)
      this.maneDefs.push({ joint: -1, off: new THREE.Vector3(0.44 - k * 0.1, 0.3 + k * 0.012, s * (0.2 + k * 0.03)), q: orient(new THREE.Vector3(-0.8, 0.6, s * 0.25), new THREE.Vector3(0, 0.3, s)), size: 0.3 + k * 0.07, grow: 0.3 });
    for (let k = 0; k < 7; k++)
      this.maneDefs.push({ joint: -2, off: new THREE.Vector3(0.75 - k * 0.11, -0.1, ((k % 3) - 1) * 0.07), q: orient(new THREE.Vector3(-0.75, -0.65, ((k % 3) - 1) * 0.25), Z), size: 0.2 + (k % 2) * 0.1, grow: 0.4 });
    // Rückenkamm
    const crestDir = new THREE.Vector3(-0.5, 0.86, 0);
    for (let i = 1; i < N - 5; i++) {
      const t = i / (N - 1);
      const size = (i < ROOT ? 0.52 : lerp(0.44, 0.2, smooth(clamp((t - 0.2) / 0.6)))) * (0.82 + 0.36 * ((i * 13) % 3) / 2);
      this.maneDefs.push({ joint: i, off: new THREE.Vector3(0, 0.93, 0), q: orient(crestDir, Z), size, grow: 0.55 });
    }
    // Flankenhaar: Lichtsträhnen entlang beider Seiten, wie beim Drachen der App
    for (let i = ROOT - 6; i < N - 8; i += 2) for (const s of [1, -1]) {
      const t = i / (N - 1);
      this.maneDefs.push({ joint: i, off: new THREE.Vector3(0, -0.25 + ((i * 5) % 3) * 0.2, s * 0.9), q: orient(new THREE.Vector3(-0.86, -0.12 + ((i * 3) % 4) * 0.1, s * 0.42), new THREE.Vector3(0, 1, 0)), size: lerp(0.5, 0.24, clamp(t * 1.2)) * (0.8 + ((i * 11) % 4) * 0.12), grow: 0.45 });
    }
    // Schweifquaste
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2;
      this.maneDefs.push({ joint: N - 1, off: new THREE.Vector3(0, 0, 0), q: orient(new THREE.Vector3(-1, Math.cos(a) * 0.42, Math.sin(a) * 0.42), new THREE.Vector3(0, -Math.sin(a), Math.cos(a))), size: 0.5 + (k % 3) * 0.13, grow: 0.5 });
    }
    // Ellbogenbüschel an den vier Beinen
    for (const j of [FL, HL]) for (const s of [1, -1])
      this.maneDefs.push({ joint: j, off: new THREE.Vector3(-0.4, -0.75, s * 0.9), q: orient(new THREE.Vector3(-0.8, 0.3, s * 0.4), new THREE.Vector3(0, 0, 1)), size: 0.3, grow: 0.4 });
    const ph = new Float32Array(this.maneDefs.length);
    for (let i = 0; i < ph.length; i++) ph[i] = (i * 0.618) % 1;
    blade.setAttribute('aPhase', new THREE.InstancedBufferAttribute(ph, 1));
    this.mane = new THREE.InstancedMesh(blade, mat(MANE_VERT, MANE_FRAG, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), this.maneDefs.length);
    this.mane.frustumCulled = false; this.mane.renderOrder = 3;
    this.rig.add(this.mane);

    // ── Sternbild: Punkte auf und knapp über dem Körper, verbunden durch feine Linien ──
    const rand = () => { this.rnd = (this.rnd * 16807) % 2147483647; return this.rnd / 2147483647; };
    const stars = this.starDefs;
    for (const s of [1, -1]) {
      for (const [x, y, z] of [[-1.52, 1.68, 0.33], [-0.27, 1.2, 0.56], [-1.25, 1.18, 0.8], [-1.0, 1.8, 0.57], [-0.78, 0.3, 0.62], [-0.72, 0.8, 0.42]])
        stars.push({ joint: -1, a: 0, r: 0, off: new THREE.Vector3(x, y, z * s), horn: true });
      stars.push({ joint: -1, a: 0, r: 0, off: new THREE.Vector3(0.44, 0.33, 0.2 * s) }, { joint: -1, a: 0, r: 0, off: new THREE.Vector3(1.1, 0.2, 0.14 * s) }, { joint: -1, a: 0, r: 0, off: new THREE.Vector3(0.1, 0.1, 0.4 * s) });
    }
    stars.push({ joint: -1, a: 0, r: 0, off: new THREE.Vector3(1.28, 0, 0) }, { joint: -1, a: 0, r: 0, off: new THREE.Vector3(0.75, 0.24, 0) });
    const step = detail >= 0.9 ? 1 : 2;
    for (let i = 1; i < N - 1; i += step) {
      const k = i < N - 14 ? 2 : 1;
      for (let j = 0; j < k; j++) stars.push({ joint: i, a: rand() * Math.PI * 2, r: 1.0 + rand() * rand() * 0.55 });
    }
    const K = stars.length;
    this.starPos = new Float32Array(K * 3);
    const sSize = new Float32Array(K), sPh = new Float32Array(K);
    for (let i = 0; i < K; i++) { sSize[i] = (0.15 + 0.34 * Math.pow(rand(), 2.2)) * (stars[i].horn ? 0.8 : 1); sPh[i] = rand(); }
    this.starGeo = new THREE.BufferGeometry();
    this.starGeo.setAttribute('position', new THREE.BufferAttribute(this.starPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.starGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
    this.starGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPh, 1));
    const add2 = <T extends THREE.Object3D>(o: T, parent: THREE.Object3D, order: number) => { o.frustumCulled = false; o.renderOrder = order; parent.add(o); return o; };
    const lightMat = (vert: string, frag: string, uni: Record<string, THREE.IUniform>) => { const m = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: uni, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }); this.d.push(m); return m; };
    this.d.push(this.starGeo);
    add2(new THREE.Points(this.starGeo, lightMat(STAR_VERT, STAR_FRAG, this.lightU)), this.rig, 6);
    // Verbindungen: jeweils zu den nächsten Punkten der Reihe, dazu einzelne weitere Brücken.
    const la: number[] = [];
    for (let i = 0; i < K - 1; i++) {
      const push = (j: number, alpha: number) => { if (j < K && stars[i].joint >= 0 === stars[j].joint >= 0) { this.linkIdx.push(i, j); la.push(alpha, alpha); } };
      push(i + 1, 0.3 + rand() * 0.3);
      if (rand() < 0.55) push(i + 2, 0.14 + rand() * 0.2);
      if (rand() < 0.2) push(i + 5, 0.1 + rand() * 0.12);
    }
    this.linkPos = new Float32Array(this.linkIdx.length * 3);
    this.linkGeo = new THREE.BufferGeometry();
    this.linkGeo.setAttribute('position', new THREE.BufferAttribute(this.linkPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.linkGeo.setAttribute('aA', new THREE.Float32BufferAttribute(la, 1));
    this.d.push(this.linkGeo);
    add2(new THREE.LineSegments(this.linkGeo, lightMat(LINK_VERT, LINK_FRAG, this.linkU)), this.rig, 5);

    // ── Sternenstaub (nur die Hauptgestalt) ──
    if (!ghost) {
      const M = Math.round(170 * detail);
      this.trailPos = new Float32Array(M * 3); this.trailBirth = new Float32Array(M).fill(-100);
      const seed = new Float32Array(M * 3);
      for (let i = 0; i < seed.length; i++) seed[i] = rand();
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3).setUsage(THREE.DynamicDrawUsage));
      tg.setAttribute('aBirth', new THREE.BufferAttribute(this.trailBirth, 1).setUsage(THREE.DynamicDrawUsage));
      tg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
      this.d.push(tg);
      this.trail = add2(new THREE.Points(tg, lightMat(TRAIL_VERT, TRAIL_FRAG, this.trailU)), scene, 6);
    }

    this.group.add(this.rig);
    scene.add(this.group);
  }

  private limb(a: THREE.Vector3, b: THREE.Vector3, thick: number) {
    this.v3.subVectors(b, a);
    const len = this.v3.length();
    this.q1.setFromUnitVectors(X, this.v3.divideScalar(len || 1));
    this.m4.compose(a, this.q1, this.sc.set(len, thick, thick));
    this.limbs.setMatrixAt(this.limbIdx++, this.m4);
  }
  private knob(p: THREE.Vector3, r: number) {
    this.m4.compose(p, this.q1.identity(), this.sc.setScalar(r));
    this.knobs.setMatrixAt(this.knobIdx++, this.m4);
  }
  private claw(p: THREE.Vector3, dir: THREE.Vector3, len: number, r: number) {
    this.q1.setFromUnitVectors(X, this.v3.copy(dir).normalize());
    this.m4.compose(p, this.q1, this.sc.set(len, r, r));
    this.claws.setMatrixAt(this.clawIdx++, this.m4);
  }

  update(d: DragonState, dt: number, time: number, env: { colA: readonly number[]; colB: readonly number[]; colC: readonly number[] }, cam: THREE.PerspectiveCamera, px = 800) {
    const shown = d.vis > 0.01 && d.scale > 0.001;
    this.group.visible = shown;
    if (this.trail) { this.trail.visible = shown; if (!shown && this.primed) { this.trailBirth.fill(-100); this.trail.geometry.attributes.aBirth.needsUpdate = true; } }
    for (const g of this.eyeGlow) g.visible = shown;
    if (!shown) { this.primed = false; return; }
    const m = clamp(d.maturity);
    const speed = clamp(d.speed, 0, 1.6);
    this.flap += dt * d.flapRate * Math.PI * 2;
    this.swim += dt * (0.55 + speed * 2.3);
    const p = this.flap, calm = 1 - 0.85 * d.slump;
    const amp = d.flapAmp * 0.78 * (1 - d.hold);

    // Nachlaufende Größen: Kopf folgt dem Blickziel weich, der Körper legt sich in die Kurve.
    if (!this.primed || dt <= 0) { this.lagYaw = d.headYaw; this.lagPitch = d.headPitch; this.lastYaw = d.yaw; this.turn = 0; this.primed = true; }
    else {
      this.lagYaw = damp(this.lagYaw, d.headYaw, 5, dt); this.lagPitch = damp(this.lagPitch, d.headPitch, 5, dt);
      let dy = d.yaw - this.lastYaw; if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2;
      this.turn = damp(this.turn, clamp(dy / dt, -2.2, 2.2), 3, dt); this.lastYaw = d.yaw;
    }
    // Blinzeln
    if (dt > 0) {
      this.blinkAt -= dt;
      if (this.blinkAt < 0) { this.blink = 1; this.blinkAt = 2.6 + ((time * 7.3) % 3.4); }
      this.blink = Math.max(0, this.blink - dt * 7);
    }
    const open = clamp(d.eyes) * (1 - Math.sin(Math.min(1, this.blink) * Math.PI) * 0.96) * (1 - 0.45 * d.slump);

    // Farben: Dimension, Reife, Lebenskraft.
    const u = this.u;
    u.uBack.value.set(lerp(0.015, 0.0, d.tone), lerp(0.36, 0.42, d.tone), lerp(0.27, 0.24, d.tone));
    u.uBelly.value.set(lerp(0.42, 0.86, 0.3 + 0.7 * m), lerp(0.66, 0.74, m), lerp(0.5, 0.36, m));
    u.uGold.value.set(0.96, 0.76, 0.36);
    u.uGlow.value.set(lerp(0.16, 0.1, d.tone), 1, lerp(0.5, 0.42, d.tone));
    if (d.warm > 0) {
      const w = d.warm, b = u.uBack.value, g = u.uGlow.value;
      b.set(lerp(b.x, 0.36, w), lerp(b.y, 0.17, w), lerp(b.z, 0.03, w));
      g.set(lerp(g.x, 1, w), lerp(g.y, 0.72, w), lerp(g.z, 0.34, w));
    }
    u.uAmbA.value.set(env.colB[0] * 0.55 + env.colA[0] * 0.35 + 0.1, env.colB[1] * 0.55 + env.colA[1] * 0.35 + 0.11, env.colB[2] * 0.55 + env.colA[2] * 0.35 + 0.15);
    u.uAmbB.value.set(env.colA[0] * 0.35 + 0.03, env.colA[1] * 0.35 + 0.035, env.colA[2] * 0.35 + 0.06);
    u.uRim.value.set(env.colC[0] * 0.45 + u.uGlow.value.x * 0.55, env.colC[1] * 0.45 + 0.55, env.colC[2] * 0.45 + u.uGlow.value.z * 0.55);
    u.uVit.value = d.vitality; u.uEnergy.value = d.energy * d.vis; u.uTime.value = time; u.uLit.value = d.lit * d.vis;
    u.uGoldAmt.value = clamp(m * (0.35 + 0.65 * d.vitality) * (1 - 0.8 * d.hurt));
    u.uSheen.value = d.sheen; u.uPulse.value = d.pulse; u.uHurt.value = d.hurt; u.uWind.value = speed; u.uOpen.value = open;
    u.uLook.value = clamp(this.lagYaw - d.headYaw, -1, 1) * 1.5 + Math.sin(time * 0.37) * 0.25 * (1 - speed * 0.5);

    // Gesamtlage und Flugreaktion des Körpers.
    this.group.position.set(d.pos[0], d.pos[1], d.pos[2]);
    this.e1.set(d.roll - this.turn * 0.22, d.yaw, d.pitch, 'YZX');
    this.group.quaternion.setFromEuler(this.e1);
    this.group.scale.setScalar(d.scale * smooth(clamp(d.vis * 1.5)));
    const wob = d.wobble;
    this.rig.position.set(0, -Math.cos(p) * amp * 0.16 + wob * 0.12 * Math.sin(time * 3.1), wob * 0.08 * Math.sin(time * 2.3));
    this.rig.rotation.set(wob * 0.16 * Math.sin(time * 2.7), 0, Math.sin(p) * amp * 0.035 + wob * 0.07 * Math.sin(time * 3.7));

    // ── Wirbelsäule: absolute Winkel je Gelenk relativ zum Brustkorb ──
    const jp = this.jp, jq = this.jq;
    jp[ROOT].set(0, 0, 0); jq[ROOT].identity();
    const waveA = d.wave * calm * (0.5 - 0.12 * speed);
    for (let i = ROOT - 1; i >= 0; i--) {
      const t = (ROOT - i) / ROOT;
      const w = t * t;
      const pitch = d.arch * 0.5 * Math.sin(t * Math.PI) * (1 - 0.5 * d.slump) + this.lagPitch * w - d.slump * 0.5 * t
        + waveA * 0.16 * Math.sin(this.swim - 1.1 + t * 1.6) * t + wob * 0.06 * Math.sin(time * 4.3 + i * 0.5) * t;
      const yaw = this.lagYaw * w + waveA * 0.12 * Math.sin(this.swim * 0.63 + 1.3 + t * 1.2) * t + this.turn * 0.12 * t;
      this.e1.set(0, yaw, pitch, 'YZX');
      jq[i].setFromEuler(this.e1);
      jp[i].copy(this.v1.set(SEG, 0, 0).applyQuaternion(jq[i])).add(jp[i + 1]);
    }
    const segT = SEG * lerp(0.82, 1, m);
    const tailN = N - 1 - ROOT;
    for (let i = ROOT + 1; i < N; i++) {
      const t = (i - ROOT) / tailN;
      const envl = smooth(clamp(t / 0.22)) * (0.55 + 0.45 * t);
      const pitch = waveA * envl * Math.sin(this.swim - t * 9.5) + waveA * 0.3 * envl * Math.sin(this.swim * 1.7 - t * 17 + 2)
        - d.slump * 0.55 * t + d.legs * 0.1 * Math.sin(t * Math.PI) + wob * 0.06 * Math.sin(time * 3.3 + t * 9);
      const yaw = waveA * 0.55 * envl * Math.sin(this.swim * 0.63 - t * 5.5 + 1.3) + d.curl * 2.7 * Math.pow(t, 1.4) + (d.bend - this.turn * 0.3) * 1.3 * t;
      this.e1.set(d.curl * 0.3 * t, -yaw, -pitch, 'YZX');
      jq[i].setFromEuler(this.e1);
      jp[i].copy(this.v1.set(-segT, 0, 0).applyQuaternion(jq[i])).add(jp[i - 1]);
    }
    // Körperringe (mit leichter Atmung im Ruhezustand)
    const pos = this.bodyPos, nrm = this.bodyNrm;
    const young = 1 + 0.16 * (1 - m);
    const breath = 1 + 0.03 * Math.sin(time * 1.5) * (1 - clamp(speed)) * (1 - 0.4 * d.slump);
    for (let i = 0; i < N; i++) {
      const tt = i / (N - 1);
      const chest = Math.exp(-Math.pow((tt - 0.19) / 0.09, 2));
      const r = radius(tt) * (i < ROOT ? young : 1) * (1 + (breath - 1) * chest * 3) * (1 - 0.1 * d.hurt * chest);
      for (let j = 0; j <= RAD; j++) {
        const a = (j / RAD) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const ridge = 1 + 0.07 * Math.exp(-Math.pow((a > Math.PI ? a - Math.PI * 2 : a) / 0.3, 2));
        this.v1.set(0, ca * (ca > 0 ? 1.04 * ridge : 0.94), sa * 0.9).applyQuaternion(jq[i]);
        const o = (i * (RAD + 1) + j) * 3;
        pos[o] = jp[i].x + this.v1.x * r; pos[o + 1] = jp[i].y + this.v1.y * r; pos[o + 2] = jp[i].z + this.v1.z * r;
        this.v2.set(0, ca, sa).applyQuaternion(jq[i]);
        nrm[o] = this.v2.x; nrm[o + 1] = this.v2.y; nrm[o + 2] = this.v2.z;
      }
    }
    this.body.attributes.position.needsUpdate = true; this.body.attributes.normal.needsUpdate = true;

    // ── Kopf ──
    const hs = lerp(1.5, 1.24, m);
    this.head.position.copy(this.v1.set(SEG * 0.5, 0, 0).applyQuaternion(jq[0])).add(jp[0]);
    this.head.quaternion.copy(jq[0]);
    this.head.scale.setScalar(hs);
    this.jaw.rotation.z = -d.jaw * 0.62 - 0.035 - 0.02 * Math.sin(time * 1.5) * (1 - clamp(speed));
    this.horns.scale.setScalar(lerp(0.34, 1, m));

    // ── Flügel ──
    this.limbIdx = 0; this.knobIdx = 0; this.clawIdx = 0;
    const ws = lerp(0.66, 1, m);
    const rC = radius(WJ / (N - 1));
    const wp = this.wingPos;
    const perWing = 4 * SU * FV + 3;
    const fingers = this.fingers;
    for (let w = 0; w < 2; w++) {
      const s = w === 0 ? 1 : -1;
      const ph = p + (w === 0 ? wob * 0.55 * Math.sin(time * 1.3) : 0);
      const a2 = amp * (1 + (w === 0 ? wob * 0.25 * Math.sin(time * 2.1) : 0));
      const up = Math.max(0, Math.cos(ph));
      const sp = clamp(d.spread * (1 - 0.22 * up * a2));
      const base = 0.12 + d.hold * 0.36 - d.slump * 0.6;
      const shoulder = this.v2.set(SEG * 0.4, rC * 0.62, s * rC * 0.62).applyQuaternion(jq[WJ]).add(jp[WJ]).clone();
      const span = 4.7 * ws;
      // Punkt der Flügelebene (sx = Spannweite, cx = nach hinten) → Raum, mit nachfederndem Schlag.
      const place = (sx: number, cx: number, out: THREE.Vector3) => {
        const dist = clamp(sx / span, 0, 1.2);
        const wave = Math.sin(ph - dist * 1.0 + 0.4 * Math.sin(ph - dist * 1.0));
        const phi = base * (0.4 + dist) + a2 * wave * (0.35 + 0.9 * dist);
        const twist = a2 * 0.22 * Math.cos(ph - dist * 0.6);
        const th = -s * phi;
        const y0 = -cx * twist, z0 = s * sx;
        out.set(-cx, y0 * Math.cos(th) - z0 * Math.sin(th), y0 * Math.sin(th) + z0 * Math.cos(th)).applyQuaternion(jq[WJ]).add(shoulder);
        return out;
      };
      const D = Math.PI / 180;
      const aU = lerp(80, -16, sp) * D, aF = lerp(-152, 8, sp) * D;
      const eS = Math.cos(aU) * 0.86 * ws, eC = Math.sin(aU) * 0.86 * ws;
      const wS = eS + Math.cos(aF) * 1.02 * ws, wC = eC + Math.sin(aF) * 1.02 * ws;
      const E = place(eS, eC, new THREE.Vector3()), W = place(wS, wC, new THREE.Vector3());
      this.limb(shoulder, E, 0.07 * ws); this.limb(E, W, 0.055 * ws);
      this.knob(E, 0.06 * ws); this.knob(W, 0.05 * ws);
      const openA = [-14, 20, 54, 90], fold = [96, 101, 106, 112], len = [2.7, 3.3, 3.05, 2.5];
      for (let f = 0; f < 4; f++) {
        const ang = lerp(fold[f], openA[f], sp) * D;
        const L = len[f] * ws * (0.7 + 0.3 * sp), curv = 0.5 * ws;
        const dS = Math.cos(ang), dC = Math.sin(ang);
        for (let v = 0; v < FV; v++) {
          const t = v / (FV - 1);
          fingers[f][v] = place(wS + dS * L * t, wC + dC * L * t + dS * curv * t * t, fingers[f][v] ?? new THREE.Vector3());
        }
        for (let b = 0; b < 3; b++) this.limb(fingers[f][b * 2], fingers[f][b * 2 + 2], lerp(0.036, 0.011, b / 2) * ws);
      }
      // Daumenklaue am Handgelenk
      this.claw(W, this.v4.subVectors(W, E).add(this.v1.set(0, 0.3, 0)), 0.24 * ws, 0.035 * ws);
      // Körperkante der Flughaut (Schulter → Flanke)
      const hipJ = WJ + 12;
      const hip = this.v2.set(0, 0, s * radius(hipJ / (N - 1)) * 0.6).applyQuaternion(jq[hipJ]).add(jp[hipJ]).clone();
      for (let v = 0; v < FV; v++) fingers[4][v] = (fingers[4][v] ?? new THREE.Vector3()).lerpVectors(shoulder, hip, v / (FV - 1));
      const off = w * perWing;
      for (let k = 0; k < 4; k++) for (let a = 0; a < SU; a++) {
        const ua = a / (SU - 1);
        const scallop = 1 - (k === 3 ? 0.26 : 0.17) * Math.sin(Math.PI * ua);
        for (let v = 0; v < FV; v++) {
          const tv = (v / (FV - 1)) * scallop * (FV - 1);
          const i0 = Math.min(FV - 2, Math.floor(tv)), fr = tv - i0;
          this.v1.lerpVectors(fingers[k][i0], fingers[k][i0 + 1], fr);
          this.v3.lerpVectors(fingers[k + 1][i0], fingers[k + 1][i0 + 1], fr);
          this.v1.lerp(this.v3, ua);
          const o = (off + (k * SU + a) * FV + v) * 3;
          wp[o] = this.v1.x; wp[o + 1] = this.v1.y; wp[o + 2] = this.v1.z;
        }
      }
      const t0 = (off + 4 * SU * FV) * 3;
      wp.set([shoulder.x, shoulder.y, shoulder.z, W.x, W.y, W.z, E.x, E.y, E.z], t0);
    }
    this.wingGeo.attributes.position.needsUpdate = true;

    // ── Beine ──
    const L = clamp(d.legs);
    for (const [joint, front] of [[FL, true], [HL, false]] as const) for (const s of [1, -1]) {
      const r = radius(joint / (N - 1));
      const q = jq[joint];
      const sway = (1 - L) * 0.12 * Math.sin(this.swim * 1.1 + (front ? 0 : 2) + s);
      const hipP = this.v1.set(0, -r * 0.45, s * r * 0.78).applyQuaternion(q).add(jp[joint]).clone();
      const dirU = this.v2.set(lerp(-0.72 + sway, front ? 0.2 : 0.08, L), lerp(-0.5, -1, L), s * lerp(0.3, 0.5, L)).normalize().applyQuaternion(q).clone();
      const knee = hipP.clone().addScaledVector(dirU, r * 1.85);
      const dirL = this.v2.set(lerp(0.62 - sway, front ? -0.12 : 0.28, L), lerp(-0.62, -1, L), s * 0.04).normalize().applyQuaternion(q).clone();
      const ankle = knee.clone().addScaledVector(dirL, r * 1.6);
      const dirF = this.v2.set(lerp(0.7, 0.92, L), lerp(-0.7, -0.38, L), s * 0.08).normalize().applyQuaternion(q).clone();
      const foot = ankle.clone().addScaledVector(dirF, r * 0.6);
      this.limb(hipP, knee, r * 0.5); this.limb(knee, ankle, r * 0.34); this.limb(ankle, foot, r * 0.26);
      this.knob(hipP, r * 0.52); this.knob(knee, r * 0.37); this.knob(ankle, r * 0.27);
      for (let c = 0; c < 4; c++) {
        const back = c === 3;
        const fan = back ? 0 : (c - 1) * 0.5;
        const d1 = this.v2.set(back ? -0.7 : Math.cos(fan), lerp(-0.45, -0.1, L), back ? s * 0.1 : Math.sin(fan) + s * 0.1).normalize().applyQuaternion(q).clone();
        const mid = foot.clone().addScaledVector(d1, r * (back ? 0.45 : 0.72));
        const d2 = this.v2.set(back ? -0.5 : Math.cos(fan) * 0.75, lerp(-0.95, -0.6, L), back ? 0 : Math.sin(fan) * 0.75).normalize().applyQuaternion(q).clone();
        const tip = mid.clone().addScaledVector(d2, r * 0.5);
        this.limb(foot, mid, r * 0.16); this.limb(mid, tip, r * 0.12);
        this.claw(tip, this.v4.copy(d2).add(this.v3.set(0, -0.5, 0).applyQuaternion(q)), r * 0.72, r * 0.1);
      }
    }
    this.limbs.instanceMatrix.needsUpdate = true; this.knobs.instanceMatrix.needsUpdate = true; this.claws.instanceMatrix.needsUpdate = true;

    // ── Mähne ──
    const defs = this.maneDefs;
    for (let i = 0; i < defs.length; i++) {
      const def = defs[i];
      if (def.joint < 0) {
        this.v1.copy(def.off);
        if (def.joint === -2) this.v1.applyAxisAngle(Y, 0).add(this.jaw.position);
        this.v1.multiplyScalar(hs).applyQuaternion(this.head.quaternion).add(this.head.position);
        this.q2.copy(this.head.quaternion).multiply(def.q);
      } else {
        const r = radius(def.joint / (N - 1));
        this.v1.copy(def.off).multiplyScalar(r).applyQuaternion(jq[def.joint]).add(jp[def.joint]);
        this.q2.copy(jq[def.joint]).multiply(def.q);
      }
      const sz = def.size * 1.35 * lerp(def.grow, 1, m) * (0.7 + 0.3 * d.vitality) * (1 - 0.3 * d.slump);
      this.m4.compose(this.v1, this.q2, this.sc.setScalar(sz));
      this.mane.setMatrixAt(i, this.m4);
    }
    this.mane.instanceMatrix.needsUpdate = true;

    // ── Sternbild ──
    const sp = this.starPos, sd = this.starDefs;
    const hornS = lerp(0.34, 1, m);
    for (let i = 0; i < sd.length; i++) {
      const def = sd[i];
      if (def.joint < 0) {
        this.v1.copy(def.off!); if (def.horn) this.v1.multiplyScalar(hornS);
        this.v1.multiplyScalar(hs).applyQuaternion(this.head.quaternion).add(this.head.position);
      } else {
        const r = radius(def.joint / (N - 1)) * def.r;
        this.v1.set(0, Math.cos(def.a) * r, Math.sin(def.a) * r * 0.9).applyQuaternion(jq[def.joint]).add(jp[def.joint]);
      }
      sp[i * 3] = this.v1.x; sp[i * 3 + 1] = this.v1.y; sp[i * 3 + 2] = this.v1.z;
    }
    const lp = this.linkPos, li = this.linkIdx;
    for (let i = 0; i < li.length; i++) { const o = li[i] * 3; lp[i * 3] = sp[o]; lp[i * 3 + 1] = sp[o + 1]; lp[i * 3 + 2] = sp[o + 2]; }
    this.starGeo.attributes.position.needsUpdate = true; this.linkGeo.attributes.position.needsUpdate = true;
    const lu = this.lightU;
    const li2 = d.vis * (0.3 + 0.7 * d.energy) * (0.45 + 0.55 * d.vitality) * (1 - 0.35 * d.hurt);
    lu.uI.value = li2 * (this.u.uGhost.value ? 0.5 : 1); this.linkU.uI.value = li2 * 0.42 * (this.u.uGhost.value ? 0.5 : 1);
    lu.uTime.value = time; lu.uS.value = d.scale; lu.uPx.value = px * 0.5 * cam.projectionMatrix.elements[5];
    lu.uCol.value.copy(u.uGlow.value);
    if (this.u.uGhost.value) lu.uCol.value.set(0.62, 0.72, 1.0);

    // ── Augenleuchten (auch in völliger Dunkelheit sichtbar) ──
    this.group.updateMatrixWorld(true);
    // ── Sternenstaub: löst sich im Flug vom Körper, vor allem vom hinteren Teil ──
    if (this.trail && dt > 0) {
      const rand = () => { this.rnd = (this.rnd * 16807) % 2147483647; return this.rnd / 2147483647; };
      this.trailDebt += dt * (3 + 46 * clamp(speed)) * d.energy * d.vis * (0.3 + 0.7 * d.vitality) * (this.trailBirth.length / 170);
      const M = this.trailBirth.length;
      let n = Math.min(8, Math.floor(this.trailDebt)); this.trailDebt -= n;
      while (n-- > 0) {
        const j = Math.min(N - 1, Math.floor(ROOT * 0.5 + Math.pow(rand(), 0.7) * (N - ROOT * 0.5)));
        const r = radius(j / (N - 1)) * (0.6 + rand() * 0.7), a = rand() * Math.PI * 2;
        this.v1.set(0, Math.cos(a) * r, Math.sin(a) * r).applyQuaternion(jq[j]).add(jp[j]).applyMatrix4(this.rig.matrixWorld);
        const k = this.trailNext; this.trailNext = (k + 1) % M;
        this.trailPos[k * 3] = this.v1.x; this.trailPos[k * 3 + 1] = this.v1.y; this.trailPos[k * 3 + 2] = this.v1.z;
        this.trailBirth[k] = time;
      }
      this.trail.geometry.attributes.position.needsUpdate = true; this.trail.geometry.attributes.aBirth.needsUpdate = true;
      this.trailU.uI.value = d.vis * (0.35 + 0.65 * d.energy);
    }
    this.eyeGlowU.uI.value = open * (0.25 + 0.9 * d.energy) * d.vis;
    this.eyeGlowU.uCol.value.copy(u.uGlow.value);
    for (let k = 0; k < 2; k++) {
      const g = this.eyeGlow[k];
      g.position.copy(this.eyeLocal[k]).applyMatrix4(this.head.matrixWorld);
      this.v1.copy(this.eyeLocal[k]).setX(0).setY(0).normalize().transformDirection(this.head.matrixWorld);
      const facing = this.v1.dot(this.v2.copy(cam.position).sub(g.position).normalize());
      g.visible = facing > -0.15 && this.eyeGlowU.uI.value > 0.01;
      g.quaternion.copy(cam.quaternion);
      g.scale.setScalar(d.scale * hs * 0.75 * smooth(clamp((facing + 0.15) / 0.5)));
    }
  }

  /** Position des Kopfes in Weltkoordinaten (z. B. für Blickführung). */
  headWorld(out: THREE.Vector3) { return this.head.getWorldPosition(out); }

  dispose() {
    this.d.forEach((x) => x.dispose());
    this.group.removeFromParent();
    for (const g of this.eyeGlow) g.removeFromParent();
    this.trail?.removeFromParent();
    void this.scene;
  }
}
