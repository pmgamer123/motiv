// Rechnet das Tiefenmodell abseits der Oberfläche.
import * as ort from '../vendor/ort.mjs';
let net = null; const M = [.485, .456, .406], D = [.229, .224, .225];
self.onmessage = async ({ data: m }) => {
  try {
    if (m.net) { ort.env.wasm.numThreads = m.threads; ort.env.wasm.wasmBinary = m.wasm; ort.env.logLevel = 'error'; net = await ort.InferenceSession.create(new Uint8Array(m.net), { executionProviders: ['wasm'] }); return self.postMessage({ id: m.id, out: true }); }
    const N = m.w * m.h, x = new Float32Array(3 * N), d = m.px; for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) x[i + c * N] = (d[i * 4 + c] / 255 - M[c]) / D[c];
    const out = Float32Array.from((await net.run({ image: new ort.Tensor('float32', x, [1, 3, m.h, m.w]) })).depth.data); self.postMessage({ id: m.id, out }, [out.buffer]);
  } catch (e) { self.postMessage({ id: m.id, err: String(e?.message || e) }); }
};
