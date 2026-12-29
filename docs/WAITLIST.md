# Warteliste einrichten

Das Formular im Abschnitt „Bereit für dein eigenes Universum?“ ist fertig gebaut, aber **noch nicht
freigeschaltet**: Es gibt noch keinen Dienst, der die Adressen speichert. Solange das so ist, sind Feld und
Schaltfläche gesperrt, und darunter steht offen, dass die Warteliste noch nicht eingerichtet ist.
Die Website meldet nie einen Erfolg, wenn eine Adresse nicht wirklich gespeichert wurde.

## Was das Formular sendet

`POST` an die eingerichtete Adresse, `Content-Type: application/json`:

```json
{ "email": "name@beispiel.de", "consent": true, "source": "website" }
```

- Antwort mit Status 200–299 → Erfolgsmeldung.
- Jede andere Antwort oder ein Verbindungsfehler → Fehlermeldung „… deine Adresse wurde nicht gespeichert“.
- Vor dem Senden prüft das Formular Adresse und Einwilligung; ohne Einwilligung wird nichts gesendet.

## Freischalten

1. Einen Empfänger bereitstellen, der die Anfrage oben annimmt und die Adresse speichert, zum Beispiel
   eine kleine Server-Funktion mit Datenbank oder die API eines Newsletter-Dienstes.
   Empfohlen: Double-Opt-in (Bestätigungs-E-Mail), damit die Einwilligung nachweisbar ist.
2. Wenn der Empfänger auf einer anderen Domain liegt, muss er CORS für die Domain der Website erlauben.
3. Beim Bauen die Adresse angeben:

   ```bash
   VITE_WAITLIST_ENDPOINT=https://beispiel.de/api/warteliste npm run build
   ```

   Der Build trägt die Adresse ins Formular ein und erlaubt sie in der Sicherheitsrichtlinie (`_headers`).
4. Vor dem Freischalten müssen Datenschutzerklärung und Impressum in `src/config/site.ts` stehen: Der
   Einwilligungstext verweist auf die Datenschutzerklärung.

## Bewusst nicht verwendet

Netlify Forms: Das Formular würde dort auch dann „erfolgreich“ antworten, wenn die Formularerkennung in
Netlify nicht aktiv ist. Das widerspricht der Vorgabe, nie einen falschen Erfolg zu zeigen.

## Prüfen

`tests/site.spec.ts`, Test 26/27: gesperrter Zustand, ungültige Adresse, fehlende Einwilligung,
Serverfehler, Verbindungsabbruch und bestätigte Speicherung (mit einem simulierten Empfänger).
