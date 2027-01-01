// „Ideen“: ein Einzelbild an Claude schicken und drei Fotovorschläge zurückbekommen.
import { POSES } from './poses.js';
import { FILMS } from './film.js';
import { cropSize, clampCrop } from './compose.js';

let sample = null;
export const ready = (async () => { try { const s = await window.claude?.use?.('sample'); if (s && (await s.limits().catch(() => null))?.images) sample = s; } catch { } return !!sample; })();

export const why = { not_granted: 'Claude ist für diese Seite nicht erlaubt.', rate_limited: 'Gerade zu viele Anfragen. Versuch es später noch mal.', session_expired: 'Bitte melde dich neu bei Claude an.', refused: 'Zu diesem Bild gibt Claude keine Ideen.', invalid_json: 'Die Antwort war unbrauchbar. Versuch es noch mal.' };

export async function ideas(blob, { As, Ao, ratio, signal }) {
  await ready; if (!sample) return null;
  const r = await sample.json(`Du bist der Blick hinter einer Kamera-App. Das angehängte Bild ist das volle Kamerabild, das jemand gerade sieht. Finde die drei stärksten Fotos, die in dieser Szene stecken, und gib Regie.

Regeln:
- "ausschnitt" ist der Bildteil, normiert auf 0 bis 1: x und y sind die linke obere Ecke, b die Breite, h die Höhe. Das fertige Foto hat das Format ${ratio} (Breite:Höhe). Kein Ausschnitt schmaler als 0.3.
- Die drei Ideen müssen sich klar unterscheiden, zum Beispiel Detail, Motiv und Weite.
- Achte auf Blickrichtung, Linien, Licht, ruhige Ränder. Keine Köpfe, Hände oder Füße ungeschickt anschneiden.
- "ansage": ein Satz Regie in Du-Form, höchstens 8 Wörter, konkret auf diese Szene bezogen (Standpunkt, Höhe, Licht, Pose).
- "pose": nur wenn ein Mensch im Bild ist, eine id aus: ${POSES.map(p => `${p.id} (${p.name})`).join(', ')}. Sonst null.
- "film": passende id aus: ${FILMS.map(f => `${f.id} (${f.note})`).join(', ')}.
- Beschreibe Menschen nicht, bewerte kein Aussehen, rate keine Namen.

Antworte nur mit JSON in dieser Form:
{"szene":"höchstens 6 Wörter","ideen":[{"titel":"1 bis 3 Wörter","warum":"höchstens 12 Wörter","ansage":"…","ausschnitt":{"x":0.1,"y":0.2,"b":0.5,"h":0.5},"pose":null,"film":"honig"}]}`, { images: [blob], signal, cache: false });
  const str = (v, n) => String(v ?? '').slice(0, n), num = v => Number.isFinite(+v) ? +v : 0;
  const list = (Array.isArray(r?.ideen) ? r.ideen : []).filter(i => +i?.ausschnitt?.b > 0 && +i?.ausschnitt?.h > 0).slice(0, 3).map(i => {
    const a = i.ausschnitt || {}, w = num(a.b), h = num(a.h), cx = num(a.x) + w / 2, cy = num(a.y) + h / 2, full = cropSize(As, Ao, 1);
    const s = Math.min(1, Math.max(.3, Math.max(w / full.w, h / full.h) || .6)), z = cropSize(As, Ao, s);
    return { title: str(i.titel, 40) || 'Idee', why: str(i.warum, 120), say: str(i.ansage, 80), crop: clampCrop({ x: cx - z.w / 2, y: cy - z.h / 2, ...z }), pose: POSES.some(p => p.id === i.pose) ? i.pose : null, film: FILMS.some(f => f.id === i.film) ? i.film : null };
  });
  if (!list.length) throw { code: 'invalid_json' };
  return { scene: str(r.szene, 60), list };
}
