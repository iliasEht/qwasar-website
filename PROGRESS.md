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
