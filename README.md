# Motiv

Kamera-App für das Handy. Sie findet in jedem Bild das beste Motiv, zeigt dir mit einem gelben Rahmen, wohin du schwenken musst, und zoomt selbst heran. Dazu eine ganz normale Kamera für Fotos, Videos und Porträts mit unscharfem Hintergrund.

**App öffnen: https://pmgamer123.github.io/motiv/**

![Vorschau](vorschau.jpg)

Auf dem iPhone in Safari öffnen, dann *Teilen* und *Zum Home-Bildschirm*.

## So geht’s

1. Unten den Modus **Motiv** wählen und auf ✦ neben dem Auslöser tippen. Die App nimmt das Beste, was im Kamerabild zu sehen ist. Hältst du die Kamera ruhig, sucht sie schon vorher, dann geht es sofort.
2. Dem Pfeil folgen, bis der gelbe Rahmen in der Mitte ist. Dann zoomt sie heran.
3. Bei „Bereit“ auslösen. Mit ↻ gibt es einen anderen Vorschlag.

**Foto**, **Video** und **Porträt** sind eine normale Kamera ohne Motivsuche. Bedient wird alles wie auf dem iPhone:

- **Sechs Punkte** oben rechts oder nach oben wischen: Blitz, Nacht, Blende, Timer, Belichtung, Stile, Format, Raster, Einstellungen
- **Ins Bild tippen** misst die Helligkeit dort, hoch und runter ziehen macht heller oder dunkler
- **Zoomknöpfe** antippen oder zur Seite ziehen, dann kommt das Zoomrad
- **Modus** unter dem Auslöser antippen oder im Bild zur Seite wischen. Beim Filmen gehen Pause und Fotos nebenbei.
- **Porträt:** ins Bild tippen stellt scharf. Blende und Schärfe lassen sich auch später noch ändern.
- **Posen:** 27 Vorlagen, allein oder zu zweit. Der Umriss liegt im Sucher und rückt auf die Person. Auf dem Foto ist er nicht zu sehen. Im Modus Motiv oben auf das Männchen tippen, sonst in den sechs Punkten auf *Posen*.
- **Der beste Moment:** Blinzelt jemand oder wackelt das Handy, macht die App ein paar Bilder mehr und behält das beste.
- **Wenig Licht:** Erscheint oben ein Mond, entsteht das Foto aus mehreren Bildern und rauscht weniger.
- **Pfeil** neben dem Auslöser: sichert alle neuen Aufnahmen auf einmal in der Fotos-App. Auf dem iPhone im Teilen-Fenster auf „Bild sichern“ tippen.
- **Rundes Bild** unten links: ansehen, teilen und sichern, bearbeiten, löschen
- **Automatisch bearbeiten**: Helligkeit, Lichter, Schatten, Kontrast, Farbe und Schärfe stimmt die App bei jedem Foto selbst ab. Bist du auf dem gefundenen Motiv, misst die App genau dort und hebt es hervor. Der Sucher zeigt dann schon das fertige Bild. Schief gehaltene Motive rückt sie gerade. Abschalten geht in den Einstellungen.
- **Vorher und nachher:** In der Ansicht den Knopf mit den zwei Hälften halten, dann ist das Original zu sehen.

Automatisch suchen, automatisch auslösen, nur gute Motive, Videoqualität und was die App sich merken soll, steht in den Einstellungen.

Die App kennt über 800 Motive, von der Libelle bis zum Wasserturm. Ist sie unsicher, nimmt sie lieber den Oberbegriff, also „Der Vogel“ statt eines falschen Vogels. Die Erkennung läuft auf dem Gerät, Aufnahmen bleiben in der App, bis du sie teilst oder sicherst. Beim ersten Mal lädt sie rund 130 MB, am besten im WLAN. Der Porträtmodus braucht einmalig weitere 27 MB. Danach geht sie auch offline.

## Aufbau

Reine Web-App ohne Build-Schritt. Zum Ausprobieren `python3 -m http.server` im Ordner starten und `http://localhost:8000` öffnen.
Bei jeder Änderung `VERSION` in `sw.js` hochzählen, bei neuen Modellen auch `LIB`. Die App startet immer sofort aus dem Speicher und holt eine neue Version im Hintergrund. Sie gilt ab dem nächsten Start.
`sw.js` schickt außerdem die Kopfzeilen mit, die der Bild-KI ab dem zweiten Start einen zweiten Rechenkern erlauben.

| Datei | Aufgabe |
| --- | --- |
| `js/camera.js` | Sucher, Zoom, Belichtung, Foto, Motivsuche und Hinführen |
| `js/video.js` | Video aufnehmen |
| `js/galerie.js` | Aufnahmen in die Fotos-App bringen |
| `js/nacht.js` | Mehrere Bilder bei wenig Licht zusammenrechnen |
| `js/tiefe.js`, `js/tiefe-worker.js` | Porträt: schätzt, wie weit alles weg ist |
| `js/schaerfe.js` | Porträt: Unschärfe wie bei einem Objektiv (WebGL 2) |
| `js/regler.js` | Menü über dem Auslöser und Kopfleiste |
| `js/einstellungen.js` | Einstellungen mit Unterseiten |
| `js/viewer.js` | Mediathek, einzelne Aufnahme, Teilen |
| `js/posen.js`, `js/vorbild.js` | Posen: Figuren und Umriss im Sucher |
| `js/darkroom.js` | Bearbeiten |
| `js/perfekt.js` | Automatisches Bearbeiten |
| `js/film.js` | Stile, Effekte, Rahmen (WebGL 2) |
| `js/bewegung.js` | Bewegungen und Übergänge |
| `js/ui.js` | Symbole, Skala, Auswahl, Aktionsblatt |
| `js/suche.js` | Umrahmt alles, was ein Motiv sein kann, und nimmt das Beste |
| `js/auge.js`, `js/auge-worker.js` | Bild-KI: erkennt das Motiv und bewertet es |
| `js/compose.js` | Bildaufbau: Drittel, Horizont, nichts Angeschnittenes |
| `js/vision.js` | Gesichter, Dinge, Blickfang, Horizont, Verfolger |
| `js/main.js` | Start und Ansichten |
| `js/store.js` | Aufnahmen und Einstellungen speichern |
| `tools/worte.txt`, `tools/oberbegriffe.txt` | Wortschatz der Bild-KI mit Fotowert |

Findet die App etwas zu oft oder zu selten gut, in `tools/worte.txt` den Wert am Zeilenende ändern und `python3 tools/werte.py` starten. Für neue Worte siehe `tools/modell.py`, für den Rahmenfinder `tools/rahmen.py`, für das Tiefenmodell `tools/tiefe.py`.

Bildmodelle: SigLIP 2 und MediaPipe (Google, Apache 2.0) und Depth Anything V2 Small (Apache 2.0, als ONNX von fabio-sim). Rechenkern: ONNX Runtime (Microsoft, MIT). Beispielfoto: Rachel Michetti, CC0. Schriften: siehe `fonts/LICENSE`.
