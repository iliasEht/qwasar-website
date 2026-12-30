/**
 * Prototyp Website 3.0: Dimensionsriss, Kapitel 1 und ein Abschnitt der Produktseite.
 * Eine Bildschleife berechnet aus Scrollposition und Zeit den Zustand aller Ebenen.
 * Die Scrollposition wird nie verändert; nichts hält das Scrollen fest.
 */
import { createSprites, sprite, type Sprite } from './sprites';
import dragonFullUrl from './assets/q-dragon-ernaehrung.webp';
import dragonFlyUrl from './assets/q-dragon-fortschritt.webp';
import holeEmeraldUrl from './assets/q-blackhole.webp';
import holeVioletUrl from './assets/hole.webp';
import spaceUrl from './assets/space.webp';
import clipHeuteUrl from './assets/app-heute.mp4';
import clipTrainingUrl from './assets/app-training.mp4';
import posterHeuteUrl from './assets/app-heute.webp';
import posterTrainingUrl from './assets/app-training.webp';

const $ = <T extends Element>(q: string, root: ParentNode = document) => root.querySelector(q) as T;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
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
let W = 1, H = 1, portrait = false, sy = 0;
let mx = 0, my = 0, pmx = 0, pmy = 0;

/* ───────── Himmel: drei Sternebenen mit Tiefe ───────── */
const sky = $<HTMLCanvasElement>('#sky'), sctx = sky.getContext('2d')!;
type Star = { x: number; y: number; z: number; r: number; ph: number; hue: number };
let stars: Star[] = [], skyDpr = 1;
function seedStars() {
  let s = 20260930; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const n = Math.round(clamp((W * H) / 5200, 110, 300));
  stars = Array.from({ length: n }, () => { const z = rnd() < 0.55 ? 0 : rnd() < 0.7 ? 1 : 2; return { x: rnd(), y: rnd(), z, r: 0.5 + rnd() * (0.5 + z * 0.55), ph: rnd() * 6.28, hue: rnd() }; });
}
const PAR = [0.03, 0.07, 0.14];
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
  sctx.globalAlpha = 1;
}

/* ───────── gemalte Ebenen ───────── */
const glCanvas = $<HTMLCanvasElement>('#gl');
const sprites = createSprites(glCanvas);
const S = {
  storyHole: sprite({ wave: 0, twinkle: 0 }), storyDragon: sprite({ tint: [0.86, 0.82, 1.12] }),
  qHole: sprite({ wave: 0, twinkle: 0 }), qDragon: sprite(),
  k1Dragon: sprite({ tint: [0.86, 0.84, 1.1] }),
  appHole: sprite({ wave: 0, twinkle: 0 }),
};
if (sprites) {
  sprites.add(holeVioletUrl, S.storyHole); sprites.add(dragonFlyUrl, S.storyDragon);
  sprites.add(holeEmeraldUrl, S.qHole); sprites.add(dragonFullUrl, S.qDragon);
  sprites.add(dragonFlyUrl, S.k1Dragon); sprites.add(holeEmeraldUrl, S.appHole);
} else {
  // Ohne WebGL2: dieselben Originalgrafiken als ruhige Bilder, damit keine Fläche leer bleibt.
  body.classList.add('no-gl');
  const still = (parent: string, url: string, cls: string) => { const i = new Image(); i.src = url; i.alt = ''; i.decoding = 'async'; i.className = `fallback-art ${cls}`; $<HTMLElement>(parent).prepend(i); };
  still('.half-story', dragonFlyUrl, 'fa-story'); still('.half-qwasar', dragonFullUrl, 'fa-qwasar'); still('#kapitel-1 .stage', dragonFlyUrl, 'fa-k1');
}
const nebula = $<HTMLElement>('#nebula');
nebula.style.setProperty('--nebula', `url("${spaceUrl}")`);

/* ───────── Dimensionsriss ───────── */
const rift = $<HTMLElement>('#riss'), worlds = $<HTMLElement>('#worlds');
const wStory = $<HTMLElement>('.world-story'), wQwasar = $<HTMLElement>('.world-qwasar');
const seam = $<SVGSVGElement>('.seam'), seamLines = [...seam.querySelectorAll('polyline')];
const N = 14;
const JIT = [0, 0.7, -0.5, 0.9, -0.2, -1, 0.35, 1, -0.75, 0.15, -0.9, 0.6, -0.4, 0];
let RH = 1, shift = 0, lean: 'story' | 'qwasar' | '' = '';
let introT0 = -1, open = 0, seamDraw = 0, art = 0;
const INTRO = { seamAt: 0.45, seamLen: 0.8, openAt: 1.15, openLen: 1.9, artAt: 1.5, artLen: 1.8, textAt: 2.7 };

function startIntro(now: number) { introT0 = now; body.classList.add('intro'); }
function endIntro() { introT0 = -1; open = 1; seamDraw = 1; art = 1; body.classList.remove('intro'); }

function riftGeometry() {
  // Naht: von oben nach unten (Querformat) bzw. von links nach rechts (Hochformat), leicht geneigt und gezackt.
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    if (!portrait) pts.push([W * (0.5 + shift) + JIT[i] * W * 0.02 + (t - 0.5) * W * -0.05, t * RH]);
    else pts.push([t * W, RH * (0.5 + shift) + JIT[i] * RH * 0.012 + (t - 0.5) * RH * 0.03]);
  }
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
  seamLines[2].style.strokeWidth = String(2.2 + Math.sin(Math.PI * clamp(open * 1.6)) * 7);

  // Ebenen: fliegen aus der Tiefe heran, reagieren auf die gewählte Seite.
  const A = smooth(art) * vis, depth = lerp(1.16, 1, easeIO(art));
  const ls = lean === 'story' ? 1 : lean === 'qwasar' ? 0.5 : 0.82, lq = lean === 'qwasar' ? 1 : lean === 'story' ? 0.5 : 0.86;
  const put = (s: Sprite, fx: number, fy: number, w: number, par: number) => {
    const cx = portrait ? W * 0.5 : W * (0.5 + shift), cy = portrait ? RH * (0.5 + shift) : RH * 0.5;
    s.x = cx + (fx * W - cx) * depth + pmx * par; s.y = cy + (fy * RH - cy) * depth - sy * (1 + par * 0.004) + pmy * par; s.w = w * depth;
  };
  if (!portrait) {
    put(S.storyHole, 0.215, 0.3, Math.min(W * 0.3, 560), 7); put(S.storyDragon, 0.3, 0.47, Math.min(W * 0.3, 520), 16);
    put(S.qHole, 0.865, 0.235, Math.min(W * 0.24, 440), 7); put(S.qDragon, 0.735, 0.42, Math.min(W * 0.4, 680), 16);
  } else {
    put(S.storyHole, 0.34, 0.165, W * 0.74, 4); put(S.storyDragon, 0.62, 0.25, W * 0.56, 9);
    put(S.qHole, 0.5, 0.63, W * 0.84, 4); put(S.qDragon, 0.5, 0.618, Math.min(W * 0.86, RH * 0.42), 9);
  }
  Object.assign(S.storyHole, { alpha: A * 0.8 * ls, gain: 0.75, glow: 0.45 * ls, sat: 0.95 });
  Object.assign(S.storyDragon, { alpha: A * ls, gain: 0.85 + (lean === 'story' ? 0.2 : 0), sat: 0.34, glow: 0.3 * ls, wave: reduced ? 0 : 0.6, twinkle: 0.25, rot: -0.06 });
  Object.assign(S.qHole, { alpha: A * 0.85 * lq, gain: 0.9, glow: 0.6 * lq, sat: 1 });
  Object.assign(S.qDragon, { alpha: A * lq, gain: 1, sat: 1, glow: 0.55 * lq + (lean === 'qwasar' ? 0.2 : 0), wave: reduced ? 0 : 0.7, twinkle: 0.8 });
}
for (const h of document.querySelectorAll<HTMLElement>('.half')) {
  const which = h.dataset.lean as 'story' | 'qwasar';
  const on = () => { lean = which; body.dataset.lean = which; }, off = () => { if (lean === which) { lean = ''; delete body.dataset.lean; } };
  h.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') on(); }); h.addEventListener('pointerleave', off);
  h.addEventListener('focus', on); h.addEventListener('blur', off);
  h.addEventListener('click', (e) => {
    e.preventDefault(); off();
    const target = document.querySelector<HTMLElement>(h.getAttribute('href')!)!;
    scrollTo({ top: target.offsetTop + (target.id === 'kapitel-1' ? H * 0.06 : 0), behavior: reduced ? 'auto' : 'smooth' });
    try { history.replaceState(null, '', h.getAttribute('href')); } catch { /* eingebettete Vorschau */ }
  });
}
$<HTMLButtonElement>('.replay').addEventListener('click', () => { if (reduced) return; open = 0; seamDraw = 0; art = 0; startIntro(nowMs()); });

/* ───────── Abschnitte mit Scrollfortschritt ───────── */
type Track = { el: HTMLElement; top: number; len: number; beats: { el: HTMLElement; a: number; b: number; o: number }[] };
const mkTrack = (id: string): Track => {
  const el = $<HTMLElement>(id);
  return { el, top: 0, len: 1, beats: [...el.querySelectorAll<HTMLElement>('.beat')].map((b) => ({ el: b, a: +b.dataset.in!, b: +b.dataset.out!, o: -1 })) };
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
  const f = 0.04;
  for (const b of tr.beats) {
    const o = smooth(clamp((p - b.a) / f)) * smooth(clamp((b.b - p) / f));
    const y = p < (b.a + b.b) / 2 ? (1 - o) * 26 : (o - 1) * 26;
    const r = Math.round(o * 100) / 100;
    if (r === b.o && (r === 0 || r === 1)) continue;
    b.o = r; b.el.style.setProperty('--o', String(r)); b.el.style.setProperty('--y', `${reduced ? 0 : y.toFixed(1)}px`);
    b.el.style.visibility = r === 0 ? 'hidden' : 'visible';
  }
}

/* Kapitel 1: der matte Drache, der Stern, der Sturz, der Asteroid, der Blick nach vorn. */
const k1Stage = $<HTMLElement>('.stage', k1.el), star = $<HTMLElement>('.lone-star'), rock = $<SVGElement>('.asteroid');
const thread = $<SVGElement>('.thread'), threadLines = [...thread.querySelectorAll('line')], debris = [...k1.el.querySelectorAll<HTMLElement>('.debris')];
const DEB = [[-0.62, 0.02, 0.09, 18], [0.6, -0.1, 0.06, -24], [0.74, 0.16, 0.045, 40]] as const;
const KP = [0, 0.2, 0.44, 0.56, 0.7, 0.86, 1] as const;
const K = {
  x: keys(KP, [0.66, 0.645, 0.735, 0.69, 0.645, 0.64, 0.64]), y: keys(KP, [0.56, 0.555, 0.35, 0.49, 0.645, 0.655, 0.648]),
  rot: keys(KP, [0, 0, -10, 6, 13, 8, -7]), gain: keys(KP, [0.8, 0.8, 0.95, 0.7, 0.5, 0.42, 0.78]), sat: keys(KP, [0.3, 0.3, 0.5, 0.25, 0.12, 0.1, 0.38]),
  glow: keys(KP, [0.25, 0.25, 0.45, 0.22, 0.1, 0.06, 0.42]), wave: keys(KP, [0.7, 0.7, 1, 0.8, 0.4, 0.1, 0.22]), tw: keys(KP, [0.1, 0.1, 0.3, 0.1, 0, 0, 1]),
  size: keys(KP, [1, 1, 0.96, 1.04, 1.12, 1.12, 1.12]), dark: keys(KP, [0, 0, 0, 0.35, 0.9, 1, 0.55]),
  so: keys(KP, [0.4, 0.55, 1, 0.6, 0.35, 0.4, 1]), ss: keys(KP, [0.5, 0.6, 1, 0.7, 0.5, 0.55, 1.15]), rock: keys([0.5, 0.7], [1, 0]),
  // Faden zum Stern: gestrichelt beim Versuch, ihn zu erreichen; als ruhiger Lichtstrahl beim letzten Blick nach vorn.
  reach: keys([0.24, 0.4, 0.47, 0.54], [0, 0.7, 0.7, 0]), gaze: keys([0.86, 1], [0, 1]),
};
function updateK1() {
  const { p, yoff, vis } = progress(k1);
  if (vis <= 0 && S.k1Dragon.alpha === 0) return;
  beats(k1, p);
  const fy = (v: number) => (portrait ? 0.03 + v * 0.58 : v), fx = (v: number) => (portrait ? 0.5 + (v - 0.66) * 1.6 : v);
  const base = portrait ? Math.min(W * 0.8, H * 0.38) : Math.min(W * 0.38, 680);
  const w = base * key(p, K.size);
  const d = S.k1Dragon;
  d.x = fx(key(p, K.x)) * W + pmx * 10; d.y = fy(key(p, K.y)) * H + yoff + pmy * 10; d.w = w; d.rot = (key(p, K.rot) * Math.PI) / 180;
  d.alpha = smooth(vis); d.gain = key(p, K.gain); d.sat = key(p, K.sat); d.glow = key(p, K.glow); d.wave = reduced ? 0 : key(p, K.wave); d.twinkle = key(p, K.tw);
  k1Stage.style.setProperty('--dark', key(p, K.dark).toFixed(3));
  k1Stage.style.setProperty('--p', p.toFixed(4));
  const sx = (portrait ? 0.8 : 0.87) * W + pmx * 4, sY = (portrait ? 0.12 : 0.17) * H + pmy * 4;
  star.style.setProperty('--sx', `${sx}px`); star.style.setProperty('--sy', `${sY}px`);
  const reach = key(p, K.reach), gaze = key(p, K.gaze), c = Math.cos(d.rot), sn = Math.sin(d.rot), hx = w * 0.36, hy = w * -0.1;
  const headX = d.x + hx * c - hy * sn, headY = d.y - yoff + hx * sn + hy * c;
  for (const l of threadLines) { l.setAttribute('x1', headX.toFixed(1)); l.setAttribute('y1', headY.toFixed(1)); l.setAttribute('x2', sx.toFixed(1)); l.setAttribute('y2', sY.toFixed(1)); }
  thread.style.setProperty('--to', Math.max(reach, gaze * 0.55).toFixed(3)); thread.style.setProperty('--tg', gaze.toFixed(3));
  thread.style.setProperty('--td', gaze > 0 ? 'none' : '2 9');
  star.style.setProperty('--so', key(p, K.so).toFixed(3)); star.style.setProperty('--ss', key(p, K.ss).toFixed(3));
  // Asteroid steigt von unten herauf und trägt den Drachen.
  const wEnd = base * 1.12, aw = wEnd * 1.2, landX = fx(0.64) * W, landY = fy(0.655) * H + wEnd * 0.623 * 0.5;
  const rise = key(p, K.rock);
  rock.style.setProperty('--aw', `${aw.toFixed(0)}px`);
  rock.style.setProperty('--ax', `${(landX - aw * 0.5).toFixed(1)}px`); rock.style.setProperty('--ay', `${(landY - aw * 0.11 + rise * H * 0.6).toFixed(1)}px`);
  rock.style.setProperty('--ao', String(1 - rise * 0.6));
  debris.forEach((el, i) => {
    const [dx, dy, dw, dr] = DEB[i];
    el.style.setProperty('--dw', `${(aw * dw).toFixed(0)}px`); el.style.setProperty('--dx', `${(landX + aw * dx).toFixed(1)}px`);
    el.style.setProperty('--dy', `${(landY + aw * dy + rise * H * (0.75 + i * 0.2)).toFixed(1)}px`); el.style.setProperty('--dr', `${dr + p * 60 * (i % 2 ? -1 : 1)}deg`);
  });
}

/* Qwasar von innen: das Smartphone mit echten Aufnahmen. */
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
function updateApp() {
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
  phone.style.setProperty('--ry', `${reduced ? 0 : (key(p, AK.ry) - enter * 14 + pmx * 3).toFixed(2)}deg`);
  phone.style.setProperty('--rx', `${reduced ? 0 : (key(p, AK.rx) + enter * 8 - pmy * 2).toFixed(2)}deg`);
  phone.style.setProperty('--ps', (z - enter * 0.08).toFixed(3));
  phone.style.setProperty('--oy', portrait ? '20%' : '62%');
  phone.style.setProperty('--gx', `${(50 + key(p, AK.ry) * 1.6).toFixed(1)}%`);
  phone.style.setProperty('--lit', (z - 1).toFixed(2));
  device.style.setProperty('--cap', key(p, AK.cap).toFixed(2));
  const r = device.getBoundingClientRect(), pw = phone.offsetWidth;
  const hole = S.appHole;
  hole.x = r.left + r.width / 2 + pmx * 6; hole.y = r.top + phone.offsetHeight * 0.46 + pmy * 6; hole.w = pw * (portrait ? 2.1 : 2.5);
  hole.alpha = smooth(vis) * 0.55; hole.gain = 0.8; hole.glow = 0.7; hole.sat = 1;
}

/* ───────── Maße, Schleife ───────── */
function measure() {
  W = root.clientWidth; H = innerHeight; portrait = matchMedia('(orientation: portrait)').matches;
  RH = rift.offsetHeight;
  for (const tr of [k1, app]) { tr.top = tr.el.offsetTop; tr.len = Math.max(1, tr.el.offsetHeight - H); }
  const dpr = Math.min(devicePixelRatio || 1, W < 800 ? 2 : 1.75);
  skyDpr = Math.min(dpr, 1.5); sky.width = Math.round(W * skyDpr); sky.height = Math.round(H * skyDpr);
  sprites?.resize(W, H, dpr);
  seedStars(); lastGeo = '';
}
let rw = 0, rh = 0;
addEventListener('resize', () => {
  // Ein- und ausfahrende Browserleisten am Handy lösen keinen Neuaufbau aus.
  if (innerWidth === rw && Math.abs(innerHeight - rh) < 160) return;
  rw = innerWidth; rh = innerHeight; measure();
});
addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || reduced) return; mx = (e.clientX / W) * 2 - 1; my = (e.clientY / H) * 2 - 1; }, { passive: true });

let hidden = false;
document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (!hidden && !manual) requestAnimationFrame(frame); });
function frame(now: number) {
  if (hidden) return;
  if (manual) now = clock;
  const t = now / 1000; sy = scrollY;
  pmx += (mx - pmx) * 0.06; pmy += (my - pmy) * 0.06;
  nebula.style.setProperty('--neb-y', `${(-sy * 0.02).toFixed(1)}px`);
  drawSky(t); updateRift(now, t); updateK1(); updateApp();
  sprites?.draw(reduced ? 0 : t);
  if (!manual) requestAnimationFrame(frame);
}

rw = innerWidth; rh = innerHeight; measure();
if (reduced || scrollY > innerHeight * 0.5) endIntro(); else startIntro(nowMs());
if (manual) (window as unknown as { __tick: (ms: number) => void }).__tick = (ms) => { clock += ms; frame(clock); };
void document.fonts?.ready.then(measure);
addEventListener('load', measure);
requestAnimationFrame(frame);
