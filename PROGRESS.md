# PROGRESS – Qwasar-Website 2.0

Fortschrittsprotokoll zum Auftrag „QWASAR – CINEMATIC WEBSITE 2.0“.
Bei Wiederaufnahme zuerst diese Datei lesen, dann `README.md`, `docs/ASSETS.md`, `docs/WAITLIST.md`.

## Rahmen
- Arbeitsort: dieses Repository `iliasEht/qwasar-website`, Branch `main` (Website im Wurzelverzeichnis). Entstanden im Ordner `website/` des Repositorys `iliasEht/fit-tracker`, Branch `claude/qwasar-website-2`; dort liegt auch die Vorgeschichte.
  (abgezweigt von `claude/elegant-goodall-pth4b5`, Stand `8ef7ca0`). Der alte Branch ist unverändert und dient als Sicherung.
- Die Fitness-App im Wurzelverzeichnis (`public/`, `src/`, `wrangler.jsonc`) wurde nicht verändert.
- Nichts wurde veröffentlicht. Die Testseite auf Netlify zeigt weiterhin den alten Stand.

## Was umgesetzt ist
- **Drache** neu aufgebaut (prozedural): 72 Gelenke, überlappende Schuppen mit Relief, Kopf mit Geweih, Barteln,
  Mähne, Augen mit Lidschlag, Beine mit Klauen, Flügel, sieben Zustände, zweite Gestalt für den Spiegel.
- **Intro** in fünf Szenen (Stille, Erwachen, Flug, Energie, Dimensionsriss), etwa 10 Sekunden, überspringbar,
  wiederholbar; beim ersten Besuch vollständig, danach verkürzt.
- **Dimensionsriss**: gezackter, lebendiger Riss; links (Hochformat: oben) „Meine Geschichte“, rechts/unten „Qwasar“;
  ganze Hälften anwählbar, Reaktion auf Maus, Berührung und Tastaturfokus.
- **Meine Geschichte**: Prolog und sechs Kapitel in der dritten Person, nur mit den gelieferten Fakten.
  Scrollen steuert die Zeit (keine Scroll-Übernahme). Je Kapitel 3–5 Textfolgen und eine Lesefassung
  („Geschichte weiterlesen“). Zeitstrahl mit sieben Meilensteinen ohne erfundene Daten, sieben Sternbilder,
  Finale mit Portal zu Qwasar.
- **Qwasar**: Hero, Onboarding, Designs (Ilias/Sandra, Umgebung wechselt mit), Training, Ernährung
  (Sternbild füllt sich beim Scrollen und leert sich rückwärts), Funktionen, FAQ, Warteliste, Rückweg zur Geschichte.
  Keine Download-Schaltflächen mehr.
- **App-Bilder**: Originale unverändert in `assets-src/app/`, vier Auflösungen je Ansicht, unverzerrt, ein Rahmen,
  vergrößerbar, als „Designvorschau, Prototyp“ beschriftet.
- **Navigation**: Logo, beide Dimensionen, Abschnitte, „Zurück zum Riss“; Punktnavigation; kompaktes Menü auf dem
  Handy; direkte Links und Browser-Zurück; zuletzt besuchte Dimension wird lokal gemerkt.
- **Ausweichfassungen**: reduzierte Bewegung (Lesefassung, kein Intro, Umschalter statt Scroll-Animation),
  kein WebGL (Standbilder und Farbverlauf statt leerem Bildschirm), Verlust des Grafikkontexts (Seite bleibt
  nutzbar und baut die Szene wieder auf).
- **Warteliste**: vollständig gebaut, aber gesperrt, bis eine Empfangsadresse eingerichtet ist. Erfolg wird nur
  nach Bestätigung des Servers gemeldet.

## Prüfungen (alle in dieser Umgebung: Chromium, emuliert, ohne Grafikkarte)
- Playwright gegen den Produktionsbuild: **66 bestanden, 0 fehlgeschlagen** (16 bewusst übersprungen, weil sie nur
  für eine der beiden Gerätegrößen gelten). `tests/site.spec.ts` deckt die Prüfpunkte 1–42 ab, `tests/viewports.spec.ts`
  15 Bildschirmgrößen (320×568 bis 2560×1440 und Querformat 844×390) mit Bildschirmfotos in `reports/viewports/`.
  Der letzte vollständige Durchlauf fand auf dem endgültigen Stand statt.
- Sichtprüfung der Bildschirmfotos: mehrfach, gefundene Fehler behoben (siehe Protokoll).
- Lighthouse, Testversion (`reports/lighthouse-summary.json`, ohne 3D: `reports/lighthouse-ohne-3d.json`):
  Barrierefreiheit 100 und Best Practices 100 auf allen drei Seiten, Handy und Desktop.
  SEO 63–66 nur wegen des gewollten `noindex` der Testversion.
  Mit 3D-Szene: Performance 58–70, FCP 0,2–1,1 s, LCP 0,3–3,7 s, Blockierzeit 0,5–7,5 s. Die Blockierzeit entsteht,
  weil die 3D-Szene hier vom Prozessor gerechnet wird; diese Werte sagen nichts über echte Geräte aus.
  Gegenprobe ohne 3D-Szene: Performance 94–97 (Handy) und 100 (Desktop), Blockierzeit 0–30 ms, LCP 0,6–3,1 s.
- Speicher: JS-Heap nach sechs zusätzlichen Dimensionswechseln 6,6 → 6,8 MB (Desktop), 6,7 → 7,0 MB (Handygröße); eine Zeichenfläche.

## Nicht geprüft
- Echte Geräte (iPhone/Safari, Android), Firefox, WebKit. Alles Mobile ist Emulation in Chromium.
- Bildrate und Hitzeentwicklung auf echter Hardware; die Qualitätsstufen HIGH/MEDIUM/LOW sind angelegt, aber nur
  in Software-Darstellung gesichtet.
- Flackern/Blitzfrequenz des Risses auf echten Bildschirmen.
- Wartelistenformular gegen einen echten Empfänger (nur gegen einen simulierten).

## Offen, braucht den Auftraggeber
- Impressum, Datenschutzerklärung, Kontakt (`src/config/site.ts`). Voraussetzung für jede Veröffentlichung.
- Empfänger für die Warteliste (`docs/WAITLIST.md`).
- Bestätigung zweier FAQ-Antworten: „geplant, Qwasar kostenlos auf den Markt zu bringen“ und die Aussage zu den Daten.
- Bessere Bilder: vollständiges Onboarding-Bildschirmfoto; Ernährungsbilder mit genau 50 % und 100 %
  (die gelieferten zeigen etwa 36 % und einen Tag über dem Ziel).
- Entscheidung zum Drachen: prozedurale Figur behalten oder ein modelliertes 3D-Modell beauftragen (`docs/ASSETS.md`).
- Freigabe für eine Veröffentlichung; Netlify ist aus dieser Umgebung nicht erreichbar.
- Vorschaubild für geteilte Links (`public/og-image.jpg`) und die Standbilder auf einem Rechner mit Grafikkarte neu aufnehmen (hier nur grob möglich).

## Protokoll der behobenen Fehler (Auszug)
- Texte der Geschichte waren unsichtbar (Vorrangregel im CSS), später lagen ausgeblendete Blöcke übereinander.
- Ernährungsabschnitt verlor am Desktop die zweispaltige Aufteilung; Fächer der App-Ansichten ragte aus dem Bild.
- Sportarten-Zeichnungen blieben unsichtbar; Partikelbahnen machten die Seite auf dem Handy breiter als den Bildschirm.
- Kleine Bildschirme: Schaltflächen am Riss überlappten, Zeitstrahl ragte unter die Lese-Schaltfläche,
  Sternbilder im Querformat ragten aus dem Bild.

---

# Nachtrag: Inszenierung 2.1 (Animationen und cineastisches Erlebnis)

Branch `claude/cinematic-upgrade`. `main` ist unverändert; `main` wird von Cloudflare automatisch veröffentlicht, deshalb liegt diese Arbeit bewusst nicht dort.

## Umgesetzt
- **Kameraführung** (`src/core/camera.ts`): Alle Szenen laufen über ein Kameragestell mit Trägheit (weiches Anfahren und Abbremsen), dezentem Mitgehen mit dem Mauszeiger und leichtem Nachgeben beim Scrollen. Die Scrollposition wird nie verändert.
- **Intro**: Szenen 1 bis 4 laufen straffer (rund 6 Sekunden bis zur Energieentladung), der Riss entfaltet sich danach in Ruhe.
- **Produktwelt**: eigener Auftritt je Abschnitt, gekoppelt an den Scrollweg und rückwärts lauffähig (`--in` je Abschnitt). Onboarding: Sterne entstehen und verbinden sich. Training: gerichtete Lichtlinien, leichte Sternstreckung, der Drache legt zu. Übersicht: die Ansichten nähern sich aus unterschiedlicher Tiefe. Schluss: das Smartphone zieht sich in die Tiefe zurück.
- **Smartphone**: Rahmenlicht, das mit der Drehung wandert, Displayschein, weicher Schatten, Eröffnung in der Reihenfolge Umgebung, Silhouette, Display, Überschrift, Beschreibung, Schaltflächen.
- **Designwechsel**: rund 1,5 Sekunden mit Sammeln, Lichtimpuls und neuer Farbwelt. In 3D wechseln Nebel, Galaxie, Gesteinsbrocken und der Drache (Gold). Ohne 3D wechseln alle Hintergrundebenen. Fehlende Sandra-Ansichten sind beschriftet.
- **Ernährung**: Fehler behoben (keine gemischten Zahlen mehr). Nur der Streifen mit dem Sternbild entwickelt sich weich vom Schweif zum Kopf; Zahlen, Zielstatus, Makros und Mahlzeiten wechseln in einem Schritt. Der frühere Zielimpuls (goldener Ring, Drachenfigur) ist entfernt.
- **Ohne 3D**: Hintergrund aus Nebeln, fernen und nahen Sternen und Staub, die sich beim Scrollen unterschiedlich schnell bewegen (`#backdrop`).
- **Kleine Interaktionen**: Schaltflächen (Anheben, Lichtreflex, Druckfeedback), Reiter, Punktnavigation, FAQ, vergrößerte Ansicht.

## Nicht verändert
- Texte, Kapitel und Fakten der Geschichte; die Regie der Kapitel (`src/directors/story.ts`) bis auf die Kameraträgheit.
- Der Drache bleibt prozedural (siehe `docs/ASSETS.md`).

## Tests
- Neu: `tests/cinematic.spec.ts` (C01–C07). Bestehende Tests angepasst, wo sie den entfernten Zielimpuls prüften.
- Letzter vollständiger Durchlauf (alle Dateien, 15 Bildschirmgrößen): 80 bestanden, 0 fehlgeschlagen, 16 bewusst übersprungen. Danach folgten nur noch Stilkorrekturen (Eröffnung der Überschrift, Farben am Riss ohne 3D); `tests/site.spec.ts` und `tests/cinematic.spec.ts` liefen darauf erneut: 65 bestanden, 0 fehlgeschlagen.
- Alles in emuliertem Chromium ohne Grafikkarte. Nicht geprüft: echte Geräte, Safari, Firefox, tatsächliche Bildrate.

## Messungen (Lighthouse, Testversion, Software-Darstellung)
- Mit 3D: Barrierefreiheit 100, Best Practices 100; Performance 53–69; LCP Handy 4,1 s (Riss), 1,1 s (Geschichte), 4,0 s (Qwasar), Desktop 0,3–1,0 s; CLS ≤ 0,007; Blockierzeit 0,9–15 s (die 3D-Szene wird hier vom Prozessor gerechnet).
- Ohne 3D: Performance 93–100; LCP Handy 2,6–3,1 s, Desktop 0,3–0,7 s; CLS ≤ 0,007; Blockierzeit 0–140 ms.
- Während der Arbeit gefunden und behoben: Die neuen Nebelebenen verschoben sich beim Start einmal (CLS 0,83).
- Bildrate und INP wurden nicht gemessen; sie lassen sich hier nicht aussagekräftig bestimmen.

# Nachtrag: Mobile 1.0 (Leistung und Stabilität auf dem Smartphone)

Branch `claude/mobile-performance`. `main` ist unverändert und wird von Cloudflare automatisch veröffentlicht; diese Arbeit liegt deshalb bewusst nicht dort.
Sicherung des Stands davor: Branch `sicherung/vor-mobile-1.0` (Commit `5cdb38c`, identisch mit `main` zum Zeitpunkt der Arbeit). Wiederherstellen: `git checkout sicherung/vor-mobile-1.0`.

Alle Prüfungen liefen in emuliertem Chromium mit Software-Darstellung (SwiftShader). **Kein Test auf einem echten iPhone oder Android-Gerät, kein Safari, kein Firefox.**

## Gefundene Ursachen
- **Falsche Qualitätsstufe auf Smartphones.** Die automatische Wahl nahm bei fehlenden Angaben (iPhones melden keinen Arbeitsspeicher) ein starkes Gerät an. Ein Handy bekam so die Desktop-Stufen `mid` oder `high` mit Bloom und bis zu 26.000 Galaxiepartikeln. Mit erzwungenem `?q=high` lief die Seite hier mit 3 bis 4 Bildern je Sekunde. Das ist die wahrscheinlichste Hauptursache des Ruckelns, ließ sich aber nicht auf echter Hardware bestätigen.
- **Zeitbasis.** `Math.min(0.05, …)` streckte bei niedriger Bildrate alle Abläufe (Intro bei 12-facher CPU-Drosselung: 10,5 s statt 7,5 s).
- **76 Dauer-Animationen außerhalb des Bildes** (Sternfunkeln aller Abschnitte) liefen ständig.
- **Stil-Neuberechnung der ganzen Seite je Bild.** `--sy` am `<html>` und `--nutri` am `<body>` machten bei jedem Scrollschritt alle Stile ungültig (8,5–10,9 ms Skript- und Stilzeit je Bild, gedrosselt 34–93 ms).
- **Ernährung.** 230 Bildschirmhöhen Scrollweg bei fixiertem Inhalt; auf kleinen Geräten passte der Inhalt nicht in die Höhe, die Schaltfläche lag außerhalb.
- **Browserleisten.** Jede Höhenänderung baute Zeichenfläche, Abschnittsmaße und Lichtlinien neu auf.
- **Vergrößerte Ansicht.** Das Bild begann beschnitten; beim Schließen sprang die Seite.
- **Navigation.** Nach einem Sprung über das Menü blendete sich die Leiste am Handy aus.

## Umgesetzt
- **Grafikprofile** (`src/core/quality.ts`): Desktop `high/mid/low` unverändert. Neu für Smartphones und Tablets: `mobile-high` (2.600 Sterne, 5.200 Galaxiepartikel, DPR ≤ 1,5), `mobile-balanced` (Standard: 1.600 / 3.200 / DPR ≤ 1,25), `mobile-low` (800 / 1.500 / DPR ≤ 1), alle ohne Bloom; dazu weiterhin die Fassung ohne 3D.
- **Laufende Regelung** (`MobileGovernor`): misst echte Bildabstände in 2-Sekunden-Fenstern, senkt die Stufe nach anhaltender Überlastung, hebt sie erst nach 10 ruhigen Sekunden und nie über die Ausgangsstufe; als letzte Stufe schaltet sie auf die Fassung ohne 3D. Kein Neuladen, Scrollposition und Dimension bleiben. Der Stand gilt für die Sitzung.
- **Zentrale Schleife** (`src/app/app.ts`): echte verstrichene Zeit, auf dem Handy rund 30 Bilder je Sekunde im Ruhezustand, bei reduzierter Bewegung nur bei Änderungen, im verborgenen Tab gar nicht.
- **Animationen außerhalb des Bildes angehalten** (Abschnitte der Produktwelt, Kapitel der Geschichte).
- **Scrollen**: CSS-Variablen nur noch am betroffenen Element; DOM wird nur bei tatsächlicher Änderung beschrieben; kein erzwungenes Layout mehr beim Designwechsel.
- **Ernährung**: 150 statt 230 Bildschirmhöhen, wenn der Inhalt in die sichtbare Höhe passt; sonst normaler Seitenfluss ohne Fixierung. Die Entwicklung beginnt früher und folgt jeder Wischbewegung, vorwärts wie rückwärts. Alternativtexte folgen dem sichtbaren Stand. Desktop unverändert.
- **Browserleisten**: Höhenänderungen unter 160 px bei gleicher Breite lösen keinen Neuaufbau aus; die Zeichenfläche nutzt die große Bildschirmhöhe.
- **Vergrößerte Ansicht**: ganzes Bild zuerst sichtbar, Zoom per Antippen, Fokus und Scrollposition werden wiederhergestellt.
- **Bedienflächen** mindestens 44 px; auf Touchgeräten keine Unschärfe- und Schattenfilter auf vielen kleinen Elementen.
- **Navigation** bleibt nach einem Menüsprung sichtbar.
- **Diagnose**: `?perf=1` zeigt Bildrate, Profil und Auflösung; `?q=mobile-high|mobile-balanced|mobile-low` erzwingt ein Profil.

## Nicht verändert
Texte, Kapitel, Geschichte, App-Bilder, beide Designs, Riss, Drache, Desktop-Stufen und -Layout, Warteliste und ihr Sperrzustand, rechtliche Seiten.

## Messungen (Labor, emuliert 393 × 852, DPR 3, Touch, Software-Darstellung)
Rohdaten: `reports/mobile-1.0/messungen.txt`. Vorher = Stand `5cdb38c`, nachher = dieser Branch, gleiche Maschine, gleicher Ablauf.

| Messung | vorher | nachher |
|---|---|---|
| Ohne 3D, CPU 4× gedrosselt, Scrollen: Bilder je Sekunde | 7–18 | 49–56 |
| Ohne 3D, CPU 4×: Bilder über 50 ms je Abschnitt | 21–32 | 0 |
| Ohne 3D, CPU 4×: lange Aufgaben je Abschnitt | 20–34 | 0–1 |
| Ohne 3D, CPU 4×: Skript- und Stilzeit je Bild | 34–93 ms | 6–7 ms |
| Mit 3D, CPU 4×, Ruhe | 29 | 53 |
| Mit 3D, CPU 4×, Scrollen | 20–24 | 24–26 |
| Mit 3D, CPU 4×: Bilder über 100 ms | 0–5 | 0 |
| Mit 3D, ungedrosselt, Ruhe / Scrollen | 48 / 44–46 | 60 / 40–51 |
| Laufende Animationen (davon außerhalb des Bildes) | 77–90 (76–82) | 1–38 (0–5) |
| Intro bis zur Auswahl bei CPU 1× / 6× / 12× | 7,9 / 8,3 / 10,5 s | 7,5 / 7,6 / 7,5 s |
| Scrollweg Ernährung bei 393 × 852 | 1.960 px | rund 1.280 px |
| Speicher (JS) nach 3 Minuten Dauerbetrieb | nicht gemessen | 4,9 → 6,0 MB, stabil |

Einordnung: Mit 3D begrenzt hier die Software-Darstellung die Bildrate beim Scrollen; der Gewinn der neuen Profile gegenüber `mid`/`high` auf einem echten Handy ist damit nicht messbar. INP, Draw Calls und Werte echter Geräte wurden nicht gemessen.

## Tests
- Neu: `tests/mobile.spec.ts` (M01–M10) und `scripts/mobile-check.mjs` (Stressabläufe, Protokoll in `reports/mobile-1.0/stresstest.txt`).
- Bildschirmgrößen ergänzt um 360 × 640, 375 × 667, 412 × 915, 820 × 1180 (jetzt 19 Größen).
- Vollständiger Playwright-Durchlauf: 100 bestanden, 0 fehlgeschlagen, 24 bewusst übersprungen (laufen nur für eine Gerätegröße).
- Die 40 Stressfälle: 39 bestanden (emuliert), 1 blockiert (33 Bildschirmtastatur: das Formular ist gesperrt und eine echte Tastatur lässt sich nicht emulieren). Fälle 21, 22, 24–26 sind durch M05, M06 und Test 22 abgedeckt.
- Nicht getestet: echte Geräte, Safari/WebKit, Firefox, echte Browserleisten, echte Bildrate.

## Offen
- Prüfung auf dem echten Smartphone (das ist die eigentliche Abnahme).
- Im Seitenfluss-Layout (kleine Geräte) ist die Ernährungsszene kürzer inszeniert als in der fixierten Fassung.
- Neue Lighthouse-Messung steht aus.

# Nachtrag: Drache 2.0 und Gestaltung der Geschichte

Branch `claude/dragon-story`. `main` ist unverändert. Texte, Kapitel und Fakten der Geschichte wurden nicht angefasst.

## Drache (Vorlage: Sternendrache der App, Design Ilias)
- **Lichtgestalt statt Schuppenpanzer** (`src/gfx/dragonShaders.ts`): dunkler Körper mit leuchtender Kontur, Lichtfäden in den Schuppenfugen, Lichtsträhnen, Sternpunkten und einem ruhigen Eigenpuls vom Kopf zum Schweif. Farbe: Smaragd wie in der App; Gold nur noch als seltener Akzent. Das Design Sandra färbt dieselbe Gestalt weiterhin in Feuer um.
- **Sternbild über dem Körper** (`src/gfx/dragon.ts`): Sternpunkte mit Strahlenkreuz auf Körper, Kopf und Geweihspitzen, verbunden durch feine Linien; sie bewegen sich mit jedem Gelenk.
- **Mähne, Rückenkamm, neues Flankenhaar und Schwingen aus Licht** (additiv, wehen im Flugwind). Geweih, Barteln und Flügelknochen als Lichtadern.
- **Sternenstaub**: Im Flug lösen sich Funken vom Körper und verglühen im Raum; Menge folgt Tempo, Energie und Lebenskraft.
- Zustände der Regie (matt und klein bis kraftvoll, verletzt, Spiegelgestalt) wirken unverändert auf die neue Gestalt.
- Der Drache bleibt prozedural, kein modelliertes Asset. Die App-Vorlage hat keine Flügel; hier sind sie als Lichtschleier erhalten, weil die Kapitel sie erzählerisch nutzen.

## Geschichte
- **Kapitelfarben**: jedes Kapitel hat eine Lichtfarbe passend zu seiner Nebelwelt; Kennzeile, Punktnavigation, Lichtfaden und Randschein wechseln weich mit.
- **Lesen**: größerer Fließtext mit begrenzter Zeilenlänge, Lichtfaden mit Sternpunkt neben jedem Textblock, Kapitelzahl als große Lichtkontur hinter der Überschrift, Zeilen heben sich beim Erscheinen nacheinander, Kinovignette.
- **Hintergrund** (`src/gfx/sky.ts`): feine Lichtschleier und Lichtinseln im Nebel (auf Geräten ab mittlerer Stufe). Gestein dunkler, mit hellem Saum und Lichtadern (`src/gfx/props.ts`).
- Standbilder für die Fassung ohne 3D neu aufgenommen (Software-Darstellung).

## Prüfungen (emuliertes Chromium, Software-Darstellung; keine echten Geräte)
- Während der Arbeit gefunden und behoben: ungültige Shader-Werte (Potenz mit negativer Basis) ließen das Bild mit Bloom weiß überstrahlen.
- Bildrate emuliertes Handy (393 × 852): Ruhe 60, Scrollen der Geschichte 47,5; mit 4-facher CPU-Drosselung 29–38 beim Scrollen (vorher 24–26). Kein Rückschritt messbar.
- Playwright: vollständiger Durchlauf 99 bestanden, 1 fehlgeschlagen (Zeitstrahl am Handy: die Auftrittsbewegung störte das Antippen im Test); nach der Korrektur liefen alle Funktionstests erneut durch: 81 bestanden, 0 fehlgeschlagen, 5 übersprungen. Die 19 Bildschirmgrößen wurden nach der Korrektur nicht noch einmal geprüft.
- Bildschirmfotos: `reports/drache-2.0/`.

## Nachtrag: Schärfe des Drachen am Handy
Rückmeldung vom echten Gerät: Der Drache wirkte körnig. Ursache: Smartphones zeichneten die ganze Szene in stark reduzierter Auflösung; die feinen Lichtlinien des neuen Drachen zerfielen dabei in Stufen.
- Der Nebelhintergrund wird auf Smartphones weiterhin in der bisherigen, groben Auflösung gezeichnet (eigenes Zwischenbild, `bgDpr`), Drache, Sterne, Partikel und Gerät dagegen 1,5-mal so fein (`maxDpr`). Dateien: `src/core/quality.ts`, `src/gfx/stage.ts`.
- Kantenglättung des Browsers zusätzlich getestet und verworfen: kaum sichtbarer Gewinn, deutliche Kosten.
- Messung (emuliertes Handy, Software-Darstellung, alle Werte Bilder je Sekunde): automatisches Profil Ruhe 60 → 60, Scrollen der Geschichte 47,5 → 43,8; mit 4-facher CPU-Drosselung 29–38 → 22–28. Erzwungenes Profil `mobile-balanced`: 19–21 → 15–18. Die Software-Darstellung rechnet jeden Bildpunkt auf dem Prozessor; auf einer echten Grafikeinheit ist der Unterschied nicht gemessen.
- Funktionstests danach: 81 bestanden, 0 fehlgeschlagen, 5 übersprungen. Vergleichsbild: `reports/drache-2.0/handy-schaerfe-vorher-nachher.png` (links vorher, rechts nachher; erst leichtestes, dann ausgewogenes Profil).

# Nachtrag: Prototyp Website 3.0 (Riss, Kapitel 1, ein Handy-Abschnitt)

Branch `claude/website-3`, nur lokal, **nicht gepusht**. `main` ist unverändert. Die Website selbst (`index.html`, `src/` außer `src/proto/`) wurde nicht angefasst.

## Was der Prototyp zeigt
- `prototyp.html` mit `src/proto/` (eigene Seite wie `lab.html`, nicht Teil des Produktionsbuilds). Bauen: `npm run proto:build` nach `dist-proto/`.
- **Ein Drache, ein Look:** Statt der prozeduralen 3D-Figur die gemalten Originalgrafiken der App (`fit-tracker/public/brand/`), als Ebenen in WebGL2 (`src/proto/sprites.ts`): Wogen, Lichthof, Funkeln der Sternpunkte. Ohne WebGL2 erscheinen dieselben Grafiken als ruhige Bilder.
- **Riss:** Naht zeichnet sich, reißt auf, beide Welten kommen aus der Tiefe. Die gewählte Seite wird heller, die Naht weicht aus. Hochformat: oben Geschichte, unten Qwasar.
- **Kapitel 1:** scrollgesteuert, Texte unverändert aus `index.html`. Motiv: matter Drache, einzelner Stern, Versuch, Sturz, Asteroid, Blick nach vorn.
- **Qwasar von innen:** Smartphone mit echten Aufnahmen der App (Heute, Training), Wechsel passend zum Abschnitt, Zoom auf die Übungsliste.
- `?uhr=manuell` hält die Zeit an; `window.__tick(ms)` schaltet weiter (reproduzierbare Aufnahmen und Tests).

## Nachtrag: lebendige Figuren
- Der Drache ist kein stehendes Bild mehr. Über dem Originalbild liegt ein Gitter mit Rückgrat und Gelenken (`RIG_FLY`, `RIG_COIL` in `src/proto/sprites.ts`): Eine Welle läuft durch den Körper, Mähne, Barteln, Klauen und Schweif bewegen sich einzeln, die Brust atmet, der Kopf dreht sich (am Desktop dem Mauszeiger nach), die Augen glühen und blinzeln, Energie läuft durch den Körper.
- Verhalten: Beim Aufreißen schießt der Drache aus dem Riss und zieht später gelegentlich vorbei. Der Drache der App faucht alle paar Sekunden und beim Überfahren seiner Seite (Funken aus dem Maul). In Kapitel 1 schwimmt er kräftig beim Griff nach dem Stern, erlahmt im Sturz und atmet am Boden nur noch. Im App-Abschnitt umkreist er das Smartphone.
- Umgebung: Sternenstaub hinter jedem Drachen, Funken aus der Naht, Sternschnuppen, schwebender Staub, strömende Scheiben der schwarzen Löcher, treibender Nebel, schwebendes Smartphone, Wörter der Überschriften erscheinen nacheinander, die Zahl 165 läuft wie auf einer Waage hoch, Antippen ins Freie lässt Staub aufstieben (`src/proto/fx.ts`).
- **Freier Flug (Stand danach):** Die Drachen stehen nicht mehr an einem Platz. Sie fliegen auf Wanderbahnen um ihr schwarzes Loch (`fly()` und `wander()` in `src/proto/main.ts`): blicken in Flugrichtung, legen den Schweif in die Kurve, rollen beim Richtungswechsel um die Längsachse, tauchen hinter die schwarze Scheibe und kommen wieder nach vorn. Am Desktop folgt der Drache der App dem Mauszeiger. In Kapitel 1 fliegt er Schleifen, die mit der Erschöpfung enger werden, bis er landet. Der ruhende Drache (Grafik „Ernährung“) wird im Riss nur noch ohne Bewegung bzw. ohne WebGL2 gezeigt.
- Bei reduzierter Bewegung ist all das abgeschaltet.
- Rückgrat und Gelenke sind nach Augenmaß auf die vorhandenen Grafiken gesetzt. Für ein echtes Flügelschlagen oder ein sich öffnendes Maul bräuchte es die Grafik in getrennten Ebenen (Kopf, Kiefer, Körper, Beine).

## Nachtrag: 3D-Drache
- Der Drache ist jetzt ein echtes 3D-Modell (`src/proto/assets/qwasar-drache.glb`, 40.000 Dreiecke, 1,1 MB). Erzeugt über Higgsfield: zuerst ein Referenzbild (Drache gestreckt, Seitenansicht), daraus Bild-zu-3D (Meshy 7). Kosten: 40 Credits. Das Modell ist dem Drachen der App nachempfunden, nicht aus dessen Grafik abgeleitet.
- `src/proto/dragon3d.ts`: Das Modell bekommt ein Rückgrat aus 48 Punkten. Der Kopf wird geführt, der Körper folgt als Kette; der Shader setzt jeden Punkt des Modells an seine Stelle des Rückgrats. Dazu Schlängelwelle, laufende Beine, wehende Mähne, Sternpunkte, Lichtpuls und ein Lichtsaum. Die Farbe kommt aus der Welt (Smaragd bzw. matt-violett), die Bemalung des Modells liefert nur Hell und Dunkel.
- Szenen: Flug aus der Tiefe des Risses auf den Betrachter zu, Kreisen um die schwarzen Löcher, Schleifen in Kapitel 1, Absinken und Liegen auf dem Asteroiden, erhobener Kopf beim letzten Blick, Umkreisen des Smartphones.
- Die gemalten Drachen-Ebenen aus `sprites.ts` werden nur noch für die schwarzen Löcher genutzt; die Originalgrafiken erscheinen als Bild, wenn WebGL fehlt.
- **Skelett (Stand danach):** Gelenke mit Drehpunkt und Einflussbereich, am Modell vermessen und im Shader umgesetzt: Rückgrat (48 Wirbel), Hals/Kopf (drehen, neigen), Kiefer samt Kinnbart, vier Beine mit Hüfte und Knie, wehende Barteln und Mähne, glühende und blinzelnde Augen. Steuerung je Drache: `gait`, `tuck`, `jaw`, `look`, `eye`. Prüfstand: `skelett.html` (nur Entwicklung), z. B. `?jaw=0.45&nod=0.12&len=2.4&hx=0.93`.
- Einsatz: Fauchen mit offenem Maul, Hecheln im Sturz, hängender Kopf am Boden, gehobener Kopf beim letzten Blick, angelegte Beine beim schnellen Flug, Laufbewegung sonst.
- Grenzen: Das Skelett steckt im Programmcode, nicht in der GLB-Datei (in Blender hätte das Modell keine Knochen). Zehen, Zunge, Augenlider und einzelne Mähnensträhnen haben keine eigenen Gelenke. Beim Kiefer und an den Hüften werden die Flächen nur gedreht, die Schattierung folgt dort nicht exakt.
- Offen: Fünf Drachen mit je 40.000 Dreiecken sind auf schwachen Handys ungeprüft; gezeichnet werden nur sichtbare. Das Skript wiegt mit three.js jetzt rund 650 kB.

## App-Aufnahmen
- App lokal aus `fit-tracker/public` gestartet, Onboarding mit erfundenen Angaben durchlaufen (männlich, 30 Jahre, 180 cm, 80 kg, „Sportlicher werden“, Krafttraining, 4 Tage, Gym). Keine echten Daten; der fest hinterlegte Gewichtswert im App-Code erscheint nicht.
- Schriften der App (Google Fonts) wurden für die Aufnahme lokal aus `@fontsource` eingesetzt, weil externe Adressen hier gesperrt sind.
- Bild für Bild aufgenommen (402×874, 2×), als MP4 mit 660 px Breite.

## Geprüft (emuliertes Chromium, Software-Darstellung)
- Größen 360×640, 390×844, 430×932, 768×1024, 1024×768, 1440×900, 1920×1080: kein horizontales Scrollen, keine Skriptfehler.
- Reduzierte Bewegung (kein Intro, kein Wogen, keine automatischen Videos) und Ausfall von WebGL2.

## Nicht geprüft
- Echte Geräte, Safari, Firefox, tatsächliche Bildrate, Lighthouse für den Prototyp, automatische Playwright-Tests für den Prototyp.

## Offen / braucht den Auftraggeber
- Grafiken sind klein: Drachen 760–852 px, grünes schwarzes Loch 480 px breit. Auf großen Bildschirmen und Handys mit hoher Pixeldichte werden sie vergrößert gezeigt. Für die Endfassung größere Originale (mind. 2000 px) nötig.
- Asteroid und Stern sind gezeichnete Platzhalter (SVG/CSS), keine Grafik im Stil der App.
- Die vier Texte im Abschnitt „Qwasar von innen“ sind neue Vorschläge und nicht freigegeben.
- Die App-Grafiken liegen jetzt in `src/proto/assets/`. Dieses Repository ist öffentlich: vor einem Push entscheiden.
- Ernährung und Fortschritt sind mit den Demodaten noch leer; für diese Ansichten müssen Beispieleinträge angelegt werden.

## Nachtrag: Testseite /prototyp online (30.12.2026)
- Auf ausdrücklichen Wunsch des Auftraggebers: `prototyp.html` wird jetzt mitgebaut (`vite.config.ts`, zweiter Einstieg) und ist unter `/prototyp` erreichbar. Nicht verlinkt, `noindex`. Startseite, `/geschichte` und `/qwasar` sind unverändert.
- `scripts/postbuild.mjs`: Die Sicherheitsrichtlinie erlaubt zusätzlich `blob:` für Bilder und Abrufe. Das braucht das 3D-Modell, das seine Bemalung in sich trägt.
- Geprüft vor dem Hochladen (Produktionsbuild mit denselben Sicherheits-Headern, emuliertes Chromium): `/prototyp` in 1440 und 390 px sowie `/`, `/geschichte`, `/qwasar` laden ohne Skriptfehler. Die bestehende Playwright-Testreihe lief nicht (kein Playwright-Browser in dieser Umgebung).
- Das Repository ist öffentlich: App-Grafiken, App-Aufnahmen und das 3D-Modell sind damit öffentlich abrufbar. Der Auftraggeber wurde darauf hingewiesen und hat so entschieden.
