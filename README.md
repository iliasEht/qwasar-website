# Qwasar – offizielle Webseite

Eine Website, zwei Dimensionen: **Meine Geschichte** (Prolog und sechs Kapitel) und **Qwasar** (die App in Entwicklung).
Davor ein gemeinsames Intro mit dem Dimensionsriss.
Beide teilen sich eine technische Grundlage, eine Szene und einen einzigen Drachen.

> Dieses Projekt ist eigenständig. Die bestehende Qwasar-Fitness-App im Repository-Wurzelverzeichnis
> (`public/`, `src/`, `wrangler.jsonc`) gehört nicht dazu und wird hiervon nicht verändert.

## Voraussetzungen

- Node.js 22 oder neuer, npm

## Installation und Entwicklung

```bash
npm install
npm run dev        # Entwicklungsserver: http://127.0.0.1:5173
```

## Produktionsbuild

```bash
npm run build      # Typprüfung, Build nach dist/, danach scripts/postbuild.mjs
npm run preview    # fertigen Build lokal ansehen: http://127.0.0.1:4173
```

Der Build kennt zwei Modi:

| Aufruf | Ergebnis |
|---|---|
| `npm run build` | **Testversion**: `noindex` (Meta-Tag, `robots.txt`, `X-Robots-Tag`), keine Sitemap |
| `SITE_URL=https://ihre-domain.de npm run build` | **Produktion**: Canonical-Angaben, `sitemap.xml`, indexierbar |

Umgebungsvariablen: `SITE_URL` (Produktion) und `VITE_WAITLIST_ENDPOINT` (Warteliste, siehe `docs/WAITLIST.md`).
Geheime Werte gibt es nicht.

## Tests

```bash
npm run build && npm test        # Playwright (Desktop 1440×900 und Pixel 7), startet die Vorschau selbst
                                 # Bildschirmfotos aller Größen landen in reports/viewports/
npm run preview &                # in einem zweiten Terminal
npm run lighthouse               # Lighthouse für alle drei Ansichten, Ergebnisse in reports/
```

## Veröffentlichung (erst nach Freigabe)

Das Projekt besteht nur aus statischen Dateien (`dist/`). Vorgesehen ist ein **eigenes** Cloudflare-Workers-Projekt
(`wrangler.jsonc`, Name `qwasar-website`) – nicht das bestehende Projekt `fit-tracker`.

1. Eigenes Git-Repository anlegen und den Inhalt dieses Ordners dorthin verschieben
   (oder im Cloudflare-Projekt das Stammverzeichnis `website` einstellen).
2. Cloudflare: neues Workers-Projekt mit dem Repository verbinden. Build-Befehl `npm run build`, Ausgabe `dist`.
3. Für die Testversion keine Variable setzen. Für die Produktion `SITE_URL` setzen.
4. Vor der Produktion zwingend ergänzen: Impressum, Datenschutzerklärung, Kontakt (siehe unten).

Jeder andere Anbieter für statische Seiten funktioniert ebenso. Voraussetzung: `/geschichte` und `/qwasar`
liefern `geschichte/index.html` bzw. `qwasar/index.html` aus (Standardverhalten), und die Datei `_headers` wird
unterstützt oder die dort genannten Sicherheits-Header werden anderweitig gesetzt.

## Inhalte austauschen

| Was | Wo | Stand |
|---|---|---|
| Kontakt, Impressum, Datenschutzerklärung | `src/config/site.ts` (HTML-Texte des Betreibers) | offen: Es erscheint ein ehrlicher Hinweis, nichts ist erfunden |
| Empfangsadresse der Warteliste | Umgebungsvariable `VITE_WAITLIST_ENDPOINT`, siehe `docs/WAITLIST.md` | offen: Formular sichtbar, aber gesperrt |
| Bilder der App | `assets-src/app/`, danach `npm run images` | sechs Ansichten aus dem Prototyp, siehe `docs/ASSETS.md` |
| Texte der Geschichte und der Produktseite | `index.html` | vollständig |
| Beschriftungen der App-Ansichten | `src/config/appScreens.ts` | vollständig |
| Standbilder für Geräte ohne 3D | `npm run dev`, dann `npm run posters` | vorhanden (grobe Aufnahme, siehe `docs/ASSETS.md`) |

## Projektstruktur

```
index.html              alle Inhalte als semantisches HTML (drei Ansichten)
vite.config.ts          ersetzt <app-phone>/<app-screen> beim Bauen durch fertige Bild-Elemente
src/main.ts             Einstieg: Navigation, Dialoge, verzögertes Laden der Szene
src/app/app.ts          Ansichten, Routing, Portalübergänge, Bildschleife, Ausfall der Grafik
src/views/              je Ansicht ein Controller (Einstieg, Geschichte, Qwasar)
src/directors/          Regie: berechnet für jeden Moment genau ein Bild (SceneState)
src/content/            Positionen der sieben Sternbilder (gemeinsam für Szene und Zeichnungen)
src/core/               Zustandsmodell, Rechenhelfer, Qualitätsstufen, lokale Ablage
src/gfx/                Three.js: Bühne, Himmel mit Riss, Galaxie, Drache, Szenenobjekte
src/ui/                 Sternbild-Zeichnungen, Dialoge, Vergrößerung, FAQ, Warteliste
src/config/             austauschbare Inhalte und Verzeichnis der App-Ansichten
src/styles/main.css     gesamtes Styling
lab.html, src/lab.ts    Labor zum Prüfen von Drache und Szenen (nur Entwicklung, nicht im Build)
scripts/                Bilder, Standbilder, Build-Nachbearbeitung, Lighthouse, Bildschirmfotos
tests/                  Playwright: site.spec.ts (Prüfpunkte 1–42), viewports.spec.ts (15 Bildschirmgrößen)
docs/                   ASSETS.md (Grafik: Stand und Grenzen), WAITLIST.md (Warteliste einrichten)
```

### Wie die Animation gesteuert wird

- Jede Ansicht liefert pro Bild **einen** `SceneState` (Kamera, Umgebung, Drache, Objekte). Die Bühne stellt ihn dar.
- Die Geschichte ist eine reine Funktion der Zeit (`storyState(t)`). Die Zeit folgt ausschließlich dem Scrollen des
  Besuchers (80 Pixel je Sekunde Erzählzeit); nichts läuft von selbst weiter, nichts hält das Scrollen fest.
  Zeitpunkte der Texte: Attribute `data-at`/`data-until` (Sekunden innerhalb des Kapitels) in `index.html`.
- Reduzierte Bewegung oder fehlende 3D-Grafik: Die Geschichte erscheint als gut lesbarer Artikel mit Standbildern.
- Übergänge zwischen Ansichten sind Überblendungen zweier Zustände oder der Portalflug in `app.ts`.
- Zum Prüfen: `?gl=off` schaltet die 3D-Grafik ab, `?q=low|mid|high` erzwingt eine Desktop-Qualitätsstufe, `?q=mobile-high|mobile-balanced|mobile-low` ein Smartphone-Profil, `?perf=1` blendet Bildrate, Profil und Auflösung ein. Stressabläufe für das Handy: `node scripts/mobile-check.mjs` (bei laufender Vorschau).

## Datenschutz

- Keine Tracking-Dienste, keine Cookies, keine externen Schriften oder Skripte.
- Lokal im Browser gespeichert werden nur: zuletzt besuchte Dimension und ob das Intro gesehen wurde (`localStorage`).
- Das Wartelistenformular sendet erst, wenn eine Empfangsadresse eingerichtet ist, und nur nach Einwilligung.

## Lizenzen

- Three.js (MIT), Schriften Fraunces und Barlow (SIL Open Font License), lokal eingebunden.
- Drache, Galaxie, schwarzes Loch, Sternbild-Grafiken und Favicon sind eigens für dieses Projekt programmiert.
