"""Überträgt geänderte Fotowerte (letzte Spalte in tools/worte.txt) nach models/wissen.json.

Das reicht, wenn nur Werte anders sind. Bei neuen oder umbenannten Worten tools/modell.py nehmen.
"""
import json, pathlib
H = pathlib.Path(__file__).parent; Z = H.parent / 'models/wissen.json'
werte = {t[1]: float(t[4]) for t in (z.split('|') for z in (H / 'worte.txt').read_text('utf8').splitlines() if z and z[0] != '#') if len(t) > 4}
d = json.loads(Z.read_text('utf8')); n = 0
for w in d['worte']:
    if w['g'] != 'x' and werte[w['n']] != w['w']: w['w'] = werte[w['n']]; n += 1
Z.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), 'utf8'); print(n, 'Werte geändert')
