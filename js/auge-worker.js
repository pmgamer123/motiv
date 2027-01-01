// Rechnet das Bildmodell abseits der Oberfläche, damit die Kamera flüssig bleibt.
import * as ort from '../vendor/ort.mjs';
const N = 224 * 224;
let net = null;
self.onmessage = async ({ data: m }) => {
  try {
    if (m.net) {
      ort.env.wasm.numThreads = m.threads; ort.env.wasm.wasmBinary = m.wasm; ort.env.logLevel = 'error';
      net = await ort.InferenceSession.create(new Uint8Array(m.net), { executionProviders: ['wasm'] });
      return self.postMessage({ id: m.id, out: true });
    }
    const x = new Float32Array(3 * N), d = m.px;
    for (let i = 0; i < N; i++) { x[i] = d[i * 4]; x[i + N] = d[i * 4 + 1]; x[i + 2 * N] = d[i * 4 + 2]; }
    const out = Float32Array.from((await net.run({ bild: new ort.Tensor('float32', x, [1, 3, 224, 224]) })).merkmal.data);
    self.postMessage({ id: m.id, out }, [out.buffer]);
  } catch (e) { self.postMessage({ id: m.id, err: String(e?.message || e) }); }
};
