import { baseState, PALETTE, type SceneState, type Viewport } from '../core/state';
import { track, smooth, easeIn, easeOut, pulse, mix3, clamp, lerp, windowed, blend, type Vec3 } from '../core/math';
import { free, headOf, onScreen, pose, sizeOf } from './common';
import { constellationSpots } from '../content/constellations';

/**
 * Regie der Geschichte: Prolog und sechs Kapitel. Die gesamte Szene ist eine reine Funktion der Zeit –
 * vorwärts, rückwärts und bei Sprüngen entsteht immer genau ein eindeutiger Zustand.
 * Jedes Kapitel besitzt eine eigene Funktion mit lokaler Zeit; an den Kapitelgrenzen wird überblendet.
 */
export const CHAPTERS = [
  { id: 'prolog', t: 0, title: 'Der Blick zurück' },
  { id: 'kapitel-1', t: 14, title: 'Der Tiefpunkt' },
  { id: 'kapitel-2', t: 40, title: 'Die Entscheidung' },
  { id: 'kapitel-3', t: 68, title: 'Als alles zerbrach' },
  { id: 'kapitel-4', t: 98, title: 'Der Wiederaufstieg' },
  { id: 'kapitel-5', t: 126, title: 'Ein neues Ziel' },
  { id: 'kapitel-6', t: 152, title: 'Warum Qwasar entstand' },
] as const;
export const STORY_END = 182;
/** Ruhige Standbilder je Abschnitt (reduzierte Bewegung, Vorschaubilder). */
export const STILLS = [5, 36.5, 52, 93, 124.5, 143, 178.5];
const BLEND = 1.8;

type Chapter = (u: number, vp: Viewport) => SceneState;
const T = Math.PI * 2;

function story(pal: [Vec3, Vec3, Vec3]): SceneState {
  const s = baseState();
  s.env.colA = [...pal[0]]; s.env.colB = [...pal[1]]; s.env.colC = [...pal[2]];
  s.cam.pos = [0, 0.5, 16]; s.cam.look = [0, 0.3, 0];
  s.dragon.tone = 0;
  return s;
}
const mixPal = (s: SceneState, a: [Vec3, Vec3, Vec3], b: [Vec3, Vec3, Vec3], k: number) => {
  s.env.colA = mix3(a[0], b[0], k); s.env.colB = mix3(a[1], b[1], k); s.env.colC = mix3(a[2], b[2], k);
};
const P_STORY: [Vec3, Vec3, Vec3] = [PALETTE.storyA, PALETTE.storyB, PALETTE.storyC];
const P_LOW: [Vec3, Vec3, Vec3] = [PALETTE.lowA, PALETTE.lowB, PALETTE.lowC];
const P_RISE: [Vec3, Vec3, Vec3] = [PALETTE.riseA, PALETTE.riseB, PALETTE.riseC];
const P_FALL: [Vec3, Vec3, Vec3] = [PALETTE.fallA, PALETTE.fallB, PALETTE.fallC];
const P_HEAL: [Vec3, Vec3, Vec3] = [PALETTE.healA, PALETTE.healB, PALETTE.healC];
const P_GOAL: [Vec3, Vec3, Vec3] = [PALETTE.goalA, PALETTE.goalB, PALETTE.goalC];
const P_QW: [Vec3, Vec3, Vec3] = [[0.0, 0.3, 0.2], [0.02, 0.1, 0.09], [0.95, 0.9, 0.6]];

/** Der eine Stern: Ziel in Kapitel 1, Ursprung der Sternbilder in Kapitel 5, Kern von Qwasar in Kapitel 6. */
const starSpot = (vp: Viewport): [number, number] => (vp.portrait ? [0.5, 0.84] : [0.66, 0.7]);
function star(s: SceneState, vp: Viewport, i: number, size = 1.3) {
  const [x, y] = starSpot(vp);
  const p = onScreen(s, vp, x, y, 70).pos;
  s.lights[0] = { pos: p, col: [0.9, 0.94, 1], i: i * 0.8, size: size * 9 };
  return p;
}
/** Asteroid, auf dem der Drache liegt, und die Lage des Drachen darauf. */
function onRock(s: SceneState, vp: Viewport, crack: number, vis = 1) {
  const [fx, fy] = free(vp);
  const w = onScreen(s, vp, fx + (vp.portrait ? 0 : 0.02), fy - (vp.portrait ? 0.2 : 0.4), 15);
  const sc = vp.portrait ? 0.8 : 1.1;
  s.rock = { vis, pos: w.pos, scale: sc, crack };
  const d = s.dragon;
  d.pos = [w.pos[0] + 0.9 * sc, w.pos[1] + 1.2 * sc + 0.36 * d.scale, w.pos[2] + 0.2];
  d.yaw = -2.55 + w.heading;
}
const rotY = (p: Vec3, c: Vec3, a: number): Vec3 => {
  const x = p[0] - c[0], z = p[2] - c[2], ca = Math.cos(a), sa = Math.sin(a);
  return [c[0] + x * ca + z * sa, p[1], c[2] - x * sa + z * ca];
};

// ───────────────────────────── Prolog – Der Blick zurück ─────────────────────────────
const prolog: Chapter = (u, vp) => {
  const s = story(P_STORY);
  const d = s.dragon;
  s.env.nebula = 0.85;
  const back = smooth(clamp((u - 9.6) / 4.4));                 // Rückblende
  d.maturity = lerp(1, 0.02, back); d.vitality = lerp(1, 0.32, back); d.energy = lerp(1, 0.25, back);
  d.scale = sizeOf(d.maturity, vp);
  s.cam.pos = [0, 0.5, 16 - 1.2 * smooth(clamp(u / 9))];
  pose(s, vp, d, 0.02, -0.02 + 0.03 * Math.sin(u * 0.5), 15, -2.5);
  d.flapRate = 0.42; d.flapAmp = 0.5; d.hold = 0.35; d.speed = 0.25; d.arch = 1.1;
  const lookStar = windowed(u, 4.2, 6.2, 12, 14);
  d.headYaw = 0.75 * lookStar; d.headPitch = 0.4 * lookStar;
  d.sheen = u > 1 && u < 4 ? (u - 1) / 3 : -1;
  const sp = star(s, vp, 0.75 + 0.5 * lookStar);
  s.env.ray = 0.2 + 0.25 * lookStar; s.env.rayPos = sp;
  const g = onScreen(s, vp, vp.portrait ? 0.3 : 0.3, vp.portrait ? 0.62 : 0.28, 75);
  s.galaxy = { vis: 0.9 * (1 - back), pos: g.pos, scale: 1.9, form: 1, growth: 0.85, tilt: 1.25, warm: 0 };
  // Kamera nähert sich dem Auge.
  const eye = smooth(clamp((u - 6.6) / 3.2)) * (1 - smooth(clamp((u - 11.5) / 2.5)));
  const h = headOf(d);
  s.cam.look = mix3(s.cam.look, h, eye * 0.85);
  s.cam.fov = lerp(42, 19, eye);
  s.env.warp = 0.85 * windowed(u, 9.6, 11.4, 12.8, 14);
  s.env.veil = 0.3 * windowed(u, 10.2, 11.8, 12.6, 14); s.env.veilCol = [0.3, 0.26, 0.6];
  return s;
};

// ───────────────────────────── Kapitel 1 – Der Tiefpunkt ─────────────────────────────
const tries = track([[0, -0.22], [2.8, 0.2, easeOut], [4.6, -0.12, easeIn], [6.6, 0.12, easeOut], [8.3, -0.2, easeIn], [9.4, -0.16]]);
const ch1: Chapter = (u, vp) => {
  const s = story(P_LOW);
  const d = s.dragon;
  s.env.nebula = 0.5; s.env.lift = 0.05;
  d.maturity = 0.02; d.vitality = 0.32; d.energy = 0.22; d.scale = sizeOf(0.02, vp);
  const land = smooth(clamp((u - 9.2) / 2.8));
  const look = smooth(clamp((u - 19) / 2.5));
  const sp = star(s, vp, 0.85 + 0.45 * look);
  s.env.ray = 0.22 + 0.2 * look; s.env.rayPos = sp;
  // Flugversuche: er steigt, wird zurückgezogen, sinkt.
  const y = tries(u), vy = (tries(u + 0.15) - tries(u - 0.15)) / 0.3;
  pose(s, vp, d, 0.03 * Math.sin(u * 0.8), y, 15, 0.8);
  const air = { pos: d.pos, yaw: d.yaw };
  d.pitch = clamp(vy * 2.4, -0.5, 0.6) * (1 - land);
  const tired = smooth(clamp(u / 8.5));
  d.flapRate = lerp(1.05, 0.7, tired); d.flapAmp = lerp(0.9, 0.42, tired) * (1 - land);
  d.wobble = (0.2 + 0.5 * tired) * (1 - land); d.speed = 0.4 * (1 - land) + 0.05; d.wave = 1 - 0.5 * land;
  s.env.pull = 0.12 * (1 - land) * clamp(-vy * 4); s.env.pullPos = [d.pos[0], d.pos[1] - 14, d.pos[2]];
  // Landung auf dem Asteroiden.
  onRock(s, vp, 0, smooth(clamp((u - 6.5) / 2.5)));
  const ground = { pos: d.pos, yaw: d.yaw };
  d.pos = mix3(air.pos, ground.pos, land); d.yaw = lerp(air.yaw, ground.yaw - T, land) + T * land;
  d.legs = smooth(clamp((u - 9.6) / 1.6)); d.slump = 0.9 * smooth(clamp((u - 10.4) / 2.6));
  d.spread = lerp(1, 0.1, land); d.hold = land; d.curl = 0.42 * land; d.arch = 1 - 0.3 * land;
  // Er senkt den Kopf – und hebt ihn wieder zum Stern.
  d.headPitch = -0.55 * smooth(clamp((u - 12.5) / 2.5)) * (1 - look) + 0.5 * look;
  d.headYaw = 0.55 * look;
  d.eyes = lerp(1, 0.35, smooth(clamp((u - 12.5) / 2.5))) + 0.65 * look;
  d.slump -= 0.22 * look;
  const face = windowed(u, 13, 18.5, 24, 26);
  s.cam.look = mix3(s.cam.look, headOf(d), 0.7 * face);
  s.cam.fov = lerp(42, 31, face);
  return s;
};

// ───────────────────────────── Kapitel 2 – Die Entscheidung ─────────────────────────────
const climb = track([[4.6, 0], [6, 2.5, easeIn], [17, 31], [19.5, 33.5, easeOut]]);
const STEPS = 6;
const ch2: Chapter = (u, vp) => {
  const s = story(P_RISE);
  const d = s.dragon;
  mixPal(s, P_LOW, P_RISE, smooth(clamp(u / 6)));
  s.env.nebula = 0.5 + 0.25 * smooth(clamp(u / 10)); s.env.lift = 0.05;
  const grow = smooth(clamp((u - 5.5) / 12));
  d.maturity = lerp(0.02, 0.45, grow); d.vitality = lerp(0.32, 0.9, smooth(clamp((u - 1) / 12)));
  d.energy = lerp(0.22, 0.9, smooth(clamp((u - 0.8) / 5))); d.scale = sizeOf(d.maturity, vp);
  d.pulse = u > 0.8 && u < 3.4 ? 0.19 + ((u - 0.8) / 2.6) * 0.9 : -1;
  const sp = star(s, vp, 1.2 * (1 - smooth(clamp((u - 4) / 4))) + 0.5);
  s.env.ray = 0.3; s.env.rayPos = sp;

  // Sternenpfad: feste Punkte im Raum, an denen der Drache vorbeisteigt.
  const [fx, fy] = free(vp);
  for (let i = 0; i < STEPS; i++) {
    const hgt = 5.5 + i * 4.6;
    const ref = story(P_RISE); ref.cam.pos[1] += hgt; ref.cam.look[1] += hgt;
    const p = onScreen(ref, vp, fx + (i % 2 ? 0.2 : -0.12) * (vp.portrait ? 0.55 : 1), fy + 0.02, 18).pos;
    const reached = smooth(clamp((climb(u) - hgt + 1.5) / 2));
    s.lights[i + 1] = { pos: p, col: mix3(PALETTE.gold, PALETTE.mint, i / STEPS), i: 0.25 + 0.8 * reached, size: 1.5 + 1.1 * reached };
    if (i > 0) s.links = Math.max(s.links, i - 1 + reached);
  }
  // Aufstehen, Sprung, Aufstieg.
  onRock(s, vp, 0);
  const ground = { pos: d.pos, yaw: d.yaw };
  const h = climb(u);
  const stand = smooth(clamp((u - 2.6) / 2));
  const fly = smooth(clamp((u - 4.6) / 1.6));
  s.cam.pos[1] += h; s.cam.look[1] += h;
  const back = windowed(u, 17, 19.5, 20.2, 21.6);              // Blick zurück auf den Weg
  s.cam.pos[2] += 8 * back; s.cam.look[1] -= 9 * back;
  pose(s, vp, d, 0.04 * Math.sin(u * 0.7), -0.16 + 0.14 * smooth(clamp((u - 6) / 8)), 15, -2.3);
  const air = { pos: d.pos, yaw: d.yaw };
  d.pos = mix3(ground.pos, air.pos, fly); d.yaw = lerp(ground.yaw, air.yaw, fly);
  d.legs = 1 - smooth(clamp((u - 5) / 1.5)); d.slump = 0.68 * (1 - stand); d.curl = 0.42 * (1 - stand);
  d.spread = lerp(0.1, 1, smooth(clamp((u - 3.4) / 1.4))); d.hold = 1 - smooth(clamp((u - 3.6) / 1.2));
  d.headPitch = 0.5 * (1 - fly); d.headYaw = 0.55 * (1 - stand);
  d.pitch = 0.95 * fly * (1 - smooth(clamp((u - 17.5) / 2)));
  d.flapRate = 0.95; d.flapAmp = 0.88 * smooth(clamp((u - 4) / 1)); d.speed = 0.1 + 0.8 * fly;
  d.sheen = u > 9 && u < 11.5 ? (u - 9) / 2.5 : u > 13.5 && u < 16 ? (u - 13.5) / 2.5 : -1;

  // Der kosmische Spiegel: Er sieht darin noch immer seine frühere Gestalt.
  const m = smooth(clamp((u - 20) / 2.4));
  if (m > 0) {
    const mp = onScreen(s, vp, fx + (vp.portrait ? 0.1 : 0.16), fy + (vp.portrait ? 0.14 : 0.1), 25);
    s.mirror = { vis: m, pos: mp.pos, scale: vp.portrait ? 0.72 : 1, yaw: mp.heading - 0.12 };
    const gs = sizeOf(0.02, vp) * 0.95;
    s.ghost = { ...s.dragon, vis: m, maturity: 0.02, vitality: 0.3, energy: 0.2, scale: gs, pos: [mp.pos[0] + 0.3, mp.pos[1] - 0.6 * gs, mp.pos[2] - 1.2],
      yaw: -1.5708 + mp.heading - 0.25, pitch: -0.12, roll: 0, slump: 0.6, wobble: 0.15, spread: 0.2, hold: 0.8, flapAmp: 0.2, flapRate: 0.5, legs: 0, curl: 0.3,
      headPitch: -0.2, headYaw: 0, eyes: 0.6, speed: 0.05, sheen: -1, pulse: -1, hurt: 0.3, jaw: 0, bend: 0, lit: 0.9, tone: 0, arch: 0.8, wave: 0.5 };
    const here = { pos: d.pos, yaw: d.yaw, pitch: d.pitch };
    pose(s, vp, d, vp.portrait ? -0.25 : -0.1, vp.portrait ? -0.3 : -0.3, 12.5, 1.5708 - 0.3);
    d.pos = mix3(here.pos, d.pos, m); d.yaw = lerp(here.yaw + T, d.yaw + T, m) - T; d.pitch = lerp(here.pitch, 0.3, m);
    d.curl = 0.5 * m; d.hold = 0.5 * m; d.flapAmp = lerp(d.flapAmp, 0.45, m); d.flapRate = lerp(0.95, 0.5, m); d.speed = lerp(d.speed, 0.1, m);
    d.headPitch = -0.15 * m; s.env.nebula *= 1 - 0.25 * m;
  }
  return s;
};

// ───────────────────────────── Kapitel 3 – Als alles zerbrach ─────────────────────────────
const Q1 = 10, Q2 = 18.5;
const rush = track([[0, 0], [9, 150], [10.6, 163, easeOut]]);
const fall = track([[10, 0], [12, 12, easeIn], [19, 105], [21.5, 116, easeOut]]);
const ch3: Chapter = (u, vp) => {
  const s = story(P_FALL);
  const d = s.dragon;
  mixPal(s, P_RISE, P_FALL, smooth(clamp(u / 7)));
  const down = smooth(clamp((u - Q1) / 1.2));
  const landed = smooth(clamp((u - 20) / 2.6));
  s.env.nebula = 0.62; s.env.lift = 0.07 + 0.05 * landed;
  d.maturity = lerp(0.45, 0.55, smooth(clamp(u / 9)));
  d.vitality = lerp(0.9, 0.3, smooth(clamp((u - 3) / 9))); d.hurt = smooth(clamp((u - 4) / 6)) * 0.75 + 0.25 * landed;
  d.energy = lerp(0.9, 0.3, smooth(clamp((u - 3) / 8))); d.scale = sizeOf(d.maturity, vp);
  d.lit = 1 - 0.12 * landed;
  pose(s, vp, d, 0.03 * Math.sin(u * 1.3), 0.04 * Math.sin(u * 1.7) * (1 - down), 15, -2.5);
  const dirx = Math.cos(d.yaw), dirz = -Math.sin(d.yaw);
  const r = rush(u), f = fall(u);
  s.env.drift = [-dirx * r, f, -dirz * r];
  s.field = { vis: 1 - 0.45 * landed, density: 1, hot: 0.15 + 0.4 * smooth(clamp(u / 9)) - 0.25 * landed, rise: 0 };
  // Der Sternenpfad wird instabil und erlischt.
  const [fx, fy] = free(vp);
  const fade = 1 - smooth(clamp(u / 5.5));
  for (let i = 0; i < 4; i++) {
    const p = onScreen(s, vp, fx - 0.2 + i * 0.16 * (vp.portrait ? 0.6 : 1), fy + 0.34 + 0.1 * Math.sin(i * 2.1 + u * 3.3) * (1 - fade), 22).pos;
    s.lights[i + 1] = { pos: p, col: mix3(PALETTE.gold, [1, 0.5, 0.4], 1 - fade), i: fade * (0.6 + 0.4 * Math.sin(u * (5 + i) + i)), size: 2.4 };
  }
  s.links = 3 * fade * (0.6 + 0.4 * Math.sin(u * 6.1));
  // Flug durch das Asteroidenfeld, immer schneller, immer erschöpfter.
  d.speed = lerp(0.9, 1.5, smooth(clamp(u / 8))) * (1 - down) + 0.5 * down * (1 - landed);
  d.flapRate = lerp(1.1, 1.6, smooth(clamp(u / 8))); d.flapAmp = lerp(0.9, 0.12, down);
  d.roll = 0.4 * Math.sin(u * 1.9) * (1 - down) + 0.9 * Math.sin((u - Q1) * 0.8) * down * (1 - landed);
  d.wobble = 0.5 * smooth(clamp((u - 5) / 5)) * (1 - landed);
  d.pitch = -0.95 * down * (1 - landed); d.spread = lerp(1, 0.35, down); d.slump = 0.35 * down;
  // Zwei Erschütterungen.
  const col: Vec3 = [0.9, 0.3, 0.4];
  s.shock = { age: u >= Q2 ? u - Q2 : u - Q1, pos: [...d.pos], power: 1.1, col };
  s.burstA = { age: u - Q1, pos: [...d.pos], power: 0.8 }; s.burstB = { age: u - Q2, pos: [...d.pos], power: 1 };
  s.env.ripple = u >= Q2 ? u - Q2 : u >= Q1 ? u - Q1 : -1;
  s.cam.shake = pulse(u, Q1, 1.6) * 0.8 + pulse(u, Q2, 1.4) * 0.9 + 0.1 * smooth(clamp(u / 8)) * (1 - landed);
  s.env.veil = (pulse(u, Q1, 2.4) + pulse(u, Q2, 2.2)) * 0.13; s.env.veilCol = [0.45, 0.08, 0.14];
  s.meteors = { vis: windowed(u, Q1 - 0.5, Q1 + 1.5, 20, 22.5), clock: u - Q1 + 3 };
  // Er landet auf einem zerbrochenen Asteroiden. Ein schwaches Licht bleibt in seiner Brust.
  if (landed > 0) {
    const air = { pos: d.pos, yaw: d.yaw };
    onRock(s, vp, 0.75, landed);
    s.rock.pos = [s.rock.pos[0], s.rock.pos[1] - (1 - landed) * 9, s.rock.pos[2]];
    d.pos = mix3(air.pos, [d.pos[0], d.pos[1], d.pos[2]], landed); d.yaw = lerp(air.yaw, d.yaw, landed);
    d.slump = lerp(d.slump, 1, landed); d.legs = landed; d.spread = lerp(d.spread, 0.14, landed); d.hold = landed; d.curl = 0.4 * landed;
    d.headPitch = -0.45 * landed; d.eyes = 1 - 0.55 * landed; d.energy = lerp(d.energy, 0.26, landed);
    d.pulse = 0.19 + 0.012 * Math.sin(u * 2.2);
    const face = smooth(clamp((u - 23) / 5));
    s.cam.fov = lerp(42, 35, face); s.cam.look = mix3(s.cam.look, [d.pos[0] - 1, d.pos[1], d.pos[2]], 0.4 * face);
  }
  return s;
};

// ───────────────────────────── Kapitel 4 – Der Wiederaufstieg ─────────────────────────────
const ascend = track([[18.6, 0], [20, 6, easeIn], [24.5, 82], [26.5, 90, easeOut]]);
const ch4: Chapter = (u, vp) => {
  const s = story(P_HEAL);
  const d = s.dragon;
  mixPal(s, P_FALL, P_HEAL, smooth(clamp((u - 1) / 8)));
  const heal = smooth(clamp((u - 4) / 7));
  const up = smooth(clamp((u - 10) / 3));
  const above = smooth(clamp((u - 22.3) / 2.2));
  s.env.nebula = 0.62 + 0.25 * above; s.env.lift = 0.12 + 0.1 * above;
  d.maturity = lerp(0.55, 0.85, smooth(clamp((u - 9) / 14)));
  d.vitality = lerp(0.3, 1, heal); d.hurt = 1 - heal; d.energy = lerp(0.26, 1, smooth(clamp((u - 1) / 10)));
  d.lit = lerp(0.88, 1, heal); d.scale = sizeOf(d.maturity, vp);
  // Erst ein Lichtimpuls, dann ein zweiter; danach ein goldener Strom.
  d.pulse = u > 1 && u < 2.9 ? 0.19 + ((u - 1) / 1.9) * 0.9 : u > 3.4 && u < 5.3 ? 0.19 + ((u - 3.4) / 1.9) * 0.9 : u < 1 ? 0.19 : -1;
  d.sheen = u > 8.6 && u < 11.6 ? (u - 8.6) / 3 : -1;
  s.field = { vis: 0.55 * (1 - smooth(clamp((u - 19) / 2))), density: 0.55, hot: 0.15 * (1 - heal), rise: track([[3.6, 0], [18, 2.4]])(u) };
  s.aura.gather = 0.5 * windowed(u, 5, 8, 10, 13); s.aura.col = [...PALETTE.gold];
  onRock(s, vp, 0.75 * (1 - heal), 1 - smooth(clamp((u - 12) / 3)));
  const ground = { pos: d.pos, yaw: d.yaw };
  s.rock.pos = [s.rock.pos[0], s.rock.pos[1] - 6 * smooth(clamp((u - 12) / 4)), s.rock.pos[2]];
  pose(s, vp, d, 0, 0.02, 15, -2.5);
  const hover = { pos: d.pos, yaw: d.yaw };
  d.pos = mix3(ground.pos, hover.pos, up); d.yaw = lerp(ground.yaw, hover.yaw, up);
  d.slump = 1 - smooth(clamp((u - 8.5) / 3.5)); d.legs = 1 - smooth(clamp((u - 10.5) / 2.2));
  d.spread = lerp(0.14, 1, smooth(clamp((u - 6) / 5))); d.hold = lerp(1, 0.25, smooth(clamp((u - 6.5) / 4.5)));
  d.curl = 0.4 * (1 - up); d.headPitch = lerp(-0.45, 0.2, smooth(clamp((u - 6) / 4))) * (1 - above); d.eyes = lerp(0.45, 1, smooth(clamp((u - 2) / 3)));
  d.flapRate = 0.6 + 0.5 * smooth(clamp((u - 18) / 2)); d.flapAmp = 0.75 * smooth(clamp((u - 9.5) / 2.5)); d.speed = 0.08 + 0.2 * up;
  // Ruhige Kreisfahrt um den Drachen.
  const orbit = track([[13, 0], [19.2, 1.05], [23, 1.05], [26.5, 0.35]])(u);
  s.cam.pos = rotY(s.cam.pos, hover.pos, orbit); s.cam.look = rotY(s.cam.look, hover.pos, orbit);
  // Aufstieg durch die Nebeldecke.
  const go = smooth(clamp((u - 18.6) / 1.6)) * (1 - above);
  d.pitch = 0.95 * go; d.speed += 1.1 * go; d.hold = lerp(d.hold, 0.6, above);
  s.env.drift = [0, -ascend(u), 0];
  s.env.cloud = windowed(u, 19.6, 21.2, 21.9, 23.4);
  const sp = star(s, vp, 0.9 * above);
  s.env.ray = 0.55 * above; s.env.rayPos = sp;
  const g = onScreen(s, vp, vp.portrait ? 0.1 : 0.1, -0.95, 70);
  s.galaxy = { vis: 0.85 * above, pos: g.pos, scale: 2.1, form: 1, growth: 0.7, tilt: 1.3, warm: 0 };
  return s;
};

// ───────────────────────────── Kapitel 5 – Ein neues Ziel ─────────────────────────────
const ch5: Chapter = (u, vp) => {
  const s = story(P_GOAL);
  const d = s.dragon;
  mixPal(s, P_HEAL, P_GOAL, smooth(clamp(u / 5)));
  s.env.nebula = 0.85; s.env.lift = 0.22;
  d.maturity = lerp(0.85, 1, smooth(clamp(u / 6))); d.scale = sizeOf(d.maturity, vp);
  const g = onScreen(s, vp, vp.portrait ? 0.1 : 0.1, lerp(-0.95, -0.8, smooth(clamp(u / 8))), 70);
  s.galaxy = { vis: 0.9, pos: g.pos, scale: 2.2, form: 1, growth: 0.78, tilt: 1.3, warm: 0 };
  // Der eine Stern teilt sich in sieben Sternbilder.
  const split = smooth(clamp((u - 4.5) / 3.2));
  const sp = star(s, vp, 1.1 * (1 - split) + 0.25 * pulse(u, 4.5, 1.2));
  s.env.ray = 0.5 * (1 - 0.6 * split); s.env.rayPos = sp;
  const spots = constellationSpots(vp.portrait);
  const far = (x: number, y: number) => onScreen(s, vp, x, y, 30).pos;
  const [sx, sy] = starSpot(vp);
  spots.forEach(([x, y], i) => {
    const k = smooth(clamp((u - 4.5 - i * 0.22) / 2.6));
    s.lights[i + 1] = { pos: far(lerp(sx, x, k), lerp(sy, y, k)), col: mix3([0.85, 0.95, 1], i % 2 ? PALETTE.gold : PALETTE.mint, 0.6), i: split * (0.7 + 0.2 * Math.sin(u * 1.1 + i)), size: 3.4 };
  });
  // Der Drache bewegt sich zwischen den Sternbildern.
  pose(s, vp, d, 0, -0.12 + 0.1 * smooth(clamp(u / 6)), 15, -2.5);
  const near = { pos: d.pos, yaw: d.yaw };
  const [fx, fy] = free(vp);
  const A = vp.portrait ? 0.34 : 0.3, B = vp.portrait ? 0.2 : 0.3;
  const route = (t: number): Vec3 => onScreen(s, vp, fx + A * Math.sin(t * 0.42) , fy + B * Math.sin(t * 0.84 + 0.5) - 0.02, 27).pos;
  const fr = route(u), ahead = route(u + 0.25);
  const out = smooth(clamp((u - 6.5) / 3.5));
  d.pos = mix3(near.pos, fr, out);
  const hy = Math.atan2(-(ahead[2] - fr[2]), ahead[0] - fr[0]);
  d.yaw = lerp(near.yaw, hy > 0.6 ? hy - T : hy, out);
  d.pitch = out * clamp((ahead[1] - fr[1]) * 1.1, -0.5, 0.5);
  d.roll = out * 0.35 * Math.cos(u * 0.42);
  d.scale *= lerp(1, 0.8, out);
  d.flapRate = 0.6; d.flapAmp = 0.7; d.hold = 0.3; d.speed = 0.3 + 0.4 * out; d.energy = 1.1;
  return s;
};

// ───────────────────────────── Kapitel 6 – Warum Qwasar entstand ─────────────────────────────
const ch6: Chapter = (u, vp) => {
  const s = story(P_QW);
  const d = s.dragon;
  mixPal(s, P_GOAL, P_QW, smooth(clamp((u - 2) / 9)));
  s.env.nebula = 0.7; s.env.lift = lerp(0.22, 0.06, smooth(clamp((u - 3) / 9)));
  d.maturity = 1; d.scale = sizeOf(1, vp); d.tone = 0.7 * smooth(clamp((u - 6) / 10));
  const [fx, fy] = free(vp);
  // Der ursprüngliche Stern kommt näher, bis der Drache ihn berührt.
  const near = smooth(clamp(u / 5.5));
  const [sx, sy] = starSpot(vp);
  const cx = fx + (vp.portrait ? 0.14 : 0.24), cy = fy + (vp.portrait ? 0.1 : 0.14);
  const S = onScreen(s, vp, lerp(sx, cx, near), lerp(sy, cy, near), lerp(70, 21, near)).pos;
  const toCore = smooth(clamp((u - 6.2) / 1.6));
  s.lights[0] = { pos: S, col: mix3([0.9, 0.94, 1], PALETTE.mint, toCore), i: (0.9 + 0.2 * near) * (1 - toCore), size: lerp(11.5, 4.2, near) };
  s.env.ray = 0.4 * (1 - toCore); s.env.rayPos = S;
  const collapse = smooth(clamp((u - 15) / 4.5));
  s.core = { vis: toCore * (1 - collapse), pos: S, scale: 0.7 + 0.25 * Math.sin(u * 1.3) * 0.2 - 0.4 * collapse, col: mix3(PALETTE.mint, PALETTE.emerald, 0.4) };
  s.burstA = { age: u - 6.6, pos: [...S], power: 0.55 };
  // Die Energie verdichtet sich zum schwarzen Loch mit grün-goldener Scheibe: das Zeichen von Qwasar.
  s.galaxy = { vis: collapse, pos: S, scale: vp.portrait ? 0.3 : 0.4, form: smooth(clamp((u - 15) / 5)), growth: lerp(0.2, 0.62, smooth(clamp((u - 16) / 8))), tilt: 1.15, warm: 0 };
  s.hole = { vis: smooth(clamp((u - 17) / 3)), scale: 1.9 };
  s.shock = { age: u - 18.2, pos: [...S], power: 0.9, col: [...PALETTE.gold] };
  s.env.ripple = u >= 18.2 ? u - 18.2 : -1;
  s.aura.gather = 0.7 * windowed(u, 6.5, 9, 14, 17);
  // Ein Portal zur Produktwelt öffnet sich um das Zeichen.
  s.portal = { open: 0.82 * smooth(clamp((u - 21.5) / 3.5)), pos: [S[0], S[1], S[2] - 1.2], scale: vp.portrait ? 0.75 : 1, yaw: 0, tone: 1 };
  // Drache: nähert sich, berührt den Stern, entfaltet die Flügel, hält Wache.
  pose(s, vp, d, vp.portrait ? -0.2 : 0.02, vp.portrait ? -0.3 : -0.26, lerp(20, 16, near), 0.95);
  d.scale *= 0.88;
  d.pitch = 0.34 * near * (1 - smooth(clamp((u - 20) / 4)));
  const reach = windowed(u, 4.6, 6.2, 7, 8.5);
  d.headPitch = 0.25 * reach; d.jaw = 0.12 * reach;
  d.curl = 0.5; d.speed = lerp(0.5, 0.12, near);
  const wings = smooth(clamp((u - 9.5) / 3));
  d.spread = 1; d.hold = 0.2 + 0.5 * wings; d.flapRate = 0.5; d.flapAmp = lerp(0.7, 0.4, wings); d.energy = 1 + 0.4 * wings;
  d.sheen = u > 11 && u < 14 ? (u - 11) / 3 : -1;
  // Die Kamera bewegt sich um den Drachen.
  const orbit = track([[8.5, 0], [15, 0.7], [21, 0.7], [25, 0]])(u);
  s.cam.pos = rotY(s.cam.pos, S, orbit); s.cam.look = rotY(s.cam.look, S, orbit);
  s.cam.pos[2] -= 0.8 * smooth(clamp((u - 22) / 6));
  return s;
};

const FILM: Chapter[] = [prolog, ch1, ch2, ch3, ch4, ch5, ch6];

export function storyState(t: number, vp: Viewport): SceneState {
  t = clamp(t, 0, STORY_END);
  let i = 0;
  for (let k = 0; k < CHAPTERS.length; k++) if (t >= CHAPTERS[k].t) i = k;
  const s = FILM[i](t - CHAPTERS[i].t, vp);
  if (i + 1 < CHAPTERS.length) {
    const end = CHAPTERS[i + 1].t;
    const k = clamp((t - (end - BLEND)) / BLEND);
    if (k > 0) {
      const next = FILM[i + 1](0, vp);
      const { shock, shock2, burstA, burstB } = s;
      const out = blend(s, next, smooth(k));
      // Einmalige Ereignisse werden nicht überblendet.
      out.shock = shock; out.shock2 = shock2; out.burstA = burstA; out.burstB = burstB;
      out.env.ripple = s.env.ripple;
      return out;
    }
  }
  return s;
}
