/**
 * Die sieben Sternbilder aus Kapitel 5. Positionen in Prozent des Bildschirms (links, oben);
 * dieselben Werte nutzen die 3D-Szene (Sterne) und die Zeichnungen darüber, damit beides deckungsgleich ist.
 */
export const CONSTELLATIONS = [
  { id: 'kraft', label: 'Krafttraining', goal: '' },
  { id: 'calisthenics', label: 'Calisthenics', goal: '' },
  { id: 'schwimmen', label: 'Schwimmen', goal: '' },
  { id: 'radfahren', label: 'Radfahren', goal: '' },
  { id: 'laufen', label: 'Laufen', goal: '' },
  { id: 'triathlon', label: 'Triathlon', goal: 'Ziel: Ironman 2027' },
  { id: 'bodybuilding', label: 'Bodybuilding', goal: 'Ziel: Goldkarte' },
] as const;

const LANDSCAPE: [number, number][] = [[54, 21], [72, 14], [90, 22], [93, 51], [88, 79], [70, 86], [53, 77]];
const PORTRAIT: [number, number][] = [[16, 15], [50, 11.5], [84, 15], [89, 33], [74, 50], [28, 51], [11, 33]];

export const constellationPercent = (portrait: boolean) => (portrait ? PORTRAIT : LANDSCAPE);
/** Bildkoordinaten −1…1 (x nach rechts, y nach oben). */
export const constellationSpots = (portrait: boolean): [number, number][] =>
  constellationPercent(portrait).map(([l, t]) => [l / 50 - 1, 1 - t / 50]);
