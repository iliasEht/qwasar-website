import { baseState, PALETTE, type SceneState, type Viewport } from '../core/state';
import { track, path3, smooth, easeOut, easeIn, pulse, mix3, clamp, lerp, windowed, type Vec3 } from '../core/math';
import { headOf, sizeOf } from './common';

/**
 * Gemeinsamer Einstieg in fünf Szenen:
 *   1 Stille (0–2,2 s) · 2 Erwachen (–4,6) · 3 Flug (–7,6) · 4 Energie (–9,2) · 5 Dimensionsriss (–11,4)
 * `t` läuft bis INTRO_END und bleibt dort (Auswahl). `enter` beschreibt den Flug in eine Welt.
 */
export const INTRO_END = 11.4;
/** Ab hier ist die Auswahl bedienbar. */
export const READY_AT = 10.3;
/** Dauer des Flugs in eine Dimension. */
export const ENTER_DUR = 2.6;
export type Side = 'story' | 'qwasar';

const HEADING = -0.62;                                       // Flugrichtung in Szene 3 (Kopf zeigt nach rechts vorn)
const DIR: Vec3 = [Math.cos(HEADING), 0.12, -Math.sin(HEADING)];
const travel = track([[4.4, 0], [5.4, 14, easeIn], [7.0, 62], [8.2, 76, easeOut]]);
const camPos = path3([
  [0, [3.6, 0.7, 7.4]], [2.2, [3.3, 0.8, 6.9]], [4.4, [4.6, 1.2, 9.5]], [5.5, [7.2, 1.6, 5.4]], [6.6, [1.5, 2.6, 11.5]], [7.6, [-3, 1, 14.5]], [9.2, [0, 0.2, 16.5]], [INTRO_END, [0, 0, 16]],
]);
const fov = track([[0, 28], [2.6, 28], [4.4, 36], [7.6, 40], [INTRO_END, 42]]);
const lit = track([[2.2, 0], [3.2, 0.25], [4.3, 1]]);
const curl = track([[2.4, 0.62], [4.4, 0.1], [5.2, 0], [7.4, 0], [8.6, 0.22], [9.4, 0]]);
const spreadW = track([[2.6, 0.08], [4.3, 0.55], [5.0, 1], [7.4, 1], [8.3, 0.9], [9.6, 0.3]]);
const speed = track([[4.2, 0.05], [5.2, 1.3], [7.0, 1.2], [8.0, 0.2], [INTRO_END, 0.15]]);
const split = track([[8.75, 0], [10.2, 1, easeOut]]);
const spread = track([[9.0, 0], [11.0, 1]]);
const toGuard = track([[7.6, 0], [9.6, 1]]);

export function gatewayState(t: number, hoverA: number, hoverB: number, enter: { side: Side; k: number } | null, vp: Viewport): SceneState {
  const s = baseState();
  const P = vp.portrait;
  const d = s.dragon;
  const size = sizeOf(1, vp) * (P ? 0.86 : 0.86);
  d.scale = size; d.tone = 0.5; d.maturity = 1;

  // Kamera
  s.cam.pos = camPos(t); s.cam.fov = fov(t);
  s.cam.shake = pulse(t, 8.6, 2.4) * 0.6;
  s.env.nebula = lerp(0.12, 0.85, smooth(clamp((t - 2.4) / 4)));
  s.env.stars = lerp(0.35, 1, smooth(clamp((t - 0.3) / 3)));
  const dist = travel(t);
  s.env.drift = [-DIR[0] * dist, -DIR[1] * dist, -DIR[2] * dist];

  // Drache: ruht im Dunkeln, erwacht, fliegt, sammelt Energie, bezieht Stellung am Riss.
  const g = toGuard(t);
  const guard: Vec3 = P ? [1.6, 0.25, 0] : [0, 3.3, 0];
  d.pos = [guard[0] * g, guard[1] * g, guard[2] * g];
  d.yaw = lerp(HEADING, 0, g);
  d.pitch = (P ? 0 : 1.5708) * smooth(clamp((t - 8.0) / 1.5)) + 0.12 * windowed(t, 4.3, 5.0, 6.8, 7.6);
  d.roll = -0.35 * windowed(t, 5.0, 5.8, 6.4, 7.2);
  d.lit = lit(t);
  d.eyes = smooth(clamp((t - 1.15) / 0.5));
  d.energy = 0.55 + 0.45 * smooth(clamp((t - 2.6) / 1.6)) + 0.7 * windowed(t, 7.7, 8.5, 8.8, 9.8);
  d.pulse = t > 2.4 && t < 4.6 ? clamp((t - 2.5) / 1.7) * 1.15 - 0.05 : -1;
  d.curl = curl(t); d.spread = spreadW(t); d.speed = speed(t);
  d.hold = windowed(t, 7.6, 8.3, 8.7, 9.4) * 0.8 + smooth(clamp((t - 9.2) / 1.2)) * 0.5;
  d.flapRate = t < 4.3 ? 0.3 : t < 7.4 ? 1.05 : 0.5;
  d.flapAmp = track([[2.4, 0.05], [4.4, 0.5], [5, 0.9], [7.2, 0.8], [8.2, 0.25], [9.6, 0.35]])(t);
  d.wave = lerp(0.35, 1, smooth(clamp((t - 3.4) / 1.4)));
  d.arch = 0.6;
  d.jaw = windowed(t, 8.45, 8.65, 9.0, 9.7);
  d.headPitch = 0.3 * windowed(t, 2.6, 3.6, 4.2, 4.8) - 0.3 * windowed(t, 7.7, 8.4, 8.5, 8.7) + 0.25 * windowed(t, 8.5, 8.7, 9.1, 9.9);
  d.sheen = t > 5.2 && t < 7.4 ? (t - 5.2) / 2.0 : -1;

  // Blick: erst das Gesicht, dann der ganze Körper, zuletzt die Bildmitte.
  const head = headOf(d);
  const f = track([[0, 1], [3.2, 1], [4.8, 0.3], [7.6, 0.2], [9.4, 0]])(t);
  const body: Vec3 = [d.pos[0] - Math.cos(d.yaw) * 2 * size * (1 - g), d.pos[1] * (1 - g), d.pos[2]];
  s.cam.look = [lerp(body[0], head[0], f), lerp(body[1], head[1], f), lerp(body[2], head[2], f)];
  if (t > 9.2) s.cam.look = mix3(s.cam.look, [0, 0, 0], smooth(clamp((t - 9.2) / 1.2)));

  s.field = { vis: windowed(t, 4.2, 5.2, 7.4, 8.6), density: 0.75, hot: 0, rise: 0 };
  const gather = windowed(t, 7.5, 8.4, 8.55, 8.9);
  s.env.pull = gather * 0.5; s.env.pullPos = d.pos; s.aura.gather = gather;
  s.shock = { age: t - 8.6, pos: [...d.pos], power: 0.9, col: [0.4, 0.95, 0.75] };
  s.burstA = { age: t - 8.6, pos: [...d.pos], power: 0.8 };
  s.env.ripple = t >= 8.6 ? t - 8.6 : -1;
  s.env.veil = pulse(t, 8.6, 3.2) * 0.16; s.env.veilCol = [0.75, 1, 0.9];
  s.env.split = split(t); s.env.spread = spread(t);
  s.shards.vis = smooth(clamp((t - 9.2) / 1.6));
  s.env.hoverA = hoverA; s.env.hoverB = hoverB;
  s.env.riftGlow = 0.3 * Math.max(hoverA, hoverB) + pulse(t, 8.75, 0.9) * 0.7;

  // Auswahl: Kamera und Kopf des Drachen wenden sich der Welt zu, über der der Zeiger steht.
  const lean = hoverB - hoverA;
  if (P) { s.cam.pos[1] -= lean * 0.7; d.headPitch += -lean * 0.4; }
  else { s.cam.pos[0] += lean * 1.0; d.bend = -lean * 0.12; d.roll += lean * 0.5; }

  if (enter) {
    const k = clamp(enter.k / ENTER_DUR), dir = enter.side === 'story' ? -1 : 1;
    const turn = smooth(clamp(k / 0.34)), fly = easeIn(clamp((k - 0.16) / 0.84));
    const p0 = d.pos;
    if (P) { d.pitch = -dir * 1.1 * turn; d.pos = [p0[0] * (1 - fly), p0[1] - dir * 12 * fly, -20 * fly]; }
    else { d.pitch = 1.5708 * (1 - turn) + 0.15 * turn; d.yaw = (dir < 0 ? Math.PI : 0) * turn - dir * 0.5 * fly; d.pos = [dir * 15 * fly, p0[1] * (1 - turn * 0.8), -22 * fly]; }
    d.flapRate = 1.15; d.flapAmp = 0.9; d.hold = 0; d.spread = lerp(d.spread, 1, turn); d.speed = 0.3 + fly; d.bend = 0;
    d.scale = size * (1 - 0.55 * fly);
    d.tone = lerp(0.5, enter.side === 'story' ? 0 : 1, k);
    const push = smooth(k);
    s.cam.pos = P ? [0, -dir * 3 * push, 16 - 8 * push] : [dir * 4.5 * push, 0, 16 - 8 * push];
    s.cam.look = P ? [0, -dir * 6 * push, -10 * push] : [dir * 7 * push, 0, -10 * push];
    s.env.shift = -dir * 1.9 * smooth(clamp((k - 0.1) / 0.75));
    s.env.riftGlow = 1.1 * (1 - k);
    s.env.warp = 0.8 * smooth(clamp((k - 0.3) / 0.5));
    s.shards.vis = 1 - smooth(clamp(k / 0.6));
    const pal = enter.side === 'story' ? [PALETTE.storyA, PALETTE.storyB, PALETTE.storyC] : [PALETTE.qwA, PALETTE.qwB, PALETTE.qwC];
    s.env.colA = mix3(s.env.colA, pal[0], push); s.env.colB = mix3(s.env.colB, pal[1], push); s.env.colC = mix3(s.env.colC, pal[2], push);
    s.env.hoverA = enter.side === 'story' ? 1 : 0; s.env.hoverB = enter.side === 'qwasar' ? 1 : 0;
    s.env.drift = [s.env.drift[0], s.env.drift[1], s.env.drift[2] + 30 * fly];
  }
  return s;
}
