// Rechnet das Bildmodell abseits der Oberfläche, damit die Kamera flüssig bleibt.
import * as ort from '../vendor/ort.mjs';
const open = (b, more) => ort.InferenceSession.create(new Uint8Array(b), { executionProviders: ['wasm'], ...more });
let net = null, frames = null;
// Das Modell sieht das Bild in Feldern von 32 × 32 Punkten
function fields(d, w, h) {
  const W = w / 32, H = h / 32, x = new Float32Array(W * H * 3072); let o = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (let y = 0; y < 32; y++) for (let c = 0, k = ((j * 32 + y) * w + i * 32) * 4; c < 32; c++, k += 4) { x[o++] = d[k]; x[o++] = d[k + 1]; x[o++] = d[k + 2]; }
  return x;
}
self.onmessage = async ({ data: m }) => {
  try {
    if (m.net) {
      ort.env.wasm.numThreads = m.threads; ort.env.wasm.wasmBinary = m.wasm; ort.env.logLevel = 'error';
      // Die Werte liegen in einer eigenen Datei. So müssen sie nicht doppelt in den Speicher.
      net = await open(m.net, { externalData: [{ path: 'blick.bin', data: new Uint8Array(m.bulk) }] }); m.bulk = null; frames = await open(m.frames); return self.postMessage({ id: m.id, out: true });
    }
    // 8 × 8 Felder für einen Ausschnitt, 12 × 16 für das ganze Bild. Beim ganzen Bild kommt dazu, wo etwas liegt.
    const n = m.w * m.h / 1024, full = n > 64, feed = { felder: new ort.Tensor('float32', fields(m.px, m.w, m.h), [1, n, 3072]), platz: new ort.Tensor('int32', Int32Array.from({ length: n }, (_, i) => i + (full ? 64 : 0)), [n]) };
    const r = await net.run(feed, full ? ['merkmal', 'karte'] : ['merkmal']), f = Float32Array.from(r.merkmal.data);
    if (!full) return self.postMessage({ id: m.id, out: { f } }, [f.buffer]);
    const q = await frames.run({ karte: r.karte }), s = Float32Array.from(q.treffer.data), b = Float32Array.from(q.rahmen.data); self.postMessage({ id: m.id, out: { f, s, b } }, [f.buffer, s.buffer, b.buffer]);
  } catch (e) { self.postMessage({ id: m.id, err: String(e?.message || e) }); }
};
