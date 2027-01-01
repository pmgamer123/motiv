// Unschärfe wie bei einem lichtstarken Objektiv, aus Bild und Tiefe. Läuft auf der Grafikkarte, im Livebild wie im Foto.
export const BLENDEN = [1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16];
const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0,1); }`;
const HEAD = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D T, Z; uniform vec2 zs, asp; uniform float lodZ, lodT, A, fd, bl;
float coc(float d){ return A*clamp((abs(d-fd)-.045)*2.3,0.,1.); }
`;
// Die grobe Tiefe an den Kanten des scharfen Bildes ausrichten
const REFINE = HEAD + `void main(){ vec3 c=textureLod(T,v,lodT).rgb; vec2 p=v*zs-.5, b=floor(p); float s=0.,w=1e-5;
  for(int j=-1;j<3;j++) for(int i=-1;i<3;i++){ vec2 n=b+vec2(i,j), q=(n+.5)/zs, r=n-p; vec3 k=c-textureLod(T,q,lodZ).rgb; float g=exp(-dot(r,r)*.55-dot(k,k)*70.); s+=g*texture(Z,q).r; w+=g; }
  float d=mix(texture(Z,v).r,s/w,smoothstep(1e-4,2e-2,w)); o=vec4(d,coc(d)/max(A,1e-4),0.,1.); }`;
// Kreisförmig einsammeln, was an dieser Stelle hell hineinleuchtet. Scharfes strahlt nicht in den Hintergrund.
const BLUR = HEAD + `const int N=NN; vec3 lin(vec3 c){ return c*c; }
void main(){ vec2 z=texture(Z,v).rg; float cs=z.g*A, near=textureLod(Z,v,lodZ).g*A*1.35, R=clamp(max(cs,near),0.,A); vec3 c=lin(texture(T,v).rgb); vec3 sum=c; float tot=1., over=0.;
  if(R*bl<.4){ o=vec4(sqrt(c),0.); return; }
  float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, e=.6/bl, lod=max(0.,lodT+log2(max(1.,R*bl*1.6/sqrt(float(N)))));
  for(int i=1;i<N;i++){ float r=sqrt(float(i)/float(N))*R, a=a0+float(i)*2.39996; vec2 q=v+vec2(cos(a),sin(a))*r*asp; vec2 zq=texture(Z,q).rg; float ss=zq.g*A; bool front=zq.r>z.r+.03; if(!front) ss=min(ss,cs*1.6);
    vec3 s=lin(textureLod(T,q,lod).rgb); float m=smoothstep(r-e,r+e,ss); if(front) over+=m; float g=1.+3.*smoothstep(.6,1.,max(s.r,max(s.g,s.b)))*m; sum+=mix(sum/tot,s,m)*g; tot+=g; } // Lichter zählen mehr, so entstehen helle Scheiben, ohne dass Flächen ausbleichen
  o=vec4(sqrt(min(sum/tot,1.)),clamp(over/float(N)*2.2,0.,1.)); }`;
const MIX = HEAD + `uniform sampler2D B; void main(){ vec4 b=texture(B,v); float k=max(smoothstep(.35,1.5,texture(Z,v).g*A*bl),b.a); o=vec4(mix(texture(T,v).rgb,b.rgb,k),1.); }`;

export class Schaerfe {
  constructor(gl) { this.gl = gl; this.P = {}; this.F = {}; this.fb = gl.createFramebuffer(); }
  prog(n, src) {
    const gl = this.gl; if (this.P[n]) return this.P[n]; const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, src)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); const u = {}; for (const k of ['T', 'Z', 'B', 'zs', 'asp', 'lodZ', 'lodT', 'A', 'fd', 'bl']) u[k] = gl.getUniformLocation(p, k); return this.P[n] = { p, u };
  }
  free() { const gl = this.gl; for (const f of Object.values(this.F)) gl.deleteTexture(f.t); this.F = {}; }
  target(n, w, h, mip) { const gl = this.gl; let f = this.F[n]; if (!f || f.w !== w || f.h !== h) { if (f) gl.deleteTexture(f.t); f = this.F[n] = { t: gl.createTexture(), w, h }; gl.bindTexture(gl.TEXTURE_2D, f.t); gl.texStorage2D(gl.TEXTURE_2D, mip ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1, gl.RGBA8, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); } return f; }
  // tex: Bild mit Verkleinerungsstufen, w × h. t: Tiefe. f: Blende. fd: scharfe Ebene 0..1. Ergebnis: neue Textur in gleicher Größe.
  run(tex, w, h, t, f, fd, live = false, force = 1) {
    const gl = this.gl, L = Math.max(w, h), S = Math.min(w, h), A = .031 * (1.4 / f) ** .85 * force, fit = m => { const k = Math.min(1, m / L); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))]; };
    if (this.t !== t) { this.t = t; if (!this.Z || this.Z.w !== t.w || this.Z.h !== t.h) { if (this.Z) gl.deleteTexture(this.Z.t); this.Z = { t: gl.createTexture(), w: t.w, h: t.h }; } gl.bindTexture(gl.TEXTURE_2D, this.Z.t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, t.w, t.h, 0, gl.RED, gl.UNSIGNED_BYTE, t.d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
    const z = this.target('z', ...fit(live ? 480 : 1400), true), b = this.target('b', ...fit(live ? 480 : 1400), false), out = this.target('o', w, h, true);
    const pass = (q, to, Zt, lodZ, lodT, Bt) => { gl.useProgram(q.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to.t, 0); gl.viewport(0, 0, to.w, to.h); [[tex, 'T'], [Zt, 'Z'], ...(Bt ? [[Bt, 'B']] : [])].forEach(([x, n], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(q.u[n], i); }); gl.activeTexture(gl.TEXTURE0); gl.uniform2f(q.u.zs, t.w, t.h); gl.uniform2f(q.u.asp, S / w, S / h); gl.uniform1f(q.u.lodZ, lodZ); gl.uniform1f(q.u.lodT, lodT); gl.uniform1f(q.u.A, A); gl.uniform1f(q.u.fd, fd); gl.uniform1f(q.u.bl, Math.min(b.w, b.h)); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const N = live ? 34 : 110; pass(this.prog('r', REFINE), z, this.Z.t, Math.log2(w / t.w), Math.max(0, Math.log2(w / z.w))); gl.bindTexture(gl.TEXTURE_2D, z.t); gl.generateMipmap(gl.TEXTURE_2D);
    pass(this.prog('b' + N, BLUR.replace('NN', N)), b, z.t, Math.max(0, Math.log2(A * Math.min(z.w, z.h) * .9)), Math.max(0, Math.log2(w / b.w))); pass(this.prog('m', MIX), out, z.t, 0, 0, b.t);
    gl.bindTexture(gl.TEXTURE_2D, out.t); gl.generateMipmap(gl.TEXTURE_2D); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return out.t;
  }
}
