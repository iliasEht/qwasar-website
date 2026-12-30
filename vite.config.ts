import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';

type Shot = { width: number; height: number; widths: number[] };
const manifest: Record<string, Shot> = JSON.parse(readFileSync(new URL('./src/config/appScreens.manifest.json', import.meta.url), 'utf8'));
const attr = (s: string, k: string) => new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(s)?.[1] ?? '';

/** Ein Bild der App: unverzerrt, in mehreren Auflösungen, mit festen Maßen gegen Layoutsprünge. */
function img(name: string, alt: string, sizes: string, extra = '', eager = false) {
  const m = manifest[name];
  if (!m) throw new Error(`Unbekannte App-Ansicht: ${name}`);
  const set = m.widths.map((w) => `/assets/qwasar/app/${name}-${w}.webp ${w}w`).join(', ');
  return `<img ${extra} src="/assets/qwasar/app/${name}-540.webp" srcset="${set}" sizes="${sizes}" width="${m.width}" height="${m.height}" alt="${alt}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

/**
 * Ersetzt <app-phone> und <app-screen> beim Bauen durch fertiges HTML. So stehen die Bilder der App
 * auch ohne JavaScript im Dokument, und jede Ansicht wird an genau einer Stelle beschrieben.
 */
function appScreens(): Plugin {
  return {
    name: 'qwasar-app-screens',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html
          .replace(/<app-phone([^>]*)><\/app-phone>/g, (_m, a: string) => {
            const name = attr(a, 'name'), over = attr(a, 'overlay'), theme = attr(a, 'data-for-theme');
            const m = manifest[name];
            const sizes = '(min-width: 900px) 330px, 64vw';
            const layers = over
              ? img(over, '', sizes, 'class="nutri-band" aria-hidden="true"') + img(over, attr(a, 'overlay-alt'), sizes, 'class="nutri-rest"') + '<span class="nutri-sweep" aria-hidden="true"></span>'
              : '';
            return `<div class="phone-wrap"${theme ? ` data-for-theme="${theme}"` : ''}><div class="phone"${over ? ' data-flow' : ''}><div class="phone-body"><div class="phone-screen" style="aspect-ratio:${m.width}/${m.height}">`
              + img(name, attr(a, 'alt'), sizes, '', /\seager/.test(a)) + layers
              + `</div><span class="phone-glare" aria-hidden="true"></span></div></div>`
              + `<p class="shot-cap"><span class="proto">Designvorschau, Prototyp</span><button class="zoom" type="button" data-zoom="${name}"${over ? ` data-zoom-full="${over}"` : ''}>Ansicht vergrößern</button></p></div>`;
          })
          .replace(/<app-screen([^>]*)><\/app-screen>/g, (_m, a: string) => img(attr(a, 'name'), attr(a, 'alt'), attr(a, 'sizes')));
      },
    },
  };
}

export default defineConfig({
  plugins: [appScreens()],
  // prototyp.html ist die Testseite der Website 3.0 (erreichbar unter /prototyp, nicht verlinkt, noindex).
  build: { target: 'es2022', chunkSizeWarningLimit: 900, sourcemap: true, rollupOptions: { input: { main: 'index.html', prototyp: 'prototyp.html' } } },
});
