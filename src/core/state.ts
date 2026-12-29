import type { Vec3 } from './math';

/**
 * Vollständige Beschreibung eines Bildes. Jede Regie (Einstieg, Geschichte, Qwasar)
 * liefert genau einen solchen Zustand; die Bühne stellt ihn dar. Weil es nur EINEN
 * Zustand und EINEN Drachen gibt, können weder doppelte Figuren noch überlagerte
 * Kamerafahrten entstehen. Übergänge sind Überblendungen zwischen zwei Zuständen.
 */
export interface DragonState {
  vis: number; pos: Vec3; yaw: number; pitch: number; roll: number; scale: number;
  /** Reife 0 (klein) … 1 (ausgewachsen), Lebenskraft (Farbsättigung), Energie (Leuchten). */
  maturity: number; vitality: number; energy: number;
  flapRate: number; flapAmp: number; spread: number; hold: number;
  /** Wellenbewegung des Körpers und Fluggeschwindigkeit (bestimmt Tempo und Streckung). */
  wave: number; speed: number;
  headYaw: number; headPitch: number; arch: number; jaw: number;
  slump: number; wobble: number; legs: number; curl: number; bend: number;
  /** 0 = Farbnuance der Geschichte, 1 = Farbnuance der Qwasar-Dimension. */
  tone: number;
  /** Beleuchtung 0 (nur Augen und Energie sichtbar) … 1. */
  lit: number;
  /** Augen: 0 geschlossen … 1 offen. */
  eyes: number;
  /** Wandernder goldener Lichtreflex entlang des Körpers (−1 = aus, 0 Kopf … 1 Schweif). */
  sheen: number;
  /** Energieimpuls, der von der Brust durch den Körper läuft (−1 = aus, 0 … 1). */
  pulse: number;
  /** Verletzung/Erschöpfung: goldene Schuppen verlieren ihre Leuchtkraft. */
  hurt: number;
  /** Feuerfärbung (Design „Sandra“): 0 = Smaragd, 1 = Gold und Bernstein. */
  warm: number;
}

export interface Light { pos: Vec3; col: Vec3; i: number; size: number }

export interface SceneState {
  cam: { pos: Vec3; look: Vec3; fov: number; roll: number; shake: number };
  env: {
    colA: Vec3; colB: Vec3; colC: Vec3;
    nebula: number; stars: number; drift: Vec3; warp: number;
    pull: number; pullPos: Vec3;
    /** Dimensionsriss: Öffnung 0..1, Ausbreitung der beiden Welten, Verschiebung, Glühen, Energieimpuls. */
    split: number; spread: number; shift: number; riftGlow: number;
    hoverA: number; hoverB: number;
    veil: number; veilCol: Vec3;
    /** Lichtstrahlen einer Lichtquelle (Weltposition) und ihre Stärke. */
    ray: number; rayPos: Vec3;
    /** Dichte Nebeldecke, durch die die Kamera steigt. */
    cloud: number;
    /** Grundhelligkeit des Raums (Produktwelt: heller und klarer). */
    lift: number;
    /** Optische Verzerrung durch eine Druckwelle: Alter in Sekunden (−1 = aus). */
    ripple: number;
  };
  dragon: DragonState;
  /** Spiegelbild: die frühere Gestalt, wie sie der Drache noch immer in sich sieht. */
  ghost: DragonState;
  mirror: { vis: number; pos: Vec3; scale: number; yaw: number };
  galaxy: { vis: number; pos: Vec3; scale: number; form: number; growth: number; tilt: number; warm: number };
  hole: { vis: number; scale: number };
  /** Frei belegbare Lichtpunkte: Zielstern, Sternenpfad, Sternbilder. */
  lights: Light[];
  /** Leuchtende Verbindung der ersten `links` Lichtpunkte ab Index 1 (Sternenpfad). */
  links: number;
  rock: { vis: number; pos: Vec3; scale: number; crack: number };
  /** Asteroidenfeld um die Kamera: Sichtbarkeit, Dichte, Glut, Aufsteigen von Fragmenten. */
  field: { vis: number; density: number; hot: number; rise: number };
  meteors: { vis: number; clock: number };
  shards: { vis: number };
  burstA: { age: number; pos: Vec3; power: number };
  burstB: { age: number; pos: Vec3; power: number };
  shock: { age: number; pos: Vec3; power: number; col: Vec3 };
  shock2: { age: number; pos: Vec3; power: number; col: Vec3 };
  aura: { gather: number; col: Vec3 };
  core: { vis: number; pos: Vec3; scale: number; col: Vec3 };
  portal: { open: number; pos: Vec3; scale: number; yaw: number; tone: number };
}

export const LIGHTS = 10;

/** Farbwelten (lineare RGB-Werte der Nebel: Grundton, zweiter Ton, Glanzlicht). */
export const PALETTE = {
  void: [0.012, 0.016, 0.028] as Vec3,
  neutralA: [0.04, 0.08, 0.2] as Vec3, neutralB: [0.09, 0.06, 0.22] as Vec3, neutralC: [0.55, 0.62, 0.8] as Vec3,
  // Meine Geschichte
  storyA: [0.07, 0.11, 0.44] as Vec3, storyB: [0.3, 0.14, 0.62] as Vec3, storyC: [0.78, 0.7, 1.0] as Vec3,
  // Kapitel 1 – Der Tiefpunkt
  lowA: [0.03, 0.06, 0.26] as Vec3, lowB: [0.12, 0.06, 0.3] as Vec3, lowC: [0.6, 0.7, 0.95] as Vec3,
  // Kapitel 2 – Die Entscheidung
  riseA: [0.1, 0.09, 0.42] as Vec3, riseB: [0.05, 0.3, 0.3] as Vec3, riseC: [0.95, 0.8, 0.5] as Vec3,
  // Kapitel 3 – Als alles zerbrach
  fallA: [0.3, 0.03, 0.1] as Vec3, fallB: [0.2, 0.05, 0.26] as Vec3, fallC: [0.75, 0.55, 0.55] as Vec3,
  // Kapitel 4 – Der Wiederaufstieg
  healA: [0.03, 0.16, 0.4] as Vec3, healB: [0.02, 0.36, 0.34] as Vec3, healC: [0.95, 0.8, 0.45] as Vec3,
  // Kapitel 5 – Ein neues Ziel
  goalA: [0.1, 0.24, 0.62] as Vec3, goalB: [0.04, 0.42, 0.34] as Vec3, goalC: [1.0, 0.9, 0.7] as Vec3,
  // Qwasar
  qwA: [0.0, 0.42, 0.3] as Vec3, qwB: [0.03, 0.2, 0.3] as Vec3, qwC: [0.6, 1.0, 0.85] as Vec3,
  // Design „Sandra“ (Gold und Feuer)
  fireA: [0.42, 0.2, 0.03] as Vec3, fireB: [0.26, 0.08, 0.02] as Vec3, fireC: [1.0, 0.82, 0.5] as Vec3,
  emerald: [0.0, 0.84, 0.56] as Vec3, mint: [0.4, 1.0, 0.82] as Vec3, violet: [0.53, 0.33, 1.0] as Vec3,
  lavender: [0.78, 0.7, 1.0] as Vec3, gold: [0.91, 0.74, 0.41] as Vec3, ice: [0.78, 0.87, 1.0] as Vec3,
};

export function baseDragon(): DragonState {
  return {
    vis: 1, pos: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, scale: 1,
    maturity: 1, vitality: 1, energy: 1, flapRate: 0.6, flapAmp: 0.7, spread: 1, hold: 0,
    wave: 1, speed: 0.5, headYaw: 0, headPitch: 0, arch: 1, jaw: 0, slump: 0, wobble: 0, legs: 0, curl: 0, bend: 0,
    tone: 0, lit: 1, eyes: 1, sheen: -1, pulse: -1, hurt: 0, warm: 0,
  };
}

export function baseState(): SceneState {
  return {
    cam: { pos: [0, 0, 16], look: [0, 0, 0], fov: 42, roll: 0, shake: 0 },
    env: {
      colA: [...PALETTE.neutralA], colB: [...PALETTE.neutralB], colC: [...PALETTE.neutralC],
      nebula: 0.7, stars: 1, drift: [0, 0, 0], warp: 0, pull: 0, pullPos: [0, 0, 0],
      split: 0, spread: 0, shift: 0, riftGlow: 0, hoverA: 0, hoverB: 0,
      veil: 0, veilCol: [0.02, 0.02, 0.05], ray: 0, rayPos: [0, 0, -30], cloud: 0, lift: 0, ripple: -1,
    },
    dragon: baseDragon(),
    ghost: { ...baseDragon(), vis: 0, maturity: 0, vitality: 0.25, energy: 0.2 },
    mirror: { vis: 0, pos: [6, 0, -4], scale: 1, yaw: 0 },
    galaxy: { vis: 0, pos: [0, 0, -30], scale: 1, form: 1, growth: 0.2, tilt: 1.05, warm: 0 },
    hole: { vis: 0, scale: 1 },
    lights: Array.from({ length: LIGHTS }, () => ({ pos: [0, 0, -30] as Vec3, col: [...PALETTE.ice] as Vec3, i: 0, size: 1 })),
    links: 0,
    rock: { vis: 0, pos: [0, -4, 0], scale: 1, crack: 0 },
    field: { vis: 0, density: 0.5, hot: 0, rise: 0 },
    meteors: { vis: 0, clock: 0 },
    shards: { vis: 0 },
    burstA: { age: -1, pos: [0, 0, 0], power: 1 },
    burstB: { age: -1, pos: [0, 0, 0], power: 1 },
    shock: { age: -1, pos: [0, 0, 0], power: 1, col: [...PALETTE.emerald] },
    shock2: { age: -1, pos: [0, 0, 0], power: 1, col: [...PALETTE.emerald] },
    aura: { gather: 0, col: [...PALETTE.mint] },
    core: { vis: 0, pos: [0, 0, 0], scale: 1, col: [...PALETTE.mint] },
    portal: { open: 0, pos: [7, 1, -10], scale: 1, yaw: 0, tone: 1 },
  };
}

/** Bildschirmkontext, den die Regie für die Komposition braucht. */
export interface Viewport { aspect: number; portrait: boolean; mobile: boolean; reduced: boolean }
