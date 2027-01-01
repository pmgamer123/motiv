// Wenig Licht: viele Bilder kurz nacheinander, genau übereinandergelegt und gemittelt. Das Rauschen sinkt, dunkle Stellen werden heller.
// Was sich bewegt, kommt nur aus dem ersten Bild und verschmiert darum nicht.
const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0,1); }`;
const ADD = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D T, R; uniform vec2 d; uniform float first;
void main(){ vec2 q=v+d; vec3 c=texture(T,q).rgb; if(first>.5){ o=vec4(c*c,1.); return; }
  vec3 e=textureLod(T,q,2.5).rgb-textureLod(R,v,2.5).rgb; float in_=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.); float w=in_*exp(-dot(e,e)*260.); o=vec4(c*c*w,w); }`;
const END = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D T; uniform float g, k; uniform vec2 px;
vec3 at(vec2 q){ vec4 a=texture(T,q); return max(a.rgb/max(a.a,1e-4)-k,0.)/(1.-k); }
void main(){ vec2 u=vec2(v.x,1.-v.y); vec3 c=at(u), s=c; float w=1.; for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ if(i==0&&j==0) continue; vec3 n=at(u+vec2(i,j)*px), e=sqrt(n)-sqrt(c); float m=exp(-dot(e,e)*900.)*.7; s+=n*m; w+=m; } c=s/w;
  float y=dot(c,vec3(.26,.68,.06)), b=1.+(g-1.)*(1.-smoothstep(.12,.75,sqrt(y)*1.05)); c*=b; c=sqrt(clamp(c,0.,1.)); float l=dot(c,vec3(.26,.68,.06)); c=mix(vec3(l),c,1.06); o=vec4(clamp(c,0.,1.),1.); }`;
let G = null;
function setup() {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  const prog = src => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, src]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); return { p, u: n => gl.getUniformLocation(p, n) }; };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); return { cv, gl, add: prog(ADD), end: prog(END) };
}
// Verschiebung zwischen zwei Bildern: erst grob über das ganze Bild, dann fein in der Mitte
const small = document.createElement('canvas'), sx = small.getContext('2d', { willReadFrequently: true });
function gray(src, x, y, w, h, W, H) { small.width = W; small.height = H; sx.drawImage(src, x, y, w, h, 0, 0, W, H); const d = sx.getImageData(0, 0, W, H).data, g = new Float32Array(W * H); let m = 0; for (let i = 0; i < g.length; i++) m += g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .6 + d[i * 4 + 2] * .1; m /= g.length; for (let i = 0; i < g.length; i++) g[i] -= m; return { g, W, H }; }
function offset(a, b, R, ox = 0, oy = 0) {
  const { W, H } = a, cost = (dx, dy) => { let s = 0, n = 0; for (let y = Math.max(0, -dy); y < Math.min(H, H - dy); y += 2) for (let x = Math.max(0, -dx); x < Math.min(W, W - dx); x += 2) { s += Math.abs(a.g[y * W + x] - b.g[(y + dy) * W + x + dx]); n++; } return s / (n || 1); }, C = new Map(), c = (x, y) => { const k = x * 1000 + y; if (!C.has(k)) C.set(k, cost(x, y)); return C.get(k); };
  let bx = Math.round(ox), by = Math.round(oy), best = c(bx, by); for (let st = R; st >= 1; st = st >> 1) for (let go = true; go;) { go = false; for (const [i, j] of [[st, 0], [-st, 0], [0, st], [0, -st], [st, st], [-st, -st], [st, -st], [-st, st]]) { const v = c(bx + i, by + j); if (v < best - 1e-6 && Math.abs(bx + i - ox) <= R * 2 && Math.abs(by + j - oy) <= R * 2) { best = v; bx += i; by += j; go = true; break; } } }
  const sub = (l, m, r) => { const d = l - 2 * m + r; return d > 1e-6 ? Math.max(-.5, Math.min(.5, (l - r) / (2 * d))) : 0; }; return { x: bx + sub(c(bx - 1, by), best, c(bx + 1, by)), y: by + sub(c(bx, by - 1), best, c(bx, by + 1)) };
}
// v: Video, w × h: seine Größe. lift: wie viel vom Aufhellen hier passiert, den Rest macht dann die Automatik. Ergebnis: Canvas mit dem fertigen Bild oder null, wenn das Gerät es nicht kann
export async function merge(v, w, h, { n = 9, lift = 1, alive = () => true, each } = {}) {
  G ??= setup() || false; if (!G) return null; const { cv, gl, add, end } = G, k = Math.min(1, 2880 / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k); cv.width = W; cv.height = H;
  const frame = document.createElement('canvas'); frame.width = W; frame.height = H; const fx = frame.getContext('2d'), tex = mip => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, mip ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
  const R = tex(true), T = tex(true), S = tex(false), fb = gl.createFramebuffer(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, S, 0);
  const done = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (const t of [R, T, S]) gl.deleteTexture(t); gl.deleteFramebuffer(fb); frame.width = 1; };
  try {
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { G = false; return null; }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(add.p); gl.uniform1i(add.u('T'), 0); gl.uniform1i(add.u('R'), 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R); gl.activeTexture(gl.TEXTURE0);
    const cw = 160, ch = Math.round(160 * H / W), q = Math.round(Math.min(W, H) * .5), f = 224; let A, a, mean = 0, black = 0, peak = 1, last = -1;
    for (let i = 0; i < n && alive(); i++) {
      for (let t = 0; t < 12 && v.currentTime === last; t++) await new Promise(r => setTimeout(r, 12)); last = v.currentTime; fx.drawImage(v, 0, 0, W, H); const B = gray(frame, 0, 0, W, H, cw, ch), b = gray(frame, (W - q) / 2, (H - q) / 2, q, q, f, f); let d = { x: 0, y: 0 };
      if (!i) { A = B; a = b; const g = sx.getImageData(0, 0, f, f).data, Y = []; for (let j = 0; j < g.length; j += 16) Y.push((g[j] * .3 + g[j + 1] * .6 + g[j + 2] * .1) / 255); Y.sort((p, r) => p - r); black = Math.min(.1, Y[Y.length * .02 | 0]) * .85; mean = Y.reduce((p, r) => p + r, 0) / Y.length - black; peak = Y[Y.length * .94 | 0]; } else { const c = offset(A, B, 4), s = (W / cw) / (q / f), e = offset(a, b, 4, c.x * s, c.y * s); d = { x: e.x * q / f / W, y: e.y * q / f / H }; }
      gl.bindTexture(gl.TEXTURE_2D, i ? T : R); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame); gl.generateMipmap(gl.TEXTURE_2D); gl.uniform2f(add.u('d'), d.x, d.y); gl.uniform1f(add.u('first'), i ? 0 : 1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); each?.((i + 1) / n); await new Promise(r => setTimeout(r, 24));
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(end.p); gl.bindTexture(gl.TEXTURE_2D, S); gl.uniform1i(end.u('T'), 0); gl.uniform1f(end.u('k'), lift ? black * black : 0); gl.uniform1f(end.u('g'), Math.min(6.5, Math.max(1, Math.min((.36 / Math.max(.03, mean)) ** 1.4, (.8 / Math.max(.05, peak)) ** 2))) ** lift); gl.uniform2f(end.u('px'), 1 / W, 1 / H); gl.drawArrays(gl.TRIANGLES, 0, 3); return cv;
  } catch (e) { console.warn('Nacht', e); G = false; return null; } finally { done(); }
}
export const free = () => { if (G) G.cv.width = G.cv.height = 1; };
