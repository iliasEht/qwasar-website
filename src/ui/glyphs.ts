/** Sternbild-Zeichnungen (eigene Grafiken): Sportarten und Motive als Linien zwischen Sternen. */
type Glyph = { pts: [number, number, number?][]; lines: [number, number][]; ring?: [number, number, number][] };

const around = (cx: number, cy: number, rx: number, ry: number, n: number, rot = 0): [number, number][] =>
  Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as [number, number]; });
const loop = (from: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => [from + i, from + ((i + 1) % n)] as [number, number]);

const GLYPHS: Record<string, Glyph> = {
  kraft: { pts: [[12, 40], [12, 60], [26, 30, 1.6], [26, 70, 1.6], [74, 30, 1.6], [74, 70, 1.6], [88, 40], [88, 60], [26, 50], [74, 50]], lines: [[0, 1], [2, 3], [0, 2], [1, 3], [4, 5], [6, 7], [4, 6], [5, 7], [8, 9]] },
  laufen: { pts: [[58, 14, 2.2], [53, 27], [44, 54], [63, 62], [58, 86], [29, 66], [13, 59], [67, 38], [78, 27], [38, 40], [29, 52]], lines: [[1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [1, 7], [7, 8], [1, 9], [9, 10]] },
  calisthenics: { pts: [[14, 18], [86, 18], [38, 18], [62, 18], [42, 38], [58, 38], [50, 29, 2.2], [50, 62], [43, 77], [57, 77], [41, 91], [59, 91]], lines: [[0, 1], [2, 4], [3, 5], [4, 5], [4, 7], [5, 7], [7, 8], [7, 9], [8, 10], [9, 11]] },
  schwimmen: { pts: [[70, 37, 2.2], [58, 44], [74, 29], [89, 36], [38, 48], [16, 43], [8, 66], [24, 60], [40, 66], [56, 60], [72, 66], [88, 60], [16, 81], [32, 75], [48, 81], [64, 75], [80, 81]], lines: [[1, 2], [2, 3], [1, 4], [4, 5], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [12, 13], [13, 14], [14, 15], [15, 16]] },
  radfahren: { pts: [...around(25, 66, 17, 17, 6), ...around(75, 66, 17, 17, 6), [25, 66], [75, 66], [48, 66], [40, 38, 1.6], [66, 40], [73, 30, 1.6]], lines: [...loop(0, 6), ...loop(6, 6), [12, 14], [14, 15], [15, 16], [16, 13], [14, 16], [16, 17]] },
  triathlon: { pts: [[50, 12, 2.3], [12, 82, 2.3], [88, 82, 2.3], [32, 62], [42, 55], [52, 62], [62, 55], [70, 62]], lines: [[0, 1], [1, 2], [2, 0], [3, 4], [4, 5], [5, 6], [6, 7]], ring: [[50, 40, 9]] },
  bodybuilding: { pts: [[16, 28], [84, 28], [84, 72], [16, 72], [34, 50, 2.6], [34, 39], [44, 50], [34, 61], [24, 50], [56, 42], [74, 42], [56, 52], [74, 52], [56, 62], [68, 62]], lines: [...loop(0, 4), [4, 5], [4, 6], [4, 7], [4, 8], [9, 10], [11, 12], [13, 14]] },
};

function svg(name: string, viewBox = '0 0 100 100'): string {
  const g = GLYPHS[name];
  let n = 0;
  const rings = (g.ring ?? []).map(([x, y, r]) => `<circle class="orbit" pathLength="1" cx="${x}" cy="${y}" r="${r}" style="--n:${n++}"/>`).join('');
  const lines = g.lines.map(([a, b]) => `<line pathLength="1" x1="${g.pts[a][0].toFixed(1)}" y1="${g.pts[a][1].toFixed(1)}" x2="${g.pts[b][0].toFixed(1)}" y2="${g.pts[b][1].toFixed(1)}" style="--n:${n++}"/>`).join('');
  const stars = g.pts.map(([x, y, r], i) => `<circle class="star" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r ?? 1.25}" style="--n:${i}"/>`).join('');
  return `<svg class="glyph" viewBox="${viewBox}" aria-hidden="true" focusable="false">${rings}${lines}${stars}</svg>`;
}

/** Im Prototyp vorgesehene Sportarten, die die Seite zeigt. */
export const SPORTS: [string, string][] = [['kraft', 'Krafttraining'], ['calisthenics', 'Calisthenics'], ['laufen', 'Laufen'], ['schwimmen', 'Schwimmen'], ['radfahren', 'Radfahren'], ['triathlon', 'Triathlon']];
export const glyph = (name: string) => svg(name);

export function mountGlyphs(root: ParentNode) {
  const list = root.querySelector('.sports');
  if (list) list.classList.add('is-drawn');
  if (list) list.innerHTML = SPORTS.map(([g, label]) => `<li>${svg(g)}<span>${label}</span></li>`).join('');
}
