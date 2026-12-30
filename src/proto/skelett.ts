/**
 * Prüfstand für das Skelett des Drachen (nur Entwicklung, nicht im Build der Website).
 * Aufruf: /skelett.html?jaw=0.4&gait=1&tuck=0&yaw=0.3&nod=0.2&phase=1.2&side=1
 */
import { createStage } from './dragon3d';
import modelUrl from './assets/qwasar-drache.glb?url';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) ? +q.get(k)! : d);
const stage = createStage(document.querySelector('canvas')!, modelUrl)!;
const d = stage.add();
function draw() {
  const W = innerWidth, H = innerHeight;
  stage.resize(W, H, 1);
  d.len = W * num('len', 0.9); d.wave = 0; d.alpha = 1; d.glow = num('glow', 0.5); d.stars = 0; d.pulse = 0;
  d.gait = num('gait', 0); d.tuck = num('tuck', 0); d.jaw = num('jaw', 0); d.look = [num('yaw', 0), num('nod', 0)]; d.eye = num('eye', 1); d.legs = 1;
  // side=1: von der Seite (Kopf rechts); sonst schräg von vorn auf die Kamera zu.
  if (num('side', 1)) d.place(W * num('hx', 0.95), H * 0.5, 0, 1, 0);
  else { d.place(W * 0.5, H * 0.5, 500, 1, 0); for (let i = 0; i < 40; i++) d.lead(W * 0.5 + i, H * 0.5, 500 + i * 30, 0.016); }
  stage.render(num('phase', 0), false);
  (window as unknown as { done: boolean }).done = true;
}
void stage.ready.then(draw);
