import manifest from './appScreens.manifest.json';

/**
 * Die Ansichten der App an einer Stelle. Die Originale liegen unverändert unter assets-src/app/;
 * `npm run images` erzeugt daraus die verkleinerten Fassungen. Zum Austauschen: Original ersetzen,
 * `npm run images` ausführen – Beschriftungen und Alternativtexte stehen hier und in index.html.
 */
export type ScreenName = keyof typeof manifest;
export const SCREENS: Record<ScreenName, { label: string; alt: string }> = {
  'home-ilias': { label: 'Start, Design Ilias', alt: 'Startansicht im Design Ilias: Tagesübersicht mit Drache, Kalorien, Training und Schritten' },
  'home-sandra': { label: 'Start, Design Sandra', alt: 'Startansicht im Design Sandra: Schwarz, Gold und Feuer' },
  onboarding: { label: 'Onboarding', alt: 'Onboarding: Auswahl des persönlichen Ziels' },
  training: { label: 'Training', alt: 'Trainingsansicht aus dem Prototyp' },
  'nutrition-50': { label: 'Ernährung, Zwischenstand', alt: 'Ernährungsansicht: Das Drachensternbild ist teilweise gefüllt' },
  'nutrition-100': { label: 'Ernährung, Tagesende', alt: 'Ernährungsansicht am Ende des Tages: Das Drachensternbild ist vollständig' },
};
export const screen = (name: ScreenName) => manifest[name];
export const srcOf = (name: ScreenName, w: number) => `/assets/qwasar/app/${name}-${w}.webp`;
export const srcsetOf = (name: ScreenName) => manifest[name].widths.map((w) => `${srcOf(name, w)} ${w}w`).join(', ');
