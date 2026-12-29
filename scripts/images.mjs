// Erzeugt aus den Originalbildern in assets-src/app/ die ausgelieferten Varianten (WebP in mehreren Breiten).
// Aufruf: npm run images   – danach `npm run build`.
// Die Originale bleiben unverändert; Seitenverhältnis und Inhalt werden nie beschnitten oder verzerrt.
import sharp from 'sharp';
import { readdirSync, mkdirSync, writeFileSync } from 'node:fs';

const SRC = new URL('../assets-src/app/', import.meta.url);
const OUT = new URL('../public/assets/qwasar/app/', import.meta.url);
const WIDTHS = [360, 540, 800, 1206];
mkdirSync(OUT, { recursive: true });

const manifest = {};
for (const file of readdirSync(SRC).sort()) {
  if (!/\.(png|jpe?g|webp)$/i.test(file)) continue;
  const name = file.replace(/\.[^.]+$/, '');
  const img = sharp(new URL(file, SRC).pathname);
  const meta = await img.metadata();
  const widths = WIDTHS.filter((w) => w <= meta.width);
  if (!widths.includes(meta.width) && meta.width < WIDTHS.at(-1)) widths.push(meta.width);
  for (const w of widths) {
    await sharp(new URL(file, SRC).pathname).resize({ width: w }).webp({ quality: w >= 1000 ? 90 : 84, effort: 6 })
      .toFile(new URL(`${name}-${w}.webp`, OUT).pathname);
  }
  manifest[name] = { width: meta.width, height: meta.height, widths };
  console.log(`${name}: ${meta.width}×${meta.height} → ${widths.join(', ')}`);
}
writeFileSync(new URL('../src/config/appScreens.manifest.json', import.meta.url), JSON.stringify(manifest, null, 2) + '\n');
