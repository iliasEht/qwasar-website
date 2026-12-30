// Erzeugt nach dem Build je Dimension eine eigene HTML-Datei (direkte Links, eigene Metadaten,
// Inhalt ohne JavaScript sichtbar) sowie robots.txt, sitemap.xml und _headers.
// SITE_URL=https://beispiel.de npm run build  → Produktionsmodus (indexierbar, Canonical, Sitemap).
// Ohne SITE_URL entsteht eine Testversion, die Suchmaschinen ausdrücklich ausschließt.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';

const SITE = (process.env.SITE_URL || '').replace(/\/+$/, '');
const dist = new URL('../dist/', import.meta.url);
const base = readFileSync(new URL('index.html', dist), 'utf8');

const routes = {
  '': { view: 'gateway', title: 'Qwasar – Become who you want to be.', desc: 'Qwasar: Dein Sport. Deine Ernährung. Deine Entwicklung. Eine App, die sich deinem Leben anpasst – und die Geschichte, aus der sie entstanden ist.' },
  geschichte: { view: 'story', title: 'Meine Geschichte – Qwasar', desc: 'Manchmal muss man alles verlieren, um sich selbst wiederzufinden. Die Geschichte hinter Qwasar, erzählt in sechs Kapiteln.' },
  qwasar: { view: 'qwasar', title: 'Qwasar – Become who you want to be.', desc: 'Dein Sport. Deine Ernährung. Deine Entwicklung. Qwasar ist eine App in Entwicklung, die sich deinem Leben anpasst. Jetzt auf die Warteliste.' },
};
// Die beiden wichtigsten Schriften je Ansicht früh laden (kürzere Zeit bis zum fertigen Text).
const fonts = readdirSync(new URL('assets/', dist));
const font = (re) => { const f = fonts.find((n) => re.test(n)); return f ? `<link rel="preload" href="/assets/${f}" as="font" type="font/woff2" crossorigin>` : ''; };
const PRELOAD = {
  gateway: [font(/^fraunces-latin-opsz-normal/), font(/^barlow-latin-600/)],
  story: [font(/^fraunces-latin-opsz-normal/), font(/^barlow-latin-600/)],
  qwasar: [font(/^barlow-latin-600/), font(/^barlow-latin-400/)],
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

for (const [path, r] of Object.entries(routes)) {
  let html = base
    .replace(/<title>[^<]*<\/title>/, `<title>${r.title}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(r.desc)}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(r.title)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(r.desc)}`)
    .replace('<body data-view="gateway">', `<body data-view="${r.view}">`);
  // Die passende Ansicht ist bereits im HTML sichtbar (wichtig für den ersten Bildaufbau und für Suchmaschinen).
  html = html.replace(/<(section|article|div) id="(gateway|story|qwasar)" class="view"([^>]*?)( hidden)?>/g,
    (_m, tag, id, rest) => `<${tag} id="${id}" class="view"${rest}${id === r.view ? '' : ' hidden'}>`);
  const extra = [...PRELOAD[r.view].filter(Boolean)];
  if (SITE) {
    const url = `${SITE}/${path}`;
    extra.push(`<link rel="canonical" href="${url}">`, `<meta property="og:url" content="${url}">`);
    html = html.replace('content="/og-image.jpg"', `content="${SITE}/og-image.jpg"`);
  } else extra.push('<meta name="robots" content="noindex, nofollow">');
  html = html.replace('</head>', `  ${extra.join('\n  ')}\n</head>`);
  if (path) mkdirSync(new URL(path + '/', dist), { recursive: true });
  writeFileSync(new URL(path ? `${path}/index.html` : 'index.html', dist), html);
}

writeFileSync(new URL('robots.txt', dist), SITE ? `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
if (SITE) {
  const today = new Date().toISOString().slice(0, 10);
  writeFileSync(new URL('sitemap.xml', dist), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.keys(routes).map((p) => `  <url><loc>${SITE}/${p}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
}
// Das Wartelistenformular darf nur an die ausdrücklich eingerichtete Adresse senden.
// blob: braucht die Testseite /prototyp: Das 3D-Modell trägt seine Bemalung in sich und reicht sie als blob-Adresse weiter.
let wl = '';
try { wl = process.env.VITE_WAITLIST_ENDPOINT ? ' ' + new URL(process.env.VITE_WAITLIST_ENDPOINT).origin : ''; } catch { /* ungültige Adresse: bleibt gesperrt */ }
const csp = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' blob:${wl}; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`;
writeFileSync(new URL('_headers', dist), `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains${SITE ? '' : '\n  X-Robots-Tag: noindex, nofollow'}

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`);
console.log(`postbuild: ${Object.keys(routes).length} Routen, ${SITE ? 'Produktion ' + SITE : 'Testversion (noindex)'}`);
