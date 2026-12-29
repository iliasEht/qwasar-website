import type { DragonState, SceneState, Viewport } from '../core/state';
import { effFov, screenToWorld, type Vec3 } from '../core/math';

/**
 * Bildkomposition im Bildraum: Texte stehen im Querformat links, im Hochformat unten.
 * Der Drache wird deshalb über Bildkoordinaten platziert (x, y: −1…1) – so überdecken sich
 * Kopf und Text auf keinem Seitenverhältnis.
 */
export function onScreen(s: SceneState, vp: Viewport, sx: number, sy: number, depth: number): { pos: Vec3; heading: number } {
  return screenToWorld(s.cam.pos, s.cam.look, effFov(s.cam.fov, vp.aspect), vp.aspect, sx, sy, depth);
}

/** Bildmitte des freien Bereichs neben bzw. über dem Text. */
export const free = (vp: Viewport): [number, number] => (vp.portrait ? [0.08, 0.44] : vp.aspect < 1.25 ? [0.36, 0.2] : [0.42, 0.04]);

/**
 * Setzt den Drachen an eine Bildposition relativ zum freien Bereich.
 * `dx`, `dy` verschieben in Anteilen des Bilds; `yaw` ist relativ zur Blickrichtung der Kamera.
 */
export function pose(s: SceneState, vp: Viewport, d: DragonState, dx: number, dy: number, depth: number, yaw: number) {
  const [fx, fy] = free(vp);
  const k = vp.portrait ? 0.55 : 1;
  const w = onScreen(s, vp, fx + dx * k, fy + dy * (vp.portrait ? 0.6 : 1), depth * (vp.portrait ? 1.12 : 1));
  d.pos = w.pos; d.yaw = yaw + w.heading;
}

/** Körpergröße des Drachen nach Reife; im Hochformat etwas kleiner. */
export const sizeOf = (maturity: number, vp: Viewport) => (0.5 + 0.34 * maturity) * (vp.portrait ? 0.74 : vp.mobile ? 0.9 : 1);

/** Ungefähre Weltposition des Kopfes (für Kamerafahrten zum Gesicht). */
export function headOf(d: DragonState): Vec3 {
  const c = Math.cos(d.yaw), sn = Math.sin(d.yaw), cp = Math.cos(d.pitch), sp = Math.sin(d.pitch);
  const l = 2.9 * d.scale;
  return [d.pos[0] + c * cp * l, d.pos[1] + sp * l + 0.45 * d.scale * d.arch, d.pos[2] - sn * cp * l];
}
