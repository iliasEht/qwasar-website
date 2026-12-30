/**
 * Gemalte Grafiken der App als lebendige Ebenen (WebGL2).
 * Jede Grafik bleibt das Originalbild; der Shader ergänzt nur Bewegung und Licht:
 * weiches Wogen (Atmen/Schwimmen), Lichthof, Funkeln der hellen Sternpunkte.
 * Ohne WebGL2 liefert `createSprites` null; die Seite zeigt dann die Bilder als <img>.
 */
export type Sprite = {
  /** Mittelpunkt und Breite in CSS-Pixeln des Viewports. */
  x: number; y: number; w: number;
  rot: number; alpha: number;
  /** Lichthof 0…2, Sättigung 0…1, Helligkeit 0…1.5, Wogen 0…1, Funkeln 0…1. */
  glow: number; sat: number; gain: number; wave: number; twinkle: number;
  tint: [number, number, number];
  flip: boolean;
};
type Entry = { s: Sprite; tex: WebGLTexture | null; aspect: number };

const VERT = `#version 300 es
in vec2 aPos; uniform vec2 uCenter, uSize, uView; uniform float uRot, uFlip; out vec2 vUv;
const float PAD = 1.3;
void main() {
  vUv = aPos * 0.5 * PAD + 0.5; if (uFlip > 0.5) vUv.x = 1.0 - vUv.x;
  vec2 p = aPos * uSize * 0.5 * PAD; float c = cos(uRot), s = sin(uRot);
  p = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + uCenter;
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
}`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform float uTime, uAlpha, uGlow, uSat, uGain, uWave, uTwinkle; uniform vec3 uTint;
in vec2 vUv; out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float inside(vec2 u) { vec2 e = smoothstep(vec2(0.0), vec2(0.012), u) * smoothstep(vec2(0.0), vec2(0.012), 1.0 - u); return e.x * e.y; }
void main() {
  vec2 uv = vUv;
  uv.y += (sin(uv.x * 6.5 - uTime * 1.25) * 0.011 + sin(uv.x * 13.0 + uTime * 0.8) * 0.004) * uWave;
  uv.x += sin(uv.y * 8.0 + uTime * 0.95) * 0.005 * uWave;
  vec4 c = texture(uTex, uv) * inside(uv);
  // Lichthof aus den weichen Stufen des Bildes; läuft zum Rand der Fläche aus, damit keine Kante entsteht.
  vec2 q = (vUv - 0.5) / 1.3 * 2.0;
  float edge = smoothstep(1.0, 0.72, max(abs(q.x), abs(q.y)));
  vec2 cu = clamp(uv, 0.0, 1.0);
  float in2 = inside(clamp(uv, -0.1, 1.1) * 0.8333 + 0.0833);
  vec4 halo = (texture(uTex, cu, 3.2) * 0.4 + texture(uTex, cu, 4.8) * 0.55 + texture(uTex, cu, 6.2) * 0.45) * edge * in2;
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  vec3 col = mix(vec3(l), c.rgb, uSat) * uTint * uGain;
  // Funkeln nur auf kleinen hellen Punkten (Sterne im Körper), nicht auf großen hellen Flächen.
  float around = dot(texture(uTex, cu, 3.4).rgb, vec3(0.299, 0.587, 0.114));
  float core = smoothstep(0.5, 0.92, l) * (1.0 - smoothstep(0.22, 0.5, around));
  float r = hash(floor(vUv * 64.0));
  float tw = 0.5 + 0.5 * sin(uTime * (1.6 + 3.4 * r) + r * 40.0);
  col += c.rgb * core * tw * uTwinkle * 0.9;
  float hl = dot(halo.rgb, vec3(0.299, 0.587, 0.114));
  vec3 hcol = mix(vec3(hl), halo.rgb, uSat) * uTint;
  float breathe = 0.88 + 0.12 * sin(uTime * 0.9);
  o = vec4(col, c.a) * uAlpha + vec4(hcol, 0.0) * uGlow * breathe * uAlpha;
}`;

export const sprite = (over: Partial<Sprite> = {}): Sprite => ({
  x: 0, y: 0, w: 100, rot: 0, alpha: 0, glow: 0.6, sat: 1, gain: 1, wave: 0.6, twinkle: 0.5, tint: [1, 1, 1], flip: false, ...over,
});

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
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
  } catch { return null; }
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = { center: U('uCenter'), size: U('uSize'), view: U('uView'), rot: U('uRot'), flip: U('uFlip'), time: U('uTime'), alpha: U('uAlpha'),
    glow: U('uGlow'), sat: U('uSat'), gain: U('uGain'), wave: U('uWave'), tw: U('uTwinkle'), tint: U('uTint') };
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  const entries: Entry[] = [];
  let vw = 1, vh = 1, lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });

  return {
    /** Legt eine Ebene an; die Reihenfolge der Aufrufe ist die Zeichenreihenfolge (hinten nach vorn). */
    add(url: string, s: Sprite): Sprite {
      const entry: Entry = { s, tex: null, aspect: 1 };
      entries.push(entry);
      const img = new Image(); img.decoding = 'async';
      img.onload = () => {
        if (lost) return;
        const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        entry.tex = tex; entry.aspect = img.naturalHeight / img.naturalWidth;
      };
      img.src = url;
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
      for (const { s, tex, aspect } of entries) {
        if (!tex || s.alpha < 0.004) continue;
        const h = s.w * aspect, reach = Math.max(s.w, h);
        if (s.x + reach < 0 || s.x - reach > vw || s.y + reach < 0 || s.y - reach > vh) continue;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform2f(u.center, s.x, s.y); gl.uniform2f(u.size, s.w, h); gl.uniform1f(u.rot, s.rot); gl.uniform1f(u.flip, s.flip ? 1 : 0);
        gl.uniform1f(u.alpha, s.alpha); gl.uniform1f(u.glow, s.glow); gl.uniform1f(u.sat, s.sat); gl.uniform1f(u.gain, s.gain);
        gl.uniform1f(u.wave, s.wave); gl.uniform1f(u.tw, s.twinkle); gl.uniform3f(u.tint, s.tint[0], s.tint[1], s.tint[2]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
  };
}
export type Sprites = NonNullable<ReturnType<typeof createSprites>>;
