/**
 * Labor: stellt den Drachen und einzelne Szenenelemente isoliert dar (nur Entwicklung und Qualitätsprüfung).
 * Parameter: ?view=side|front|head|top|rift  &m=Reife  &t=Zeit  &jaw= &legs= &spread= &slump= &curl= &lit= &speed=
 */
import { Stage } from './gfx/stage';
import { baseState, PALETTE, type SceneState } from './core/state';
import { gatewayState } from './directors/gateway';
import { storyState } from './directors/story';
import { qwasarState } from './directors/qwasar';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const stage = new Stage(document.getElementById('c') as HTMLCanvasElement, document.getElementById('veil') as HTMLElement);
const view = q.get('view') ?? 'side';
const fixed = q.has('t') ? num('t', 0) : -1;
let last = performance.now(), time = 0;
function frame(now: number) {
  const dt = fixed >= 0 ? 1 / 30 : Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  const t = fixed >= 0 ? fixed + time * 0.0001 : time;
  let s: SceneState = baseState();
  s.env.colA = [...PALETTE.storyA]; s.env.colB = [...PALETTE.qwB]; s.env.colC = [...PALETTE.qwC]; s.env.nebula = num('neb', 0.6);
  const d = s.dragon;
  d.maturity = num('m', 1); d.vitality = num('vit', 1); d.energy = num('en', 1); d.jaw = num('jaw', 0); d.legs = num('legs', 0);
  d.spread = num('spread', 1); d.slump = num('slump', 0); d.curl = num('curl', 0); d.lit = num('lit', 1); d.speed = num('speed', 0.5);
  d.hold = num('hold', 0); d.hurt = num('hurt', 0); d.flapAmp = num('amp', 0.7); d.sheen = num('sheen', -1); d.pulse = num('pulse', -1); d.eyes = num('eyes', 1);
  d.pos = [1.5, 0, 0];
  if (view === 'side') { s.cam.pos = [0, 1.5, 15]; d.yaw = 0.25; }
  if (view === 'front') { s.cam.pos = [9, 1.5, 9]; s.cam.look = [2, 0.5, 0]; d.yaw = 0.2; }
  if (view === 'head') { s.cam.pos = [5.6, 0.9, 3.4]; s.cam.look = [3.6, 0.55, 0]; s.cam.fov = 34; d.yaw = 0; }
  if (view === 'top') { s.cam.pos = [0, 14, 4]; d.yaw = 0; }
  if (view === 'rift') { d.vis = 0; s.env.split = num('split', 1); s.env.spread = num('sp', 1); s.env.riftGlow = 0.5; s.env.hoverA = num('ha', 0); s.env.hoverB = num('hb', 0); s.shards.vis = 1; s.env.nebula = 0.8; }
  if (q.has('ghost')) { s.ghost = { ...d, vis: 1, maturity: 0, vitality: 0.3, energy: 0.3, pos: [-4, 0, -2], scale: 0.7 }; s.mirror = { vis: 1, pos: [-4, 0, -1], scale: 1, yaw: 0.2 }; }
  if (q.has('field')) { s.field = { vis: 1, density: 1, hot: num('hot', 0), rise: 0 }; s.env.drift = [t * 6, 0, 0]; }
  if (q.has('core')) s.core = { vis: 1, pos: [-5, 2, -4], scale: 1, col: [...PALETTE.mint] };
  const scene = q.get('scene');
  const vp = stage.viewport(false);
  if (scene === 'gateway') s = gatewayState(num('t', 0), num('ha', 0), num('hb', 0), q.has('enter') ? { side: q.get('enter') as 'story' | 'qwasar', k: num('k', 1) } : null, vp);
  if (scene === 'story') s = storyState(num('t', 0), vp);
  if (scene === 'qwasar') s = qwasarState({ p: num('p', 0), intro: num('intro', 1), theme: num('theme', 0), themeAge: -1, focus: 0, nutri: 0, time: t }, vp);
  stage.render(s, dt, t);
  (window as unknown as { __frames: number }).__frames = ((window as unknown as { __frames: number }).__frames ?? 0) + 1;
  requestAnimationFrame(frame);
}
addEventListener('resize', () => stage.resize());
requestAnimationFrame(frame);
