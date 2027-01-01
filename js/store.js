// Fotos liegen nur in diesem Browser (IndexedDB). Geht das nicht, bleiben sie bis zum Schließen im Speicher.
let db = null; const mem = new Map();
const open = () => new Promise(ok => { try { const q = indexedDB.open('motiv', 1); q.onupgradeneeded = () => q.result.createObjectStore('shots', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => ok(null); } catch { ok(null); } });
const ready = open().then(d => { db = d; });
const run = (mode, f) => new Promise((ok, no) => { const t = db.transaction('shots', mode), r = f(t.objectStore('shots')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); });
export const persistent = async () => { await ready; return !!db; };
export async function all() { await ready; const a = db ? await run('readonly', s => s.getAll()).catch(() => []) : []; for (const v of mem.values()) if (!a.some(s => s.id === v.id)) a.push(v); return a.sort((p, q) => q.ts - p.ts); }
export async function put(s) { await ready; if (db) try { await run('readwrite', o => o.put(s)); mem.delete(s.id); return true; } catch (e) { console.warn('Speichern', e); } mem.set(s.id, s); return false; }
export async function del(id) { await ready; mem.delete(id); if (db) await run('readwrite', o => o.delete(id)).catch(() => { }); }
export const pref = { get(k, d) { try { return JSON.parse(localStorage.getItem('motiv.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('motiv.' + k, JSON.stringify(v)); } catch { } } };
// Beim allerersten Besuch kurz warten, bis der Offline-Speicher bereit ist. Sonst müssten die großen Modelle später noch mal geladen werden.
const sw = navigator.serviceWorker;
export const cacheReady = !sw || sw.controller ? Promise.resolve() : Promise.race([new Promise(ok => sw.addEventListener('controllerchange', ok, { once: true })), new Promise(ok => setTimeout(ok, 8000))]);
