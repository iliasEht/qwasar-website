# Grafische Bestandteile: Stand, Grenzen, Austausch

## Drache

Der Drache ist **kein zugekauftes, modelliertes oder KI-erzeugtes 3D-Modell**. Er wird vollständig im Code
erzeugt (`src/gfx/dragon.ts`, `src/gfx/dragonShaders.ts`) und ist deshalb lizenzfrei und frei animierbar.

Seit „Drache 2.0“ ist er nach dem Sternendrachen der App (Design Ilias) gestaltet: eine Lichtgestalt mit
Sternbild (Punkte und Linien), Mähne und Schwingen aus Licht und Sternenstaub im Flug.

Was vorhanden ist:

- langer Körper aus 72 Gelenken, der sich wellenförmig bewegt; Kopf, Hals und Schweif folgen eigenen Kurven
- Kopf mit Schnauze, Kiefer, Zähnen, Geweih, Barteln, Mähne; Augen mit Lidern und Lidschlag
- überlappende Schuppen in zwei Lagen mit Relief, goldene Akzentschuppen, leuchtende Energielinien
- vier Beine mit Klauen, Flügel mit Flughaut
- Zustände: schlafend, erwachend, fliegend, erschöpft/zusammengesunken, verletzt, gelandet, kraftvoll;
  dazu Reife (klein und matt bis groß und leuchtend) als stufenloser Wert
- zweite, blasse Gestalt für den Spiegel in Kapitel 2

Grenzen, offen benannt:

- Die Figur ist prozedural und stilisiert. Sie erreicht nicht die Detailtiefe eines von Hand modellierten
  und geriggten Charakters (Gesichtsmimik, Muskelrelief, handanimierte Posen, gemalte Texturen).
- Für das im Auftrag beschriebene Niveau „majestätischer chinesischer Blitzdrache“ in Filmqualität wäre
  ein eigens erstelltes Modell nötig. Ein solches lag nicht vor, und es wurde keines erzeugt:
  Die verfügbare KI-3D-Erzeugung kostet Guthaben und wurde ohne Freigabe nicht benutzt.

Was ein Austausch-Modell bräuchte: glTF/GLB mit Skelett entlang der Wirbelsäule (mindestens 40 Gelenke),
Kiefer, Augenlider, Flügel- und Beinknochen; PBR-Texturen bis 2048 px; unter etwa 80 000 Dreiecken;
Nutzungsrechte für die Website. Die Szenenregie (`src/directors/`) beschreibt nur Haltung und Zustand
(`DragonState` in `src/core/state.ts`) und könnte ein solches Modell ansteuern.

## Bilder der App

| Datei (assets-src/app/) | Verwendung | Hinweis |
|---|---|---|
| `home-ilias.png` | Hero, Designs, Funktionen | 1206×2622, Original unverändert |
| `home-sandra.jpg` | Designs | 1206×2622 |
| `onboarding.jpg` | Onboarding, Funktionen | 1206×2091: Das gelieferte Bild ist unten beschnitten. Es wird in einem entsprechend kürzeren Rahmen gezeigt, nichts wird gestreckt. Ein vollständiges Bildschirmfoto wäre besser. |
| `training.png` | Training, Funktionen | 1206×2622 |
| `nutrition-50.png` | Ernährung (Zwischenstand) | zeigt 1.185 von 3.260 kcal, also etwa 36 %, nicht 50 % |
| `nutrition-100.png` | Ernährung (Tagesende) | zeigt 3.555 von 3.260 kcal, also über dem Ziel, nicht genau 100 % |

- Die Website nennt deshalb keine Prozentwerte. Der Begleittext sagt offen, dass der Beispieltag über dem Ziel endet.
- Alle Ansichten sind als „Designvorschau, Prototyp“ beschriftet.
- Austausch: Datei in `assets-src/app/` ersetzen, `npm run images`, `npm run build`. Beschriftungen und
  Alternativtexte stehen in `src/config/appScreens.ts` und `index.html`.
- Ernährungsszene: Überblendet wird nur der Bereich des Sternbilds (Bildzeilen 31,35 % bis 59 %). Zahlen und
  Texte wechseln in einem Schnitt, damit nie zwei Werte übereinander lesbar sind. Bei neuen Bildern mit
  anderem Aufbau diese Grenzen in `src/styles/main.css` (`.nutri-band`, `.nutri-rest`) anpassen.

## Standbilder der Geschichte

`public/assets/qwasar/poster/*.webp` zeigen je Abschnitt eine Szene für Geräte ohne 3D-Grafik.
Sie wurden mit `npm run posters` aus der echten Szene aufgenommen, allerdings auf einem Rechner ohne
Grafikkarte (Software-Darstellung) und sind deshalb gröber als die Szene auf einem echten Gerät.
Auf einem Rechner mit Grafikkarte neu aufnehmen: `npm run dev`, dann `npm run posters`.

## Schriften

Fraunces (Geschichte) und Barlow (Produkt und Bedienelemente), beide SIL Open Font License, lokal
eingebunden über `@fontsource`. Es werden keine Schriften von fremden Servern geladen.

## Noch fehlend

- Das Vorschaubild für geteilte Links (`public/og-image.jpg`) zeigt den neuen Riss, ist aber ohne Grafikkarte aufgenommen und deshalb grob. Auf einem echten Gerät neu aufnehmen.
- Kein Ton: Die Seite spielt keine Audiodateien ab.

## Nachtrag Inszenierung 2.1 – fehlende Einzelassets

Diese Dateien würden die Darstellung verbessern. Bis sie vorliegen, gilt die jeweils genannte Übergangslösung.

| Bedarf | Wofür | Übergangslösung |
|---|---|---|
| Design Sandra: Onboarding, Training, Ernährung (Zwischenstand und Tagesende) | Durchgehend goldene Produktwelt | Es existiert nur die Startansicht. Alle übrigen Ansichten sind bei gewähltem Design Sandra mit „gezeigt im Design Ilias“ beschriftet. Es wurden keine Ansichten nachgebaut oder umgefärbt. |
| Ernährung in Ebenen: Hintergrund, Sternbild (leer bis voll, ideal als Bildfolge oder einzelne Sterne), Kalorienzeile, Zielstatus, Makros, Mahlzeiten | Sternbild Stern für Stern entwickeln, Zahlen passend mitzählen | Zwei vollständige Bildschirmfotos (36,35 % und 109,05 %). Nur der Bildstreifen mit dem Sternbild (34,6 %–59 % der Höhe) entwickelt sich weich von links nach rechts; Zahlen, Zielstatus, Makros und Mahlzeiten wechseln in einem Schritt als ganze Ansicht. |
| Ernährungsansicht bei genau 100 % (ohne Überschreitung) | Neutraler Endzustand | Der Endzustand zeigt 3.555 von 3.260 kcal. Die Seite löst dabei keinen Belohnungseffekt aus. |
| Modelliertes Drachenmodell mit Skelett und Animationen (glTF) | Filmreife Nahaufnahmen im Intro | Der Drache entsteht weiterhin im Code (Wellenbewegung vom Kopf zum Schweif, verzögerte Barteln, Mähne, Flügel). Für Nahaufnahmen in Kinoqualität reicht das nicht. |
| Bildschirmaufnahmen der App als kurze Videos | Lebendige Displays | Standbilder. |
