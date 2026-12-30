/**
 * Prototyp Website 3.0: Dimensionsriss, Kapitel 1 und ein Abschnitt der Produktseite.
 * Eine Bildschleife berechnet aus Scrollposition und Zeit den Zustand aller Ebenen.
 * Die Scrollposition wird nie verändert; nichts hält das Scrollen fest.
 */
import { createSprites, sprite, type Sprite } from './sprites';
import { createStage, NS, type Dragon } from './dragon3d';
import { createFx, type Tone } from './fx';
import dragonFullUrl from './assets/q-dragon-ernaehrung.webp';
import dragonFlyUrl from './assets/q-dragon-fortschritt.webp';
import holeEmeraldUrl from './assets/q-blackhole.webp';
import holeVioletUrl from './assets/hole.webp';
import spaceUrl from './assets/space.webp';
import modelUrl from './assets/qwasar-drache.glb?url';
import clipHeuteUrl from './assets/app-heute.mp4';
import clipTrainingUrl from './assets/app-training.mp4';
import posterHeuteUrl from './assets/app-heute.webp';
import posterTrainingUrl from './assets/app-training.webp';

const $ = <T extends Element>(q: string, root: ParentNode = document) => root.querySelector(q) as T;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
/** Stückweise weiche Kurve durch Stützpunkte [p, Wert]. */
function key(p: number, pts: readonly (readonly [number, number])[]) {
  if (p <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (p <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], smooth((p - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])));
  return pts[pts.length - 1][1];
}
const keys = (ps: readonly number[], vs: readonly number[]) => ps.map((p, i) => [p, vs[i]] as const);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** `?uhr=manuell`: Die Zeit läuft nur über `window.__tick(ms)`. Für reproduzierbare Aufnahmen und Tests. */
const manual = new URLSearchParams(location.search).get('uhr') === 'manuell';
let clock = 0;
const nowMs = () => (manual ? clock : performance.now());
const body = document.body, root = document.documentElement;
let W = 1, H = 1, portrait = false, sy = 0, dt = 0.016;
let mx = 0, my = 0, pmx = 0, pmy = 0, mouseX = -1, mouseY = -1;

/* ───────── Himmel: drei Sternebenen mit Tiefe, dazu Sternschnuppen ───────── */
const sky = $<HTMLCanvasElement>('#sky'), sctx = sky.getContext('2d')!;
type Star = { x: number; y: number; z: number; r: number; ph: number; hue: number };
let stars: Star[] = [], skyDpr = 1;
function seedStars() {
  let s = 20260930; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const n = Math.round(clamp((W * H) / 5200, 110, 300));
  stars = Array.from({ length: n }, () => { const z = r() < 0.55 ? 0 : r() < 0.7 ? 1 : 2; return { x: r(), y: r(), z, r: 0.5 + r() * (0.5 + z * 0.55), ph: r() * 6.28, hue: r() }; });
}
const PAR = [0.03, 0.07, 0.14];
type Shoot = { x: number; y: number; vx: number; vy: number; age: number; life: number };
const shoots: Shoot[] = []; let nextShoot = 3.5;
function drawSky(t: number) {
  sctx.setTransform(skyDpr, 0, 0, skyDpr, 0, 0); sctx.clearRect(0, 0, W, H);
  const span = H * 1.25;
  for (const st of stars) {
    const y = (((st.y * span - sy * PAR[st.z] + pmy * (2 + st.z * 5)) % span) + span) % span - H * 0.125;
    const x = st.x * W + pmx * (2 + st.z * 6);
    const tw = reduced ? 0.8 : 0.62 + 0.38 * Math.sin(t * (0.6 + st.hue * 1.6) + st.ph);
    sctx.globalAlpha = tw * (0.45 + st.z * 0.25);
    sctx.fillStyle = st.hue < 0.16 ? '#c6b3ff' : st.hue < 0.3 ? '#9fffe0' : '#f2f5ff';
    sctx.beginPath(); sctx.arc(x, y, st.r, 0, 6.2832); sctx.fill();
  }
  if (!reduced) {
    nextShoot -= dt;
    if (nextShoot <= 0) {
      nextShoot = rnd(9, 4); const dir = Math.random() < 0.5 ? 1 : -1, sp = rnd(1100, 700);
      shoots.push({ x: dir > 0 ? rnd(W * 0.5) : rnd(W, W * 0.5), y: rnd(H * 0.45), vx: dir * sp, vy: sp * rnd(0.5, 0.25), age: 0, life: rnd(0.9, 0.55) });
    }
    for (let i = shoots.length - 1; i >= 0; i--) {
      const s = shoots[i]; s.age += dt; if (s.age > s.life) { shoots.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      const f = s.age / s.life, a = Math.sin(Math.PI * f), len = 0.11;
      const g = sctx.createLinearGradient(s.x, s.y, s.x - s.vx * len, s.y - s.vy * len);
      g.addColorStop(0, `rgba(255,255,255,${0.9 * a})`); g.addColorStop(1, 'rgba(160,255,225,0)');
      sctx.globalAlpha = 1; sctx.strokeStyle = g; sctx.lineWidth = 1.6; sctx.lineCap = 'round';
      sctx.beginPath(); sctx.moveTo(s.x, s.y); sctx.lineTo(s.x - s.vx * len, s.y - s.vy * len); sctx.stroke();
    }
  }
  sctx.globalAlpha = 1;
}

/* ───────── Figuren und Partikel ───────── */
const glCanvas = $<HTMLCanvasElement>('#gl');
const sprites = createSprites(glCanvas);
const fx = createFx($<HTMLCanvasElement>('#fx'), innerWidth < 800 ? 260 : 520);
const S = { storyHole: sprite({ twinkle: 0, swirl: 0.05 }), qHole: sprite({ twinkle: 0, swirl: 0.05 }), appHole: sprite({ twinkle: 0, swirl: 0.06 }) };
if (sprites) { sprites.add(holeVioletUrl, S.storyHole); sprites.add(holeEmeraldUrl, S.qHole); sprites.add(holeEmeraldUrl, S.appHole); }
/** Die Drachen: ein 3D-Modell, mehrfach auf der Bühne. */
const stage = createStage($<HTMLCanvasElement>('#d3'), modelUrl);
const MATT = { deep: [0.05, 0.05, 0.11] as [number, number, number], bright: [0.66, 0.64, 0.9] as [number, number, number], rim: [0.72, 0.66, 1] as [number, number, number] };
const D = stage ? { story: stage.add(), q: stage.add(), flyer: stage.add(), k1: stage.add(), app: stage.add() } : null;
if (D) { Object.assign(D.story, MATT); Object.assign(D.k1, MATT); }
if (!stage) {
  // Ohne WebGL: die Originalgrafiken der App als ruhige Bilder, damit keine Fläche leer bleibt.
  body.classList.add('no-gl');
  const still = (parent: string, url: string, cls: string) => { const i = new Image(); i.src = url; i.alt = ''; i.decoding = 'async'; i.className = `fallback-art ${cls}`; $<HTMLElement>(parent).prepend(i); };
  still('.half-story', dragonFlyUrl, 'fa-story'); still('.half-qwasar', dragonFullUrl, 'fa-qwasar'); still('#kapitel-1 .stage', dragonFlyUrl, 'fa-k1');
}
const nebula = $<HTMLElement>('#nebula');
nebula.style.setProperty('--nebula', `url("${spaceUrl}")`);
const alive = !!stage && !reduced;

/** Lidschlag: die Augen glühen und schließen sich alle paar Sekunden kurz. */
function blink(t: number, seed: number) {
  const ph = (t + seed) % (4.6 + (seed % 3));
  return (ph < 0.16 ? Math.abs(ph - 0.08) / 0.08 : 1) * (0.9 + 0.1 * Math.sin(t * 3.1 + seed));
}
/** Sternenstaub löst sich vom Körper und bleibt hinter dem Flug zurück. */
const carry = new Map<Dragon, number>();
function dust(d: Dragon, rate: number, tone: Tone, size = 1) {
  if (!alive || d.alpha < 0.2 || rate <= 0 || !d.placed) return;
  let n = (carry.get(d) ?? 0) + rate * dt * d.alpha;
  for (; n >= 1; n--) {
    const [x, y] = d.screen(2 + ((Math.random() * (NS - 3)) | 0));
    fx.emit(x + rnd(8, -8), y + rnd(8, -8), rnd(20, -20), rnd(20, -20) - 6, rnd(2.2, 0.9), rnd(5, 2) * size * clamp(d.len / 520, 0.6, 1.5), Math.random() < 0.25 ? 'white' : tone, 0.9);
  }
  carry.set(d, n);
}
/** Atem: Funken stieben aus dem Maul, in Blickrichtung. */
function breath(d: Dragon, n: number, tone: Tone, spread = 1) {
  if (!alive || !d.placed) return;
  const [x, y] = d.screen(0), [nx, ny] = d.screen(5);
  let dx = x - nx, dy = y - ny; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  for (let i = 0; i < n; i++) {
    const a = rnd(0.7, -0.7) * spread, c = Math.cos(a), sn = Math.sin(a), sp = rnd(300, 80);
    fx.emit(x + rnd(6, -6), y + rnd(6, -6), (dx * c - dy * sn) * sp, (dx * sn + dy * c) * sp, rnd(1.5, 0.6), rnd(7, 2.5) * clamp(d.len / 520, 0.6, 1.5), Math.random() < 0.35 ? 'white' : tone, 1.6, 30);
  }
}
/** Wanderbahn aus überlagerten Schwingungen: Ort (die Geschwindigkeit ergibt sich aus der Bewegung). */
function wander(t: number, cx: number, cy: number, ax: number, ay: number, f1: number, f2: number, ph: number) {
  const x = cx + ax * Math.sin(f1 * t + ph) + ax * 0.28 * Math.sin(f1 * 2.3 * t + ph * 2), y = cy + ay * Math.sin(f2 * t + ph * 1.7) + ay * 0.3 * Math.sin(f2 * 2.1 * t + 1);
  const vx = ax * f1 * Math.cos(f1 * t + ph) + ax * 0.28 * f1 * 2.3 * Math.cos(f1 * 2.3 * t + ph * 2), vy = ay * f2 * Math.cos(f2 * t + ph * 1.7) + ay * 0.3 * f2 * 2.1 * Math.cos(f2 * 2.1 * t + 1);
  return [x, y, vx, vy] as const;
}

/* ───────── Dimensionsriss ───────── */
const rift = $<HTMLElement>('#riss'), worlds = $<HTMLElement>('#worlds');
const wStory = $<HTMLElement>('.world-story'), wQwasar = $<HTMLElement>('.world-qwasar');
const seam = $<SVGSVGElement>('.seam'), seamLines = [...seam.querySelectorAll('polyline')];
const N = 14;
const JIT = [0, 0.7, -0.5, 0.9, -0.2, -1, 0.35, 1, -0.75, 0.15, -0.9, 0.6, -0.4, 0];
let RH = 1, shift = 0, lean: 'story' | 'qwasar' | '' = '';
let introT0 = -1, open = 0, seamDraw = 0, art = 0;
let seamPts: [number, number][] = [];
const INTRO = { seamAt: 0.45, seamLen: 0.8, openAt: 1.15, openLen: 1.9, artAt: 1.5, artLen: 1.8, textAt: 2.7 };
/** Durchflug des Drachen: Zeitpunkt des Starts (s) und Bahn. */
let flight = { t0: -99, kind: 1 }, nextFlight = 1e9, roarT = -99, nextRoar = 1e9, chase = 0;

function startIntro(now: number) { introT0 = now; body.classList.add('intro'); flight = { t0: now / 1000 + INTRO.openAt - 0.15, kind: 0 }; nextFlight = now / 1000 + 15; nextRoar = now / 1000 + 5.2; }
function endIntro() { introT0 = -1; open = 1; seamDraw = 1; art = 1; body.classList.remove('intro'); nextFlight = nowMs() / 1000 + 6; nextRoar = nowMs() / 1000 + 3; }

function riftGeometry() {
  // Naht: von oben nach unten (Querformat) bzw. von links nach rechts (Hochformat), leicht geneigt und gezackt.
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    if (!portrait) pts.push([W * (0.5 + shift) + JIT[i] * W * 0.02 + (t - 0.5) * W * -0.05, t * RH]);
    else pts.push([t * W, RH * (0.5 + shift) + JIT[i] * RH * 0.012 + (t - 0.5) * RH * 0.03]);
  }
  seamPts = pts;
  const E = easeIO(open), M = (portrait ? RH : W) * 0.62;
  const a: string[] = [], b: string[] = [], line: string[] = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), hw = M * (E * (0.1 + Math.sin(Math.PI * t)) * 0.9 + E * E * E * 1.1) * (1 + JIT[(i + 5) % N] * 0.12 * (1 - E));
    const [x, y] = pts[i];
    line.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    if (!portrait) { a.push(`${(x - hw).toFixed(1)}px ${y.toFixed(1)}px`); b.push(`${(x + hw).toFixed(1)}px ${y.toFixed(1)}px`); }
    else { a.push(`${x.toFixed(1)}px ${(y - hw).toFixed(1)}px`); b.push(`${x.toFixed(1)}px ${(y + hw).toFixed(1)}px`); }
  }
  const mid = pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`);
  wStory.style.clipPath = `polygon(${mid.join(',')},${a.reverse().join(',')})`;
  wQwasar.style.clipPath = `polygon(${mid.join(',')},${b.reverse().join(',')})`;
  const p = line.join(' ');
  for (const l of seamLines) l.setAttribute('points', p);
}
/** Bahnen des Durchflugs als quadratische Kurven in Anteilen von Breite und Höhe des Risses. */
function flightPath(kind: number): [number, number][] {
  if (!portrait) return kind === 0 ? [[0.46, 1.25], [0.5, 0.25], [1.25, -0.05]] : kind === 1 ? [[1.25, 0.16], [0.6, 0.02], [-0.25, 0.3]] : [[-0.25, 0.75], [0.45, 0.35], [1.25, 0.6]];
  return kind === 0 ? [[-0.5, 0.56], [0.5, 0.47], [1.5, 0.36]] : kind === 1 ? [[1.5, 0.1], [0.5, 0.02], [-0.5, 0.16]] : [[-0.5, 0.95], [0.5, 0.86], [1.5, 0.7]];
}
let lastGeo = '';
function updateRift(now: number, t: number) {
  if (introT0 >= 0) {
    const e = (now - introT0) / 1000;
    seamDraw = clamp((e - INTRO.seamAt) / INTRO.seamLen);
    open = clamp((e - INTRO.openAt) / INTRO.openLen);
    art = clamp((e - INTRO.artAt) / INTRO.artLen);
    if (e > INTRO.textAt) body.classList.remove('intro');
    if (e > INTRO.artAt + INTRO.artLen) introT0 = -1;
  }
  const target = lean === 'story' ? 0.04 : lean === 'qwasar' ? -0.04 : 0;
  shift += (target - shift) * 0.08; if (Math.abs(target - shift) < 0.0004) shift = target;
  const vis = clamp(1 - sy / (RH * 0.9));
  const sig = `${W}|${RH}|${shift.toFixed(4)}|${open.toFixed(4)}`;
  if (sig !== lastGeo && vis > 0) { lastGeo = sig; riftGeometry(); }
  worlds.style.transform = `translate3d(0,${-sy}px,0)`;
  const E = easeIO(open);
  wStory.style.opacity = String(E * (lean === 'qwasar' ? 0.6 : 1));
  wQwasar.style.opacity = String(E * (lean === 'story' ? 0.6 : 1));
  // Naht: zeichnet sich, blitzt beim Aufreißen und flackert danach leise.
  const flick = reduced ? 1 : 0.86 + 0.14 * Math.sin(t * 7.3) * Math.sin(t * 2.1);
  seam.style.setProperty('--seam', String(seamDraw > 0 ? flick : 0));
  const dash = `${(seamDraw * 1.02).toFixed(3)} 2`;
  for (const l of seamLines) { l.setAttribute('pathLength', '1'); l.setAttribute('stroke-dasharray', dash); }
  const tearing = Math.sin(Math.PI * clamp(open * 1.6));
  seamLines[2].style.strokeWidth = String(2.2 + tearing * 7);
  // Funken sprühen aus der Naht in beide Welten.
  if (alive && vis > 0.05 && seamDraw > 0 && seamPts.length) {
    let n = (30 + tearing * 260) * dt * vis * seamDraw * (W < 800 ? 0.6 : 1) + Math.random();
    for (; n >= 1; n--) {
      const k = Math.random() * seamDraw * (N - 1), i = Math.min(N - 2, Math.floor(k)), f = k - i;
      const x = lerp(seamPts[i][0], seamPts[i + 1][0], f), y = lerp(seamPts[i][1], seamPts[i + 1][1], f) - sy;
      const side = Math.random() < 0.5 ? -1 : 1, sp = rnd(120, 25) * (1 + tearing * 2.2);
      if (!portrait) fx.emit(x, y, side * sp, rnd(40, -40), rnd(1.6, 0.6), rnd(5, 1.8), side < 0 ? 'violet' : 'mint', 1.4);
      else fx.emit(x, y, rnd(40, -40), side * sp, rnd(1.6, 0.6), rnd(5, 1.8), side < 0 ? 'violet' : 'mint', 1.4);
    }
  }

  // Figuren: Die schwarzen Löcher stehen, die Drachen fliegen frei um sie herum.
  const A = smooth(art) * vis, depth = lerp(1.16, 1, easeIO(art));
  const ls = lean === 'story' ? 1 : lean === 'qwasar' ? 0.5 : 0.82, lq = lean === 'qwasar' ? 1 : lean === 'story' ? 0.5 : 0.86;
  const put = (s: Sprite, fx_: number, fy: number, w: number, par: number) => {
    const cx = portrait ? W * 0.5 : W * (0.5 + shift), cy = portrait ? RH * (0.5 + shift) : RH * 0.5;
    s.x = cx + (fx_ * W - cx) * depth + pmx * par; s.y = cy + (fy * RH - cy) * depth - sy * (1 + par * 0.004) + pmy * par; s.w = w * depth; s.rot = 0;
  };
  if (!portrait) { put(S.storyHole, 0.245, 0.36, Math.min(W * 0.3, 560), 7); put(S.qHole, 0.755, 0.36, Math.min(W * 0.3, 560), 7); }
  else { put(S.storyHole, 0.5, 0.185, W * 0.78, 4); put(S.qHole, 0.5, 0.625, W * 0.8, 4); }
  Object.assign(S.storyHole, { alpha: A * 0.85 * ls, gain: 0.8, glow: 0.45 * ls, sat: 0.95 });
  Object.assign(S.qHole, { alpha: A * 0.9 * lq, gain: 0.95, glow: 0.6 * lq, sat: 1 });

  const roar = clamp(1 - (t - roarT) / 1.5);
  if (D) {
    const sd = D.story, q = D.q, f = D.flyer;
    sd.len = (portrait ? W * 0.8 : Math.min(W * 0.3, 520)) * depth; q.len = (portrait ? W * 0.95 : Math.min(W * 0.4, 700)) * depth;
    Object.assign(sd, { alpha: A * ls, gain: 1.25 + (lean === 'story' ? 0.25 : 0), sat: 0.3, glow: 0.55 * ls, stars: 0.5, pulse: lean === 'story' ? 0.6 : 0.2, wave: 0.03, speed: 2.4, legs: 3.5,
      gait: 0.55, tuck: 0.1, jaw: 0.03 + 0.02 * Math.sin(t * 1.1), look: [Math.sin(t * 0.5) * 0.12, Math.sin(t * 0.37) * 0.06], eye: 0.6 * blink(t, 2.2) });
    if (alive) {
      // Geschichte: der matte Drache zieht langsam seine Kreise um das violette Loch.
      const [x1, y1] = wander(t, S.storyHole.x, S.storyHole.y + sy, portrait ? W * 0.3 : W * 0.15, portrait ? RH * 0.06 : RH * 0.14, 0.34, 0.6, 1.3);
      sd.lead(x1, y1 - sy, Math.sin(t * 0.27) * 160, dt);
      dust(sd, 14, 'lav', 0.8);
      // Qwasar: der Drache der App umkreist sein schwarzes Loch in der Tiefe; am Desktop folgt er dem Mauszeiger.
      const inHalf = !portrait && mouseX > W * (0.5 + shift) && mouseY >= 0 && mouseY < RH - sy;
      chase += ((inHalf ? 0.55 : 0) - chase) * (1 - Math.exp(-dt * 1.6));
      const cx = lerp(S.qHole.x, mouseX, chase), cy = lerp(S.qHole.y, mouseY, chase) + sy;
      const [x2, y2] = wander(t, cx, cy, portrait ? W * 0.3 : W * 0.15, portrait ? RH * 0.07 : RH * 0.15, 0.6, 1.05, 4.1);
      q.lead(x2, y2 - sy, Math.sin(t * 0.41 + 0.6) * (portrait ? 220 : 360), dt);
      const afterBurst = flight.kind === 0 ? clamp((t - (flight.t0 + 2.0)) / 0.9) : 1;
      Object.assign(q, { alpha: A * lq * afterBurst, gain: 1 + roar * 0.3, sat: 1, glow: 0.9 * lq + (lean === 'qwasar' ? 0.25 : 0) + roar * 0.7, stars: 1, pulse: 0.6 + roar * 0.4 + (lean === 'qwasar' ? 0.25 : 0), wave: 0.034, speed: 4.2, legs: 6,
        gait: 0.8, tuck: 0.15, jaw: 0.04 + 0.03 * Math.sin(t * 1.3) + Math.sin(Math.PI * clamp((t - roarT) / 1.1)) * 0.42,
        look: [Math.sin(t * 0.6) * 0.16, Math.sin(t * 0.43) * 0.08 + roar * 0.14], eye: (1.2 + roar * 1.2) * blink(t, 0.7) });
      dust(q, 46 + roar * 60, 'mint');
      if (vis > 0.4 && art >= 1 && afterBurst >= 1 && t > nextRoar) { roarT = t; nextRoar = t + rnd(12, 7); }
      if (t - roarT > 0.1 && t - roarT < 0.8 && q.alpha > 0.3) breath(q, Math.round(80 * dt + Math.random()), 'mint', 0.7);

      // Durchflug: beim Aufreißen schießt der Drache aus der Tiefe des Risses auf den Betrachter zu.
      const dur = flight.kind === 0 ? 2.6 : 4.4, k = (t - flight.t0) / dur;
      if (k >= 0 && k <= 1 && vis > 0) {
        const [p0, p1, p2] = flightPath(flight.kind), e = flight.kind === 0 ? 1 - Math.pow(1 - k, 2.2) * (1 - k * 0.2) : k, u = 1 - e;
        const bx = (u * u * p0[0] + 2 * u * e * p1[0] + e * e * p2[0]) * W, by = (u * u * p0[1] + 2 * u * e * p1[1] + e * e * p2[1]) * RH;
        const bz = flight.kind === 0 ? lerp(-1500, 420, e) : -900;
        f.len = portrait ? W * 1.25 : Math.min(W * 0.55, 900);
        if (k < 0.02 || !f.placed) { const vx = (p1[0] - p0[0]) * W, vy = (p1[1] - p0[1]) * RH; f.place(bx, by - sy, bz, vx, vy); } else f.lead(bx, by - sy, bz, dt);
        Object.assign(f, { alpha: Math.min(1, Math.sin(Math.PI * k) * 3) * vis, gain: 1.15, sat: flight.kind === 0 ? 1 : 0.5, glow: 1.3, stars: 1, pulse: 1, wave: 0.03, speed: 8, legs: 11,
          gait: 0.2, tuck: 0.85, jaw: flight.kind === 0 ? 0.1 + Math.sin(Math.PI * clamp((k - 0.2) / 0.5)) * 0.4 : 0.05, look: [0, 0.05], eye: 1.8 });
        dust(f, flight.kind === 0 ? 150 : 60, 'mint', 1.2);
        if (flight.kind === 0 && k > 0.3 && k < 0.5) breath(f, 2, 'mint', 0.6);
      } else f.alpha = 0;
      if (vis > 0.6 && introT0 < 0 && t > nextFlight) { flight = { t0: t, kind: 1 + ((Math.random() * 2) | 0) }; nextFlight = t + rnd(26, 16); }
    } else {
      // Ohne Bewegung: beide Drachen liegen ruhig vor ihrem schwarzen Loch.
      const lay = (d: Dragon, hole: Sprite) => d.place(hole.x + d.len * 0.5, hole.y + (portrait ? RH * 0.07 : RH * 0.16), 60, 1, -0.12);
      lay(sd, S.storyHole); lay(q, S.qHole);
      Object.assign(q, { alpha: A * lq, gain: 1, sat: 1, glow: 0.9 * lq, stars: 1, pulse: 0 }); f.alpha = 0;
    }
  }
}
for (const h of document.querySelectorAll<HTMLElement>('.half')) {
  const which = h.dataset.lean as 'story' | 'qwasar';
  const on = () => { lean = which; body.dataset.lean = which; if (which === 'qwasar' && nowMs() / 1000 - roarT > 3 && art >= 1) roarT = nowMs() / 1000; };
  const off = () => { if (lean === which) { lean = ''; delete body.dataset.lean; } };
  h.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') on(); }); h.addEventListener('pointerleave', off);
  h.addEventListener('focus', on); h.addEventListener('blur', off);
  h.addEventListener('click', (e) => {
    e.preventDefault(); off();
    const target = document.querySelector<HTMLElement>(h.getAttribute('href')!)!;
    scrollTo({ top: target.offsetTop + (target.id === 'kapitel-1' ? H * 0.06 : 0), behavior: reduced ? 'auto' : 'smooth' });
    try { history.replaceState(null, '', h.getAttribute('href')); } catch { /* eingebettete Vorschau */ }
  });
}
$<HTMLButtonElement>('.replay').addEventListener('click', () => { if (reduced) return; open = 0; seamDraw = 0; art = 0; fx.clear(); startIntro(nowMs()); });

/* ───────── Abschnitte mit Scrollfortschritt ───────── */
type Beat = { el: HTMLElement; a: number; b: number; o: number; mark: HTMLElement | null; markText: string };
type Track = { el: HTMLElement; top: number; len: number; beats: Beat[] };
/** Überschriften werden in Wörter zerlegt, die nacheinander erscheinen. */
function splitWords(el: HTMLElement) {
  const words = el.textContent!.trim().split(/\s+/);
  el.setAttribute('aria-label', words.join(' ')); el.textContent = '';
  words.forEach((w, i) => { const s = document.createElement('span'); s.className = 'word'; s.setAttribute('aria-hidden', 'true'); s.style.setProperty('--i', String(i)); s.textContent = w; el.append(s, ' '); });
  el.style.setProperty('--n', String(words.length + 1));
}
const mkTrack = (id: string): Track => {
  const el = $<HTMLElement>(id);
  if (!reduced) el.querySelectorAll<HTMLElement>('.beat h2, .beat h3').forEach(splitWords);
  return { el, top: 0, len: 1, beats: [...el.querySelectorAll<HTMLElement>('.beat')].map((b) => {
    const mark = b.querySelector<HTMLElement>('.mark');
    return { el: b, a: +b.dataset.in!, b: +b.dataset.out!, o: -1, mark, markText: mark?.textContent ?? '' };
  }) };
};
const k1 = mkTrack('#kapitel-1'), app = mkTrack('#app');
/** Fortschritt 0…1, Sichtbarkeit 0…1 und Versatz der Bühne, solange sie noch nicht oder nicht mehr haftet. */
function progress(tr: Track) {
  const p = clamp((sy - tr.top) / tr.len);
  const yoff = sy < tr.top ? tr.top - sy : sy > tr.top + tr.len ? tr.top + tr.len - sy : 0;
  const vis = clamp(1 - Math.abs(yoff) / (H * 0.85));
  return { p, yoff, vis };
}
function beats(tr: Track, p: number) {
  const f = 0.045;
  for (const b of tr.beats) {
    const rise = clamp((p - b.a) / f), o = smooth(rise) * smooth(clamp((b.b - p) / f));
    const y = p < (b.a + b.b) / 2 ? (1 - o) * 26 : (o - 1) * 26;
    const r = Math.round(o * 200) / 200;
    if (r === b.o && (r === 0 || r === 1)) continue;
    b.o = r; b.el.style.setProperty('--o', String(r)); b.el.style.setProperty('--y', `${reduced ? 0 : y.toFixed(1)}px`);
    b.el.style.setProperty('--w', (p < (b.a + b.b) / 2 ? rise : 1).toFixed(3));
    b.el.style.visibility = r === 0 ? 'hidden' : 'visible';
    // Die Zahl läuft wie auf einer Waage hoch, bis sie stehen bleibt.
    if (b.mark && !reduced) {
      const m = /^(\D*)(\d+)(.*)$/.exec(b.markText);
      if (m) b.mark.textContent = p < (b.a + b.b) / 2 && rise < 1 ? `${m[1]}${Math.round(+m[2] * (1 - Math.pow(1 - rise, 3)))}${m[3]}` : b.markText;
    }
  }
}

/* Kapitel 1: der matte Drache, der Stern, der Sturz, der Asteroid, der Blick nach vorn. */
const k1Stage = $<HTMLElement>('.stage', k1.el), star = $<HTMLElement>('.lone-star'), rock = $<SVGElement>('.asteroid');
const thread = $<SVGElement>('.thread'), threadLines = [...thread.querySelectorAll('line')], debris = [...k1.el.querySelectorAll<HTMLElement>('.debris')];
const DEB = [[-0.62, 0.02, 0.09, 18], [0.6, -0.1, 0.06, -24], [0.74, 0.16, 0.045, 40]] as const;
const KP = [0, 0.2, 0.44, 0.56, 0.7, 0.86, 1] as const;
const K = {
  x: keys(KP, [0.66, 0.645, 0.735, 0.69, 0.645, 0.64, 0.64]), y: keys(KP, [0.56, 0.555, 0.35, 0.49, 0.645, 0.655, 0.648]),
  rot: keys(KP, [0, 0, -10, 6, 13, 8, -5]), gain: keys(KP, [0.8, 0.8, 0.95, 0.7, 0.5, 0.42, 0.8]), sat: keys(KP, [0.3, 0.3, 0.5, 0.25, 0.12, 0.1, 0.42]),
  glow: keys(KP, [0.25, 0.25, 0.45, 0.22, 0.1, 0.06, 0.45]), tw: keys(KP, [0.1, 0.1, 0.3, 0.1, 0, 0, 1]),
  size: keys(KP, [1, 1, 0.96, 1.04, 1.12, 1.12, 1.12]), dark: keys(KP, [0, 0, 0, 0.35, 0.9, 1, 0.55]),
  so: keys(KP, [0.4, 0.55, 1, 0.6, 0.35, 0.4, 1]), ss: keys(KP, [0.5, 0.6, 1, 0.7, 0.5, 0.55, 1.15]), rock: keys([0.5, 0.7], [1, 0]),
  // Faden zum Stern: gestrichelt beim Versuch, ihn zu erreichen; als ruhiger Lichtstrahl beim letzten Blick nach vorn.
  reach: keys([0.24, 0.4, 0.47, 0.54], [0, 0.7, 0.7, 0]), gaze: keys([0.86, 1], [0, 1]),
  // Leben: Schwimmen wird beim Versuch kräftig, erlahmt im Sturz, am Boden bleibt nur der Atem.
  wave: keys(KP, [11, 11, 19, 12, 6, 1.2, 3]), speed: keys(KP, [2, 2, 5, 3, 1.5, 0.8, 1.2]), move: keys(KP, [1, 1, 1.2, 1, 0.7, 0.45, 0.8]),
  eye: keys(KP, [0.4, 0.4, 0.9, 0.4, 0.15, 0.08, 1.5]), pulse: keys(KP, [0.1, 0.1, 0.4, 0.05, 0, 0, 0.9]), dust: keys(KP, [5, 5, 26, 8, 1.5, 0, 14]),
  sag: keys([0.6, 0.72, 1], [0, 120, 120]),
  // Skelett: Laufen beim Versuch, erlahmende Beine im Sturz, am Boden stehen sie. Kiefer: Anstrengung, Hecheln, am Ende ruhig. Kopf: hängt, hebt sich zuletzt.
  gait: keys(KP, [0.6, 0.6, 1, 0.5, 0.2, 0, 0]), tuck: keys(KP, [0.15, 0.15, 0.3, 0.1, 0, 0, 0]), jaw: keys(KP, [0.03, 0.03, 0.28, 0.1, 0.06, 0.05, 0.02]),
  panting: keys(KP, [0, 0, 0, 0.05, 0.12, 0.14, 0.02]), pant: keys(KP, [3, 3, 3, 4, 5, 4, 2]), nod: keys(KP, [0, 0, 0.1, -0.08, -0.26, -0.3, 0.28]),
  hover: keys(KP, [70, 70, 46, 38, 8, 0, 0]), pace: keys(KP, [0.9, 0.9, 1.5, 1.0, 0.6, 0.5, 0.5]), turn: keys(KP, [0, 0, -0.12, 0.06, 0.24, 0.3, -0.32]),
};
function updateK1(t: number) {
  const { p, yoff, vis } = progress(k1);
  if (vis <= 0) { if (D) D.k1.alpha = 0; return; }
  beats(k1, p);
  const fy = (v: number) => (portrait ? 0.03 + v * 0.58 : v), fx_ = (v: number) => (portrait ? 0.5 + (v - 0.66) * 1.6 : v);
  const base = portrait ? Math.min(W * 0.8, H * 0.38) : Math.min(W * 0.38, 680);
  const w = base * key(p, K.size);
  const bx = fx_(key(p, K.x)) * W + pmx * 10, by = fy(key(p, K.y)) * H + yoff + pmy * 10, lift = (key(p, K.rot) * Math.PI) / 180;
  // Schnauze: vorn oben am Körper, je nach Haltung angehoben oder gesenkt.
  const R = alive ? key(p, K.hover) * (portrait ? 0.55 : 1) : 0, a = t * key(p, K.pace);
  const hx = bx + w * 0.16 * Math.cos(lift - 0.42) + R * 1.5 * Math.sin(a), hy = by + w * 0.16 * Math.sin(lift - 0.42) + R * 0.75 * Math.sin(2 * a);
  const landY = fy(0.655) * H + base * 1.12 * 0.623 * 0.5;
  const d = D?.k1;
  if (d) {
    d.len = w * 1.15;
    Object.assign(d, { alpha: smooth(vis), gain: key(p, K.gain) * 1.6, sat: key(p, K.sat), glow: 0.35 + key(p, K.glow) * 1.6, stars: key(p, K.tw), pulse: key(p, K.pulse),
      wave: key(p, K.wave) / 420, speed: key(p, K.speed), legs: 1 + key(p, K.speed) * 1.6,
      gait: key(p, K.gait), tuck: key(p, K.tuck), jaw: key(p, K.jaw) + (alive ? Math.max(0, Math.sin(t * key(p, K.pant))) * key(p, K.panting) : 0),
      look: [alive ? Math.sin(t * 0.5) * 0.06 : 0, key(p, K.nod)], eye: key(p, K.eye) * blink(t, 5.3) });
    // Erschöpft sinkt der Körper auf den Asteroiden und bleibt dort liegen; nur der Kopf hebt sich am Ende wieder.
    d.sag = key(p, K.sag); d.floor = d.sag > 0 ? landY + yoff - w * 0.035 : null;
    if (!d.placed || (!alive && d.alpha > 0)) d.place(hx, hy, 0, Math.cos(lift - 0.42), Math.sin(lift - 0.42)); else d.lead(hx, hy, R * 1.2 * Math.cos(a), dt);
    dust(d, key(p, K.dust), 'lav', 0.9);
  }
  k1Stage.style.setProperty('--dark', key(p, K.dark).toFixed(3));
  k1Stage.style.setProperty('--p', p.toFixed(4));
  const sx = (portrait ? 0.8 : 0.87) * W + pmx * 4, sY = (portrait ? 0.12 : 0.17) * H + pmy * 4;
  star.style.setProperty('--sx', `${sx}px`); star.style.setProperty('--sy', `${sY}px`);
  const reach = key(p, K.reach), gaze = key(p, K.gaze);
  const [headX, headYs] = d?.placed ? d.screen(0) : [hx, hy], headY = headYs - yoff;
  for (const l of threadLines) { l.setAttribute('x1', headX.toFixed(1)); l.setAttribute('y1', headY.toFixed(1)); l.setAttribute('x2', sx.toFixed(1)); l.setAttribute('y2', sY.toFixed(1)); }
  thread.style.setProperty('--to', Math.max(reach, gaze * 0.55).toFixed(3)); thread.style.setProperty('--tg', gaze.toFixed(3));
  thread.style.setProperty('--td', gaze > 0 ? 'none' : '2 9');
  // Licht des Sterns wandert beim letzten Blick als Funken zum Drachen.
  if (alive && gaze > 0.3 && vis > 0.5 && Math.random() < 22 * dt) {
    const k = Math.random();
    fx.emit(lerp(sx, headX, k), lerp(sY, headY, k) + yoff, (headX - sx) * 0.25, (headY - sY) * 0.25, rnd(1.2, 0.6), rnd(4, 1.5), 'white', 0.4);
  }
  star.style.setProperty('--so', key(p, K.so).toFixed(3)); star.style.setProperty('--ss', key(p, K.ss).toFixed(3));
  // Asteroid steigt von unten herauf und trägt den Drachen.
  const wEnd = base * 1.12, aw = wEnd * 1.2, landX = fx_(0.64) * W;
  const rise = key(p, K.rock), bob = alive ? Math.sin(t * 0.5) * 3 : 0;
  rock.style.setProperty('--aw', `${aw.toFixed(0)}px`);
  rock.style.setProperty('--ax', `${(landX - aw * 0.5).toFixed(1)}px`); rock.style.setProperty('--ay', `${(landY - aw * 0.11 + rise * H * 0.6 + bob).toFixed(1)}px`);
  rock.style.setProperty('--ao', String(1 - rise * 0.6));
  debris.forEach((el, i) => {
    const [dx, dy, dw, dr] = DEB[i];
    el.style.setProperty('--dw', `${(aw * dw).toFixed(0)}px`); el.style.setProperty('--dx', `${(landX + aw * dx).toFixed(1)}px`);
    el.style.setProperty('--dy', `${(landY + aw * dy + rise * H * (0.75 + i * 0.2) + (alive ? Math.sin(t * 0.4 + i * 2) * 8 : 0)).toFixed(1)}px`);
    el.style.setProperty('--dr', `${dr + p * 60 * (i % 2 ? -1 : 1) + (alive ? t * (6 + i * 3) * (i % 2 ? -1 : 1) : 0)}deg`);
  });
}

/* Qwasar von innen: das Smartphone mit echten Aufnahmen, umkreist vom Drachen. */
const device = $<HTMLElement>('.device'), phone = $<HTMLElement>('.phone'), screen = $<HTMLElement>('.screen');
const clips = { heute: $<HTMLVideoElement>('[data-clip="heute"]'), training: $<HTMLVideoElement>('[data-clip="training"]') };
screen.style.setProperty('--poster', `url("${posterHeuteUrl}")`);
clips.heute.poster = posterHeuteUrl; clips.training.poster = posterTrainingUrl;
let clipsLoaded = false, activeClip: keyof typeof clips = 'heute', appNear = false, held = false;
function loadClips() { if (clipsLoaded) return; clipsLoaded = true; clips.heute.src = clipHeuteUrl; clips.training.src = clipTrainingUrl; }
function playActive() {
  for (const [name, v] of Object.entries(clips)) {
    const on = name === activeClip; v.classList.toggle('on', on);
    if (on && appNear && !reduced && !manual && !(held && name === 'training')) void v.play().catch(() => {}); else v.pause();
  }
}
new IntersectionObserver(([e]) => { appNear = e.isIntersecting; if (appNear) loadClips(); playActive(); }, { rootMargin: '60% 0px' }).observe(app.el);
const AP = [0, 0.1, 0.29, 0.42, 0.57, 0.68, 0.8, 0.9, 1] as const;
const AK = {
  ry: keys(AP, [-26, -14, -9, 10, 8, 0, 0, -6, -4]), rx: keys(AP, [9, 4, 2, 2, 2, 0, 0, 2, 2]),
  ps: keys(AP, [0.9, 1, 1, 1, 1, 1.3, 1.3, 1, 1]), cap: keys(AP, [1, 1, 1, 1, 1, 0, 0, 1, 1]),
};
function updateApp(t: number) {
  const { p, vis } = progress(app);
  if (vis <= 0 && S.appHole.alpha === 0) return;
  beats(app, p);
  const want: keyof typeof clips = p < 0.3 ? 'heute' : 'training';
  if (want !== activeClip) { activeClip = want; playActive(); }
  // Im Detail-Abschnitt steht die Aufnahme auf der Übungsliste, damit der Zoom sicher das Richtige zeigt.
  const detail = p > 0.56 && p < 0.84, tv = clips.training;
  if (detail !== held) {
    held = detail;
    if (detail) { tv.pause(); if (tv.readyState > 0) tv.currentTime = 4.1; else tv.addEventListener('loadedmetadata', () => { if (held) tv.currentTime = 4.1; }, { once: true }); }
    else playActive();
  }
  const zoom = key(p, AK.ps), z = portrait ? 1 + (zoom - 1) * 0.15 : zoom;
  const enter = sy < app.top ? clamp((app.top - sy) / H) : 0;
  const fl = alive ? 1 : 0;
  phone.style.setProperty('--ry', `${reduced ? 0 : (key(p, AK.ry) - enter * 14 + pmx * 3 + Math.sin(t * 0.6) * 2.2 * fl).toFixed(2)}deg`);
  phone.style.setProperty('--rx', `${reduced ? 0 : (key(p, AK.rx) + enter * 8 - pmy * 2 + Math.sin(t * 0.47 + 1) * 1.4 * fl).toFixed(2)}deg`);
  phone.style.setProperty('--py', `${(Math.sin(t * 0.8) * 7 * fl).toFixed(1)}px`);
  phone.style.setProperty('--ps', (z - enter * 0.08).toFixed(3));
  phone.style.setProperty('--oy', portrait ? '20%' : '62%');
  phone.style.setProperty('--gx', `${(50 + key(p, AK.ry) * 1.6 + Math.sin(t * 0.6) * 6 * fl).toFixed(1)}%`);
  phone.style.setProperty('--lit', (z - 1 + (0.25 + 0.25 * Math.sin(t * 1.1)) * fl).toFixed(2));
  device.style.setProperty('--cap', key(p, AK.cap).toFixed(2));
  const r = device.getBoundingClientRect(), pw = phone.offsetWidth, cx = r.left + r.width / 2, cy = r.top + phone.offsetHeight * 0.46;
  const hole = S.appHole;
  hole.x = cx + pmx * 6; hole.y = cy + pmy * 6; hole.w = pw * (portrait ? 2.1 : 2.5);
  hole.alpha = smooth(vis) * 0.55; hole.gain = 0.8; hole.glow = 0.7; hole.sat = 1;
  // Der Drache umkreist das Smartphone: vorn groß und hell, hinten kleiner, vom Gerät verdeckt.
  const f = D?.app;
  if (f) {
    f.len = pw * (portrait ? 1.9 : 2.2);
    if (alive) {
      const a = t * 0.5, rx = portrait ? Math.min(W * 0.5, pw * 1.3) : pw * 1.35, ry = pw * (portrait ? 0.5 : 0.42), front = Math.sin(a);
      f.lead(cx + Math.cos(a) * rx, cy + pw * 0.25 + front * ry + Math.sin(t * 1.3) * 10, front * pw * 1.1, dt);
      Object.assign(f, { alpha: smooth(vis) * (1 - clamp((z - 1) * 3)), gain: 1, sat: 1, glow: 0.9, stars: 1, pulse: 0.7, wave: 0.03, speed: 4.5, legs: 6,
        gait: 0.7, tuck: 0.25, jaw: 0.04 + 0.03 * Math.sin(t * 1.4), look: [Math.sin(t * 0.7) * 0.14, Math.sin(t * 0.5) * 0.06], eye: 1.3 * blink(t, 3.3) });
      dust(f, 34, 'mint', 0.9);
    } else f.alpha = 0;
  }
}

/** Schwebender Staub über der ganzen Seite. */
let moteCarry = 0;
function motes() {
  if (!alive) return;
  moteCarry += (W < 800 ? 3 : 7) * dt;
  for (; moteCarry >= 1; moteCarry--) fx.emit(rnd(W), rnd(H * 1.1), rnd(10, -10), rnd(-4, -22), rnd(7, 3.5), rnd(3.2, 1), sy > k1.top - H * 0.5 && sy < app.top - H * 0.5 ? 'lav' : Math.random() < 0.5 ? 'mint' : 'lav', 0.05);
}

/* ───────── Maße, Schleife ───────── */
function measure() {
  W = root.clientWidth; H = innerHeight; portrait = matchMedia('(orientation: portrait)').matches;
  RH = rift.offsetHeight;
  for (const tr of [k1, app]) { tr.top = tr.el.offsetTop; tr.len = Math.max(1, tr.el.offsetHeight - H); }
  const dpr = Math.min(devicePixelRatio || 1, W < 800 ? 2 : 1.75);
  skyDpr = Math.min(dpr, 1.5); sky.width = Math.round(W * skyDpr); sky.height = Math.round(H * skyDpr);
  sprites?.resize(W, H, dpr); stage?.resize(W, H, Math.min(dpr, W < 800 ? 1.75 : 1.5)); fx.resize(W, H, Math.min(dpr, 1.5));
  seedStars(); lastGeo = '';
}
let rw = 0, rh = 0;
addEventListener('resize', () => {
  // Ein- und ausfahrende Browserleisten am Handy lösen keinen Neuaufbau aus.
  if (innerWidth === rw && Math.abs(innerHeight - rh) < 160) return;
  rw = innerWidth; rh = innerHeight; measure();
});
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || reduced) return;
  mouseX = e.clientX; mouseY = e.clientY; mx = (e.clientX / W) * 2 - 1; my = (e.clientY / H) * 2 - 1;
}, { passive: true });
document.addEventListener('pointerleave', () => { mouseX = -1; mouseY = -1; });
// Antippen oder Klicken ins Freie lässt Sternenstaub aufstieben.
addEventListener('pointerdown', (e) => {
  if (!alive || (e.target as Element).closest('a, button, video')) return;
  for (let i = 0; i < 26; i++) { const a = rnd(6.283), sp = rnd(220, 40); fx.emit(e.clientX, e.clientY, Math.cos(a) * sp, Math.sin(a) * sp, rnd(1.3, 0.5), rnd(6, 2), Math.random() < 0.5 ? 'mint' : 'lav', 2.2); }
}, { passive: true });

let hidden = false, lastNow = -1, lastSy = 0;
document.addEventListener('visibilitychange', () => { hidden = document.hidden; lastNow = -1; if (!hidden && !manual) requestAnimationFrame(frame); });
function frame(now: number) {
  if (hidden) return;
  if (manual) now = clock;
  const t = now / 1000; sy = scrollY;
  dt = lastNow < 0 ? 0.016 : clamp((now - lastNow) / 1000, 0.001, 0.05); lastNow = now;
  pmx += (mx - pmx) * 0.06; pmy += (my - pmy) * 0.06;
  nebula.style.setProperty('--neb-y', `${(-sy * 0.02).toFixed(1)}px`);
  drawSky(t); updateRift(now, t); updateK1(t); updateApp(t); motes();
  sprites?.draw(reduced ? 0 : t); stage?.render(t, reduced);
  fx.step(dt, sy - lastSy); lastSy = sy;
  if (!manual) requestAnimationFrame(frame);
}

rw = innerWidth; rh = innerHeight; measure();
if (reduced || scrollY > innerHeight * 0.5) endIntro(); else startIntro(nowMs());
if (manual) (window as unknown as { __tick: (ms: number) => void }).__tick = (ms) => { clock += ms; frame(clock); };
void document.fonts?.ready.then(measure);
addEventListener('load', measure);
lastSy = scrollY;
requestAnimationFrame(frame);
