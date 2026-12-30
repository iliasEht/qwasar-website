/**
 * Gemalte Grafiken der App als lebendige Figuren (WebGL2).
 * Das Bild bleibt das Original. Bewegung entsteht, indem ein feines Gitter über dem Bild verformt wird:
 *  - Rückgrat: eine Welle läuft vom Kopf zum Schweif durch den Körper (Schwimmen/Fliegen).
 *  - Gelenke: Mähne, Barteln, Klauen, Schweifspitze und Brust bewegen sich eigenständig (Atmen, Wiegen).
 *  - Kopf: dreht sich um den Hals, zum Beispiel dem Mauszeiger nach.
 * Dazu Licht: Lichthof, Funkeln der Sternpunkte, Energie, die durch den Körper läuft, glühende Augen.
 * Ohne WebGL2 liefert `createSprites` null; die Seite zeigt dann die Bilder als <img>.
 */
export type Joint = { at: [number, number]; r: number; kind: 'sway' | 'breathe' | 'twist'; amp: [number, number]; freq: number; phase?: number };
export type Rig = {
  size: [number, number];
  /** Rückgrat vom Schweif zum Kopf, in Bildpunkten. Ohne Rückgrat bewegen nur die Gelenke. */
  spine?: [number, number][];
  joints: Joint[];
  head: { at: [number, number]; r: number };
  eyes: [number, number][];
  mouth: [number, number];
  heart: [number, number];
  /** Helle Punkte am Körper, an denen Sternenstaub entsteht. */
  stars: [number, number][];
};
export type Sprite = {
  /** Mittelpunkt und Breite in CSS-Pixeln des Viewports. */
  x: number; y: number; w: number;
  /**
   * rot: Drehung. Bei fliegenden Figuren (nose ≠ 0) ist das die Flugrichtung; `nose` ist der Winkel, in dem die Grafik von sich aus blickt.
   * roll: 1 = Bauch unten, −1 = gespiegelt; Zwischenwerte wirken wie eine Rolle um die Längsachse.
   * bend: Der Schweif legt sich in die Kurve (Bildpunkte am Schweifende).
   */
  rot: number; alpha: number; nose: number; roll: number; bend: number;
  /** Licht: Lichthof 0…2, Sättigung 0…1, Helligkeit, Funkeln 0…1, Energiepuls 0…1, Augen 0…2. */
  glow: number; sat: number; gain: number; twinkle: number; pulse: number; eye: number;
  /** Leben: Anteil aller Eigenbewegung 0…1, Wellenhöhe (Bildpunkte), Wellentempo, Kopfdrehung (Bogenmaß). */
  move: number; wave: number; speed: number; turn: number;
  /** Strömung der Scheibe (nur schwarze Löcher). */
  swirl: number;
  tint: [number, number, number];
};
type Entry = { s: Sprite; rig: Rig | null; tex: WebGLTexture | null; vao: WebGLVertexArrayObject; count: number; aspect: number; P: Float32Array; D: Float32Array };

const PAD = 0.16, GX = 56, GY = 36, MAXJ = 8;
const VERT = `#version 300 es
in vec2 aUv; in vec3 aSpine;
uniform vec2 uCenter, uSize, uView, uImg; uniform float uRot, uNose, uRoll, uBend, uTime, uMove, uWave, uSpeed;
uniform vec4 uP[${MAXJ}]; uniform vec4 uD[${MAXJ}]; uniform vec4 uHead;
out vec2 vUv; out float vU;
void main() {
  vec2 p = aUv * uImg, d = vec2(0.0);
  float u = aSpine.x;
  if (u >= 0.0) {
    // Die Welle wächst zum Schweif hin; der Kopf führt und bleibt ruhiger.
    float A = 1.0 - 0.74 * u;
    d += aSpine.yz * A * uWave * (sin(6.2832 * 1.3 * u - uTime * uSpeed) + 0.32 * sin(6.2832 * 2.9 * u - uTime * uSpeed * 1.7 + 1.3));
  }
  for (int i = 0; i < ${MAXJ}; i++) {
    vec4 P = uP[i]; if (P.z <= 0.0) continue;
    vec2 r = p - P.xy; float g = exp(-dot(r, r) / (P.z * P.z)), s = sin(uTime * uD[i].z + uD[i].w);
    if (P.w < 0.5) d += g * uD[i].xy * s; else if (P.w < 1.5) d += g * r * uD[i].x * s; else d += g * vec2(-r.y, r.x) * uD[i].x * s;
  }
  d *= uMove;
  // In der Kurve bleibt der Schweif auf der geflogenen Bahn zurück.
  if (u >= 0.0) d += aSpine.yz * uBend * (1.0 - u) * (1.0 - u);
  vec2 hr = p - uHead.xy; float hg = exp(-dot(hr, hr) / (uHead.z * uHead.z)), hc = cos(uHead.w), hs = sin(uHead.w);
  d += hg * (vec2(hr.x * hc - hr.y * hs, hr.x * hs + hr.y * hc) - hr);
  vec2 l = ((p + d) / uImg - 0.5) * uSize;
  float nc = cos(uNose), ns = sin(uNose);
  l = vec2(l.x * nc - l.y * ns, l.x * ns + l.y * nc); l.y *= uRoll;
  float c = cos(uRot), s = sin(uRot);
  vec2 q = vec2(l.x * c - l.y * s, l.x * s + l.y * c) + uCenter;
  gl_Position = vec4(q.x / uView.x * 2.0 - 1.0, 1.0 - q.y / uView.y * 2.0, 0.0, 1.0);
  vUv = aUv; vU = u >= 0.0 ? u : aSpine.y;
}`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform float uTime, uAlpha, uGlow, uSat, uGain, uTwinkle, uPulse, uEye, uSwirl; uniform vec3 uTint; uniform vec4 uEyes;
in vec2 vUv; in float vU; out vec4 o;
const vec3 LUM = vec3(0.299, 0.587, 0.114);
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float inside(vec2 u) { vec2 e = smoothstep(vec2(0.0), vec2(0.012), u) * smoothstep(vec2(0.0), vec2(0.012), 1.0 - u); return e.x * e.y; }
vec4 pic(vec2 uv) { return texture(uTex, uv) * inside(uv); }
void main() {
  vec2 uv = vUv; vec4 c;
  if (uSwirl > 0.0) {
    // Strömung der Scheibe: zwei versetzte Abtastungen wandern die Bahn entlang und blenden ineinander.
    vec2 r = uv - 0.5; r.y *= 1.9; float rad = length(r);
    vec2 tan = normalize(vec2(-r.y, r.x) + 1e-5); tan.y /= 1.9;
    float f = uSwirl * smoothstep(0.03, 0.16, rad) * (1.0 - smoothstep(0.42, 0.7, rad));
    float p1 = fract(uTime * 0.16), p2 = fract(uTime * 0.16 + 0.5);
    c = mix(pic(uv - tan * f * (p1 - 0.5)), pic(uv - tan * f * (p2 - 0.5)), abs(2.0 * p1 - 1.0));
  } else c = pic(uv);
  // Lichthof aus den weichen Stufen des Bildes; läuft zum Rand der Fläche aus.
  vec2 q = (vUv - 0.5) / (0.5 + ${PAD.toFixed(2)});
  float edge = smoothstep(1.0, 0.7, max(abs(q.x), abs(q.y)));
  vec2 cu = clamp(uv, 0.0, 1.0);
  vec4 halo = (texture(uTex, cu, 3.2) * 0.4 + texture(uTex, cu, 4.8) * 0.55 + texture(uTex, cu, 6.2) * 0.45) * edge;
  float l = dot(c.rgb, LUM);
  vec3 col = mix(vec3(l), c.rgb, uSat) * uTint * uGain;
  // Funkeln nur auf kleinen hellen Punkten (Sterne im Körper), nicht auf großen hellen Flächen.
  float around = dot(texture(uTex, cu, 3.4).rgb, LUM);
  float core = smoothstep(0.5, 0.92, l) * (1.0 - smoothstep(0.22, 0.5, around));
  float rr = hash(floor(vUv * 64.0));
  col += c.rgb * core * (0.5 + 0.5 * sin(uTime * (1.6 + 3.4 * rr) + rr * 40.0)) * uTwinkle * 0.9;
  // Energie läuft vom Herzen bzw. vom Schweif zum Kopf durch den Körper.
  float band = pow(max(0.0, sin(6.2832 * (vU * 1.6 - uTime * 0.2))), 14.0);
  col += mix(vec3(l), c.rgb, uSat) * uTint * band * uPulse * 1.6;
  // Augen
  vec2 asp = vec2(1.0, float(textureSize(uTex, 0).y) / float(textureSize(uTex, 0).x));
  float e1 = length((uv - uEyes.xy) * asp), e2 = length((uv - uEyes.zw) * asp);
  float eg = exp(-e1 * e1 / 0.00016) + exp(-e2 * e2 / 0.00016) + 0.35 * (exp(-e1 * e1 / 0.0016) + exp(-e2 * e2 / 0.0016));
  col += mix(vec3(0.85, 1.0, 0.95), uTint, 0.25) * eg * uEye * c.a;
  float hl = dot(halo.rgb, LUM);
  vec3 hcol = mix(vec3(hl), halo.rgb, uSat) * uTint;
  float breathe = 0.86 + 0.14 * sin(uTime * 0.9) + band * uPulse * 0.5;
  o = vec4(col, c.a) * uAlpha + vec4(hcol, 0.0) * uGlow * breathe * uAlpha;
}`;

export const sprite = (over: Partial<Sprite> = {}): Sprite => ({
  x: 0, y: 0, w: 100, rot: 0, alpha: 0, nose: 0, roll: 1, bend: 0, glow: 0.6, sat: 1, gain: 1, twinkle: 0.5, pulse: 0, eye: 0,
  move: 1, wave: 12, speed: 2.2, turn: 0, swirl: 0, tint: [1, 1, 1], ...over,
});

/** Glättet das Rückgrat (Catmull-Rom) zu gleichmäßigen Stützpunkten. */
function sampleSpine(pts: [number, number][], n: number) {
  const out: [number, number][] = [], g = (i: number) => pts[Math.min(pts.length - 1, Math.max(0, i))];
  for (let k = 0; k < n; k++) {
    const f = (k / (n - 1)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i;
    const [p0, p1, p2, p3] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    const c = (a: number, b: number, cc: number, d: number) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t * t + (-a + 3 * b - 3 * cc + d) * t * t * t);
    out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
  }
  return out;
}

/** Bildpunkt einer Figur → Position im Viewport (ohne Verformung; für Sternenstaub, Atem, Blickrichtung). */
export function toScreen(s: Sprite, rig: Rig, px: number, py: number): [number, number] {
  const h = s.w * (rig.size[1] / rig.size[0]);
  const ix = (px / rig.size[0] - 0.5) * s.w, iy = (py / rig.size[1] - 0.5) * h;
  const nc = Math.cos(s.nose), ns = Math.sin(s.nose), lx = ix * nc - iy * ns, ly = (ix * ns + iy * nc) * s.roll;
  const c = Math.cos(s.rot), sn = Math.sin(s.rot);
  return [s.x + lx * c - ly * sn, s.y + lx * sn + ly * c];
}

export function createSprites(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  let prog: WebGLProgram;
  try {
    prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(prog, 0, 'aUv'); gl.bindAttribLocation(prog, 1, 'aSpine'); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
  } catch (e) { console.warn('Qwasar: WebGL2 nicht nutzbar', e); return null; }
  gl.useProgram(prog);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = { center: U('uCenter'), size: U('uSize'), view: U('uView'), img: U('uImg'), rot: U('uRot'), nose: U('uNose'), roll: U('uRoll'), bend: U('uBend'), time: U('uTime'), alpha: U('uAlpha'),
    glow: U('uGlow'), sat: U('uSat'), gain: U('uGain'), tw: U('uTwinkle'), pulse: U('uPulse'), eye: U('uEye'), eyes: U('uEyes'), swirl: U('uSwirl'), tint: U('uTint'),
    move: U('uMove'), wave: U('uWave'), speed: U('uSpeed'), P: U('uP'), D: U('uD'), head: U('uHead') };
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  /** Gitter über dem Bild; jeder Punkt kennt seine Stelle am Rückgrat und dessen Querrichtung. */
  function mesh(rig: Rig | null) {
    const spine = rig?.spine ? sampleSpine(rig.spine, 72) : null;
    const [iw, ih] = rig?.size ?? [1, 1];
    const verts = new Float32Array((GX + 1) * (GY + 1) * 5);
    let k = 0;
    for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) {
      const ux = -PAD + (i / GX) * (1 + 2 * PAD), uy = -PAD + (j / GY) * (1 + 2 * PAD);
      let su = -1, nx = 0, ny = 0;
      if (spine) {
        let best = 1e9, bi = 0;
        for (let n = 0; n < spine.length; n++) { const dx = ux * iw - spine[n][0], dy = uy * ih - spine[n][1], d = dx * dx + dy * dy; if (d < best) { best = d; bi = n; } }
        const a = spine[Math.max(0, bi - 1)], b = spine[Math.min(spine.length - 1, bi + 1)], tx = b[0] - a[0], ty = b[1] - a[1], len = Math.hypot(tx, ty) || 1;
        su = bi / (spine.length - 1); nx = -ty / len; ny = tx / len;
      } else if (rig) nx = Math.hypot(ux * iw - rig.heart[0], uy * ih - rig.heart[1]) / iw;
      verts[k++] = ux; verts[k++] = uy; verts[k++] = su; verts[k++] = nx; verts[k++] = ny;
    }
    const idx = new Uint16Array(GX * GY * 6); k = 0;
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const a = j * (GX + 1) + i, b = a + 1, c = a + GX + 1, d = c + 1; idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
    const vao = gl!.createVertexArray()!; gl!.bindVertexArray(vao);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, gl!.createBuffer()); gl!.bufferData(gl!.ARRAY_BUFFER, verts, gl!.STATIC_DRAW);
    gl!.enableVertexAttribArray(0); gl!.vertexAttribPointer(0, 2, gl!.FLOAT, false, 20, 0);
    gl!.enableVertexAttribArray(1); gl!.vertexAttribPointer(1, 3, gl!.FLOAT, false, 20, 8);
    gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, gl!.createBuffer()); gl!.bufferData(gl!.ELEMENT_ARRAY_BUFFER, idx, gl!.STATIC_DRAW);
    return { vao, count: idx.length };
  }

  const entries: Entry[] = [], textures = new Map<string, { tex: WebGLTexture | null; aspect: number; wait: Entry[] }>();
  let vw = 1, vh = 1, lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });

  return {
    /** Legt eine Ebene an; die Reihenfolge der Aufrufe ist die Zeichenreihenfolge (hinten nach vorn). */
    add(url: string, s: Sprite, rig: Rig | null = null): Sprite {
      const P = new Float32Array(MAXJ * 4), D = new Float32Array(MAXJ * 4);
      rig?.joints.slice(0, MAXJ).forEach((j, i) => {
        P.set([j.at[0], j.at[1], j.r, j.kind === 'sway' ? 0 : j.kind === 'breathe' ? 1 : 2], i * 4);
        D.set([j.amp[0], j.amp[1], j.freq, j.phase ?? 0], i * 4);
      });
      const entry: Entry = { s, rig, tex: null, aspect: 1, ...mesh(rig), P, D };
      entries.push(entry);
      let t = textures.get(url);
      if (!t) {
        t = { tex: null, aspect: 1, wait: [] }; textures.set(url, t);
        const img = new Image(), slot = t; img.decoding = 'async';
        img.onload = () => {
          if (lost) return;
          const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          slot.tex = tex; slot.aspect = img.naturalHeight / img.naturalWidth;
          for (const e of slot.wait) { e.tex = tex; e.aspect = slot.aspect; }
        };
        img.src = url;
      }
      if (t.tex) { entry.tex = t.tex; entry.aspect = t.aspect; } else t.wait.push(entry);
      return s;
    },
    resize(w: number, h: number, dpr: number) {
      vw = w; vh = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(time: number) {
      if (lost) return;
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.view, vw, vh); gl.uniform1f(u.time, time);
      for (const { s, rig, tex, aspect, vao, count, P, D } of entries) {
        if (!tex || s.alpha < 0.004) continue;
        const h = s.w * aspect, reach = Math.max(s.w, h) * 0.9;
        if (s.x + reach < 0 || s.x - reach > vw || s.y + reach < 0 || s.y - reach > vh) continue;
        gl.bindVertexArray(vao); gl.bindTexture(gl.TEXTURE_2D, tex);
        const [iw, ih] = rig?.size ?? [1, 1];
        gl.uniform2f(u.center, s.x, s.y); gl.uniform2f(u.size, s.w, h); gl.uniform2f(u.img, iw, ih);
        gl.uniform1f(u.rot, s.rot); gl.uniform1f(u.nose, s.nose); gl.uniform1f(u.roll, s.roll); gl.uniform1f(u.bend, s.bend);
        gl.uniform1f(u.alpha, s.alpha); gl.uniform1f(u.glow, s.glow); gl.uniform1f(u.sat, s.sat); gl.uniform1f(u.gain, s.gain);
        gl.uniform1f(u.tw, s.twinkle); gl.uniform1f(u.pulse, s.pulse); gl.uniform1f(u.eye, s.eye); gl.uniform1f(u.swirl, s.swirl);
        gl.uniform3f(u.tint, s.tint[0], s.tint[1], s.tint[2]);
        gl.uniform1f(u.move, rig ? s.move : 0); gl.uniform1f(u.wave, s.wave); gl.uniform1f(u.speed, s.speed);
        gl.uniform4fv(u.P, P); gl.uniform4fv(u.D, D);
        if (rig) {
          gl.uniform4f(u.head, rig.head.at[0], rig.head.at[1], rig.head.r, s.turn);
          const e = rig.eyes, e2 = e[1] ?? [-9999, -9999];
          gl.uniform4f(u.eyes, e[0][0] / iw, e[0][1] / ih, e2[0] / iw, e2[1] / ih);
        } else { gl.uniform4f(u.head, 0, 0, 1, 0); gl.uniform4f(u.eyes, -9, -9, -9, -9); }
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      }
    },
  };
}
export type Sprites = NonNullable<ReturnType<typeof createSprites>>;

/** Der fliegende Drache (Grafik „Fortschritt“ der App). */
export const RIG_FLY: Rig = {
  size: [852, 531],
  spine: [[35, 462], [108, 446], [165, 462], [202, 418], [228, 362], [272, 330], [332, 322], [392, 340], [446, 370], [496, 370], [530, 326], [552, 264], [590, 212], [640, 186], [690, 172], [736, 168]],
  joints: [
    { at: [585, 160], r: 85, kind: 'sway', amp: [-4, 5], freq: 3.1 },
    { at: [505, 195], r: 75, kind: 'sway', amp: [-5, 4], freq: 2.3, phase: 1.1 },
    { at: [668, 318], r: 58, kind: 'sway', amp: [-6, 7], freq: 1.9 },
    { at: [512, 400], r: 58, kind: 'sway', amp: [6, 5], freq: 1.7, phase: 2 },
    { at: [300, 445], r: 95, kind: 'sway', amp: [0, 8], freq: 1.3, phase: 0.6 },
    { at: [738, 200], r: 30, kind: 'sway', amp: [0, 3.5], freq: 1.1 },
    { at: [520, 330], r: 150, kind: 'breathe', amp: [0.022, 0], freq: 1.25 },
  ],
  head: { at: [640, 192], r: 115 }, eyes: [[696, 159]], mouth: [748, 183], heart: [520, 330],
  stars: [[160, 472], [245, 340], [310, 322], [362, 337], [415, 350], [300, 440], [515, 338], [552, 250], [580, 300], [676, 182]],
};
/** Der ruhende Drache (Grafik „Ernährung“ der App). */
export const RIG_COIL: Rig = {
  size: [760, 445],
  joints: [
    { at: [575, 195], r: 118, kind: 'sway', amp: [0, 4.5], freq: 0.8 },
    { at: [575, 60], r: 115, kind: 'sway', amp: [6, 0], freq: 1.1, phase: 1 },
    { at: [682, 208], r: 62, kind: 'sway', amp: [2, 8], freq: 1.6 },
    { at: [474, 202], r: 56, kind: 'sway', amp: [-2, 7], freq: 1.4, phase: 2 },
    { at: [70, 150], r: 105, kind: 'sway', amp: [9, 7], freq: 0.9, phase: 0.5 },
    { at: [232, 95], r: 84, kind: 'sway', amp: [7, -6], freq: 1.0, phase: 2.2 },
    { at: [385, 62], r: 70, kind: 'sway', amp: [3, 3], freq: 9, phase: 0.3 },
    { at: [420, 290], r: 240, kind: 'breathe', amp: [0.016, 0], freq: 1.0 },
  ],
  head: { at: [575, 200], r: 125 }, eyes: [[543, 168], [597, 168]], mouth: [572, 228], heart: [430, 290],
  stars: [[160, 247], [265, 204], [313, 227], [362, 250], [418, 215], [305, 337], [352, 347], [440, 332], [492, 317], [460, 275], [78, 243], [540, 315]],
};
