import type { SceneState, Viewport } from '../core/state';

export type ViewName = 'gateway' | 'story' | 'qwasar';
export type Via = 'load' | 'rift' | 'portal' | 'nav';

export interface Host {
  /** Grafik läuft. */
  readonly glReady: boolean;
  /** WebGL steht nicht zur Verfügung – Inhalte bleiben vollständig nutzbar. */
  readonly glFailed: boolean;
  readonly reduced: boolean;
  /** Kurzer weicher Schnitt (Abblende), z. B. bei Kapitelsprüngen. */
  cut(): void;
  arrive(view: 'story' | 'qwasar'): void;
}

export interface View {
  readonly name: ViewName;
  readonly el: HTMLElement;
  enter(via: Via, hash: string): void;
  leave(): void;
  frame(dt: number, vp: Viewport): SceneState;
  goHash(hash: string): void;
  resize(): void;
  /** Läuft gerade ein Ablauf, der jedes Bild braucht (Intro, Übergang, Nachlauf)? */
  readonly busy?: boolean;
}
