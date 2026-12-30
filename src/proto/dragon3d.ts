/**
 * Der Drache als echte 3D-Figur.
 *
 * Das Modell (assets/qwasar-drache.glb) liegt gestreckt auf der z-Achse: Schweif bei −z, Kopf bei +z, Rücken nach +y.
 * Es bekommt hier ein Rückgrat aus NS Punkten. Der Kopf wird geführt, der Körper folgt wie eine Kette; im Shader wird
 * jeder Punkt des Modells an seine Stelle des Rückgrats gesetzt. So schlängelt sich der ganze Körper räumlich durch
 * die Kurven, die der Kopf fliegt.
 *
 * Skelett (Gelenke mit Drehpunkt und Einflussbereich, am Modell vermessen):
 *  - Rückgrat: 48 Wirbel vom Schweif bis zum Nacken, der Kopf sitzt starr auf den vordersten.
 *  - Hals/Kopf: dreht und neigt sich um den Nacken (z = 0,62).
 *  - Kiefer: Unterkiefer samt Kinnbart klappt um das Kiefergelenk (z = 0,815, y = −0,03).
 *  - Vier Beine: je Hüfte und Knie, links und rechts versetzt wie im Modell.
 *  - Barteln und Mähne: wehen nach.
 *  - Augen: glühen und blinzeln (Lage z = 0,836, y = 0,012, x = ±0,034).
 *
 * Koordinaten nach außen: CSS-Pixel des Viewports (x nach rechts, y nach unten) plus Tiefe z in Pixeln (zur Kamera hin positiv).
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, NoColorSpace, PerspectiveCamera, Scene, ShaderMaterial, Texture, Vector2, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const NS = 48;
/** Anteil der Körperlänge, der als Kopf starr bleibt (Schnauze bis Nacken). */
const HEAD = 10;

const VERT = /* glsl */ `
uniform vec3 uP[${NS}]; uniform vec3 uN[${NS}];
uniform float uScale, uZ0, uLen, uTime, uJaw;
uniform vec2 uLegA[4]; uniform vec2 uLook;
varying vec2 vUv; varying vec3 vN; varying vec3 vL; varying float vS;
// Hüften (x, y, z) und Knie (y, z) der Beine: hinten rechts, hinten links, vorn rechts, vorn links.
const vec3 HIP[4] = vec3[4](vec3(0.075, -0.06, -0.19), vec3(-0.07, -0.06, -0.22), vec3(0.08, -0.06, 0.31), vec3(-0.088, -0.06, 0.335));
const vec2 KNEE[4] = vec2[4](vec2(-0.105, -0.15), vec2(-0.105, -0.205), vec2(-0.105, 0.325), vec2(-0.105, 0.4));
const vec2 JAW = vec2(-0.03, 0.815); const float NECK = 0.62;
// Drehung in der y-z-Ebene; positiver Winkel schwingt einen hängenden Punkt nach vorn bzw. hebt die Nase.
vec2 rotYZ(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c + v.y * s, v.y * c - v.x * s); }
void main() {
  float s = clamp((position.z - uZ0) / uLen, 0.0, 1.0);
  float f = (1.0 - s) * float(${NS - 1}); int i = min(int(floor(f)), ${NS - 2}); float t = f - float(i);
  vec3 P = mix(uP[i], uP[i + 1], t);
  vec3 Ta = normalize(uP[max(i - 1, 0)] - uP[i + 1]), Tb = normalize(uP[i] - uP[min(i + 2, ${NS - 1})]);
  vec3 T = normalize(mix(Ta, Tb, t));
  vec3 N = normalize(mix(uN[i], uN[i + 1], t));
  vec3 B = normalize(cross(N, T)); N = cross(T, B);
  vec3 q = position;
  vec3 r = position;
  // Beine: erst das Knie, dann die Hüfte.
  int li = (r.z > 0.1 ? 2 : 0) + (r.x < 0.0 ? 1 : 0);
  float inZ = r.z > 0.1 ? smoothstep(0.2, 0.24, r.z) * (1.0 - smoothstep(0.5, 0.54, r.z)) : smoothstep(-0.33, -0.29, r.z) * (1.0 - smoothstep(-0.06, -0.02, r.z));
  float lw = inZ * max(smoothstep(-0.062, -0.085, r.y), smoothstep(0.05, 0.07, abs(r.x)) * smoothstep(-0.03, -0.055, r.y)) * step(abs(r.x), 0.14);
  if (lw > 0.0) {
    float kw = smoothstep(KNEE[li].x + 0.012, KNEE[li].x - 0.012, r.y);
    vec2 v = rotYZ(q.yz - KNEE[li], uLegA[li].y * kw) + KNEE[li];
    v = rotYZ(v - HIP[li].yz, uLegA[li].x) + HIP[li].yz;
    q.yz = mix(q.yz, v, lw);
  }
  // Kiefer: Unterkiefer und Kinnbart klappen nach unten.
  float yL = -0.028 - 0.3 * (r.z - 0.82);
  float jw = smoothstep(0.8, 0.835, r.z) * smoothstep(yL + 0.002, yL - 0.012, r.y) * (1.0 - smoothstep(0.045, 0.06, abs(r.x)));
  q.yz = mix(q.yz, rotYZ(q.yz - JAW, -uJaw) + JAW, jw);
  // Barteln und Mähne wehen leicht.
  float hair = max(smoothstep(0.78, 0.86, s) * smoothstep(0.07, 0.15, abs(r.x) + max(r.y, 0.0) * 0.6), smoothstep(0.11, 0.15, abs(r.x)) * step(0.45, r.z));
  q.x += hair * 0.012 * sin(uTime * 3.1 + r.y * 30.0); q.y += hair * 0.012 * sin(uTime * 2.3 + r.x * 24.0 + r.z * 9.0);
  // Hals und Kopf: neigen und drehen um den Nacken.
  float hw = smoothstep(0.56, 0.7, r.z);
  vec3 hp = q - vec3(0.0, 0.0, NECK);
  hp.yz = rotYZ(hp.yz, uLook.y * hw);
  float yc = cos(uLook.x * hw), ys = sin(uLook.x * hw); hp.xz = vec2(hp.x * yc + hp.z * ys, hp.z * yc - hp.x * ys);
  q = hp + vec3(0.0, 0.0, NECK);
  vec3 world = P + (B * q.x + N * q.y + T * (q.z - r.z)) * uScale;
  vN = normalize(B * normal.x + N * normal.y + T * normal.z);
  vUv = uv; vS = s; vL = r;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;
const FRAG = /* glsl */ `
uniform sampler2D map; uniform float uTime, uAlpha, uSat, uGain, uGlow, uPulse, uStars, uEye; uniform vec3 uDeep, uBright, uRim;
varying vec2 vUv; varying vec3 vN; varying vec3 vL; varying float vS;
const vec3 LUM = vec3(0.299, 0.587, 0.114);
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 alb = texture2D(map, vUv).rgb; float l = dot(alb, LUM);
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  float dif = max(dot(n, normalize(vec3(0.35, 0.75, 0.55))), 0.0), back = max(dot(n, normalize(vec3(-0.5, -0.3, 0.4))), 0.0);
  float rim = pow(1.0 - abs(n.z), 3.2);
  // Die Bemalung des Modells liefert nur Hell und Dunkel (Schuppen, Mähne); die Farbe kommt aus der Welt des Drachen.
  vec3 body = mix(uDeep, uBright, smoothstep(0.18, 0.86, l));
  body = mix(vec3(dot(body, LUM)), body, 0.45 + 0.55 * uSat);
  vec3 col = body * (0.2 + 1.0 * dif + 0.3 * back) * uGain;
  // Schuppenkanten leuchten: helle Stellen der Bemalung glühen in der Lichtfarbe nach.
  col += uRim * smoothstep(0.5, 0.9, l) * 0.12 * uGlow;
  col += uRim * rim * 0.42 * uGlow;
  // Sternpunkte auf den Schuppen, wie im Sternbild-Drachen der App.
  vec2 g = vUv * 120.0; float h = hash(floor(g));
  float star = step(0.982, h) * smoothstep(0.42, 0.0, length(fract(g) - 0.5)) * (0.45 + 0.55 * sin(uTime * (1.5 + 4.0 * h) + h * 40.0));
  col += (uRim + 0.35) * star * uStars * 2.2;
  // Energie läuft vom Schweif zum Kopf.
  float band = pow(max(0.0, sin(6.2832 * (vS * 1.4 - uTime * 0.24))), 12.0);
  col += uRim * band * uPulse * (0.35 + rim * 0.9 + star);
  // Augen glühen.
  vec3 e1 = vL - vec3(0.035, 0.007, 0.838), e2 = vL - vec3(-0.035, 0.007, 0.838);
  float eye = exp(-dot(e1, e1) / 0.00011) + exp(-dot(e2, e2) / 0.00011);
  col = mix(col, vec3(1.0), clamp(eye * uEye, 0.0, 1.0)) + (uRim + 0.3) * eye * uEye * 1.4;
  gl_FragColor = vec4(col, uAlpha);
}`;
export type Dragon = ReturnType<Stage['add']>;
export type Stage = NonNullable<ReturnType<typeof createStage>>;

export function createStage(canvas: HTMLCanvasElement, modelUrl: string) {
  let renderer: WebGLRenderer;
  try { renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch { return null; }
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene(), FOV = 34;
  const camera = new PerspectiveCamera(FOV, 1, 10, 8000);
  let W = 1, H = 1, geometry: BufferGeometry | null = null, texture: Texture | null = null, z0 = -0.95, zlen = 1.9;
  const dragons: ReturnType<typeof make>[] = [];
  const tmp = new Vector3(), up = new Vector3(0, 1, 0);

  const ready = new GLTFLoader().loadAsync(modelUrl).then((gltf) => {
    let src: Mesh | null = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if ((o as Mesh).isMesh && !src) src = o as Mesh; });
    if (!src) throw new Error('Modell ohne Netz');
    const m = src as Mesh, g = m.geometry, n = g.attributes.position.count;
    // Das Modell ist platzsparend gespeichert (ganzzahlige Koordinaten); hier werden daraus echte Maße.
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), v = new Vector3();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m.matrixWorld); pos.set([v.x, v.y, v.z], i * 3);
      v.fromBufferAttribute(g.attributes.normal, i).normalize(); nor.set([v.x, v.y, v.z], i * 3);
      uv[i * 2] = g.attributes.uv.getX(i); uv[i * 2 + 1] = g.attributes.uv.getY(i);
    }
    const out = new BufferGeometry();
    out.setAttribute('position', new BufferAttribute(pos, 3)); out.setAttribute('normal', new BufferAttribute(nor, 3)); out.setAttribute('uv', new BufferAttribute(uv, 2));
    out.setIndex(g.index); out.computeBoundingBox();
    z0 = out.boundingBox!.min.z; zlen = out.boundingBox!.max.z - z0;
    geometry = out;
    texture = (m.material as unknown as { map: Texture }).map; texture.colorSpace = NoColorSpace;
    for (const d of dragons) d.build();
    return true;
  }).catch((e) => { console.warn('Qwasar: 3D-Modell nicht ladbar', e); return false; });

  const toWorld = (x: number, y: number, z: number, out: Vector3) => out.set(x - W / 2, H / 2 - y, z);

  function make() {
    const pts = Array.from({ length: NS }, () => new Vector3()), P = new Float32Array(NS * 3), Nf = new Float32Array(NS * 3);
    const dir = new Vector3(1, 0, 0), last = new Vector3(), head = new Vector3(), T = new Vector3(), N = new Vector3(0, 1, 0), L = new Vector3(), a = new Vector3(), b = new Vector3();
    let placed = false, body: Mesh | null = null;
    const shared = { uP: { value: P }, uN: { value: Nf }, uScale: { value: 1 }, uZ0: { value: z0 }, uLen: { value: zlen }, uTime: { value: 0 }, uJaw: { value: 0 }, uLook: { value: new Vector2() }, uLegA: { value: new Float32Array(8) },
      uAlpha: { value: 0 }, uGlow: { value: 1 }, uPulse: { value: 0 }, uRim: { value: new Vector3(0.4, 1, 0.82) } };
    const uBody = { ...shared, map: { value: null as Texture | null }, uSat: { value: 1 }, uGain: { value: 1 }, uStars: { value: 1 }, uEye: { value: 1 }, uDeep: { value: new Vector3() }, uBright: { value: new Vector3() } };
    const d = {
      /** Länge in Pixeln, Sichtbarkeit und Aussehen. */
      len: 400, alpha: 0, sat: 1, gain: 1, glow: 1, pulse: 0, stars: 1, deep: [0.0, 0.13, 0.09] as [number, number, number], bright: [0.24, 0.96, 0.62] as [number, number, number], rim: [0.4, 1, 0.82] as [number, number, number],
      /** Schlängeln: Höhe als Anteil der Länge, Tempo. */
      wave: 0.03, speed: 3,
      /** Skelett: Lauftempo, Schrittweite 0…1, Beine angelegt 0…1, Kieferöffnung (Bogenmaß), Kopf [Drehung, Neigung], Augenglühen. */
      legs: 5, gait: 0.7, tuck: 0, jaw: 0.03, look: [0, 0] as [number, number], eye: 1,
      /** Schwere: Der Körper sinkt (Pixel pro Sekunde) bis auf die Höhe `floor` (Bildschirm-y) und bleibt dort liegen. */
      sag: 0, floor: null as number | null,
      get placed() { return placed; },
      build() {
        if (!geometry || body) return;
        uBody.map.value = texture; shared.uZ0.value = z0; shared.uLen.value = zlen;
        body = new Mesh(geometry, new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: uBody, side: DoubleSide, transparent: true }));
        body.frustumCulled = false;
        scene.add(body);
      },
      /** Legt den Drachen gestreckt hin: Schnauze bei (x, y, z), Körper entgegen der Richtung (dx, dy). */
      place(x: number, y: number, z: number, dx: number, dy: number) {
        toWorld(x, y, z, head); dir.set(dx, -dy, 0).normalize(); last.copy(head);
        const seg = d.len / (NS - 1);
        for (let k = 0; k < NS; k++) pts[k].copy(head).addScaledVector(dir, -k * seg);
        placed = true;
      },
      /** Führt den Kopf an (x, y, z). Der Körper folgt wie eine Kette, die sich nie staucht und nicht knickt. */
      lead(x: number, y: number, z: number, dt: number) {
        if (!placed) { d.place(x, y, z, 1, 0); return; }
        toWorld(x, y, z, head);
        a.copy(head).sub(last); const sp = a.length() / Math.max(dt, 1e-3); last.copy(head);
        if (sp > 4) dir.lerp(a.normalize(), 1 - Math.exp(-dt * 9)).normalize();
        const seg = d.len / (NS - 1), maxBend = 0.2, floorY = d.floor === null ? -1e9 : H / 2 - d.floor;
        // Kopf: starr von der Schnauze bis zum Nacken.
        for (let k = 0; k <= HEAD; k++) pts[k].copy(head).addScaledVector(dir, -k * seg);
        for (let k = HEAD + 1; k < NS; k++) {
          const p = pts[k];
          if (d.sag > 0) p.y = Math.max(floorY, p.y - d.sag * dt * (0.4 + (0.6 * (k - HEAD)) / (NS - HEAD)));
          a.copy(p).sub(pts[k - 1]); if (a.lengthSq() < 1e-6) a.copy(dir).negate(); a.normalize();
          b.copy(pts[k - 1]).sub(pts[k - 2]).normalize();
          const cos = a.dot(b);
          if (cos < Math.cos(maxBend)) { const ang = Math.acos(Math.max(-1, Math.min(1, cos))); a.lerp(b, 1 - maxBend / ang).normalize(); }
          p.copy(pts[k - 1]).addScaledVector(a, seg);
        }
      },
      /** Punkt k des Rückgrats (0 = Schnauze) auf dem Bildschirm. */
      screen(k: number): [number, number] {
        tmp.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]).project(camera);
        return [(tmp.x * 0.5 + 0.5) * W, (-tmp.y * 0.5 + 0.5) * H];
      },
      /** Schreibt das Rückgrat samt Schlängelwelle in die Shader-Werte. */
      update(time: number, still: boolean) {
        if (!body) return;
        const on = d.alpha > 0.004 && placed; body.visible = on;
        if (!on) return;
        N.set(0, 1, 0);
        for (let k = 0; k < NS; k++) {
          T.copy(pts[Math.max(0, k - 1)]).sub(pts[Math.min(NS - 1, k + 1)]).normalize();
          // Rücken nach oben, ohne Sprünge, wenn der Drache senkrecht fliegt.
          a.copy(up).addScaledVector(T, -up.dot(T)); if (a.lengthSq() > 0.04) N.lerp(a.normalize(), k === 0 ? 1 : 0.5);
          N.addScaledVector(T, -N.dot(T)).normalize();
          L.crossVectors(N, T).normalize();
          const env = still ? 0 : Math.max(0, (k - HEAD) / (NS - HEAD)), amp = d.len * d.wave * (0.25 + 0.75 * env) * Math.min(1, env * 4);
          const w1 = Math.sin(time * d.speed - k * 0.42), w2 = Math.sin(time * d.speed * 0.8 - k * 0.33 + 1.2);
          P[k * 3] = pts[k].x + (L.x * w1 + N.x * w2 * 0.45) * amp; P[k * 3 + 1] = pts[k].y + (L.y * w1 + N.y * w2 * 0.45) * amp; P[k * 3 + 2] = pts[k].z + (L.z * w1 + N.z * w2 * 0.45) * amp;
          Nf[k * 3] = N.x; Nf[k * 3 + 1] = N.y; Nf[k * 3 + 2] = N.z;
        }
        shared.uScale.value = d.len / zlen; shared.uTime.value = still ? 0 : time;
        // Gangbild: diagonale Beinpaare schwingen gemeinsam; angelegt zeigen die Beine nach hinten.
        const LA = shared.uLegA.value, g = still ? 0 : d.gait;
        for (let i = 0; i < 4; i++) {
          const ph = time * d.legs + (i === 0 || i === 3 ? 0 : Math.PI);
          LA[i * 2] = g * 0.55 * Math.sin(ph) - d.tuck * 0.55; LA[i * 2 + 1] = g * 0.5 * Math.max(0, Math.sin(ph + 1.3)) + d.tuck * 0.75;
        }
        shared.uJaw.value = d.jaw; shared.uLook.value.set(d.look[0], d.look[1]); uBody.uEye.value = d.eye;
        shared.uAlpha.value = d.alpha; shared.uGlow.value = d.glow; shared.uPulse.value = d.pulse; shared.uRim.value.set(d.rim[0], d.rim[1], d.rim[2]);
        uBody.uSat.value = d.sat; uBody.uGain.value = d.gain; uBody.uStars.value = d.stars; uBody.uDeep.value.set(d.deep[0], d.deep[1], d.deep[2]); uBody.uBright.value.set(d.bright[0], d.bright[1], d.bright[2]);
      },
    };
    return d;
  }

  return {
    ready,
    add() { const d = make(); dragons.push(d); d.build(); return d; },
    resize(w: number, h: number, dpr: number) {
      W = w; H = h; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.position.set(0, 0, h / 2 / Math.tan((FOV * Math.PI) / 360)); camera.far = camera.position.z * 5; camera.near = camera.position.z * 0.05;
      camera.lookAt(0, 0, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    },
    render(time: number, still: boolean) { for (const d of dragons) d.update(time, still); renderer.render(scene, camera); },
  };
}
