/** Kleine, abhängigkeitsfreie Mathematik- und Keyframe-Helfer. */

export type Vec3 = [number, number, number];
export type Ease = (x: number) => number;

export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const invLerp = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
export const smooth: Ease = (x) => x * x * (3 - 2 * x);
export const smoother: Ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);
export const linear: Ease = (x) => x;
export const easeIn: Ease = (x) => x * x * x;
export const easeOut: Ease = (x) => 1 - Math.pow(1 - x, 3);
export const step: Ease = (x) => (x >= 1 ? 1 : 0);
/** Weiches Fenster: 0 → 1 zwischen a..b, 1 → 0 zwischen c..d. */
export const windowed = (x: number, a: number, b: number, c: number, d: number) =>
  smooth(invLerp(a, b, x)) * (1 - smooth(invLerp(c, d, x)));
/** Einmaliger Impuls: steigt bei t0 sprunghaft an und klingt mit `decay` ab. */
export const pulse = (x: number, t0: number, decay: number) =>
  x < t0 ? 0 : Math.exp(-(x - t0) * decay);

/** Deterministisches Rauschen (für Kamerawackeln ohne Zustand). */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
export const noise1 = (x: number) => {
  const i = Math.floor(x);
  const f = x - i;
  return lerp(hash(i), hash(i + 1), smooth(f)) * 2 - 1;
};

type Key<T> = [t: number, v: T, ease?: Ease];

/** Zahlen-Spur: liefert für jeden Zeitpunkt einen eindeutig bestimmten Wert. */
export function track(keys: Key<number>[]): (t: number) => number {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    const last = keys[keys.length - 1];
    if (t >= last[0]) return last[1];
    let i = 1;
    while (keys[i][0] < t) i++;
    const a = keys[i - 1];
    const b = keys[i];
    const k = (b[2] ?? smooth)((t - a[0]) / (b[0] - a[0]));
    return a[1] + (b[1] - a[1]) * k;
  };
}

/** Vektor-Spur (komponentenweise). */
export function track3(keys: Key<Vec3>[]): (t: number) => Vec3 {
  return (t) => {
    if (t <= keys[0][0]) return [...keys[0][1]] as Vec3;
    const last = keys[keys.length - 1];
    if (t >= last[0]) return [...last[1]] as Vec3;
    let i = 1;
    while (keys[i][0] < t) i++;
    const a = keys[i - 1];
    const b = keys[i];
    const k = (b[2] ?? smooth)((t - a[0]) / (b[0] - a[0]));
    return [lerp(a[1][0], b[1][0], k), lerp(a[1][1], b[1][1], k), lerp(a[1][2], b[1][2], k)];
  };
}

export const hex = (h: number): Vec3 => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
export const mix3 = (a: Vec3, b: Vec3, k: number): Vec3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

/** Generische Überblendung zweier gleich aufgebauter Zustandsobjekte (Zahlen und Zahlen-Arrays). */
export function blend<T>(a: T, b: T, k: number): T {
  if (typeof a === 'number') return (a + ((b as number) - a) * k) as T;
  if (Array.isArray(a)) return a.map((v, i) => blend(v, (b as unknown[])[i], k)) as T;
  if (a && typeof a === 'object') {
    const out: Record<string, unknown> = {};
    for (const key in a) out[key] = blend((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], k);
    return out as T;
  }
  return k < 0.5 ? a : b;
}

/** Zeitbasierte Dämpfung, unabhängig von der Bildrate. */
export const damp = (cur: number, target: number, rate: number, dt: number) =>
  lerp(cur, target, 1 - Math.exp(-rate * dt));

/**
 * Glatte Bahn durch Stützpunkte (Catmull-Rom mit zeitlichen Tangenten). Anders als `track3`
 * entstehen keine Haltepunkte an den Stützstellen – geeignet für Kamerafahrten und Flugbahnen.
 */
export function path3(keys: [t: number, v: Vec3][]): (t: number) => Vec3 {
  const n = keys.length;
  const tan: Vec3[] = keys.map((_k, i) => {
    const a = keys[Math.max(0, i - 1)], b = keys[Math.min(n - 1, i + 1)];
    const dt = b[0] - a[0] || 1;
    return [(b[1][0] - a[1][0]) / dt, (b[1][1] - a[1][1]) / dt, (b[1][2] - a[1][2]) / dt];
  });
  return (t) => {
    if (t <= keys[0][0]) return [...keys[0][1]] as Vec3;
    if (t >= keys[n - 1][0]) return [...keys[n - 1][1]] as Vec3;
    let i = 1;
    while (keys[i][0] < t) i++;
    const a = keys[i - 1], b = keys[i], h = b[0] - a[0], u = (t - a[0]) / h;
    const u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const out: Vec3 = [0, 0, 0];
    for (let c = 0; c < 3; c++) out[c] = h00 * a[1][c] + h10 * h * tan[i - 1][c] + h01 * b[1][c] + h11 * h * tan[i][c];
    return out;
  };
}

export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const len3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/** Bildschirmposition (−1…1, Tiefe in Einheiten vor der Kamera) → Weltkoordinaten und Blickbasis der Kamera. */
export function screenToWorld(cam: Vec3, look: Vec3, fovDeg: number, aspect: number, sx: number, sy: number, depth: number): { pos: Vec3; heading: number } {
  let fx = look[0] - cam[0], fy = look[1] - cam[1], fz = look[2] - cam[2];
  const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const halfH = depth * Math.tan((fovDeg * Math.PI) / 360), halfW = halfH * aspect;
  return {
    pos: [cam[0] + fx * depth + rx * sx * halfW + ux * sy * halfH, cam[1] + fy * depth + uy * sy * halfH, cam[2] + fz * depth + rz * sx * halfW + uz * sy * halfH],
    heading: Math.atan2(-rz, rx),
  };
}

/** Tatsächlicher vertikaler Bildwinkel: auf schmalen Bildschirmen bleibt der horizontale Bildwinkel erhalten. */
export function effFov(fov: number, aspect: number, refAspect = 1.3): number {
  if (aspect >= refAspect) return fov;
  const hHalf = Math.atan(Math.tan((fov * Math.PI) / 360) * refAspect);
  return Math.min(96, (Math.atan(Math.tan(hHalf) / aspect) * 360) / Math.PI);
}
