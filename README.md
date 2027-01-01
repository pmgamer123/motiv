# Motiv

Die Kamera-App, die den Ausschnitt und die Pose findet und im richtigen Moment selbst auslöst.
Kostenlos, ohne Werbung und ohne Anmeldung.

**[App öffnen](https://pmgamer123.github.io/motiv/)**

Auf dem iPhone: Link in Safari öffnen, auf „Teilen“ tippen, dann auf „Zum Home-Bildschirm“.
Auf Android: Link in Chrome öffnen, im Menü „App installieren“ wählen.

<img src="vorschau.png" width="260" alt="Startseite der App">

- **Auto:** erkennt Gesichter, Menschen, Tiere und Dinge, zoomt auf den besten Ausschnitt, gibt Regie und löst selbst aus.
- **Pose:** 27 Posen als Schablone, mit Live-Abgleich.
- **Frei:** selbst zoomen und auslösen. Ein Motiv antippen oder einen eigenen Rahmen ziehen geht auch.
- **Dunkelkammer:** Filmlooks, Licht, Korn, Lichtlecks, Zuschnitt und Rahmen.

Die Erkennung läuft auf dem Gerät, Fotos bleiben im Browser. Nach dem ersten Laden (rund 20 MB) geht die App auch offline.

## Aufbau

Reine Web-App ohne Build-Schritt. Zum Ausprobieren `python3 -m http.server` im Ordner starten und `http://localhost:8000` öffnen.
Bei jeder Änderung `VERSION` in `sw.js` hochzählen.

| Datei | Aufgabe |
| --- | --- |
| `js/camera.js` | Live-Bild, Auto-Ausschnitt, Regie, Auto-Auslöser, Posen-Abgleich |
| `js/compose.js` | Bewertet Ausschnitte und wählt den besten |
| `js/vision.js` | Gesichter, Dinge, Posen, Blickfang, Horizont (läuft auf dem Gerät) |
| `js/ask.js` | „Ideen“ mit Claude, nur wenn die Seite auf claude.ai läuft. Sonst kommen die Vorschläge vom Gerät |
| `js/film.js` | Filme, Effekte, Rahmen (WebGL 2) |
| `js/darkroom.js` | Dunkelkammer und Export |
| `js/poses.js` | Posen-Bibliothek |
| `js/store.js` | Fotos im Browser speichern |

Name und Texte ändern: `index.html` (Startseite, Titel), `js/main.js` und `js/camera.js`.
Modelle und Laufzeit: MediaPipe (Google, Apache 2.0). Beispielfoto: Rachel Michetti, CC0. Schriften: siehe `fonts/LICENSE`.
