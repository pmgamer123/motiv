// Video aufnehmen. Der Browser schreibt die Datei selbst, auf dem iPhone als MP4.
const KINDS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
export const SIZES = { 720: [1280, 720, '720p HD', 'HD'], 1080: [1920, 1080, '1080p HD', 'HD'], 2160: [3840, 2160, '4K', '4K'] };
export const can = () => typeof MediaRecorder === 'function';
const bits = (w, h, fps) => Math.round(Math.min(45e6, Math.max(4e6, w * h * Math.max(24, fps) * .19)));

export function begin(stream, w, h, fps) {
  const mimeType = KINDS.find(k => MediaRecorder.isTypeSupported?.(k)), o = { videoBitsPerSecond: bits(w, h, fps), audioBitsPerSecond: 128000 }, parts = [];
  let r; try { r = new MediaRecorder(stream, mimeType ? { mimeType, ...o } : o); } catch { r = new MediaRecorder(stream); }
  let t0 = performance.now(), sum = 0, run = true; const ms = () => sum + (run ? performance.now() - t0 : 0);
  r.ondataavailable = e => e.data?.size && parts.push(e.data);
  const end = new Promise(ok => { r.onstop = () => { const type = (r.mimeType || mimeType || 'video/mp4').split(';')[0]; ok({ blob: new Blob(parts, { type }), ms: ms() }); run = false; }; r.onerror = () => { try { r.stop(); } catch { } }; });
  r.start(); // ohne Häppchen, sonst lesen manche Programme die Datei nicht
  return {
    ms, end, get paused() { return !run; },
    pause() { if (run) { sum = ms(); run = false; r.pause(); } else { t0 = performance.now(); run = true; r.resume(); } },
    stop() { if (run) { sum = ms(); run = false; } if (r.state !== 'inactive') r.stop(); return end; },
  };
}
export const clock = ms => { const s = Math.floor(ms / 1000), p = n => String(n).padStart(2, '0'); return `${p(s / 3600 | 0)}:${p((s / 60 | 0) % 60)}:${p(s % 60)}`; };
export const short = ms => { const s = Math.round(ms / 1000); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };
