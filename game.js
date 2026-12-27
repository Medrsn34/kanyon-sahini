/* Kanyon Şahini - oyun kodu. Three.js r160 gerekir (three.min.js).
   Konumlar: s = nehir boyunca mesafe, ox = nehir ortasından yana kayma. Dünya: x = cx(s)+ox, z = -s. */
'use strict';
{
const $ = id => document.getElementById(id), V3 = THREE.Vector3;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const C = h => new THREE.Color(h);

/* ---------- Kayıt ---------- */
const KEY = 'kanyon-sahini-1';
let save = { sec: 1, gold: 0, up: [0, 0, 0, 0], best: 0, mute: false, gfx: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
if (window.claude?.hot?.data?.save) Object.assign(save, window.claude.hot.data.save);
window.claude?.hot?.snapshot?.(() => ({ save }));
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

/* ---------- Sektörler (renkler doğrusal uzayda kullanılır) ---------- */
const BIOMES = [
  { name: 'Gün Batımı Geçidi', sun: [.19, .17, -1], sunC: '#ffb066', sunI: 3.4, top: '#2c4f86', hor: '#dd8558', fog: .00115, rockA: '#8a4f34', rockB: '#d08a5a', grass: '#4d5a2a', snow: 0, wall: 58, far: 70, water: '#0f3a44', trees: 1, city: 0, cloud: 12, cloudC: '#ffc7a0', exp: 1.0 },
  { name: 'Işıklı Şehir', sun: [-.17, .1, -1], sunC: '#ff8a5c', sunI: 1.5, top: '#0b1a40', hor: '#4b4f86', fog: .0012, rockA: '#2c2a3c', rockB: '#554a62', grass: '#1f2c30', snow: 0, wall: 40, far: 60, water: '#071a30', trees: .25, city: 1, cloud: 10, cloudC: '#7f7fae', exp: 1.15 },
  { name: 'Fırtına Boğazı', sun: [.18, .3, -1], sunC: '#cfe0e6', sunI: 1.7, top: '#26343f', hor: '#7f95a0', fog: .0017, rockA: '#3d4548', rockB: '#78827f', grass: '#2f4034', snow: .15, wall: 70, far: 80, water: '#12333a', trees: 1, city: 0, cloud: 44, cloudC: '#8fa0aa', exp: 1.05, storm: 1 },
  { name: 'Buzul Koridoru', sun: [-.2, .24, -1], sunC: '#fff0d0', sunI: 3.2, top: '#2f74b8', hor: '#cfe4ee', fog: .0011, rockA: '#4e6274', rockB: '#93a8b5', grass: '#8fa6ae', snow: 1, wall: 74, far: 90, water: '#0c4a63', trees: .45, city: 0, cloud: 16, cloudC: '#f4fbff', exp: .82 }
];
let B = BIOMES[0], mode = 'menu';

/* ---------- Nehir ve arazi ---------- */
const cx = s => 34 * Math.sin(s * .0027) + 17 * Math.sin(s * .0061 + 1.3);
const hw = s => 36 + 7 * Math.sin(s * .0043 + .5);
const PATH = `float cx(float s){return 34.*sin(s*.0027)+17.*sin(s*.0061+1.3);} float hw(float s){return 36.+7.*sin(s*.0043+.5);}`;
const P = new Uint8Array(512), G = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
{ let r = 7; for (let i = 0; i < 256; i++) P[i] = i; for (let i = 255; i > 0; i--) { r = (r * 16807) % 2147483647; const j = r % (i + 1), t = P[i]; P[i] = P[j]; P[j] = t; } for (let i = 0; i < 256; i++) P[i + 256] = P[i]; }
function pn(x, y, per = 256) {
  const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const m = n => ((n % per) + per) % per, x0 = m(X) & 255, x1 = m(X + 1) & 255, y0 = m(Y) & 255, y1 = m(Y + 1) & 255;
  const g = (a, b, p, q) => { const k = G[P[P[a] + b] & 7]; return k[0] * p + k[1] * q; };
  return lerp(lerp(g(x0, y0, fx, fy), g(x1, y0, fx - 1, fy), u), lerp(g(x0, y1, fx, fy - 1), g(x1, y1, fx - 1, fy - 1), u), v);
}
function ridged(x, y, oct) { let a = .55, f = 1, sum = 0, w = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(pn(x * f, y * f)) * 1.7; n *= n; sum += n * a * w; w = clamp(n * 1.6, 0, 1); a *= .5; f *= 2.13; } return sum; }
function height(x, s, oct = 5) {
  const d = Math.abs(x - cx(s)) - hw(s);
  if (d < 0) return -9 * smooth(-d / 10) - .3;
  const r = ridged(x * .0085, s * .0085, oct), dd = B.city ? d - 125 : d;
  return 2 * Math.min(1, d / 5) + B.wall * (.25 + 1.05 * r) * smooth(dd / 52) + B.far * r * smooth((dd - 40) / 150);
}

/* ---------- Çizici ---------- */
const cv = $('cv');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
R.setClearColor(0, 0); R.autoClear = true;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(65, 1, .5, 4000);
const sunL = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x443322, .8);
scene.add(sunL, sunL.target, hemi);

/* Dokular: gürültü + 32 dalgalık su yüzeyi */
function dataTex(n, fn) { const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = fn(x / n, y / n); for (let i = 0; i < 4; i++) d[(y * n + x) * 4 + i] = clamp(c[i] * 255, 0, 255); } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }
const noiseT = dataTex(256, (u, v) => { let f = 0, r = 0, a = .5, p = 4; for (let i = 0; i < 5; i++) { const n = pn(u * p, v * p, p); f += n * a; r += (1 - Math.abs(n) * 2) * a; a *= .5; p *= 2; } return [.5 + f * .9, r * .9, .5 + pn(u * 32, v * 32, 32) * .7, 1]; });
const waves = []; for (let i = 0; i < 32; i++) { const k = 1 + Math.floor(Math.pow(i / 31, 1.4) * 22), a = rnd(-1.1, 1.1); waves.push([Math.round(Math.sin(a) * k), Math.round(Math.cos(a) * k) || 1, rnd(6.28), .55 / Math.pow(k, .72)]); }
const waveT = dataTex(256, (u, v) => { let sx = 0, sy = 0, h = 0; for (const w of waves) { const p = 6.28318 * (w[0] * u + w[1] * v) + w[2], c = Math.cos(p) * w[3]; sx += c * w[0]; sy += c * w[1]; h += Math.sin(p) * w[3]; } return [.5 + sx * .035, .5 + sy * .035, .5 + h * .12, 1]; });

const U = { uSun: { value: new V3() }, uTop: { value: C(0) }, uHor: { value: C(0) }, uSunC: { value: C(0) }, uFlash: { value: 0 }, uTime: { value: 0 }, uFog: { value: .001 }, uN: { value: noiseT } };
const SKY = `uniform vec3 uSun,uTop,uHor,uSunC;uniform float uFlash,uTime,uFog;uniform sampler2D uN;
vec3 skyB(vec3 d){float h=max(d.y,0.);vec3 c=mix(uHor,uTop,pow(clamp(h*1.7,0.,1.),.6));float s=max(dot(d,uSun),0.);
c+=uSunC*(pow(s,6.)*.055+pow(s,40.)*.2);return c+uFlash*vec3(.5,.6,.75);}
vec3 fogc(vec3 c,vec3 p){vec3 v=p-cameraPosition;float d=length(v);v/=d;float f=1.-exp(-pow(d*uFog,1.7));
f+=(1.-f)*exp(-max(p.y,0.)*.1)*(1.-exp(-d*.0018))*.4;return mix(c,skyB(vec3(v.x,max(v.y,.03),v.z)),clamp(f,0.,1.));}`;
const shader = (o, u = {}) => new THREE.ShaderMaterial({ ...o, uniforms: { ...U, ...u } });

/* Gökyüzü. Alfa 0 = gökyüzü; ışık huzmeleri bu maskeden üretilir */
const skyM = shader({ side: THREE.BackSide, depthWrite: false, depthTest: false,
  vertexShader: `varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
  fragmentShader: SKY + `varying vec3 d;uniform float uCov;void main(){vec3 v=normalize(d);vec3 c=skyB(v);float s=max(dot(v,uSun),0.);
  if(v.y>.0){vec2 q=v.xz/(v.y+.12);float n=texture2D(uN,q*.09+uTime*.0015).r*.65+texture2D(uN,q*.31-uTime*.002).r*.35;float m=smoothstep(uCov,uCov+.22,n)*smoothstep(0.,.12,v.y);
  vec3 cl=mix(uHor*.75,uTop*.9,.35)+uSunC*(.12+pow(s,5.)*.5)*(1.3-n);c=mix(c,cl,m*.8);}
  c+=uSunC*smoothstep(.99935,.9997,s)*9.;gl_FragColor=vec4(c,0.);}` }, { uCov: { value: .5 } });
const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), skyM); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

/* Arazi */
const terM = shader({
  vertexShader: `attribute float aSh;varying vec3 p,n;varying float sh;void main(){p=(modelMatrix*vec4(position,1.)).xyz;n=normal;sh=aSh;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader: SKY + `varying vec3 p,n;varying float sh;uniform vec3 uRa,uRb,uGr;uniform float uSnow,uCity;
  void main(){vec3 N=normalize(n);float st=1.-N.y;vec2 a=vec2(p.z,p.y*1.5)*.016,b=p.xz*.021;float k=smoothstep(.25,.6,st);
  vec3 t=mix(texture2D(uN,b).rgb,texture2D(uN,a).rgb,k),t2=mix(texture2D(uN,b*5.3).rgb,texture2D(uN,a*4.7).rgb,k);
  float gx=(mix(texture2D(uN,b*5.3+vec2(.006,0.)).g,texture2D(uN,a*4.7+vec2(.006,0.)).g,k)-t2.g),gy=(mix(texture2D(uN,b*5.3+vec2(0.,.006)).g,texture2D(uN,a*4.7+vec2(0.,.006)).g,k)-t2.g);
  N=normalize(N+mix(vec3(-gx,0.,-gy),vec3(0.,-gy,-gx),k)*2.4);
  float band=texture2D(uN,vec2(p.y*.021+t.r*.25,.37)).r;vec3 rock=mix(uRa,uRb,smoothstep(.3,.7,band*.6+t2.r*.4))*(.55+t2.g*.75);
  vec3 gr=uGr*(.6+t2.b*.8);float g=smoothstep(.5,.28,st+t.r*.25-.1)*smoothstep(1.2,3.5,p.y);vec3 c=mix(rock,gr,g);
  float sn=uSnow*smoothstep(.62,.35,st+t.r*.2-.1)*smoothstep(8.,30.,p.y+t.r*20.);c=mix(c,vec3(.8,.88,.95),sn);
  c=mix(c,uRb*.8,smoothstep(2.2,1.2,p.y)*.5);c*=mix(.45,1.,smoothstep(-.5,2.,p.y));
  if(uCity>.5&&p.y<4.){vec2 r=abs(fract(p.xz*.045)-.5);c=mix(vec3(.05,.05,.07),vec3(1.,.55,.25),smoothstep(.47,.5,max(r.x,r.y))*.55);}
  float dl=max(dot(N,uSun),0.);vec3 amb=mix(uHor*.32,uTop*.75+uHor*.22,N.y*.5+.5);
  vec3 o=c*(uSunC*dl*sh*1.15+amb*(.55+.45*sh)+uFlash*.5);gl_FragColor=vec4(fogc(o,p),1.);}` },
  { uRa: { value: C(0) }, uRb: { value: C(0) }, uGr: { value: C(0) }, uSnow: { value: 0 }, uCity: { value: 0 } });

/* Birleştirme yardımcısı */
function merge(list) { const g = new THREE.BufferGeometry(), A = { position: 3, normal: 3, uv: 2 }; list = list.map(q => q.index ? q.toNonIndexed() : q); for (const k in A) { const n = list.reduce((a, q) => a + q.attributes.position.count, 0), out = new Float32Array(n * A[k]); let o = 0; for (const q of list) { if (q.attributes[k]) out.set(q.attributes[k].array, o); o += q.attributes.position.count * A[k]; } g.setAttribute(k, new THREE.BufferAttribute(out, A[k])); } return g; }
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/* Ağaçlar */
const treeG = merge([new THREE.ConeGeometry(1.7, 3.6, 6, 1, true).translate(0, 2.4, 0), new THREE.ConeGeometry(1.25, 3, 6, 1, true).translate(0, 4.1, 0), new THREE.ConeGeometry(.8, 2.6, 5, 1, true).translate(0, 5.9, 0)]);
const treeM = shader({ side: THREE.DoubleSide,
  vertexShader: `varying vec3 p,n;varying float h,r;void main(){vec4 w=instanceMatrix*vec4(position,1.);r=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*43758.5);p=(modelMatrix*w).xyz;n=normalize(mat3(instanceMatrix)*normal);h=position.y/7.;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader: SKY + `varying vec3 p,n;varying float h,r;uniform vec3 uGr;uniform float uSnow;void main(){vec3 N=normalize(n);float t=texture2D(uN,p.xy*.21+p.z*.13).b;
  vec3 c=mix(uGr*vec3(.38,.6,.45),uGr*vec3(.95,1.05,.6),r*.6+t*.4)*(.3+h*.9);c=mix(c,vec3(.8,.88,.95),uSnow*smoothstep(.45,.75,h*.6+t*.5));
  float d=max(dot(N,uSun),0.)*.8+pow(max(dot(normalize(p-cameraPosition),uSun),0.),6.)*.7*h;
  vec3 o=c*(uSunC*d+uTop*.6+uHor*.35+uFlash*.4);gl_FragColor=vec4(fogc(o,p),1.);}` }, { uGr: terM.uniforms.uGr, uSnow: terM.uniforms.uSnow });

/* Şehir: pencerelerin arkasında derinliği olan odalar */
const cityG = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
const cityM = shader({
  vertexShader: `varying vec3 p,n,q,o;varying float r;void main(){vec3 sc=vec3(length(instanceMatrix[0]),length(instanceMatrix[1]),length(instanceMatrix[2]));q=position*sc;n=normal;p=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;r=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*43758.5);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader: SKY + `varying vec3 p,n,q;varying float r;float h2(vec2 a){return fract(sin(dot(a,vec2(27.1,61.7))+r*91.)*4375.5);}
  void main(){vec3 v=normalize(p-cameraPosition),c;vec3 base=mix(vec3(.05,.06,.1),vec3(.16,.12,.15),r);float dl=max(dot(n,uSun),0.);c=base*(uSunC*dl+uTop*1.2+uHor*.35);
  if(n.y<.5){vec2 uv=abs(n.x)>.5?q.zy:q.xy;vec3 rd=abs(n.x)>.5?vec3(v.z,v.y,-v.x*n.x):vec3(v.x,v.y,-v.z*n.z);vec2 S=uv/vec2(3.4,3.2),id=floor(S),f=fract(S);
   float dist=length(p-cameraPosition),wd=smoothstep(.1,.14,f.x)*smoothstep(.9,.86,f.x)*smoothstep(.2,.25,f.y)*smoothstep(.9,.86,f.y);
   float on=step(.5+.25*r,h2(id));vec3 lit=mix(vec3(1.,.62,.3),vec3(.6,.8,1.),step(.78,h2(id+9.)));
   rd.xy/=vec2(3.4,3.2);rd.z=max(rd.z,.05)/3.6;vec2 tx=(step(0.,rd.xy)-f)/rd.xy;float tz=1./rd.z,t=min(min(tx.x,tx.y),tz);vec3 hp=vec3(f+rd.xy*t,rd.z*t);
   float sh=t==tz?.95:(t==tx.y?(rd.y>0.?1.5:.5):.65);sh*=1.15-hp.z*.4;vec3 room=lit*sh*1.25;
   room=mix(room,lit*.9,smoothstep(200.,420.,dist));vec3 gl=skyB(reflect(v,n))*.35;c=mix(c,mix(gl,room+gl*.3,on),wd*mix(1.,.75,smoothstep(300.,700.,dist)));}
  else c+=vec3(.05);
  gl_FragColor=vec4(fogc(c,p),1.);}` });

/* Parçalar: 200 m'lik arazi dilimleri, havuzdan yeniden kullanılır */
const CL = 200, NC = 9, NX = 32, NZ = 24, TN = 260, BN = 64, chunks = [], M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), vA = new V3(), vB = new V3(), vC = new V3(), UP = new V3(0, 1, 0);
const idx = []; for (let e = 0; e < 2; e++) { const o = e * (NX + 1) * (NZ + 1); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = o + j * (NX + 1) + i, b = a + NX + 1; e ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1); } }
for (let i = 0; i < NC; i++) {
  const n = 2 * (NX + 1) * (NZ + 1), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSh', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setIndex(idx);
  const c = { k: -99, ter: new THREE.Mesh(g, terM), tr: new THREE.InstancedMesh(treeG, treeM, TN), ci: new THREE.InstancedMesh(cityG, cityM, BN) };
  for (const m of [c.ter, c.tr, c.ci]) { m.frustumCulled = false; scene.add(m); } chunks.push(c);
}
function buildChunk(c, k) {
  c.k = k; const g = c.ter.geometry, p = g.attributes.position.array, n = g.attributes.normal.array, a = g.attributes.aSh.array, s0 = k * CL, sun = U.uSun.value; let i = 0;
  for (let e = 0; e < 2; e++) for (let j = 0; j <= NZ; j++) { const s = s0 + j / NZ * CL, m = cx(s), w = hw(s);
    for (let q = 0; q <= NX; q++, i++) { const d = -7 + 300 * Math.pow(q / NX, 1.5), x = m + (e ? 1 : -1) * (w + d), h = height(x, s), hx = height(x + 2.5, s) - h, hs = height(x, s + 2.5) - h;
      p[i * 3] = x; p[i * 3 + 1] = h; p[i * 3 + 2] = -s; const l = 1 / Math.hypot(hx, 2.5, hs); n[i * 3] = -hx * l; n[i * 3 + 1] = 2.5 * l; n[i * 3 + 2] = hs * l;
      let sh = 1; for (let t = 1; t < 7; t++) { const r = t * t * 5 + 6, o = height(x + sun.x * r, s - sun.z * r, 2) - (h + 2 + sun.y * r); sh = Math.min(sh, clamp(1 - o / 9, 0, 1)); } a[i] = .12 + .88 * sh; } }
  for (const q of ['position', 'normal', 'aSh']) g.attributes[q].needsUpdate = true;
  let t = 0; const want = TN * B.trees;
  for (let f = 0; f < want * 3 && t < want; f++) { const s = s0 + rnd(CL), d = 5 + Math.pow(Math.random(), 1.6) * 120, x = cx(s) + (Math.random() < .5 ? -1 : 1) * (hw(s) + d), h = height(x, s), sl = Math.abs(height(x + 2, s) - h) + Math.abs(height(x, s + 2) - h);
    if (h < 1.8 || sl > 3.4 || (B.city && d < 118) || pn(x * .03, s * .03) < -.18) continue; const z = rnd(.8, 1.9); M4.compose(vA.set(x, h - .6, -s), Q4.setFromAxisAngle(UP, rnd(6)), vB.set(z, z * rnd(.9, 1.35), z)); c.tr.setMatrixAt(t++, M4); }
  c.tr.count = t; c.tr.instanceMatrix.needsUpdate = true; t = 0;
  if (B.city) for (let e = -1; e < 2; e += 2) for (let r = 0; r < 4; r++) for (let j = 0; j < 8; j++) { if (Math.random() < .12) continue; const s = s0 + (j + .5) * 25, d = 24 + r * 26, w = rnd(13, 20); M4.compose(vA.set(cx(s) + e * (hw(s) + d), 1.5, -s), Q4.identity(), vB.set(w, rnd(16, 38) + (Math.random() < .3 ? rnd(30, 85) : 0) + r * 9, rnd(13, 20))); c.ci.setMatrixAt(t++, M4); }
  c.ci.count = t; c.ci.instanceMatrix.needsUpdate = true;
}
function updateChunks(s, all) { const k0 = Math.floor((s - (mode === 'menu' ? 760 : 60)) / CL); let built = 0; for (let k = k0; k < k0 + NC; k++) { if (chunks.some(c => c.k === k)) continue; const c = chunks.find(c => c.k < k0 || c.k >= k0 + NC); if (c) { buildChunk(c, k); if (!all && ++built) return; } } }

/* Su: dalga dokusu + gökyüzü ve kanyon duvarı yansıması */
const watM = shader({
  vertexShader: `varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader: SKY + PATH + `varying vec3 p;uniform sampler2D uW;uniform vec3 uWc,uRa,uRb;uniform float uWall,uCity,uChop;uniform vec3 uJet;
  void main(){vec3 v=p-cameraPosition;float d=length(v);v/=d;vec2 q=p.xz;
  vec2 a=texture2D(uW,q*.011+uTime*vec2(.012,.03)).rg-.5,b=texture2D(uW,q*.037+uTime*vec2(-.025,.05)).rg-.5,e=texture2D(uW,q*.12+uTime*vec2(.03,.09)).rg-.5;
  vec2 sl=(a*1.1+b*.8+e*.5)*uChop/(1.+d*.0035);
  vec2 jd=q-uJet.xz;float wk=smoothstep(9.,3.,uJet.y)*exp(-abs(jd.x)*.22)*smoothstep(-2.,6.,jd.y)*exp(-max(jd.y,0.)*.02);sl+=vec2(sin(jd.x*2.+uTime*9.),cos(jd.y*.9))*wk*.3;
  vec3 N=normalize(vec3(-sl.x,1.,-sl.y));vec3 r=reflect(v,N);r.y=abs(r.y)+.01;
  float s=-p.z,x=p.x-cx(s),w=hw(s)+(uCity>.5?16.:26.);float sg=r.x<0.?-1.:1.;float t=clamp((sg*w-x)/r.x,1.,1400.);float s2=s-r.z*t;
  float n=texture2D(uN,vec2(s2*.0031,.2)).g,top=uWall*(.35+.9*n);float hy=r.y*t;vec3 c=skyB(r);
  float hit=smoothstep(top+7.,top-7.,hy);vec3 wc=mix(uRa,uRb,texture2D(uN,vec2(s2*.01,hy*.016)).r)*(uTop*.55+uHor*.32+uSunC*max(-sg*uSun.x,0.)*.6);
  if(uCity>.5){vec2 g=vec2(s2,hy)/vec2(4.,3.4);wc=vec3(.03,.035,.06)+vec3(1.,.6,.32)*mix(.38,step(.62,fract(sin(dot(floor(g),vec2(12.9,78.2)))*4375.5)),exp(-d*.012))*.4;}
  wc=mix(wc,skyB(vec3(r.x,.03,r.z)),1.-exp(-pow(t*uFog,1.7)));c=mix(c,wc,hit);
  float F=.03+.97*pow(1.-max(dot(-v,N),0.),5.);F=min(F*1.15,1.);float ed=smoothstep(hw(s)+3.,hw(s)-9.,abs(x));
  vec3 deep=uWc*(uTop+uHor*.7+uSunC*.12)*1.2;deep=mix(deep*2.2+uRb*.12,deep,ed);vec3 o=mix(deep,c,F);
  o+=uSunC*pow(max(dot(r,uSun),0.),420.)*4.*(1.-hit);
  float fo=(1.-ed)*smoothstep(.45,.75,texture2D(uN,q*.06+uTime*.02).r+.15*sin(uTime+x*.7))+wk*smoothstep(.35,.7,texture2D(uN,q*.13).r)*.8;
  o=mix(o,(uHor+uSunC*.4)*.75,clamp(fo,0.,1.)*.75);gl_FragColor=vec4(fogc(o,p),1.);}` },
  { uW: { value: waveT }, uWc: { value: C(0) }, uRa: terM.uniforms.uRa, uRb: terM.uniforms.uRb, uWall: { value: 50 }, uCity: terM.uniforms.uCity, uChop: { value: 1 }, uJet: { value: new V3() } });
const water = new THREE.Mesh(new THREE.PlaneGeometry(700, 2200).rotateX(-Math.PI / 2), watM); water.frustumCulled = false; scene.add(water);

/* ---------- Uçak modeli ---------- */
const panelT = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#d6d6d6'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '120,125,132' : '245,245,245'},.22)`; x.beginPath(); x.ellipse(rnd(512), rnd(512), rnd(20, 90), rnd(14, 50), rnd(3), 0, 7); x.fill(); } x.strokeStyle = 'rgba(40,44,50,.5)'; x.lineWidth = 1.5; for (let i = 0; i < 46; i++) { const a = Math.round(rnd(32)) * 16, b = Math.round(rnd(32)) * 16; x.strokeRect(a, b, 16 * Math.round(rnd(1, 6)), 16 * Math.round(rnd(1, 5))); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
function planar(g, k = .07) { const p = g.attributes.position, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = p.getX(i) * k + .5; u[i * 2 + 1] = p.getZ(i) * k + .5; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; }
function loft(sec, N = 22) { const v = [], id = []; for (const [z, y, rx, ry, e = 1] of sec) for (let i = 0; i <= N; i++) { const a = i / N * 6.28318, c = Math.cos(a), s = Math.sin(a); v.push(Math.sign(c) * Math.pow(Math.abs(c), e) * rx, y + Math.sign(s) * Math.pow(Math.abs(s), e) * ry, z); } for (let j = 0; j < sec.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; id.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(id); g.computeVertexNormals(); return planar(g); }
/* Kanat: kök/uç hücum ve firar kenarları [x,y,z], th = kalınlık */
function wing(rl, tl, tt, rt, th) { const mid = (a, b, h) => [lerp(a[0], b[0], .4), lerp(a[1], b[1], .4) + h, lerp(a[2], b[2], .4)], v = [], quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d); for (const h of [1, -1]) { const r = mid(rl, rt, th * h), t = mid(tl, tt, th * h * .25); quad(rl, tl, t, r); quad(r, t, tt, rt); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return planar(g); }
const mir = g => { const h = g.clone(); h.scale(-1, 1, 1); if (h.index) h.setIndex(Array.from(h.index.array).reverse()); else { const p = h.attributes.position.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; } } h.computeVertexNormals(); return h; };
const both = g => [g, mir(g)];
const std = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });
const flameM = (col) => shader({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, vertexShader: `varying float h;varying vec3 n,v;void main(){h=uv.y;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=m.xyz;gl_Position=projectionMatrix*m;}`, fragmentShader: `uniform float uTime,uPow;uniform vec3 uC;varying float h;varying vec3 n,v;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),1.5);float d=.75+.25*sin(h*38.-uTime*40.);gl_FragColor=vec4((uC*2.4+vec3(1.)*smoothstep(.75,1.,h)*2.)*f*h*h*d*uPow,0.);}` }, { uPow: { value: 1 }, uC: { value: C(col) } });
const flameG = new THREE.ConeGeometry(.52, 5.5, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2.7); { const u = flameG.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - clamp(flameG.attributes.position.getZ(i) / 5.5, 0, 1)); }
function makeGeos(foe) {
  const body = [loft([[-9.6, -.05, .02, .02], [-8.6, 0, .3, .26], [-7, .1, .62, .55], [-5, .22, .9, .8], [-3, .25, 1.12, .92, .85], [-.5, .15, 1.75, .85, .7], [2.5, .1, 1.9, .82, .7], [5.5, .1, 1.7, .7, .75], [7.2, .1, 1.45, .58, .8]])];
  body.push(...both(loft([[-3.4, -.12, .5, .55, .5], [-1, -.18, .62, .62, .5], [3, -.1, .62, .55, .7]], 14).translate(1.55, 0, 0)));
  if (foe) body.push(...both(wing([1.3, .1, -1], [7.2, -.35, -3.2], [7, -.35, -1.6], [1.4, .1, 5], .24)), ...both(wing([1.3, 0, 4], [3.8, .1, 6.6], [3.8, .1, 7.6], [1.2, 0, 6.8], .12)));
  else body.push(...both(wing([1.1, .12, -4.6], [6.9, -.08, 3.1], [6.9, -.08, 4.5], [1.5, .1, 5.3], .26)), ...both(wing([1.3, .05, 5.2], [4.3, 0, 7.5], [4.3, 0, 8.4], [1.2, .05, 7.6], .13)));
  const fin = wing([0, 0, 2.6], [2.9, 0, 6], [2.9, 0, 7.3], [0, 0, 6.6], .13).rotateZ(foe ? 1.45 : 1.12).translate(1.3, .55, 0);
  const acc = [...both(wing([2.15, 0, 5.12], [2.95, 0, 6.05], [2.95, 0, 7.33], [2.15, 0, 7.12], .11).rotateZ(foe ? 1.45 : 1.12).translate(1.3, .55, 0))]; if (!foe) acc.push(...both(wing([5.7, .02, 1.52], [6.93, -.06, 3.12], [6.93, -.06, 4.53], [5.7, .02, 4.68], .12)));
  const dark = [loft([[-10.1, -.05, .01, .01], [-9.5, -.05, .07, .06], [-8.5, 0, .335, .29], [-8, .03, .43, .38]]), ...both(box(.95, .85, .3, 1.55, -.12, -3.42)), ...both(new THREE.CylinderGeometry(.62, .5, 1.5, 16, 1, true).rotateX(-Math.PI / 2).translate(.75, .1, 7.7))];
  return { body: merge([...body, ...both(fin)]), acc: merge(acc), dark: merge(dark), glass: loft([[-6.4, .5, .05, .05], [-5.6, .78, .4, .34], [-4.4, .98, .55, .52], [-3, .98, .5, .45], [-1.4, .85, .1, .1]], 16) };
}
const jetGeo = makeGeos(false), foeGeo = makeGeos(true);
const mats = { body: std({ color: '#8f9aa6', metalness: .5, roughness: .5, map: panelT }), acc: std({ color: '#ff4a14', metalness: .1, roughness: .65 }), dark: std({ color: '#24272c', metalness: .7, roughness: .45 }), glass: std({ color: '#c98a35', metalness: 1, roughness: .06 }), foe: std({ color: '#3a3f49', metalness: .7, roughness: .36, map: panelT }), facc: std({ color: '#c0102a', metalness: .3, roughness: .4, emissive: '#5a0010' }) };
const flP = flameM('#ff8a3a'), flF = flameM('#ff3a5a'); flF.uniforms.uPow.value = .8;
function makeJet(foe) { const g = new THREE.Group(), q = foe ? foeGeo : jetGeo; g.add(new THREE.Mesh(q.body, foe ? mats.foe : mats.body), new THREE.Mesh(q.acc, foe ? mats.facc : mats.acc), new THREE.Mesh(q.dark, mats.dark), new THREE.Mesh(q.glass, mats.glass)); for (const x of [-.75, .75]) { const f = new THREE.Mesh(flameG, foe ? flF : flP); f.position.set(x, .1, 8.2); g.add(f); } return g; }
const jet = makeJet(false); scene.add(jet);

/* Buhar konisi */
const vapM = shader({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: `varying vec2 q;varying vec3 n,v;void main(){q=uv;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=m.xyz;gl_Position=projectionMatrix*m;}`, fragmentShader: SKY + `uniform float uA;varying vec2 q;varying vec3 n,v;void main(){float e=1.-abs(dot(normalize(n),normalize(v)));float t=texture2D(uN,vec2(q.x*2.,q.y*.5-uTime*1.3)).r*.6+texture2D(uN,vec2(q.x*5.,q.y-uTime*2.3)).r*.4;float a=smoothstep(.0,.35,q.y)*smoothstep(1.,.5,q.y)*(.25+e*.75)*smoothstep(.3,.7,t)*uA;gl_FragColor=vec4((uHor+uSunC*.35+.25)*a,a*.85);}` }, { uA: { value: 0 } });
const vapor = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 6.2, 5.5, 32, 6, true).rotateX(-Math.PI / 2).translate(0, .2, 1.6), vapM); jet.add(vapor);

/* Kanat ucu izleri */
const TL = 30, trails = [-1, 1].map(side => { const g = new THREE.BufferGeometry(), id = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TL * 6), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(TL * 2), 1)); for (let i = 0; i < TL - 1; i++) id.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(id); const m = new THREE.Mesh(g, shader({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: `attribute float aA;varying float a;void main(){a=aA;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: `varying float a;uniform vec3 uHor;void main(){gl_FragColor=vec4((uHor*.5+.6)*a,a);}` })); m.frustumCulled = false; scene.add(m); return { side, m, h: [] }; });
function updTrails(a) { for (const t of trails) { jet.localToWorld(vA.set(6.9 * t.side, -.08, 4.4)); t.h.unshift([vA.x, vA.y, vA.z, a]); if (t.h.length > TL) t.h.pop(); const p = t.m.geometry.attributes.position.array, q = t.m.geometry.attributes.aA.array; for (let i = 0; i < TL; i++) { const h = t.h[Math.min(i, t.h.length - 1)], w = .08 + i * .012, f = h[3] * (1 - i / TL) * .55; p.set([h[0] - w, h[1], h[2], h[0] + w, h[1] + w, h[2]], i * 6); q[i * 2] = q[i * 2 + 1] = f; } t.m.geometry.attributes.position.needsUpdate = t.m.geometry.attributes.aA.needsUpdate = true; } }

/* ---------- Parçacıklar (tek çizim çağrısı) ---------- */
const BILL = `attribute vec4 aP,aC;attribute vec2 aM;varying vec4 c;varying vec2 q;varying float add;varying vec3 wp;void main(){c=aC;add=aM.y;q=position.xy;float s=sin(aM.x),k=cos(aM.x);vec2 r=mat2(k,s,-s,k)*position.xy;wp=aP.xyz;vec4 m=viewMatrix*vec4(aP.xyz,1.);m.xy+=r*aP.w;gl_Position=projectionMatrix*m;}`;
function billboard(N, frag, u) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = {}; for (const [k, n] of [['aP', 4], ['aC', 4], ['aM', 2]]) { a[k] = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); a[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a[k]); } const m = new THREE.Mesh(g, shader({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: BILL, fragmentShader: SKY + frag }, u)); m.frustumCulled = false; scene.add(m); return { g, a, m }; }
const PN = 760, pb = billboard(PN, `varying vec4 c;varying vec2 q;varying float add;varying vec3 wp;void main(){float d=length(q);if(d>1.)discard;float t=texture2D(uN,q*.22+c.a*.35+wp.xy*.001).r;float a=smoothstep(1.,.1,d+(.5-t)*.9)*c.a;vec3 k=c.rgb*(1.+.35*(q.y)*(1.-add));gl_FragColor=vec4(mix(k*(uHor*.6+uSunC*.25+.12),k,add)*a,a*(1.-add));}`);
const parts = []; pb.m.renderOrder = 6;
function part(x, y, z, vx, vy, vz, life, s0, s1, col, add, a = 1) { if (parts.length >= PN) parts.shift(); parts.push({ x, y, z, vx, vy, vz, t: 0, life, s0, s1, r: col[0], g: col[1], b: col[2], add, a, rot: rnd(6), vr: rnd(-1, 1) }); }
function updParts(dt) { let n = 0; const { aP, aC, aM } = pb.a; for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t >= p.life) { parts.splice(i, 1); continue; } const k = Math.exp(-1.6 * dt); p.vx *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const f = p.t / p.life; aP.setXYZW(n, p.x, p.y, p.z, lerp(p.s0, p.s1, 1 - (1 - f) * (1 - f))); aC.setXYZW(n, p.r, p.g, p.b, p.a * (1 - f) * Math.min(1, f * 12 + .3)); aM.setXY(n, p.rot + p.vr * p.t, p.add); n++; } pb.g.instanceCount = n; aP.needsUpdate = aC.needsUpdate = aM.needsUpdate = true; }
const FIRE = [[6, 2.6, .7], [5, 1.4, .3], [3, .7, .15]];
function boom(x, y, z, k, vz = 0) { for (let i = 0; i < 9 * k; i++) part(x + rnd(-k, k), y + rnd(-k, k), z + rnd(-k, k), rnd(-14, 14) * k, rnd(-8, 16) * k, vz + rnd(-14, 14), rnd(.35, .75), 1.2 * k, rnd(3, 5) * k, FIRE[i % 3], 1); for (let i = 0; i < 7 * k; i++) part(x, y, z, rnd(-9, 9) * k, rnd(-3, 12) * k, vz * .8 + rnd(-9, 9), rnd(.9, 1.7), 2 * k, rnd(6, 9) * k, [.14, .13, .14], 0, .75); for (let i = 0; i < 9; i++) part(x, y, z, rnd(-50, 50), rnd(-20, 50), vz + rnd(-40, 40), rnd(.4, .9), .35, .1, [8, 4, 1], 1); part(x, y, z, 0, 0, vz, .16, 5 * k, 11 * k, [6, 4.5, 3], 1); }

/* Bulutlar: içinden geçilen katmanlar */
const CN = 44, cb = billboard(CN, `uniform vec3 uCc;varying vec4 c;varying vec2 q;varying float add;varying vec3 wp;void main(){float d=length(q);if(d>1.)discard;float t=texture2D(uN,q*.2+c.r).r*.6+texture2D(uN,q*.55+c.g+uTime*.004).r*.4;float a=smoothstep(.95,.15,d+(.5-t)*1.3)*c.a;vec3 v=wp-cameraPosition;float D=length(v);a*=smoothstep(15.,90.,D)*exp(-D*uFog*.7);
float s=max(dot(v/D,uSun),0.);vec3 k=uCc*(uTop*.5+uHor*.45)+uSunC*uCc*(smoothstep(-.7,.9,q.y+(t-.5)*1.2)*.32+pow(s,8.)*.5*(1.2-a));k+=uFlash*vec3(.7,.8,1.)*1.6;gl_FragColor=vec4(k*a,a);}`, { uCc: { value: C(0) } }), clouds = []; cb.m.renderOrder = 5;
function putCloud(c, s) { const hi = B.storm ? rnd(48, 120) : rnd(75, 150); c.s = s; c.x = cx(s) + rnd(-170, 170); c.y = hi; c.z = rnd(24, 60); }
function updClouds(s, dt) { cb.g.instanceCount = B.cloud; const { aP, aC, aM } = cb.a; clouds.sort((a, b) => b.s - a.s); for (let i = 0; i < B.cloud; i++) { const c = clouds[i]; if (c.s < s - 40) putCloud(c, s + rnd(1300, 1700)); aP.setXYZW(i, c.x, c.y, -c.s, c.z); aC.setXYZW(i, c.a, c.b, 0, .8); aM.setXY(i, 0, 0); } aP.needsUpdate = aC.needsUpdate = true; }
for (let i = 0; i < CN; i++) clouds.push({ a: rnd(1), b: rnd(1), s: 0 });

/* Mermiler */
const bolts = (n, col, r, l) => { const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r * .4, l, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C(col).multiplyScalar(5), fog: false }), n); m.frustumCulled = false; m.count = 0; scene.add(m); return { m, a: [], n }; };
const shots = bolts(70, '#ffc25a', .16, 7), foeS = bolts(120, '#ff5a1e', .5, 1.6);
/* Güdümlü füze modeli: burun +z yönünde, renkler köşe rengi olarak */
function missileGeo(nose, band) {
  const L = [], add = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), k = C(c); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); L.push(g); };
  const tube = (r1, r2, z1, z2) => new THREE.CylinderGeometry(r2, r1, z2 - z1, 14).rotateX(Math.PI / 2).translate(0, 0, (z1 + z2) / 2);
  add(tube(.42, .42, -3, 2.1), '#dfe3e6'); add(tube(.435, .435, 1.1, 1.5), band); add(tube(.435, .435, -1.5, -1.2), band); add(tube(.435, .435, -.2, -.05), '#33373c');
  add(loft([[2.1, 0, .42, .42], [2.7, 0, .36, .36], [3.2, 0, .24, .24], [3.55, 0, .08, .08], [3.6, 0, .01, .01]], 14), nose); add(tube(.3, .4, -3.5, -3), '#1d1f22');
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; add(wing([.4, 0, -1.7], [1.5, 0, -2.75], [1.5, 0, -3.3], [.4, 0, -3.2], .07).rotateZ(a), '#4a4f56'); add(wing([.4, 0, 1], [1.02, 0, .3], [1.02, 0, .02], [.4, 0, -.02], .05).rotateZ(a), '#4a4f56'); }
  const g = merge(L), n = L.reduce((s, q) => s + q.attributes.position.count, 0), c = new Float32Array(n * 3); let o = 0; for (const q of L) { c.set(q.attributes.color.array, o); o += q.attributes.color.array.length; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const misMesh = (nose, band, n, em) => { const m = new THREE.InstancedMesh(missileGeo(nose, band), std({ vertexColors: true, metalness: .25, roughness: .45, emissive: em, emissiveIntensity: .35 }), n); m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
const gm = misMesh('#2b3036', '#ff7a1a', 12, '#303030'), em = misMesh('#e01818', '#e01818', 8, '#8a3a30'), mis = [], inc = [];
/* Parıltı: füze alevi ve top mermilerinin çevresindeki ışık */
const HN = 150, halo = billboard(HN, `varying vec4 c;varying vec2 q;varying float add;varying vec3 wp;void main(){float d=length(q);float g=pow(max(1.-d,0.),2.6);gl_FragColor=vec4((c.rgb*g+vec3(1.,.9,.75)*smoothstep(.24,.08,d)*add)*c.a,0.);}`); halo.m.renderOrder = 7; let hn = 0;
function glow(x, y, z, size, col, a = 1, core = 3) { if (hn >= HN) return; halo.a.aP.setXYZW(hn, x, y, z, size); halo.a.aC.setXYZW(hn, col[0], col[1], col[2], a); halo.a.aM.setXY(hn++, 0, core); }
function drawAll() {
  hn = 0; drawBolts(shots); drawBolts(foeS); drawBolts({ m: gm, a: mis }, .8); drawBolts({ m: em, a: inc }, 1.25);
  for (const b of foeS.a) glow(b.x, b.y, b.z, 2.6, [3.2, .5, .12], 1, 4);
  for (const m of inc) { const k = .85 + Math.random() * .3, l = Math.hypot(m.rx, m.ry, m.rz), q = 3.9 * m.sc / l, z = m.sc / 1.35; glow(m.x - m.rx * q, m.y - m.ry * q, m.z - m.rz * q, 4.6 * k * z, [4.2, 1.5, .4], .9, 5); glow(m.x - m.rx * q * 1.5, m.y - m.ry * q * 1.5, m.z - m.rz * q * 1.5, 2.6 * k * z, [4, 1.2, .3], 1, 2); }
  for (const m of mis) { const l = Math.hypot(m.vx, m.vy, m.vz), q = 3 / l; glow(m.x - m.vx * q, m.y - m.vy * q, m.z - m.vz * q, 2.6, [4, 2, .7], 1, 5); }
  halo.g.instanceCount = hn; for (const k of ['aP', 'aC', 'aM']) halo.a[k].needsUpdate = true;
}
const Q5 = new THREE.Quaternion(), ZA = new V3(0, 0, 1);
function drawBolts(o, k = 1) { let i = 0; for (const b of o.a) { vA.set(b.x, b.y, b.z); vB.set(b.rx ?? b.vx, b.ry ?? b.vy, b.rz ?? b.vz).normalize(); Q4.setFromUnitVectors(vC.set(0, 0, 1), vB); if (b.spin) Q4.multiply(Q5.setFromAxisAngle(ZA, b.spin * b.t)); M4.compose(vA, Q4, vC.setScalar(b.sc || k)); o.m.setMatrixAt(i++, M4); } o.m.count = i; o.m.instanceMatrix.needsUpdate = true; }

/* Sabit nesneler */
const ringG = new THREE.TorusGeometry(6.4, .5, 8, 36), ringM = new THREE.MeshBasicMaterial({ color: C('#ff9a1f').multiplyScalar(1.5), fog: false });
const mineG = merge([new THREE.IcosahedronGeometry(2.1, 1), ...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [.6, .6, .5], [-.6, .6, .5], [.6, -.6, .5], [-.6, -.6, .5]].map(d => { const v = new V3(...d).normalize(), g = new THREE.ConeGeometry(.35, 1.4, 5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, v)); return g.translate(v.x * 2.4, v.y * 2.4, v.z * 2.4); })]), mineM = std({ color: '#51232b', metalness: .6, roughness: .4, emissive: '#7a0c0c' });
const kitG = merge([box(3.6, 1.2, 1.2, 0, 0, 0), box(1.2, 3.6, 1.2, 0, 0, 0)]), kitM = new THREE.MeshBasicMaterial({ color: C('#4dff9a').multiplyScalar(1.8), fog: false });
const boatG = merge([loft([[-10, 1.4, .1, .3], [-7, 1, 1.7, 1, .6], [0, .8, 2.7, 1.2, .5], [8, .8, 2.5, 1.2, .4], [8.2, .8, .1, .1]], 14), box(3, 2.2, 5, 0, 2.8, 1.5), box(2, 1.3, 2.4, 0, 4.4, 1.2), box(.25, 4, .25, 0, 6, 2), box(1.4, 1, 1.6, 0, 2.3, -4.2), box(.3, .3, 3.2, 0, 2.6, -6)]), boatM = std({ color: '#59626b', metalness: .5, roughness: .5 });
const bridgeG = (() => { const L = [box(300, 2.6, 9, 0, 40, 0), box(300, .8, .6, 0, 42, 4.2), box(300, .8, .6, 0, 42, -4.2)]; for (const x of [-19, 19]) { for (const z of [-3.6, 3.6]) L.push(box(3.4, 84, 2.2, x, 34, z)); for (const y of [30, 52, 73]) L.push(box(3, 3, 7, x, y, 0)); } for (const z of [-4, 4]) { const y = x => { const a = Math.abs(x); return a < 19 ? 46 + a * a * .078 : Math.max(41, 74 - (a - 19) * .5); }; for (let x = -85; x < 85; x += 5) { const a = y(x), b = y(x + 5), l = Math.hypot(5, b - a); L.push(new THREE.BoxGeometry(l, .55, .55).rotateZ(Math.atan2(b - a, 5)).translate(x + 2.5, (a + b) / 2, z)); if (a > 43) L.push(box(.18, a - 40, .18, x, (a + 40) / 2, z)); } } return merge(L); })(), bridgeM = std({ color: '#a8402c', metalness: .35, roughness: .55 });
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: .5 } }, vertexShader: `varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 q;uniform float a;void main(){float w=smoothstep(1.,.2,abs(q.x)+max(q.y*.9,-q.y*1.6)),b=smoothstep(.22,.05,abs(q.x))*smoothstep(1.,.6,abs(q.y));gl_FragColor=vec4(0.,.01,.02,max(w,b)*a);}` })); scene.add(shadow);

/* ---------- Görüntü sonrası: parlama, ışık huzmesi, anamorfik çizgi ---------- */
const hf = R.extensions.has('EXT_color_buffer_half_float') || R.extensions.has('EXT_color_buffer_float');
const RT = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: hf ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, ...o });
const rtS = RT({ depthBuffer: true, samples: 4 }), rA = RT(), rB = RT(), rC = RT(), rD = RT();
const fsS = new THREE.Scene(), fsC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsQ = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); fsQ.frustumCulled = false; fsS.add(fsQ);
const post = (f, u) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, sp: { value: new V3() }, ...u }, vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: `varying vec2 v;uniform sampler2D t;uniform vec2 px;uniform vec3 sp;` + f });
const pA = post(`void main(){vec4 c=texture2D(t,v+px*.5)+texture2D(t,v-px*.5)+texture2D(t,v+vec2(px.x,-px.y)*.5)+texture2D(t,v+vec2(-px.x,px.y)*.5);c*=.25;vec3 b=max(c.rgb-1.05,0.);b=min(b,vec3(6.));vec2 d=(v-sp.xy)*vec2(px.y/px.x,1.);float m=(1.-clamp(c.a,0.,1.))*smoothstep(.75,.0,length(d))*sp.z;gl_FragColor=vec4(b,m);}`);
const pB = post(`void main(){vec3 s=vec3(0.);for(int i=-8;i<=8;i++){float f=float(i);s+=texture2D(t,v+vec2(f*px.x*5.,0.)).rgb*exp(-abs(f)*.28);}vec2 d=(sp.xy-v)/22.;vec2 q=v+d*.5;float r=0.,w=1.;for(int i=0;i<20;i++){r+=texture2D(t,q).a*w;w*=.95;q+=d;}gl_FragColor=vec4(s/6.,r/13.);}`);
const bl = `uniform vec2 dir;void main(){vec4 s=vec4(0.);for(int i=-4;i<=4;i++){float f=float(i);s+=texture2D(t,v+dir*px*f*1.4)*exp(-f*f*.12);}gl_FragColor=s/5.;}`;
const pC = post(bl, { dir: { value: new THREE.Vector2(1, 0) } }), pD = post(bl, { dir: { value: new THREE.Vector2(0, 1) } });
const pF = post(`uniform sampler2D tb,tr;uniform vec3 sc;uniform float ex,fx,bo;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 d=v-.5;float k=bo*.006;vec3 c=vec3(texture2D(t,v-d*k).r,texture2D(t,v).g,texture2D(t,v+d*k).b);if(fx>.5){vec4 b=texture2D(tb,v),r=texture2D(tr,v);c+=b.rgb*.55+r.rgb*vec3(.4,.5,.9)*.28;c+=sc*r.a*.42;}
c*=1.-dot(d,d)*.75;c=aces(c*ex);c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.1);c=mix(c*12.92,1.055*pow(max(c,vec3(.0031)),vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c,1.);}`, { tb: { value: null }, tr: { value: null }, sc: { value: U.uSunC.value }, ex: { value: 1 }, fx: { value: 1 }, bo: { value: 0 } });
const pass = (m, src, dst) => { m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); if (m === pB || m === pA) m.uniforms.sp.value.copy(sunP); fsQ.material = m; R.setRenderTarget(dst); R.render(fsS, fsC); };
const sunP = new V3(); let scale = 1, W = 1, H = 1, fx = 1;
function resize() { W = innerWidth || 1; H = innerHeight || 1; const dpr = Math.min(devicePixelRatio || 1, 2) * (save.gfx === 1 ? .6 : 1) * scale, w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr)); fx = save.gfx === 1 ? 0 : 1; R.setPixelRatio(1); R.setSize(w, h, false); rtS.setSize(w, h); for (const r of [rA, rB, rC, rD]) r.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); cam.aspect = W / H; }
function render() {
  R.setRenderTarget(rtS); R.render(scene, cam); pF.uniforms.fx.value = fx;
  if (fx) { vA.copy(U.uSun.value).multiplyScalar(1000).add(cam.position); vB.copy(vA).sub(cam.position); const f = vB.dot(cam.getWorldDirection(vC)); vA.project(cam); sunP.set(vA.x * .5 + .5, vA.y * .5 + .5, f > 0 ? 1 : 0); pass(pA, rtS, rA); pass(pB, rA, rB); pass(pC, rA, rC); pass(pD, rC, rD); pF.uniforms.tb.value = rD.texture; pF.uniforms.tr.value = rB.texture; }
  pass(pF, rtS, null);
}

/* ---------- Sektör kur ---------- */
const pmrem = new THREE.PMREMGenerator(R); let envRT = null;
function setBiome(b) {
  B = b; U.uSun.value.set(...b.sun).normalize(); U.uTop.value.set(b.top); U.uHor.value.set(b.hor); U.uSunC.value.set(b.sunC).multiplyScalar(b.sunI * .55); U.uFog.value = b.fog; U.uFlash.value = 0;
  const t = terM.uniforms; t.uRa.value.set(b.rockA); t.uRb.value.set(b.rockB); t.uGr.value.set(b.grass); t.uSnow.value = b.snow; t.uCity.value = b.city;
  watM.uniforms.uWc.value.set(b.water); watM.uniforms.uWall.value = b.city ? 55 : b.wall; watM.uniforms.uChop.value = b.storm ? 1.6 : 1; cb.m.material.uniforms.uCc.value.set(b.cloudC); skyM.uniforms.uCov.value = b.storm ? .34 : .5; pF.uniforms.ex.value = b.exp;
  sunL.color.set(b.sunC); sunL.intensity = b.sunI * .6; hemi.color.set(b.top).lerp(C(b.hor), .4); hemi.groundColor.set(b.rockA); hemi.intensity = 1.3; scene.fog = new THREE.FogExp2(C(b.hor), b.fog * .9);
  const es = new THREE.Scene(); es.add(new THREE.Mesh(sky.geometry, skyM)); const g = new THREE.Mesh(new THREE.CircleGeometry(40, 16).rotateX(-Math.PI / 2).translate(0, -4, 0), new THREE.MeshBasicMaterial({ color: C(b.water).lerp(C(b.hor), .25), side: THREE.DoubleSide })); es.add(g); if (envRT) envRT.dispose(); envRT = pmrem.fromScene(es, 0, .1, 100); scene.environment = envRT.texture;
  for (const c of chunks) c.k = -99; clouds.forEach((c, i) => putCloud(c, i / B.cloud * 1700)); updateChunks(0, true);
}

/* ---------- Ses (tamamı sentez) ---------- */
let ac, master, engF, engG, nb;
function audio() { if (ac) { if (ac.state !== 'running') ac.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { ac = new A(); } catch (e) { return; } master = ac.createGain(); master.gain.value = save.mute ? 0 : .55; const cp = ac.createDynamicsCompressor(); master.connect(cp).connect(ac.destination); nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(); n.buffer = nb; n.loop = true; engF = ac.createBiquadFilter(); engF.type = 'lowpass'; engF.frequency.value = 300; engG = ac.createGain(); engG.gain.value = 0; n.connect(engF).connect(engG).connect(master); n.start(); }
function noise(d, f0, f1, g, type = 'lowpass') { if (!ac || save.mute) return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); n.buffer = nb; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + d); n.connect(f).connect(v).connect(master); n.start(t, rnd(1)); n.stop(t + d); }
function tone(f0, f1, d, g, type = 'sine', at = 0) { if (!ac || save.mute) return; const t = ac.currentTime + at, o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(v).connect(master); o.start(t); o.stop(t + d); }
const sfx = { gun: () => noise(.07, 3200, 500, .13, 'bandpass'), boom: k => { noise(.9, 900, 50, .55 * k); tone(110, 32, .6, .5 * k); }, mis: () => noise(.8, 700, 2600, .3, 'bandpass'), ring: n => { const f = 620 * Math.pow(1.06, Math.min(n, 12)); tone(f, f, .14, .18, 'triangle'); tone(f * 1.5, f * 1.5, .25, .16, 'triangle', .07); }, hit: () => { noise(.25, 1500, 120, .5); tone(180, 60, .25, .35, 'square'); }, lock: () => tone(1250, 1250, .05, .07, 'square'), win: () => [0, 4, 7, 12].forEach((n, i) => tone(392 * 2 ** (n / 12), 392 * 2 ** (n / 12), .35, .2, 'triangle', i * .12)) };
const buzz = ms => { try { navigator.vibrate?.(ms); } catch (e) {} };

/* ---------- Oyun durumu ---------- */
let sector = save.sec, s = 0, ox = 0, y = 20, tx = 0, ty = 20, vx = 0, vy = 0, spd = 95, hp = 100, hpM = 100, score = 0, gold = 0, mult = 1, combo = 0, ammo = 4, ammoT = 0, boost = 1, boosting = false, fireT = 0, shake = 0, time = 0, inv = 0, kills = 0, boss = null, LEN = 5200, events = [], foes = [], items = [], lock = null, wantBoost = false, flashT = 5, slow = 1, deadT = 0, winT = 0, msgT = 0, roll = 0;
const mk = (g, m) => { const o = new THREE.Mesh(g, m); scene.add(o); return o; };
const wpos = (o) => o.pos.set(cx(o.s) + o.ox, o.y, -o.s);
function clearAll() { for (const f of [...foes, ...items]) scene.remove(f.m); foes = []; items = []; shots.a.length = foeS.a.length = mis.length = inc.length = parts.length = 0; boss = null; lock = null; }
function plan(n) { const e = []; let q = 420, i = 0; const pool = ['drone', 'ring', 'mine', 'boat', 'drone', 'bridge', 'ring', 'mix']; e.push({ s: 380, k: 'ring' }); while ((q += rnd(230, 330) - Math.min(n * 6, 70)) < LEN - 250) { const k = n === 1 && i < 4 ? ['drone', 'ring', 'bridge', 'boat'][i] : pool[Math.floor(rnd(pool.length))]; e.push({ s: q, k }); if (k === 'bridge') q += 90; if (i % 6 === 5) e.push({ s: q + 120, k: 'kit' }); i++; } return e.sort((a, b) => a.s - b.s); }
function start(n) {
  audio(); clearAll(); sector = n; const b = BIOMES[(n - 1) % 4]; if (b !== B || s > 0) { s = 0; if (b !== B) setBiome(b); else { for (const c of chunks) c.k = -99; clouds.forEach((c, i) => putCloud(c, i / B.cloud * 1700)); updateChunks(0, true); } }
  s = 0; ox = tx = 0; y = ty = 20; vx = vy = 0; hpM = 100 + save.up[0] * 22; hp = hpM; score = gold = combo = kills = 0; mult = 1; ammo = ammoMax(); boost = 1; boosting = wantBoost = false; inv = 1.5; slow = 1; winT = deadT = 0; events = plan(n); for (const t of trails) t.h.length = 0; jet.visible = true; mode = 'fly'; ui(); say(n === 1 ? 'Parmağını sürükleyerek uç' : 'Sektör ' + n, 2.6); snap = true; sunk = 0;
}
const ammoMax = () => 4 + Math.floor(save.up[2] / 2);
let msgQ = null; function say(t, d = 2) { const m = $('msg'); m.textContent = t; m.style.opacity = 1; msgT = d; }

/* Düşman ve nesne üretimi */
function foe(kind, o) { const n = sector, f = { kind, pos: new V3(), t: rnd(6), fire: rnd(1.2, 2.6), hit: 0, r: 5, ...o }; if (kind === 'drone') { f.m = makeJet(true); f.m.scale.setScalar(1.25); f.hp = f.max = 9 + n * 2; f.pts = 100; scene.add(f.m); } else if (kind === 'boat') { f.m = mk(boatG, boatM); f.m.scale.setScalar(1.15); f.hp = f.max = 8 + n * 1.6; f.pts = 150; f.r = 7; f.y = .3; } else { f.m = makeJet(true); f.m.scale.setScalar(3); f.hp = f.max = 260 + n * 70; f.pts = 2000; f.r = 13; scene.add(f.m); } foes.push(f); return f; }
function item(kind, o) { const m = kind === 'ring' ? mk(ringG, ringM) : kind === 'mine' ? mk(mineG, mineM) : kind === 'kit' ? mk(kitG, kitM) : mk(bridgeG, bridgeM), i = { kind, m, pos: new V3(), ox: 0, y: 0, t: rnd(6), ...o }; items.push(i); wpos(i); m.position.copy(i.pos); if (kind === 'ring' || kind === 'bridge') m.rotation.y = -Math.atan2(cx(i.s + 4) - cx(i.s - 4), 8); return i; }
function spawn(e) {
  const w = 24, k = e.k;
  if (k === 'drone' || k === 'mix') { const n = Math.min(1 + Math.floor((sector + 1) / 2) + (Math.random() < .5 ? 1 : 0), k === 'mix' ? 2 : 4); for (let i = 0; i < n; i++) if (foes.filter(f => f.kind === 'drone').length < 5) foe('drone', { ds: 640 + i * 35, want: rnd(130, 190) + i * 14, bx: (i - (n - 1) / 2) * 17, by: rnd(17, 36), ph: rnd(6), s: s + 640, ox: 0, y: 30, life: 15 }); }
  if (k === 'boat' || k === 'mix') foe('boat', { s: s + 760, ox: rnd(-w, w) }), sector > 2 && foe('boat', { s: s + 850, ox: rnd(-w, w) });
  if (k === 'ring') { const a = rnd(-20, 20), b = rnd(6.3), l = Math.random() < .4; for (let i = 0; i < 5; i++) item('ring', { s: s + 740 + i * 55, ox: clamp(a + Math.sin(b + i * .8) * 14, -26, 26), y: l ? 9 : 22 + Math.cos(b + i * .7) * 11 }); }
  if (k === 'mine') { const n = 5 + Math.min(sector, 7); for (let i = 0; i < n; i++) item('mine', { s: s + 740 + i * 30, ox: rnd(-28, 28), y: rnd(6, 38), hp: 3 }); }
  if (k === 'bridge') { item('bridge', { s: s + 790 }); item('ring', { s: s + 790, ox: 0, y: 14 }); if (sector === 1 && !spawn.b) { spawn.b = 1; msgQ = { s: s + 480, t: 'Köprünün altından geç' }; } }
  if (k === 'kit') item('kit', { s: s + 740, ox: rnd(-20, 20), y: rnd(10, 30) });
}
function addScore(p, f) { score += Math.round(p * mult); }
function kill(f) { const v = f.kind === 'boat' ? 0 : -spd * .7; boom(f.pos.x, f.pos.y, f.pos.z, f.kind === 'boss' ? 4 : 1.7, v); sfx.boom(f.kind === 'boss' ? 1.2 : .75); shake = Math.max(shake, f.kind === 'boss' ? 2.2 : .6); scene.remove(f.m); foes.splice(foes.indexOf(f), 1); if (lock === f) lock = null; kills++; addScore(f.pts); gold += f.kind === 'boss' ? 40 : 5; if (f.kind === 'boss') { boss = null; winT = 2.6; slow = .35; foeS.a.length = 0; inc.length = 0; for (const o of [...foes]) kill(o); for (let i = 0; i < 4; i++) boom(f.pos.x + rnd(-18, 18), f.pos.y + rnd(-6, 6), f.pos.z + rnd(-15, 15), 2.5, v); } }
function damageFoe(f, d) { f.hp -= d; f.hit = .09; if (f.hp <= 0 && foes.includes(f)) kill(f); }
function hurt(d) { if (inv > 0 || mode !== 'fly' || winT > 0) return; if (boosting) d *= .5; hp -= d; inv = .45; shake = 1.1; combo = 0; mult = 1; sfx.hit(); buzz(45); $('hurt').style.opacity = .75; if (hp <= 0) { hp = 0; mode = 'dead'; deadT = 1.6; jet.visible = false; boom(jet.position.x, jet.position.y, jet.position.z, 2.6, -40); sfx.boom(1.2); slow = .4; buzz(200); } }
function shoot(f, sp = 88, jx = 0, jy = 0) { if (foeS.a.length >= foeS.n) return; vA.copy(jet.position).sub(f.pos); const l = vA.length(); vA.x += jx * l * .01; vA.y += jy * l * .01; vA.normalize().multiplyScalar(sp + sector * 2.5); foeS.a.push({ x: f.pos.x, y: f.pos.y, z: f.pos.z, rx: vA.x, ry: vA.y, rz: vA.z, vx: vA.x, vy: vA.y, vz: vA.z, t: 5 }); }
/* Düşman füzesi: hız oyuncuya göre (r*) tutulur; yaklaşınca kilidi kırılır, son anda kaçılabilir */
const incMax = () => Math.min(2 + Math.floor(sector / 2), 5);
function launch(f, side = 0) {
  if (inc.length >= incMax()) return false; const up = f.kind === 'boat';
  inc.push({ x: f.pos.x + side * f.r * .7, y: f.pos.y + (up ? 3 : -1.5), z: f.pos.z + (up ? 0 : 4), rx: side * 16, ry: up ? 46 : -9, rz: up ? 24 : 40, t: 0, hp: 3.6, spin: 2.2, sm: 0 });
  part(f.pos.x + side * f.r * .7, f.pos.y, f.pos.z + 4, 0, 0, -spd, .18, 3, 6, [6, 3.5, 1.4], 1); noise(.7, 500, 2200, .22, 'bandpass'); tone(900, 260, .35, .08, 'sawtooth');
  if (!launch.hint) { launch.hint = 1; say('Yana kaç ya da füzeyi vur', 2.6); } return true;
}
let beepT = 0;
function killInc(i, pts) { const m = inc[i]; boom(m.x, m.y, m.z, .9, -spd * .8); sfx.boom(.5); inc.splice(i, 1); if (pts) { addScore(pts); gold++; } }
function updInc(dt) {
  const J = jet.position, fvx = (cx(s + 1) - cx(s - 1)) / 2 * spd; let near = 1e9;
  for (let i = inc.length - 1; i >= 0; i--) { const m = inc[i]; m.t += dt; const dz = J.z - m.z, sp = Math.min(44 + m.t * 34, 98 + sector * 2);
    vA.set(J.x - m.x, J.y - m.y, dz); const D = vA.length(); if (dz > 26) { vA.normalize().multiplyScalar(sp); const k = 1 - Math.exp(-(m.t < .25 ? .6 : 2.3 + sector * .08) * (boosting ? .45 : 1) * dt); m.rx += (vA.x - m.rx) * k; m.ry += (vA.y - m.ry) * k; m.rz += (vA.z - m.rz) * k; }
    m.x += (m.rx + fvx) * dt; m.y += m.ry * dt; m.z += (m.rz - spd) * dt; m.d = Math.max(0, dz); m.sc = 1.35 + clamp(m.d / 75, 0, 2.2) * Math.min(1, m.t * 2.5 + .3); if (dz > 0) near = Math.min(near, dz);
    m.sm += dt * 55; const l = 4.2 * m.sc / Math.hypot(m.rx, m.ry, m.rz), z = m.sc / 1.35; while (m.sm > 1) { m.sm--; const b = l * (1 + m.sm * .3); part(m.x - m.rx * b, m.y - m.ry * b, m.z - m.rz * b, fvx + rnd(-1.2, 1.2), rnd(-.8, 1.6), -spd, rnd(1.1, 1.5), .8 * z, rnd(2.8, 3.8) * z, [1.35, 1.3, 1.28], 0, .7); }
    if (Math.abs(dz) < 6 && D < 5.6) { hurt(13 + sector); killInc(i); continue; }
    if (dz < -14) { inc.splice(i, 1); if (mode === 'fly') { addScore(50); say('Füzeden kaçtın +50', .9); } continue; }
    if (m.y < Math.max(0, height(m.x, -m.z, 2) - 3)) killInc(i);
  }
  beepT -= dt; if (near < 1e9 && mode === 'fly' && beepT < 0) { beepT = clamp(near / 420, .07, .45); tone(1480, 1480, .05, .1, 'square'); }
}
const marks = [...document.querySelectorAll('.inc')];
function hudInc() {
  const on = mode === 'fly'; const low = on && y < 4.8 && winT <= 0 && height(jet.position.x, s, 2) < 0; $('warn').hidden = !(low || on && inc.length); set('warn', low ? 'Çok alçak, yüksel' : 'Füze geliyor'); if (low && time > (hudInc.b || 0)) { hudInc.b = time + .16; tone(740, 740, .07, .12, 'square'); } $('warn').style.marginTop = boss ? '38px' : '';
  marks.forEach((el, i) => { const m = on && inc[i]; if (!m || m.d < 3) { el.style.opacity = 0; return; } vA.set(m.x, m.y, m.z).project(cam); const X = clamp((vA.x * .5 + .5) * W, 30, W - 30), Y = clamp((.5 - vA.y * .5) * H, 90, H - 40), n = clamp(1 - m.d / 190, 0, 1);
    el.style.opacity = 1; el.style.transform = `translate(${X}px,${Y}px)`; el.firstElementChild.style.transform = `scale(${1.5 - n * .35}) rotate(${n * 90}deg)`; el.classList.toggle('hot', m.d < 70); const d = Math.round(m.d / 5) * 5 + ' m'; if (el.d !== d) el.lastElementChild.textContent = el.d = d; });
}
function fireMissile() { if (mode !== 'fly' || ammo < 1 || mis.length >= 12) return; ammo--; sfx.mis(); buzz(20); const side = ammo % 2 ? 1 : -1; mis.push({ spin: 3, x: jet.position.x + side * 3, y: jet.position.y - 1, z: jet.position.z, vx: side * 14, vy: -10, vz: -spd - 40, t: 0, f: lock }); }

/* ---------- Girdi ---------- */
/* Suya çakılma: önce sıçrama, sonra yavaşlayıp batma */
let sunk = 0, bubT = 0;
function splash() {
  const x = jet.position.x, z = -s; mode = 'dead'; sunk = .001; deadT = 3.6; hp = 0; boosting = wantBoost = false; inc.length = foeS.a.length = 0; mult = 1; combo = 0; shake = 2; slow = 1; $('hurt').style.opacity = .5; $('msg').style.opacity = 0; ptr = null;
  for (let i = 0; i < 70; i++) { const a = rnd(6.28), v = rnd(4, 20); part(x + Math.cos(a) * 3, .3, z + Math.sin(a) * 4, Math.cos(a) * v, rnd(10, 44), -spd * rnd(.35, .9) + Math.sin(a) * v, rnd(.5, 1.05), rnd(.4, 1), rnd(1.8, 3.8), [1.7, 1.85, 2], 0, .7); }
  noise(1.6, 2600, 120, .9); noise(.5, 500, 60, .8); tone(90, 28, .8, .6); buzz(260);
}
function sink(dt) {
  sunk += dt; const f = sunk / 3.6; spd = damp(spd, 0, 2.1, dt); s += spd * dt; vx = damp(vx, 0, 3, dt); ox += vx * dt;
  y = sunk < .55 ? 1.2 + Math.sin(sunk / .55 * Math.PI) * 1.5 : 1.2 - Math.pow(sunk - .55, 1.75) * 1.75; placeJet(dt);
  jet.rotation.x = sunk < .55 ? .12 * Math.sin(sunk / .55 * Math.PI) : -smooth((sunk - .55) / 2.2) * .62; jet.rotation.z = roll + smooth((sunk - .4) / 2.6) * .42;
  const X = jet.position.x; bubT += dt * 60; while (bubT > 1) { bubT--;
    if (spd > 12) { const e = Math.random() < .5 ? -1 : 1; part(X + e * rnd(4, 7), .3, -s + rnd(-4, 7), e * rnd(9, 22), rnd(4, 15) * Math.min(1, spd / 60 + .2), -spd * .5, rnd(.5, .9), .5, rnd(2, 3.6), [1.6, 1.75, 1.9], 0, .55); }
    else if (Math.random() < .5) part(X + rnd(-4, 4), .2, -s + rnd(-6, 8), rnd(-2, 2), rnd(.5, 3), 0, rnd(.5, 1), .3, rnd(.9, 1.8), [1.7, 1.85, 2], 0, .5);
    if (sunk > .7 && sunk < 2.8 && Math.random() < .12) part(X + (Math.random() < .5 ? -1 : 1) * .8, Math.max(.4, y), -s + 8.5, rnd(1, 4), rnd(5, 9), -spd * .6, rnd(.8, 1.3), .4, rnd(1.6, 2.6), [1.1, 1.12, 1.15], 0, .26); }
  if (f > .35 && Math.random() < dt * 9) tone(rnd(120, 220), rnd(260, 420), .09, .09);
}

let ptr = null, px0 = 0, py0 = 0; const keys = {};
cv.addEventListener('pointerdown', e => { if (mode !== 'fly' || ptr !== null) return; ptr = e.pointerId; px0 = e.clientX; py0 = e.clientY; try { cv.setPointerCapture(ptr); } catch (_) {} });
cv.addEventListener('pointermove', e => { if (e.pointerId !== ptr || mode !== 'fly') return; const k = 100 / Math.min(W, H, 520); tx += (e.clientX - px0) * k; ty -= (e.clientY - py0) * k; px0 = e.clientX; py0 = e.clientY; });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (e.pointerId === ptr) ptr = null; });
addEventListener('keydown', e => { keys[e.code] = 1; if (mode === 'fly') { if (e.code === 'Space' && !e.repeat) { fireMissile(); } if (e.code === 'Escape') pause(); if (/Arrow|Space/.test(e.code)) e.preventDefault(); } });
addEventListener('keyup', e => { keys[e.code] = 0; });
$('mis').addEventListener('pointerdown', e => { e.preventDefault(); fireMissile(); });
$('bst').addEventListener('pointerdown', e => { e.preventDefault(); wantBoost = true; try { $('bst').setPointerCapture(e.pointerId); } catch (_) {} });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('bst').addEventListener(n, () => { wantBoost = false; });
addEventListener('contextmenu', e => e.preventDefault());

/* ---------- Güncelleme ---------- */
let snap = true; const look = new V3(), camT = new V3();
function placeJet(dt) { const X = cx(s) + ox, yaw = -Math.atan2(cx(s + 6) - cx(s - 6), 12); jet.position.set(X, y, -s); roll = damp(roll, clamp(-vx * .028, -1.15, 1.15), 9, dt); jet.rotation.set(clamp(vy * .011, -.5, .5), yaw - clamp(vx * .005, -.22, .22), roll, 'YXZ'); }
function fly(dt) {
  if (keys.ArrowLeft || keys.KeyA) tx -= 62 * dt; if (keys.ArrowRight || keys.KeyD) tx += 62 * dt; if (keys.ArrowUp || keys.KeyW) ty += 50 * dt; if (keys.ArrowDown || keys.KeyS) ty -= 50 * dt;
  const lim = hw(s) + 6, top = 58; tx = clamp(tx, Math.max(-lim, ox - 40), Math.min(lim, ox + 40)); ty = clamp(ty, winT > 0 ? 5 : -2, top);
  const ag = 1 + save.up[3] * .06; vx = damp(vx, clamp((tx - ox) * 5.2 * ag, -78 * ag, 78 * ag), 11, dt); vy = damp(vy, clamp((ty - y) * 5.2 * ag, -58 * ag, 58 * ag), 11, dt); ox += vx * dt; y += vy * dt;
  const wb = (wantBoost || keys.ShiftLeft || keys.ShiftRight); if (wb && (boosting ? boost > 0 : boost > .15)) { if (!boosting) { noise(1, 300, 1800, .4, 'bandpass'); shake = .7; } boosting = true; boost -= dt * .36; } else { boosting = false; boost = Math.min(1, boost + dt * (.13 + save.up[3] * .015)); }
  spd = damp(spd, boosting ? 185 : 98 + Math.min(sector, 12) * 1.5, 2.6, dt); s += spd * dt; inv -= dt;
  placeJet(dt); const X = jet.position.x, h = height(X, s);
  if (h < 0 && y < 1.7 && winT <= 0) return splash();
  if (h >= 0 && y < h + 2.2) { hurt(16); y = Math.max(h, 0) + 2.6; ty = Math.max(ty, y + 6); tx = clamp(tx, -hw(s) + 6, hw(s) - 6); vy = 20; for (let i = 0; i < 8; i++) part(X + rnd(-4, 4), y - 2, -s, rnd(-12, 12), rnd(4, 16), -spd * .5, .7, 1, 5, [.5, .4, .35], 0, .7); }
  /* alçak uçuş çarpanı */
  const lowF = y < 9 && h < 0; if (lowF && mode === 'fly') { mult = Math.min(4, mult + dt * .55); score += Math.round(60 * dt * mult); for (let i = 0; i < 2; i++) part(X + rnd(-3, 3), .3, -s + 8, rnd(-9, 9), rnd(5, 13) * (1.2 - y / 12), -spd * .55, .45, .3, 2, [1.6, 1.8, 2], 0, .3); } else mult = Math.max(1, mult - dt * .3);
  score += spd * dt * .1;
  while (events.length && events[0].s < s + 40) spawn(events.shift());
  if (msgQ && s > msgQ.s) { say(msgQ.t, 2.4); msgQ = null; }
  if (sector === 1) { if (s > 300 && s < 300 + spd * dt * 2) say('Alçak uç, puan katlansın. Suya değme!', 2.6); if (s > 900 && s < 900 + spd * dt * 2) say('Hedef işaretlenince Füze’ye bas', 2.6); }
  if (s > LEN && !boss && winT <= 0 && !foes.some(f => f.kind === 'drone')) { boss = foe('boss', { ds: 700, want: 215, bx: 0, by: 34, ph: 0, s: s + 700, ox: 0, y: 60, pat: 0 }); say('Kale Gemisi yaklaşıyor', 2.6); tone(160, 90, 1.4, .3, 'sawtooth'); }
  ammoT += dt * (1 + save.up[2] * .12); if (ammo >= ammoMax()) ammoT = 0; else if (ammoT > 5) { ammo++; ammoT = 0; }
}
function updFoes(dt) {
  let best = null, bs = 1e9;
  for (const f of [...foes]) {
    f.t += dt; f.hit -= dt; const px = f.ox, py = f.y;
    if (f.kind === 'boat') { f.m.position.set(cx(f.s) + f.ox, .2 + Math.sin(f.t * 2) * .3, -f.s); f.m.rotation.y = Math.PI; f.pos.copy(f.m.position); f.pos.y += 3; if (f.s < s - 12) { scene.remove(f.m); foes.splice(foes.indexOf(f), 1); continue; } }
    else { if (f.kind === 'drone') f.life -= dt; const flee = f.life < 0; f.ds = damp(f.ds, flee ? 700 : f.want, flee ? .5 : 1.3, dt); f.s = s + f.ds; const a = f.kind === 'boss' ? 14 : 13, w = f.kind === 'boss' ? .6 : 1.1; f.ox = clamp(f.bx + Math.sin(f.t * w + f.ph) * a, -34, 34); f.y = damp(f.y, flee ? 190 : f.by + Math.sin(f.t * w * 1.4 + f.ph) * (f.kind === 'boss' ? 6 : 8), flee ? .8 : 2, dt);
      wpos(f); f.m.position.copy(f.pos); const hx = (f.ox - px) / Math.max(dt, .001); f.m.rotation.set(clamp((f.y - py) / Math.max(dt, .001) * .01, -.4, .4), -Math.atan2(cx(f.s + 6) - cx(f.s - 6), 12), clamp(-hx * .035, -1, 1), 'YXZ'); if (flee && f.ds > 600) { scene.remove(f.m); foes.splice(foes.indexOf(f), 1); continue; } }
    if (f.hp < f.max * .45 && Math.random() < dt * 25) part(f.pos.x, f.pos.y, f.pos.z, 0, 4, -spd * .6, .9, 1, 4, [.12, .12, .13], 0, .6);
    f.fire -= dt; const dist = f.s - s;
    if (f.fire < 0 && mode === 'fly' && winT <= 0 && dist < 420 && dist > 45) {
      if (f.kind === 'boss') { const p = f.pat++ % 4, rage = f.hp < f.max * .4 ? .7 : 1; if (p === 0 || p === 2) { for (let i = -2; i <= 2; i++) shoot(f, 92, i * 11, 0); f.fire = 1.1 * rage; } else if (p === 1) { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; shoot(f, 74, Math.cos(a) * 13, Math.sin(a) * 13); } f.fire = 1.5 * rage; } else { launch(f, -1); setTimeout(() => foes.includes(f) && mode === 'fly' && launch(f, 1), 450); if (sector > 1 && foes.length < 3) foe('drone', { ds: 330, want: 150, bx: rnd(-20, 20), by: 24, ph: rnd(6), s: s + 330, ox: 0, y: 40, life: 10 }); f.fire = 1.8 * rage; } }
      else if (dist > 90 && launch(f, f.kind === 'boat' ? 0 : Math.random() < .5 ? -1 : 1)) f.fire = rnd(2.6, 4) / (1 + sector * .04); else { if (sector > 1) shoot(f, 88, rnd(-3, 3), rnd(-3, 3)); f.fire = rnd(.9, 1.6); } }
    if (dist > 30 && dist < 520) { vA.copy(f.pos).project(cam); const q = Math.hypot((vA.x - ret.x) * W / H, vA.y - ret.y); if (Math.abs(vA.x) < 1 && Math.abs(vA.y) < 1 && vA.z < 1 && q < bs) { bs = q; best = f; } }
  }
  if (best !== lock) { if (best) sfx.lock(); lock = best; }
  /* top: nişangâha yakın hedefe kendiliğinden ateş */
  fireT -= dt; if (mode === 'fly' && fireT < 0 && winT <= 0) { let t = lock && bs < .42 ? lock.pos : null, im = null; for (const m of inc) if (m.d > 20 && m.d < 85 && (!im || m.d < im.d) && Math.hypot(m.x - jet.position.x, m.y - jet.position.y) < 9 + m.d * .16) im = m; if (im) t = im; if (!t) { const m = items.find(i => i.kind === 'mine' && i.s > s + 20 && i.s < s + 260 && Math.abs(i.ox - ox) < 7 && Math.abs(i.y - y) < 7); if (m) t = m.pos; }
    if (t && shots.a.length < shots.n - 1) { fireT = .085; for (const e of [-1, 1]) { const o = jet.localToWorld(vA.set(e * 1.6, 0, -5)); vB.copy(t).sub(o); if (im) vB.addScaledVector(vC.set(im.rx, im.ry, im.rz), vB.length() / 500); const mv = lock && t === lock.pos && lock.kind !== 'boat', T = vB.length() / 430; if (mv) vB.x += (cx(s + lock.ds + spd * T) - cx(s + lock.ds)); vB.normalize().multiplyScalar(430); shots.a.push({ x: o.x, y: o.y, z: o.z, rx: vB.x, ry: vB.y, rz: vB.z, vx: vB.x, vy: vB.y, vz: vB.z - (mv || im ? spd : 0), t: 1.1 }); part(o.x, o.y, o.z - 1, 0, 0, -spd, .05, .8, .5, [5, 3, 1], 1); } sfx.gun(); } }
}
function updShots(dt) {
  const dmg = .75 + save.up[1] * .22;
  for (let i = shots.a.length - 1; i >= 0; i--) { const b = shots.a[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.t -= dt; let dead = b.t < 0 || b.y < 0; if (!dead) for (const f of foes) { const r = f.r + 1.5; if (Math.abs(b.z - f.pos.z) < 9 + r && (b.x - f.pos.x) ** 2 + (b.y - f.pos.y) ** 2 < r * r) { dead = true; part(b.x, b.y, b.z, rnd(-9, 9), rnd(-9, 9), -spd, .2, .8, 1.8, [6, 3.5, 1], 1); damageFoe(f, dmg); break; } } if (!dead) for (let j = inc.length - 1; j >= 0; j--) { const m = inc[j]; if (Math.abs(b.z - m.z) < 10 && (b.x - m.x) ** 2 + (b.y - m.y) ** 2 < 12) { dead = true; m.hp -= dmg; if (m.hp <= 0) killInc(j, 60); break; } } if (!dead) for (const m of items) if (m.kind === 'mine' && (b.x - m.pos.x) ** 2 + (b.y - m.pos.y) ** 2 + (b.z - m.pos.z) ** 2 < 90) { dead = true; m.hp -= dmg; if (m.hp <= 0 && !m.dead) { m.dead = 1; boom(m.pos.x, m.pos.y, m.pos.z, 1.2); sfx.boom(.5); addScore(40); gold++; } break; } if (dead) shots.a.splice(i, 1); }
  const J = jet.position, fvx = (cx(s + 1) - cx(s - 1)) / 2 * spd;
  for (let i = foeS.a.length - 1; i >= 0; i--) { const b = foeS.a[i]; b.x += (b.vx + fvx) * dt; b.y += b.vy * dt; b.z += (b.vz - spd) * dt; b.t -= dt; const dz = b.z - J.z; if (Math.abs(dz) < 5 && (b.x - J.x) ** 2 + (b.y - J.y) ** 2 < 9) { hurt(8 + sector * .8); boom(b.x, b.y, b.z, .4, -spd); foeS.a.splice(i, 1); } else if (b.t < 0 || dz > 25) foeS.a.splice(i, 1); }
  for (let i = mis.length - 1; i >= 0; i--) { const m = mis[i]; m.t += dt; if (m.f && !foes.includes(m.f)) m.f = lock; const sp = Math.min(spd + 40 + m.t * 260, spd + 300); if (m.f && m.t > .12) { vA.copy(m.f.pos); vB.set(vA.x - m.x, vA.y - m.y, vA.z - m.z).normalize().multiplyScalar(sp); const k = 1 - Math.exp(-(3 + m.t * 7) * dt); m.vx += (vB.x - m.vx) * k; m.vy += (vB.y - m.vy) * k; m.vz += (vB.z - m.vz) * k; } else m.vz = damp(m.vz, -sp, 4, dt); m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; part(m.x, m.y, m.z + 2, rnd(-1, 1), rnd(-1, 1), -spd * .35, .8, .7, 2.6, [.75, .72, .7], 0, .55); part(m.x, m.y, m.z + 2, 0, 0, m.vz * .8, .09, 1.1, .5, [6, 3, 1], 1); let hit = null; for (const f of foes) if (f.pos.distanceToSquared(vA.set(m.x, m.y, m.z)) < (f.r + 5) ** 2) hit = f; if (hit) { boom(m.x, m.y, m.z, 1.1, -spd * .6); sfx.boom(.6); damageFoe(hit, 13 + save.up[2] * 3.5); } if (hit || m.t > 4 || m.y < 0) mis.splice(i, 1); }
  updInc(dt); drawAll();
}
function updItems(dt) {
  for (let i = items.length - 1; i >= 0; i--) { const o = items[i], q = o.m; o.t += dt; const dz = s - o.s, dx = ox - o.ox, dy = y - o.y; let rm = dz > 30 || o.dead;
    if (o.kind === 'ring') { q.scale.setScalar(o.got ? 1 + (o.got += dt * 5) : 1 + Math.sin(o.t * 5) * .04); if (!o.got && dz > -3 && dz < 12 && dx * dx + dy * dy < 68) { o.got = .01; combo++; gold += 2; addScore(30 + combo * 10); hp = Math.min(hpM, hp + 2); boost = Math.min(1, boost + .12); sfx.ring(combo); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.28; part(o.pos.x + Math.cos(a) * 6, o.pos.y + Math.sin(a) * 6, o.pos.z, Math.cos(a) * 12, Math.sin(a) * 12, -spd * .9, .4, .9, .2, [5, 3, .7], 1); } } if (!o.got && dz > 14) combo = 0; if (o.got > 2) rm = true; }
    else if (o.kind === 'kit') { q.rotation.y += dt * 2.4; if (Math.abs(dz) < 6 && dx * dx + dy * dy < 60) { hp = Math.min(hpM, hp + hpM * .3); say('Gövde onarıldı', 1.3); sfx.ring(5); sfx.ring(8); rm = true; } }
    else if (o.kind === 'mine') { q.rotation.x += dt; q.rotation.y += dt * .7; if (Math.abs(dz) < 4.5 && dx * dx + dy * dy < 24 && !o.dead) { hurt(24); boom(o.pos.x, o.pos.y, o.pos.z, 1.5, -spd * .5); sfx.boom(.7); rm = true; } }
    else if (Math.abs(dz) < 6) { const col = Math.min(Math.abs(ox - 19), Math.abs(ox + 19)) < 4.6, deck = Math.abs(y - 40) < 4; if ((col && y < 78) || deck) { if (inv <= 0) { hurt(30); if (deck) ty = y < 40 ? 30 : 50; else tx = ox + (Math.abs(ox) < 19 ? -Math.sign(ox) * 10 : Math.sign(ox) * 10); } } else if (!o.ok && y < 38 && dz > 0) { o.ok = 1; addScore(120); say('Köprü geçişi +120', 1.1); } }
    if (rm) { scene.remove(q); items.splice(i, 1); } }
}
const ret = { x: 0, y: 0 };
function camera(dt) {
  const port = W < H, menu = mode === 'menu'; let fov;
  if (menu) { const a = 2.45 + Math.sin(time * .25) * .38, d = port ? 28 : 19; camT.set(jet.position.x + Math.sin(a) * d, jet.position.y + 3.6 + Math.sin(time * .2) * 1.2, jet.position.z + Math.cos(a) * d); look.copy(jet.position); if (!port) { const r = vA.set(Math.cos(a), 0, -Math.sin(a)); look.addScaledVector(r, 5.5); } else look.y -= 1; cam.position.copy(camT); fov = port ? 62 : 46; }
  else { const d = port ? 23 : 18, b = s - d, k = 1 - Math.exp(-9 * dt); camT.set(cx(b) + ox * .93, sunk ? 9 + smooth(sunk / 2.5) * 5 : y * .9 + 7, -b); if (snap) { cam.position.copy(camT); snap = false; } cam.position.x = lerp(cam.position.x, camT.x, k); cam.position.y = lerp(cam.position.y, camT.y, k); cam.position.z = camT.z; const f = s + 75; vA.set(cx(f) + ox * .88, y * .84 + (port ? 2 : 4), -f); if (sunk) { const q = smooth(sunk / 1.1); vA.lerp(vB.set(jet.position.x, 1, jet.position.z - 4), q); } look.copy(vA); fov = (port ? 74 : 58) + (spd - 98) * .13; if (shake > .01) { cam.position.x += rnd(-1, 1) * shake * .5; cam.position.y += rnd(-1, 1) * shake * .5; shake *= Math.exp(-5 * dt); } if (cam.position.y < 2.4) cam.position.y = 2.4; }
  cam.up.set(menu ? 0 : -roll * -.14, 1, 0); cam.fov = damp(cam.fov, fov, menu ? 50 : 5, dt); cam.lookAt(look); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}

/* ---------- Arayüz ---------- */
const UPS = ['Gövde', 'Top', 'Füze', 'Motor'], cost = i => Math.round(40 * Math.pow(1.55, save.up[i]) / 5) * 5, MAXU = 8;
let sel = save.sec, last = {};
const set = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } }, bar = (id, v) => { v = Math.round(clamp(v, 0, 1) * 200) / 200; if (last[id] !== v) { last[id] = v; $(id).style.transform = id === 'bstF' ? `scaleY(${v})` : `scaleX(${v})`; } };
function ui() {
  $('menu').hidden = mode !== 'menu'; $('hud').hidden = !(mode === 'fly' || mode === 'dead'); $('end').hidden = !(mode === 'over' || mode === 'win' || mode === 'pause');
  if (mode === 'menu') { $('mGold').textContent = save.gold; $('secName').textContent = BIOMES[(sel - 1) % 4].name; $('secSub').textContent = `Sektör ${sel}` + (save.best ? ` · En iyi ${save.best.toLocaleString('tr-TR')}` : ''); $('prev').disabled = sel <= 1; $('next').disabled = sel >= save.sec; $('snd').textContent = save.mute ? 'Ses kapalı' : 'Ses açık'; $('gfx').textContent = 'Grafik: ' + (save.gfx ? 'düşük' : 'otomatik');
    $('ups').innerHTML = UPS.map((n, i) => `<button data-i="${i}" ${save.up[i] >= MAXU || save.gold < cost(i) ? 'disabled' : ''}><b>${n}</b><i>${Array.from({ length: MAXU }, (_, k) => `<u class="${k < save.up[i] ? 'on' : ''}"></u>`).join('')}</i><small>${save.up[i] >= MAXU ? 'Tam' : cost(i) + ' altın'}</small></button>`).join(''); }
}
$('ups').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const i = +b.dataset.i; save.gold -= cost(i); save.up[i]++; store(); audio(); sfx.ring(save.up[i]); ui(); };
const pick = d => { sel = clamp(sel + d, 1, save.sec); const b = BIOMES[(sel - 1) % 4]; if (b !== B) { s = 0; setBiome(b); } ui(); };
$('prev').onclick = () => pick(-1); $('next').onclick = () => pick(1); $('go').onclick = () => start(sel);
$('snd').onclick = () => { save.mute = !save.mute; audio(); if (master) master.gain.value = save.mute ? 0 : .55; store(); ui(); };
$('gfx').onclick = () => { save.gfx = save.gfx ? 0 : 1; scale = 1; store(); resize(); ui(); };
function finish(kind) {
  mode = kind; const w = kind === 'win', p = kind === 'pause', prize = w ? 50 + sector * 15 : 0; if (!p) { gold += prize; save.gold += gold; save.best = Math.max(save.best, Math.round(score)); if (w) { save.sec = Math.max(save.sec, sector + 1); sel = sector + 1; sfx.win(); } else sel = sector; store(); }
  $('eT').textContent = p ? 'Duraklatıldı' : w ? 'Sektör temiz' : sunk ? 'Suya çakıldın' : 'Düşürüldün'; $('eP').textContent = p ? BIOMES[(sector - 1) % 4].name : w ? `Sıradaki: ${BIOMES[sector % 4].name}` : sunk ? 'Altının sende kaldı. Uyarı çıkınca hemen yüksel.' : 'Altının sende kaldı. Uçağını güçlendirip yeniden dene.';
  $('eD').innerHTML = [['Puan', Math.round(score).toLocaleString('tr-TR')], ['Düşürülen', kills], ['Altın', '+' + gold]].map(a => `<dt>${a[0]}</dt><dd>${a[1]}</dd>`).join(''); $('eGo').textContent = p ? 'Devam et' : w ? 'Sonraki sektör' : 'Yeniden dene'; $('eMenu').textContent = p ? 'Uçuşu bitir' : 'Hangara dön'; if (engG) engG.gain.value = 0; ui();
}
const pause = () => { if (mode === 'fly' && winT <= 0) { ptr = null; wantBoost = false; finish('pause'); } };
$('pause').onclick = pause; $('eGo').onclick = () => { if (mode === 'pause') { mode = 'fly'; ui(); } else start(mode === 'win' ? sector + 1 : sector); };
$('eMenu').onclick = () => { if (mode === 'pause') { save.gold += gold; store(); sel = sector; } clearAll(); drawAll(); sunk = 0; s = 0; ox = 0; y = 24; jet.visible = true; mode = 'menu'; const b = BIOMES[(sel - 1) % 4]; setBiome(b); ui(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); ac?.suspend?.(); } else if (ac) ac.resume(); });

/* ---------- Döngü ---------- */
let lastT = 0, acc = 0, frames = 0;
function step(dt) {
  time += dt; U.uTime.value = time; const g = dt * slow;
  if (mode === 'fly' || mode === 'dead') {
    if (mode === 'fly') fly(g); else { if (sunk) sink(g); else s += 30 * g; if ((deadT -= dt) < 0) return finish('over'); }
    updFoes(g); updShots(g); updItems(g); if (winT > 0 && mode === 'fly') { slow = damp(slow, 1, 1.2, dt); if ((winT -= dt) <= 0) { finish('win'); } }
    set('sc', Math.round(score).toLocaleString('tr-TR')); set('mult', mult > 1.15 ? '×' + mult.toFixed(1).replace('.', ',') : ''); set('hg', '' + gold); set('mN', '' + ammo); bar('hpB', hp / hpM); $('hpB').style.background = hp < hpM * .3 ? '#ff5a1f' : ''; bar('prB', s / LEN); bar('bstF', boost); $('bossW').hidden = !boss; if (boss) bar('bossB', boss.hp / boss.max); if (msgT > 0 && (msgT -= dt) <= 0) $('msg').style.opacity = 0;
    const o = +$('hurt').style.opacity; if (o > 0) $('hurt').style.opacity = o < .02 ? 0 : o * Math.exp(-4 * dt);
  } else if (mode === 'menu') { s += 60 * dt; spd = 60; vx = Math.cos(time * .5) * 9; ox = Math.sin(time * .5) * 12; y = 25 + Math.sin(time * .37) * 3; vy = 0; placeJet(dt); if (s > 60000) s = 0; }
  if (B.storm && (flashT -= dt) < 0) { flashT = rnd(3, 8); U.uFlash.value = 1.1; noise(2.2, 260, 40, .5); } U.uFlash.value *= Math.exp(-6 * dt);
  updateChunks(s); updClouds(s, dt); updParts(g); camera(dt);
  const vap = boosting ? smooth((spd - 130) / 40) : 0; vapM.uniforms.uA.value = damp(vapM.uniforms.uA.value, vap, 7, dt); vapor.visible = vapM.uniforms.uA.value > .01; flP.uniforms.uPow.value = damp(flP.uniforms.uPow.value, sunk ? 0 : boosting ? 1.8 : .85, 6, dt); pF.uniforms.bo.value = damp(pF.uniforms.bo.value, boosting ? 1 : 0, 4, dt);
  jet.updateMatrixWorld(); updTrails(clamp(Math.abs(vx) / 45 + Math.abs(vy) / 50 + (boosting ? .6 : 0) - .25, 0, 1)); if (mode === 'dead' || !jet.visible) for (const t of trails) t.h.forEach(h => h[3] = 0);
  watM.uniforms.uJet.value.copy(jet.position); water.position.set(cx(s), 0, -s - 900); sunL.position.copy(U.uSun.value).multiplyScalar(100).add(jet.position); sunL.target.position.copy(jet.position); sunL.target.updateMatrixWorld();
  shadow.visible = jet.visible && !sunk; const sh = Math.max(.15, height(jet.position.x, s) + .3); shadow.position.set(jet.position.x, sh, jet.position.z); shadow.scale.set(15 + y * .12, 1, 19 + y * .12); shadow.rotation.y = jet.rotation.y; shadow.material.uniforms.a.value = .55 * Math.exp(-y * .028);
  if (engG && ac) { const on = mode === 'fly' ? (boosting ? .5 : .24) : 0; engG.gain.setTargetAtTime(on, ac.currentTime, .15); engF.frequency.setTargetAtTime(boosting ? 1500 : 420 + Math.abs(vx) * 6, ac.currentTime, .2); }
  hudInc(); $('hud').classList.toggle('sunk', !!sunk);
  if (mode === 'fly') { jet.localToWorld(vA.set(0, 0, -210)).project(cam); ret.x = damp(ret.x, vA.x, 14, dt); ret.y = damp(ret.y, vA.y, 14, dt); $('ret').style.transform = `translate(${(ret.x * .5 + .5) * W}px,${(.5 - ret.y * .5) * H}px)`; if (lock) { vA.copy(lock.pos).project(cam); const k = lock.kind === 'boss' ? 2.2 : 1; $('lock').style.transform = `translate(${(vA.x * .5 + .5) * W}px,${(.5 - vA.y * .5) * H}px) scale(${k})`; } $('lock').style.opacity = lock ? 1 : 0; } else $('lock').style.opacity = 0;
}
function tick(t) {
  requestAnimationFrame(tick); if (window.__hold) return; const raw = (t - lastT) / 1000; lastT = t; const dt = clamp(raw, .001, .05);
  if (mode === 'pause' || mode === 'over' || mode === 'win') { if (innerWidth !== W || innerHeight !== H) { resize(); render(); } return; }
  if (innerWidth !== W || innerHeight !== H) resize();
  step(dt); render();
  /* kare hızına göre çözünürlük ayarı */
  if (raw < .25) { acc += raw; if (++frames >= 50) { const f = acc / frames; acc = frames = 0; if (f > .0225 && scale > .5) { scale = Math.max(.5, scale * .86); resize(); } else if (f < .0172 && scale < 1 && !tick.up) { tick.up = 1; scale = Math.min(1, scale * 1.08); resize(); } } }
}
R.info.autoReset = true; resize(); setBiome(BIOMES[(sel - 1) % 4]); y = 24; ui();
window.__game = { step, render, start, get st() { return { mode, s, hp, score, gold, sector, kills, ox, y, foes: foes.length, boss: !!boss, parts: parts.length, B: B.name, calls: R.info.render }; }, to(a) { s = a; events = events.filter(e => e.s > a); snap = true; updateChunks(s, true); clouds.forEach((c, i) => putCloud(c, s + i / B.cloud * 1700)); }, aim(a, b) { tx = a; ty = b; }, boost(v) { wantBoost = v; }, missile: fireMissile, god() { hp = hpM; }, targets: () => ({ foes, items, foeS: foeS.a, inc }) };
requestAnimationFrame(tick);
}
