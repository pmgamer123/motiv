# Motiv

Kamera-App für das Handy. Sie findet in jedem Bild das beste Motiv, zeigt dir mit einem gelben Rahmen, wohin du schwenken musst, und zoomt selbst heran.

**App öffnen: https://pmgamer123.github.io/motiv/**

![Vorschau](vorschau.png)

Auf dem iPhone in Safari öffnen, dann *Teilen* und *Zum Home-Bildschirm*.

## So geht’s

1. Auf ✦ neben dem Auslöser tippen. Die App nimmt das Beste, was im Kamerabild zu sehen ist. Hältst du die Kamera ruhig, sucht sie schon vorher, dann geht es sofort.
2. Dem Pfeil folgen, bis der gelbe Rahmen in der Mitte ist. Dann zoomt sie heran.
3. Bei „Bereit“ auslösen. Mit ↻ gibt es einen anderen Vorschlag.

Sonst bedient sie sich wie die Kamera auf dem iPhone:

- **Sechs Punkte** oben rechts oder nach oben wischen: Blitz, Motivsuche, Timer, Belichtung, Stile, Format, Raster, Einstellungen
- **Ins Bild tippen** misst die Helligkeit dort, hoch und runter ziehen macht heller oder dunkler
- **Zoomknöpfe** antippen oder zur Seite ziehen, dann kommt das Zoomrad
- **Foto und Video** unter dem Auslöser antippen oder im Bild zur Seite wischen. Beim Filmen gehen Pause und Fotos nebenbei.
- **Rundes Bild** unten links: ansehen, teilen und sichern, bearbeiten, löschen

Automatisch suchen, automatisch auslösen, nur gute Motive, Videoqualität und was die App sich merken soll, steht in den Einstellungen.

Die Erkennung läuft auf dem Gerät, Aufnahmen bleiben in der App, bis du sie teilst oder sicherst. Beim ersten Mal lädt sie rund 80 MB, am besten im WLAN. Danach geht sie auch offline.

## Aufbau

Reine Web-App ohne Build-Schritt. Zum Ausprobieren `python3 -m http.server` im Ordner starten und `http://localhost:8000` öffnen.
Bei jeder Änderung `VERSION` in `sw.js` hochzählen, bei neuen Modellen auch `LIB`.
`sw.js` schickt außerdem die Kopfzeilen mit, die der Bild-KI ab dem zweiten Start einen zweiten Rechenkern erlauben.

| Datei | Aufgabe |
| --- | --- |
| `js/camera.js` | Sucher, Zoom, Belichtung, Foto, Motivsuche und Hinführen |
| `js/video.js` | Video aufnehmen |
| `js/regler.js` | Menü über dem Auslöser und Kopfleiste |
| `js/einstellungen.js` | Einstellungen mit Unterseiten |
| `js/viewer.js` | Mediathek, einzelne Aufnahme, Teilen |
| `js/darkroom.js` | Bearbeiten |
| `js/film.js` | Stile, Effekte, Rahmen (WebGL 2) |
| `js/ui.js` | Symbole, Skala, Auswahl, Aktionsblatt |
| `js/suche.js` | Schlägt Ausschnitte vor und nimmt den besten |
| `js/auge.js`, `js/auge-worker.js` | Bild-KI: erkennt das Motiv und bewertet es |
| `js/compose.js` | Bildaufbau: Drittel, Horizont, nichts Angeschnittenes |
| `js/vision.js` | Gesichter, Dinge, Blickfang, Horizont, Verfolger |
| `js/main.js` | Start und Ansichten |
| `js/store.js` | Aufnahmen und Einstellungen speichern |
| `tools/worte.txt` | Wortschatz der Bild-KI mit Fotowert |

Findet die App etwas zu oft oder zu selten gut, in `tools/worte.txt` den Wert am Zeilenende ändern und `python3 tools/werte.py` starten. Für neue Worte siehe `tools/modell.py`.

Bildmodelle: TinyCLIP (Microsoft, MIT) und MediaPipe (Google, Apache 2.0). Rechenkern: ONNX Runtime (Microsoft, MIT). Beispielfoto: Rachel Michetti, CC0. Schriften: siehe `fonts/LICENSE`.
