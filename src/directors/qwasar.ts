import { baseState, PALETTE, type SceneState, type Viewport } from '../core/state';
import { smooth, smoother, easeOut, clamp, lerp, mix3, pulse, windowed, type Vec3 } from '../core/math';
import { free, onScreen, sizeOf } from './common';

/**
 * Regie der Qwasar-Dimension. Die App steht im Mittelpunkt: Das Smartphone (HTML-Ebene) sitzt im
 * freien Bereich neben dem Text, der Drache begleitet es im Hintergrund und kreist nur im ersten
 * Bild sichtbar um den Energiekern. Jeder Abschnitt besitzt einen „Halt“ mit eigener Position.
 */
export const INTRO_DUR = 5.0;

/** x, y relativ zum freien Bereich (Bildanteile), Tiefe, Blickrichtung, Größe, Sichtbarkeit im Hochformat. */
interface Stop { x: number; y: number; depth: number; yaw: number; size: number; port: number; grow: number }
export const STOPS: Record<string, Stop> = {
  hero:       { x: 0.0,   y: 0.0,   depth: 24, yaw: -2.5, size: 0.8,  port: 1,    grow: 0.2 },
  onboarding: { x: 0.36,  y: 0.5,   depth: 30, yaw: -2.7, size: 0.7,  port: 0.5,  grow: 0.3 },
  designs:    { x: -0.3,  y: -0.52, depth: 28, yaw: -0.5, size: 0.7,  port: 0.5,  grow: 0.4 },
  training:   { x: 0.38,  y: -0.5,  depth: 30, yaw: -2.6, size: 0.7,  port: 0.5,  grow: 0.52 },
  nutrition:  { x: -0.3,  y: 0.56,  depth: 28, yaw: -0.6, size: 0.72, port: 0.6,  grow: 0.64 },
  connect:    { x: 0.0,   y: 0.74,  depth: 34, yaw: -2.5, size: 0.7,  port: 0.4,  grow: 0.76 },
  faq:        { x: 0.42,  y: 0.68,  depth: 36, yaw: -2.7, size: 0.65, port: 0.35, grow: 0.86 },
  waitlist:   { x: 0.1,   y: 0.62,  depth: 30, yaw: -2.5, size: 0.75, port: 0.5,  grow: 1 },
  return:     { x: -0.08, y: -0.08, depth: 15, yaw: 0.7,  size: 1,    port: 1,    grow: 1 },
};
const ORDER = Object.keys(STOPS);
export const stopIndex = (name: string) => Math.max(0, ORDER.indexOf(name));

export interface QwasarInput {
  /** Fortschritt in „Halten“ (0 = erster Abschnitt …), gebrochen zwischen zwei Halten. */
  p: number;
  /** 0..1 Eröffnung der Dimension. */
  intro: number;
  /** 0 = Design „Ilias“ (Smaragd), 1 = Design „Sandra“ (Gold und Feuer). */
  theme: number;
  /** Sekunden seit dem letzten Designwechsel (−1 = kein Wechsel im Gang). */
  themeAge: number;
  /** Ernährungsszene: Nähe zum Abschnitt (0..1) und Entwicklung des Sternbilds (0..1). */
  focus: number; nutri: number;
  time: number;
}

export function qwasarState(q: QwasarInput, vp: Viewport): SceneState {
  const s = baseState();
  const P = vp.portrait;
  const { p, intro } = q;
  const i0 = clamp(Math.floor(p), 0, ORDER.length - 1), i1 = Math.min(ORDER.length - 1, i0 + 1);
  const k = smoother(clamp((p - i0 - 0.18) / 0.64));
  const a = STOPS[ORDER[i0]], b = STOPS[ORDER[i1]];
  const moving = Math.sin(k * Math.PI);
  const ret = smooth(clamp(p - (ORDER.length - 2)));              // Annäherung an das Portal zur Geschichte

  // Farbwelt: hell und klar; „Sandra“ taucht alles in Gold, zum Schluss mischt sich Violett hinein.
  const th = q.theme;
  // „Ilias“: Smaragd und Türkis mit violetten Nebeln. „Sandra“: Gold, Bernstein, dunkles Orange.
  const ilB = mix3(PALETTE.qwB, [0.2, 0.09, 0.5], 0.5);
  let pal: [Vec3, Vec3, Vec3] = [mix3(PALETTE.qwA, PALETTE.fireA, th), mix3(ilB, PALETTE.fireB, th), mix3(PALETTE.qwC, PALETTE.fireC, th)];
  pal = [mix3(pal[0], PALETTE.storyA, ret * 0.55), mix3(pal[1], PALETTE.storyB, ret * 0.75), mix3(pal[2], PALETTE.storyC, ret * 0.5)];
  s.env.colA = pal[0]; s.env.colB = pal[1]; s.env.colC = pal[2];
  const grow = lerp(a.grow, b.grow, k);
  s.env.nebula = 0.5 + 0.25 * grow; s.env.lift = 0.34 - 0.14 * ret;
  s.env.drift = [0, p * 2.2, 0];
  // Räumliche Tiefe: vereinzelte Gesteinsbrocken zwischen Kamera und Galaxie; in der Ernährungsszene treten sie zurück.
  s.field = { vis: 0.42 * (1 - 0.8 * q.focus) * smooth(clamp(intro * 2 - 0.6)), density: 0.14, hot: 0.5 * th, rise: 0 };
  // Training: gerichtete Bewegung – die Sterne ziehen sich leicht in Flugrichtung, der Drache legt zu.
  const drive = windowed(p, 2.45, 2.9, 3.1, 3.55);
  s.env.warp = 0.05 * drive;
  s.cam.pos = [0, 0.4, 16]; s.cam.look = [0, 0.4, 0]; s.cam.fov = 42;

  const [fx, fy] = free(vp);
  // Ruhiger Mittelpunkt des freien Bereichs: dort sitzt das Smartphone.
  const hub = P ? onScreen(s, vp, 0, 0.1, 24) : onScreen(s, vp, fx, 0, 24);
  const gp = onScreen(s, vp, P ? 0.1 : fx + 0.1, P ? 0.7 : 0.22, 80);
  s.galaxy = { vis: 0.75 - 0.3 * clamp(p / 2) + 0.15 * ret, pos: gp.pos, scale: 2.0 + 0.5 * grow, form: 1, growth: 0.3 + 0.6 * grow, tilt: 1.2, warm: th };

  // Drache
  const d = s.dragon;
  d.tone = 1 - 0.6 * ret; d.maturity = 1;
  d.warm = th * (1 - ret);
  const at = (st: Stop) => {
    const w = onScreen(s, vp, P ? st.x * 0.5 : fx + st.x, P ? 0.52 + st.y * 0.26 : fy + st.y, st.depth * (P ? 1.15 : 1));
    return { pos: w.pos, yaw: st.yaw + w.heading };
  };
  const pa = at(a), pb = at(b);
  d.pos = mix3(pa.pos, pb.pos, k); d.pos[1] += moving * 0.8;
  d.yaw = lerp(pa.yaw, pb.yaw, k);
  d.scale = sizeOf(1, vp) * lerp(a.size, b.size, k);
  d.roll = moving * 0.3 * Math.sign(b.x - a.x || 1); d.pitch = moving * 0.12;
  d.flapRate = 0.55 + moving * 0.4; d.flapAmp = 0.6 + moving * 0.25; d.hold = 0.35 * (1 - moving); d.speed = 0.2 + 0.7 * moving;
  d.vis = P ? lerp(a.port, b.port, k) : 1;
  // Während der Produktdarstellung tritt er zurück: weniger Leuchtkraft, ruhiger.
  const quiet = clamp(p) * (1 - ret);
  d.energy = 1 - 0.35 * quiet + 0.25 * drive; d.lit = 1 - 0.22 * quiet;
  d.speed += 0.5 * drive; d.flapRate += 0.25 * drive;

  // Erstes Bild: der Drache umkreist den Energiekern, aus dem das Smartphone entsteht.
  const hero = 1 - smooth(clamp(p / 0.7));
  if (hero > 0) {
    const ang = q.time * 0.42 + 0.6;
    const ox = (P ? 0.5 : 0.36) * Math.cos(ang), oz = Math.sin(ang);
    const w = P ? onScreen(s, vp, ox, 0.56 + 0.1 * oz, 26 - 5 * oz) : onScreen(s, vp, fx + ox, fy + 0.08 * Math.sin(ang * 2), 25 - 6 * oz);
    const orbit = { pos: w.pos, yaw: w.heading + ang + Math.PI / 2 };
    d.pos = mix3(d.pos, orbit.pos, hero);
    d.yaw = lerp(d.yaw, orbit.yaw - Math.round((orbit.yaw - d.yaw) / (Math.PI * 2)) * Math.PI * 2, hero);
    d.roll = lerp(d.roll, -0.35, hero); d.bend = -0.35 * hero; d.speed = lerp(d.speed, 0.7, hero);
    d.flapRate = lerp(d.flapRate, 0.7, hero); d.hold = lerp(d.hold, 0.2, hero);
    d.scale *= lerp(1, P ? 0.8 : 0.9, hero);
  }
  if (intro < 1) s.core = { vis: (1 - smooth(clamp((intro - 0.55) / 0.3))) * smooth(clamp((intro - 0.08) / 0.3)), pos: hub.pos, scale: 1.1, col: mix3(PALETTE.mint, PALETTE.gold, th) };

  // Ernährung: Der Raum wird dunkler und ruhiger, der Blick gehört dem Sternbild. Mit dem Sternbild hellt sich die
  // Umgebung sanft und stetig auf – ohne Belohnungseffekt, denn ein überschrittenes Ziel ist kein Erfolgsmoment.
  if (q.focus > 0) {
    s.env.nebula *= 1 - 0.4 * q.focus * (1 - 0.5 * q.nutri);
    s.env.lift -= 0.16 * q.focus * (1 - 0.6 * q.nutri);
    s.env.stars = 1 - 0.3 * q.focus * (1 - q.nutri);
    s.galaxy.vis *= 1 - 0.5 * q.focus * (1 - q.nutri);
    d.energy -= 0.25 * q.focus * (1 - q.nutri);
    s.cam.pos[2] -= 1.2 * q.focus;
  }

  // Designwechsel: Energie sammelt sich am Smartphone, ein Lichtimpuls breitet sich aus, die Farbwelt kippt.
  if (q.themeAge >= 0 && q.themeAge < 3) {
    const g = q.themeAge;
    const col: Vec3 = th > 0.5 ? [...PALETTE.gold] : [...PALETTE.mint];
    s.shock2 = { age: g - 0.22, pos: hub.pos, power: 0.75, col };
    s.core = { vis: windowed(g, 0, 0.2, 0.3, 0.7) * 0.8, pos: hub.pos, scale: 0.9, col };
    s.env.lift += 0.1 * pulse(g, 0.22, 1.2);
    d.energy += 0.5 * pulse(g, 0.3, 1.0); d.sheen = g > 0.3 && g < 1.6 ? (g - 0.3) / 1.3 : -1;
  }

  // Zum Schluss: der Drache blickt in eine violette Galaxie, ein Portal zur Geschichte entsteht.
  if (ret > 0) {
    const pp = onScreen(s, vp, P ? 0.2 : fx + 0.12, P ? 0.5 : 0.1, 26);
    s.portal = { open: 0.8 * smooth(clamp((ret - 0.35) / 0.6)), pos: pp.pos, scale: P ? 0.7 : 1, yaw: 0, tone: 0 };
    d.headPitch = 0.2 * ret; d.hold = lerp(d.hold, 0.5, ret); d.curl = 0.3 * ret;
    s.galaxy.warm = 0;
  }

  // Eröffnung: Die Kamera verlässt das Portal, die Galaxie entfaltet sich, der Kern erscheint.
  if (intro < 1) {
    const t = intro;
    s.galaxy.form = smooth(clamp(t / 0.55));
    s.galaxy.vis *= smooth(clamp(t / 0.25));
    const push = 1 - smoother(clamp(t / 0.75));
    s.cam.pos = [0, 0.4, 16 + 12 * push];
    s.env.nebula *= 0.5 + 0.5 * smooth(clamp(t / 0.6));
    s.env.warp = 0.5 * (1 - smooth(clamp(t / 0.4)));
    d.vis *= easeOut(clamp((t - 0.2) / 0.3));
  }
  return s;
}
