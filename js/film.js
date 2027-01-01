// Stile, Regler, Effekte und Rahmen. Entwickelt wird auf der Grafikkarte (WebGL 2).
import { Schaerfe } from './schaerfe.js';
const F = (id, name, iso, note, o) => ({ id, name, iso, note, con: 0, fade: 0, sat: 1, warm: 0, tint: 0, sh: [0, 0, 0], hi: [0, 0, 0], bw: 0, grain: 0, hal: 0, vig: 0, dust: 0, ...o });
export const FILMS = [
  F('natur', 'Standard', '', 'Wie gesehen', {}),
  F('kueste', 'Küste', 200, 'Klare Luft, tiefes Blau', { con: .12, sat: 1.1, warm: -.05, sh: [-.03, .0, .05], hi: [.03, .02, -.02], grain: .14, hal: .1 }),
  F('hafen', 'Hafen', 200, 'Gedämpft, Petrol in den Schatten', { con: .05, sat: .84, warm: -.06, tint: -.02, sh: [-.03, .02, .035], hi: [.03, .015, -.01], fade: .14, grain: .16, vig: .1 }),
  F('daemmer', 'Dämmerung', 400, 'Warmes Orange, kühler Himmel', { con: .07, sat: 1.04, warm: .03, tint: .02, sh: [.022, .006, -.006], hi: [-.008, .0, .024], fade: .13, grain: .1, vig: .08 }),
  F('honig', 'Honig', 400, 'Warme Haut, goldener Rand', { con: .06, sat: 1.02, warm: .2, tint: .03, sh: [.03, .005, -.02], hi: [.05, .02, -.05], fade: .12, grain: .24, hal: .22, vig: .12 }),
  F('pfirsich', 'Pfirsich', 160, 'Weich, hell, für Porträts', { con: -.08, sat: .92, warm: .09, tint: .05, sh: [.03, .01, .03], hi: [.03, .01, .0], fade: .2, grain: .12, hal: .16 }),
  F('ahorn', 'Ahorn', 64, 'Sattes Rot, harte Schatten', { con: .24, sat: 1.24, warm: .08, sh: [-.01, -.02, -.01], hi: [.04, .01, -.04], grain: .1, vig: .2 }),
  F('linde', 'Linde', 400, 'Kühle Schatten, sanftes Grün', { con: .04, sat: .86, warm: -.03, tint: -.09, sh: [-.03, .04, .02], hi: [.03, .03, -.02], fade: .16, grain: .24 }),
  F('nacht', 'Nachtzug', 800, 'Lichter glühen rot', { con: .1, sat: 1.05, warm: -.2, tint: .03, sh: [-.02, .02, .06], hi: [.04, .0, -.01], fade: .1, grain: .4, hal: .75, vig: .16 }),
  F('dachboden', 'Dachboden', 100, 'Jahre im Karton gelegen', { con: -.12, sat: .7, warm: .26, tint: .05, sh: [.08, .03, .04], hi: [.02, .0, -.08], fade: .42, grain: .34, vig: .24, dust: .5 }),
  F('asche', 'Asche', 400, 'Schwarzweiß, weich', { bw: 1, con: .1, fade: .14, grain: .36, sh: [.005, 0, -.005], hi: [.01, .005, -.01] }),
  F('kohle', 'Kohle', 3200, 'Schwarzweiß, hart', { bw: 1, con: .46, grain: .72, vig: .3 }),
];
export const film = id => FILMS.find(f => f.id === id) || FILMS[0];
export const LOOK0 = { film: 'natur', str: 1, exp: 0, con: 0, hi: 0, lo: 0, warm: 0, tint: 0, sat: 0, sharp: 0, pop: 0, grain: 0, leak: 0, dust: 0, hal: 0, vig: 0, fade: 0, frame: 'keiner', text: '', date: false, seed: 1, f: 0, fd: .8 };
export const SLIDERS = {
  anpassen: [['exp', 'Belichtung', -1, 1], ['con', 'Kontrast', -1, 1], ['hi', 'Lichter', -1, 1], ['lo', 'Schatten', -1, 1], ['warm', 'Wärme', -1, 1], ['tint', 'Tönung', -1, 1], ['sat', 'Sättigung', -1, 1], ['sharp', 'Schärfe', 0, 1], ['pop', 'Motiv betonen', 0, 1], ['fade', 'Verblassen', 0, 1]],
  effekte: [['grain', 'Korn', 0, 1], ['leak', 'Lichtleck', 0, 1], ['hal', 'Glühen', 0, 1], ['dust', 'Staub', 0, 1], ['vig', 'Vignette', 0, 1]],
};
// Jeder Look steckt schon in den Reglern: Ein Regler zeigt Look plus eigene Änderung, gespeichert wird nur die Änderung.
const PART = { con: .8, warm: .6, tint: .8, fade: 1, grain: 1, hal: 1, dust: 1, vig: 1 }, cap = (v, a, b) => Math.min(b, Math.max(a, v));
const ofLook = (k, id) => id in PART ? film(k.film)[id] * k.str / PART[id] : 0, lookSat = k => 1 + (film(k.film).sat - 1) * k.str;
export const read = (k, [id, , a, b]) => cap(id === 'sat' ? (1 + k.sat) * lookSat(k) - 1 : (k[id] || 0) + ofLook(k, id), a, b);
export const write = (k, [id], v) => { k[id] = id === 'sat' ? (1 + v) / lookSat(k) - 1 : v - ofLook(k, id); };
export const FRAMES = [['keiner', 'Keiner'], ['buetten', 'Büttenrand'], ['weiss', 'Weiß'], ['sofort', 'Sofortbild'], ['negativ', 'Negativ'], ['streifen', 'Filmstreifen']];

const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p*.5+.5; v.y=1.-v.y; gl_Position=vec4(p,0,1); }`;
const FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D T;
uniform vec4 crop; uniform vec2 src, res; uniform float rot, flip;
uniform float exp_, con, hiA, loA, warm, tint, sat, grain, leak, dust, hal, vig, fade, bw, seed, shp, pop;
uniform vec3 sh, hi; uniform vec4 sub;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)+seed*.137); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float lum(vec3 c){ return dot(c,vec3(.2627,.678,.0593)); }
vec2 uvOf(vec2 q){ vec2 d=(q-.5); if(flip>.5) d.x=-d.x; d*=crop.zw*src; float c=cos(rot),s=sin(rot); d=vec2(c*d.x-s*d.y,s*d.x+c*d.y); return crop.xy+crop.zw*.5+d/src; }
void main(){
  vec2 uv=uvOf(v); vec3 c=texture(T,uv).rgb;
  if(shp>.001){ // Schärfe: feine Kanten betonen, Rauschen in Ruhe lassen
    vec2 k=max(vec2(1.),crop.zw*src/1500.)/src; float a=lum(c),b=lum(texture(T,uv+k).rgb)+lum(texture(T,uv-k).rgb)+lum(texture(T,uv+vec2(k.x,-k.y)).rgb)+lum(texture(T,uv+vec2(-k.x,k.y)).rgb), e=a-b*.25;
    c=max(c+sign(e)*min(max(abs(e)-.008,0.),.09)*shp*2.4,0.); }
  float M=0.; if(pop>.001){ // Motiv betonen: weicher Fleck ums Motiv, darin mehr Zeichnung
    vec2 a=pow(abs(uv-sub.xy)/sub.zw,vec2(2.6)); M=1.-smoothstep(.6,1.9,pow(a.x+a.y,1./2.6));
    float w=0., lod=log2(max(1.,crop.z*src.x/120.)); for(int i=0;i<8;i++){ float t=float(i)*2.39996, r=.012+.0045*float(i); w+=lum(textureLod(T,uvOf(v+vec2(cos(t),sin(t)*res.x/res.y)*r),lod).rgb); } w*=.125;
    float y=lum(c), e=clamp(y-w,-.14,.14); c*=max(0.,1.+e*pop*M*.55*smoothstep(0.,.2,y)*(1.-smoothstep(.75,1.,y))/max(y,.12)); }
  vec3 L=pow(c,vec3(2.2));
  if(hal>.001){ vec3 g=vec3(0); float w=0.; float lod=log2(max(1.,crop.z*src.x/220.));
    for(int i=0;i<16;i++){ float a=float(i)*2.39996, r=sqrt(float(i)+.5)*.011; vec2 k=vec2(cos(a),sin(a))*r; k.y*=res.x/res.y; vec3 t=textureLod(T,uvOf(v+k),lod).rgb; float m=smoothstep(.62,1.,lum(t)); g+=t*m; w+=1.; }
    g/=w; L+=g*g*vec3(1.,.3,.1)*hal*.95; }
  L*=exp2(exp_*1.6+pop*(M*.8-.36));
  L*=vec3(1.+warm*.42,1.+warm*.05-tint*.16,1.-warm*.42+tint*.06);
  L=mix(L,1.-exp(-L*1.35),smoothstep(.55,1.6,lum(L))*.85);
  c=pow(max(L,0.),vec3(1./2.2));
  float y=lum(c);
  c+=hiA*.34*smoothstep(.45,1.,y)*(hiA>0.?1.-y*.6:1.)+loA*.34*(1.-smoothstep(0.,.55,y))*(loA>0.?y*1.9+.12:.9);
  c=clamp(c,0.,1.2);
  float k=con>0.?1.+con*1.25:1.+con*.6; c=(c-.46)*k+.46; c=mix(c,c*c*(3.-2.*c),max(con,0.)*.35);
  y=lum(clamp(c,0.,1.));
  c=mix(vec3(y),c,sat*(1.+pop*(M*.34-.22)));
  if(bw>.001){ float m=dot(clamp(c,0.,1.),vec3(.38,.5,.12)); c=mix(c,vec3(m),bw); }
  c+=sh*(1.-smoothstep(0.,.6,y))*1.4+hi*smoothstep(.35,1.,y)*1.2;
  c=mix(c,c*.78+vec3(.13,.118,.108),fade);
  vec2 q=(v-.5)*vec2(min(1.,res.x/res.y),min(1.,res.y/res.x));
  c*=1.-vig*1.5*smoothstep(.12,.62,dot(q,q)*2.2);
  vec2 u=v*res/max(res.x,res.y);
  if(leak>.001){ float a=seed*1.7; float side=step(.5,fract(seed*.37)); float e=side>.5?v.x:1.-v.x; float n=vn(vec2(v.y*2.2+a,a))*.6+vn(vec2(v.y*5.+a,2.))*.25;
    float b=smoothstep(.62*n+.12,0.,e-.02); float b2=smoothstep(.3,0.,abs(v.y-.15-fract(seed*.61)*.7+ (e-.3)*.25))*smoothstep(.9,.1,e)*.35;
    vec3 col=mix(vec3(1.,.22,.05),vec3(1.,.78,.35),pow(b,1.6))*b+vec3(1.,.35,.15)*b2; c=1.-(1.-clamp(c,0.,1.))*(1.-clamp(col*leak,0.,1.)); }
  if(dust>.001){ float d=0.; for(int i=0;i<3;i++){ float s=18.+float(i)*26.; vec2 g=u*s, id=floor(g); float r=h1(id+float(i)*7.3); if(r>1.-dust*.11){ vec2 f=fract(g)-.5-(vec2(h1(id+1.7),h1(id+4.1))-.5)*.6; float an=r*90.; f=mat2(cos(an),-sin(an),sin(an),cos(an))*f; f.x*=r>1.-dust*.03?.25:1.; d=max(d,smoothstep(.07,.02,length(f+vec2(0.,f.x*f.x*2.)))); } }
    float sx=h1(vec2(floor(u.x*140.),3.)); float ln=step(1.-dust*.012,sx)*smoothstep(.5,.15,abs(fract(u.x*140.)-.5))*step(.35,vn(vec2(sx*99.,u.y*5.))); c=mix(c,vec3(.93,.9,.84),clamp(d*.85+ln*.3,0.,1.)); }
  if(grain>.001){ vec2 g=u*1150.; float n=(vn(g)+vn(g*1.9+31.)*.7+h1(floor(g*1.3))*.5)/2.2-.5; float yy=lum(clamp(c,0.,1.)); c+=n*grain*.36*(.35+1.*(1.-abs(yy*2.-1.)))*mix(vec3(1.),vec3(1.05,.95,1.1),1.-bw); }
  o=vec4(clamp(c,0.,1.),1.);
}`;

export class Lab {
  constructor() {
    this.cv = document.createElement('canvas');
    const gl = this.gl = this.cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false });
    if (!gl) throw new Error('webgl');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const P = this.P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(P, 0, 'p'); gl.linkProgram(P); gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; for (let i = 0, n = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(P, i).name; this.u[q] = gl.getUniformLocation(P, q); }
    this.max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)); this.tex = gl.createTexture();
  }
  // img: Bild oder Canvas
  source(img) {
    const gl = this.gl; let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, s = Math.min(1, this.max / Math.max(w, h));
    if (s < 1) { const c = document.createElement('canvas'); c.width = w = Math.round(w * s); c.height = h = Math.round(h * s); c.getContext('2d').drawImage(img, 0, 0, w, h); img = c; }
    gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.w = w; this.h = h; this.key = '';
  }
  free() { this.sf?.free(); this.key = ''; } // Zwischenbilder der Unschärfe sind in voller Größe schwer
  // shot: {crop, rot, flip, look}; long: lange Kante in Pixeln
  render(shot, long) {
    const { gl, u } = this, c = shot.crop, k = shot.look, f = film(k.film), s = k.str;
    const pw = c.w * this.w, ph = c.h * this.h, q = Math.min(1, long / Math.max(pw, ph));
    const W = Math.max(2, Math.round(pw * q)), H = Math.max(2, Math.round(ph * q));
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
    let tex = this.tex; if (k.f && shot.tiefe && k.soft !== 0) { // Porträt: erst die Unschärfe, dann der Film. Gleiche Werte werden nicht neu gerechnet.
      const key = [k.f, k.fd, k.soft].join(); if (this.key !== key || this.deep !== shot.tiefe) { this.sf ??= new Schaerfe(gl); this.soft = this.sf.run(this.tex, this.w, this.h, shot.tiefe, k.f, k.fd, !!k.live, k.soft ?? 1); this.key = key; this.deep = shot.tiefe; } tex = this.soft;
    }
    gl.viewport(0, 0, W, H); gl.useProgram(this.P); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform4f(u.crop, c.x, c.y, c.w, c.h); gl.uniform2f(u.src, this.w, this.h); gl.uniform2f(u.res, W, H);
    const n = (a, v) => gl.uniform1f(u[a], v);
    n('rot', (shot.rot || 0) * Math.PI / 180); n('flip', shot.flip ? 1 : 0);
    n('exp_', k.exp); n('shp', k.sharp || 0); const z = shot.sub; n('pop', z ? k.pop || 0 : 0); if (z) gl.uniform4f(u.sub, z.x + z.w / 2, z.y + z.h / 2, z.w / 2, z.h / 2); n('con', k.con * .8 + f.con * s); n('hiA', k.hi); n('loA', k.lo); n('warm', k.warm * .6 + f.warm * s); n('tint', k.tint * .8 + f.tint * s);
    n('sat', Math.max(0, (1 + k.sat) * (1 + (f.sat - 1) * s))); n('bw', f.bw * s); n('grain', cap(k.grain + f.grain * s, 0, 1.3)); n('leak', k.leak); n('dust', cap(k.dust + f.dust * s, 0, 1));
    n('hal', cap(k.hal + f.hal * s, 0, 2)); n('vig', cap(k.vig + f.vig * s, 0, 2)); n('fade', cap(k.fade + f.fade * s, 0, 1)); n('seed', k.seed);
    gl.uniform3f(u.sh, ...f.sh.map(v => v * s)); gl.uniform3f(u.hi, ...f.hi.map(v => v * s));
    gl.drawArrays(gl.TRIANGLES, 0, 3); return this.cv;
  }
}

// Ein gemeinsames Labor für Vorschaubilder, Fotoansicht und Bearbeiten
let lab = null; export const shared = () => lab ??= new Lab();

export const load = blob => new Promise((ok, no) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 4000); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('Bild')); }; i.src = u; });
export const shrink = (img, max) => { const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c; };
// Kleines Bild für die Mediathek, mit Stil, Belichtung und Rahmen. Ohne WebGL eben ohne.
export async function thumbOf(s, src) {
  let c; try { const l = shared(); l.source(shrink(src, 1100)); c = mount(l.render(s, 480), s); } catch (e) { console.warn('Vorschau', e); const w = s.crop.w * src.width, h = s.crop.h * src.height, k = Math.min(1, 480 / Math.max(w, h)); c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, s.crop.x * src.width, s.crop.y * src.height, w, h, 0, 0, c.width, c.height); }
  return { blob: await toBlob(c, .86), canvas: c };
}

// Rahmen um das entwickelte Bild. Alles relativ zur kurzen Kante, damit Vorschau und Export gleich aussehen.
export function mount(img, shot, out = document.createElement('canvas')) {
  const k = shot.look, w = img.width, h = img.height, m = Math.min(w, h), x = out.getContext('2d');
  const set = (W, H) => { out.width = Math.round(W); out.height = Math.round(H); };
  const serif = s => `${s}px "Instrument Serif", "Times New Roman", serif`, txt = (k.text || '').trim();
  const date = new Date(shot.ts), two = n => String(n).padStart(2, '0');
  const fit = (t, size, max) => { x.font = serif(size); const r = x.measureText(t).width; if (r > max) x.font = serif(size * max / r); };
  let ix = 0, iy = 0;
  if (k.frame === 'weiss') {
    const b = m * .055, foot = txt ? m * .1 : 0; set(w + 2 * b, h + 2 * b + foot); x.fillStyle = '#fbf9f4'; x.fillRect(0, 0, out.width, out.height); ix = iy = b;
    if (txt) { x.fillStyle = '#1b1915'; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(txt, m * .065, w); x.fillText(txt, out.width / 2, h + b + (foot + b) / 2); }
  } else if (k.frame === 'sofort') {
    const b = m * .06, foot = m * .24; set(w + 2 * b, h + b + foot); x.fillStyle = '#fbf9f4'; x.fillRect(0, 0, out.width, out.height); ix = iy = b;
    if (txt) { x.fillStyle = '#1b1915'; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(txt, m * .105, w * .94); x.fillText(txt, out.width / 2, h + b + foot * .48); }
  } else if (k.frame === 'negativ') {
    const p = m * .035, b = m * .04; set(w + 2 * (p + b), h + 2 * (p + b)); x.fillStyle = '#f4f0e6'; x.fillRect(0, 0, out.width, out.height); x.fillStyle = '#12100d';
    const W = w + 2 * b, H = h + 2 * b, j = m * .006, r = i => (Math.sin(i * 12.9898 + k.seed * 78.233) * 43758.5453 % 1) * j; let i = 1;
    x.beginPath(); x.moveTo(p, p); for (let t = 0; t <= 1; t += .04) x.lineTo(p + W * t, p + r(i++)); for (let t = 0; t <= 1; t += .03) x.lineTo(p + W + r(i++), p + H * t); for (let t = 1; t >= 0; t -= .04) x.lineTo(p + W * t, p + H + r(i++)); for (let t = 1; t >= 0; t -= .03) x.lineTo(p + r(i++), p + H * t); x.closePath(); x.fill();
    x.beginPath(); const nx = p + W * .56, nw = m * .09; x.moveTo(nx, p + j); x.lineTo(nx + nw * .18, p - p * .45); x.lineTo(nx + nw * .82, p - p * .45); x.lineTo(nx + nw, p + j); x.fill(); // Kerbe im Planfilm
    ix = iy = p + b;
  } else if (k.frame === 'streifen') {
    const upright = h >= w, e = m * .15, g = m * .035; set(upright ? w + 2 * e : w + 2 * g, upright ? h + 2 * g : h + 2 * e); x.fillStyle = '#14110d'; x.fillRect(0, 0, out.width, out.height); ix = upright ? e : g; iy = upright ? g : e;
    const len = upright ? out.height : out.width, n = Math.round(len / (m * .118)), st = len / n, hw = m * .052, hh = m * .066; x.fillStyle = '#f1ece3';
    for (let i = 0; i < n; i++) for (const s of [0, 1]) { const a = st * (i + .5) - hw / 2, b = s ? (upright ? out.width : out.height) - e * .58 - hh / 2 + m * .008 : e * .58 - hh / 2 - m * .008; x.beginPath(); upright ? x.roundRect(b, a, hh, hw, m * .012) : x.roundRect(a, b, hw, hh, m * .012); x.fill(); }
    const f = film(k.film), lab = `${f.name.toUpperCase()} ${f.iso || ''}`.trim(); x.save(); x.fillStyle = '#e9a84c'; x.font = `600 ${m * .024}px Inter, sans-serif`; x.textBaseline = 'middle';
    if (upright) { x.translate(e * .13, out.height * .12); x.rotate(Math.PI / 2); } else x.translate(out.width * .08, e * .13);
    x.fillText(lab, 0, 0); x.fillText(`${(Math.round(k.seed * 7) % 36) + 1}A`, len * .5, 0); x.restore();
  } else if (k.frame === 'buetten') { ix = iy = m * .006; set(w + 2 * ix, h + 2 * iy); } else set(w, h);
  x.drawImage(img, ix, iy, w, h);
  if (k.frame === 'buetten') deckle(x, out.width, out.height, m, k.seed);
  if (k.date) { const t = `${two(date.getDate())}.${two(date.getMonth() + 1)}. ’${two(date.getFullYear() % 100)}`; x.save(); x.font = `700 ${m * .042}px "Courier Prime", "Courier New", monospace`; x.textAlign = 'right'; x.textBaseline = 'alphabetic'; x.shadowColor = '#ff5a1f'; x.shadowBlur = m * .018; x.fillStyle = '#ffb066'; x.fillText(t, ix + w - m * .045, iy + h - m * .05); x.restore(); }
  return out;
}

// Dünner weißer Rand, innen ungleichmäßig wie handgeschöpftes Papier
function deckle(x, W, H, m, seed) {
  const r = i => { const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; return v - Math.floor(v); }, soft = t => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return r(i) * (1 - u) + r(i + 1) * u; };
  const wave = (s, o) => m * (.0062 + .0024 * soft(s / (m * .045) + o * 97) + .0016 * soft(s / (m * .009) + o * 41)), st = m * .002, e = m * .0085, P = []; // e: Abstand an den Ecken
  for (let a = e; a < W - e; a += st) P.push([a, wave(a, 1)]); for (let a = e; a < H - e; a += st) P.push([W - wave(a, 2), a]); for (let a = W - e; a > e; a -= st) P.push([a, H - wave(a, 3)]); for (let a = H - e; a > e; a -= st) P.push([wave(a, 4), a]);
  x.save(); x.beginPath(); x.rect(0, 0, W, H); P.forEach(([a, b], i) => i ? x.lineTo(cap(a, 0, W), cap(b, 0, H)) : x.moveTo(a, b)); x.closePath();
  x.shadowColor = '#0005'; x.shadowBlur = m * .004; x.fillStyle = '#f6f4f0'; x.fill('evenodd'); x.restore();
}

export const toBlob = (c, q = .93) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/jpeg', q));
