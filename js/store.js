// Fotos liegen nur in diesem Browser (IndexedDB). Geht das nicht, bleiben sie bis zum Schließen im Speicher.
let db = null; const mem = new Map();
const open = () => new Promise(ok => { try { const q = indexedDB.open('motiv', 1); q.onupgradeneeded = () => q.result.createObjectStore('shots', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => ok(null); } catch { ok(null); } });
// Antwortet der Speicher nicht, geht es ohne ihn los. Kommt er später doch, wandert alles hinüber.
const ready = Promise.race([open().then(d => { db = d; if (d && mem.size) for (const s of [...mem.values()]) put(s); }), new Promise(ok => setTimeout(ok, 4000))]);
const once = (mode, f) => new Promise((ok, no) => { const t = db.transaction('shots', mode), r = f(t.objectStore('shots')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); });
// War die App lange im Hintergrund, trennt das iPhone die Verbindung manchmal. Dann neu öffnen und noch mal versuchen.
const run = async (mode, f) => { try { return await once(mode, f); } catch (e) { if (e?.name === 'QuotaExceededError') throw e; const d = await open(); if (!d) throw e; try { db.close(); } catch { } db = d; return once(mode, f); } };
export const persistent = async () => { await ready; return !!db; };
// Die Liste wird einmal gelesen und dann mitgeführt, damit auch hunderte Aufnahmen nicht bremsen. Nach außen gehen Kopien: Wer etwas ändert, sagt es mit put().
const copy = v => v && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v; // Bilder und Tiefe bleiben dieselben
let list = null; const read = () => list ??= run('readonly', s => s.getAll()).then(a => new Map(a.map(s => [s.id, s]))).catch(e => { console.warn('Lesen', e); list = null; return new Map(); });
export async function all() { await ready; const a = new Map([...db ? await read() : [], ...mem]); return [...a.values()].sort((p, q) => q.ts - p.ts).map(copy); }
export async function put(s) { await ready; if (db) try { await run('readwrite', o => o.put(s)); (await read()).set(s.id, await run('readonly', o => o.get(s.id)).catch(() => 0) || copy(s)); mem.delete(s.id); return true; } catch (e) { console.warn('Speichern', e); } mem.set(s.id, copy(s)); return false; }
export async function del(id) { await ready; mem.delete(id); if (db) { await run('readwrite', o => o.delete(id)).catch(() => { }); (await read()).delete(id); } }
export const pref = { get(k, d) { try { return JSON.parse(localStorage.getItem('motiv.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('motiv.' + k, JSON.stringify(v)); } catch { } } };
// Beim allerersten Besuch kurz warten, bis der Offline-Speicher bereit ist. Sonst müssten die großen Modelle später noch mal geladen werden.
const sw = navigator.serviceWorker;
export const cacheReady = !sw || sw.controller ? Promise.resolve() : Promise.race([new Promise(ok => sw.addEventListener('controllerchange', ok, { once: true })), new Promise(ok => setTimeout(ok, 8000))]);
