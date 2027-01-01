# Motiv

Kamera-App für das Handy. Sie findet in jedem Bild das beste Motiv, zeigt dir mit einem gelben Rahmen, wohin du schwenken musst, und zoomt selbst heran.

**App öffnen: https://pmgamer123.github.io/motiv/**

![Vorschau](vorschau.png)

Auf dem iPhone in Safari öffnen, dann *Teilen* und *Zum Home-Bildschirm*.

## So geht’s

1. Auf ✦ tippen. Die App nimmt das Beste, was im Kamerabild zu sehen ist. Hältst du die Kamera ruhig, sucht sie schon vorher, dann geht es sofort.
2. Dem Pfeil folgen, bis der gelbe Rahmen in der Mitte ist. Dann zoomt sie heran.
3. Bei „Bereit“ auslösen. Mit ↻ gibt es einen anderen Vorschlag.
4. Look wählen, anpassen, mit „Fertig“ sichern.

Selbst auslösen, nur gute Motive, ohne Tippen suchen, Raster, Wasserwaage und mehr stehen in den Einstellungen (Blendensymbol oben rechts).

Die Erkennung läuft auf dem Gerät, Fotos bleiben in der App. Beim ersten Mal lädt sie rund 80 MB, am besten im WLAN. Danach geht sie auch offline.

## Aufbau

Reine Web-App ohne Build-Schritt. Zum Ausprobieren `python3 -m http.server` im Ordner starten und `http://localhost:8000` öffnen.
Bei jeder Änderung `VERSION` in `sw.js` hochzählen, bei neuen Modellen auch `LIB`.
`sw.js` schickt außerdem die Kopfzeilen mit, die der Bild-KI ab dem zweiten Start einen zweiten Rechenkern erlauben.

| Datei | Aufgabe |
| --- | --- |
| `js/camera.js` | Kamera, Zoom, Suche starten, hinführen, auslösen |
| `js/suche.js` | Schlägt Ausschnitte vor und nimmt den besten |
| `js/auge.js`, `js/auge-worker.js` | Bild-KI: erkennt das Motiv und bewertet es |
| `js/compose.js` | Bildaufbau: Drittel, Horizont, nichts Angeschnittenes |
| `js/vision.js` | Gesichter, Dinge, Blickfang, Horizont, Verfolger |
| `js/film.js` | Looks, Effekte, Rahmen (WebGL 2) |
| `js/darkroom.js` | Bearbeiten und Sichern |
| `js/main.js` | Ansichten, Einstellungen, Fotos |
| `js/store.js` | Fotos und Einstellungen speichern |
| `tools/worte.txt` | Wortschatz der Bild-KI mit Fotowert |

Findet die App etwas zu oft oder zu selten gut, in `tools/worte.txt` den Wert am Zeilenende ändern und `python3 tools/werte.py` starten. Für neue Worte siehe `tools/modell.py`.

Bildmodelle: TinyCLIP (Microsoft, MIT) und MediaPipe (Google, Apache 2.0). Rechenkern: ONNX Runtime (Microsoft, MIT). Beispielfoto: Rachel Michetti, CC0. Schriften: siehe `fonts/LICENSE`.
