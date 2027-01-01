// Forests: multi-view impostors scattered from the land-cover mask, real branches and leaf clusters close to the camera; turf from scanned grass.
import { THREE, U, mapToWorld, worldToMap, rng, clamp, smooth, GLSL_NOISE } from './common.js';
import * as L from './loader.js';
import { surfaceMaterial, GLSL_SURF, GLSL_SUNV } from './material.js';

const MAPP = 'vec3 mapPosC(vec2 m,float h){float d=length(m),a=d/6371000.;float s=a<1e-3?1.-a*a/6.:sin(a)/a;float q=sin(a*.5);vec2 x=m*s*(1.+h/6371000.);return vec3(x.x,h*cos(a)-2.*6371000.*q*q,-x.y)-uCam;}\n';
const CLEAR = [[-330, -430, 52], [-170, -410, 48], [-252, -352, 48], [-575, -560, 34], [-430, -705, 34], [-190, -770, 34], [70, -700, 34], [-50, -520, 34], [30, -590, 34], [-395, -490, 40]];
const TS = 768, SP = 12.5, SPECIES = 4;
const LEAF = /* glsl */`uniform float uNear;
  vec3 leafTone(vec3 al,float r,float y){float h=fract(r*7.13),lm=dot(al,vec3(.3,.6,.1));al=mix(al,lm*mix(vec3(.80,1.13,.46),vec3(1.12,1.06,.52),h*h),.68);return al*(.74+.5*fract(r*3.71))*mix(.62,1.05,smoothstep(0.,.7,y));}
  vec3 leafLight(vec3 al,vec3 P,vec3 N,vec3 V,float vis,float ao,float th){float nl=dot(N,uSun),w=max(nl*.80+.20,0.);vec3 E=vSunC*vis;vec3 am=ambient(N)*1.12*ao,c=al*.3183*(E*w*mix(.75,1.,ao)+am);gAmb=dot(am,vec3(.3,.6,.1))/max(dot(E*w+am,vec3(.3,.6,.1)),1e-6);
    c+=al*vec3(1.12,1.22,.38)*E*th*pow(clamp(dot(-V,uSun)*.5+.5,0.,1.),4.);vec3 H=normalize(V+uSun);c+=E*max(nl,0.)*.022*pow(max(dot(N,H),0.),14.)+ambient(reflect(-V,N))*.3183*.034*ao;return c+al*.3183*flashDiffuse(P,N);}
`;
export class Trees {
  constructor(engine) { this.e = engine; this.q = engine.q; this.group = new THREE.Group(); this.tiles = new Map(); this.tick = 0; }
  async load(meta) {
    const [near, c, n, im] = await Promise.all([this.q.near ? Promise.all([L.pngBytes('assets/fx/near.png'), L.texture('assets/fx/leaf_c.webp', { aniso: 4 }), L.texture('assets/fx/leaf_n.webp'), L.texture('assets/fx/bark.webp', { repeat: true, aniso: 4 })]) : null, L.texture('assets/fx/tree_c.webp', { aniso: 2, max: this.q.low ? 1024 : 0 }), L.texture('assets/fx/tree_n.webp', { max: this.q.low ? 1024 : 0 }), L.image('assets/terrain/m0.webp', 2048)]); this.meta = meta || await L.json('assets/fx/trees.json');
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 1024, 1024); const d = x.getImageData(0, 0, 1024, 1024).data; this.mask = new Uint8Array(1024 * 1024); this.wet = new Uint8Array(1024 * 1024); this.urb = new Uint8Array(1024 * 1024); for (let i = 0; i < this.mask.length; i++) { this.mask[i] = d[i * 4 + 1]; this.wet[i] = d[i * 4]; this.urb[i] = d[i * 4 + 2]; }
    const si = await L.image('assets/tex/site.webp', 1024); cv.width = si.width; cv.height = si.height; x.drawImage(si, 0, 0); const sd = x.getImageData(0, 0, si.width, si.height).data; this.sn = si.width; this.hard = new Uint8Array(this.sn * this.sn); for (let i = 0; i < this.hard.length; i++) this.hard[i] = Math.max(sd[i * 4], sd[i * 4 + 2]) > 70 ? 1 : 0;
    this.geo(); this.mats(c, n); this.manual(); if (near) this.buildNear(near);
  }
  geo() { this.quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3); this.qi = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1); }
  mats(c, n) {
    const M = this.meta, u = { tC: { value: c }, tN: { value: n }, uSp: { value: M.map(m => new THREE.Vector4(m.h, m.ext, m.k || 1, 0)) }, uFar: { value: 3500 }, uNear: { value: 0 } }; this.u = u;
    const V = dir => /* glsl */`in vec4 aT; in vec4 aK; uniform vec4 uSp[${SPECIES}]; uniform float uFar,uNear; flat out float vF; out vec2 vA,vB; flat out float vW; out vec3 vP; flat out vec4 vK; flat out vec2 vR; out float vY;
      void main(){int sp=int(aK.x+.5);vec4 S=uSp[sp];vec3 b=mapPosC(aT.xy,aT.z);float D=length(b);vF=uNear>0.?smoothstep(uNear*.80,uNear*.97,D):1.;float sz=vF<=0.?0.:aT.w*aK.w;sz*=1.-smoothstep(uFar*.86,uFar,D);sz*=smoothstep(.34,.56,length(b+vec3(0.,aT.w*.5,0.))/aT.w);float hgt=sz,ext=sz*S.y/S.x;vec3 up=vec3(0.,1.,0.);vec3 ctr=b+up*hgt*.49;vec3 v=${dir};
        vec3 x=normalize(cross(v,abs(v.y)>.995?vec3(0.,0.,-1.):up)),y=cross(x,v);float el=asin(clamp(-v.y,-1.,1.))*57.2958;float r=el<22.?0.:el<58.?1.:2.;float az=atan(v.z,-v.x)-aK.y;float f=mod(az/6.2831853*8.+16.,8.);float i0=floor(f);vW=f-i0;vec2 q=position.xy*.5;
        vec3 p=ctr+(x*q.x+y*q.y)*ext;float sway=sin(uTime*1.3+aT.x*.13+aT.y*.09)*.012*hgt*(q.y+.5);p.x+=sway;vP=p;vec2 t=vec2(q.x+.5,.5-q.y);t=clamp(t,.004,.996);float row=(float(sp)*3.+r+t.y)/float(${SPECIES * 3});vA=vec2((i0+t.x)/8.,row);vB=vec2((mod(i0+1.,8.)+t.x)/8.,row);vK=vec4(aK.z,D,sz,float(sp));vR=vec2(cos(aK.y),sin(aK.y));vY=q.y+.5;SUN gl_Position=sz<=.01?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`;
    this.mat = surfaceMaterial({ uniforms: u, side: THREE.DoubleSide, alphaToCoverage: this.q.msaa > 0, vert: 'uniform float uTime;' + GLSL_SUNV + MAPP + V('normalize(ctr)').replace('SUN', 'sunVertex(p);'), frag: GLSL_SURF + LEAF + /* glsl */`
      in vec2 vA,vB; flat in float vW,vF; in vec3 vP; flat in vec4 vK; flat in vec2 vR; in float vY; uniform sampler2D tC,tN;
      void main(){if(vF<1.&&ign(gl_FragCoord.xy*1.7+11.+5.588238*uJitF)>=vF)discard;vec4 c=mix(texture(tC,vA),texture(tC,vB),smoothstep(.25,.75,vW));vec2 tw=fwidth(vA)*vec2(2048.,3072.);float mip=max(0.,log2(max(tw.x,tw.y)));float a=c.a*(1.+mip*.28);
        ${this.q.msaa > 0 ? 'a=clamp((a-.42)/max(fwidth(a),.08)+.5,0.,1.);if(a<.02)discard;' : this.q.taa ? 'if(a<.30+.24*ign(gl_FragCoord.xy+5.588238*uJitF))discard;a=.62;' : 'if(a<.42)discard;a=.62;'}
        vec3 n=mix(texture(tN,vA),texture(tN,vB),vW).xyz*2.-1.;n=vec3(n.x*vR.x-n.y*vR.y,n.x*vR.y+n.y*vR.x,n.z);vec3 N=normalize(vec3(n.x,n.z,-n.y)+vec3(0.,.25,0.));vec3 V=-normalize(vP);
        vec3 al=leafTone(c.rgb*c.rgb,vK.x,vY);
        float vis=cloudShadow(vP)*(vK.y<2500.?mix(1.,sunShadow(vP+N*vK.z*.06,N),.85):1.);float nl=dot(N,uSun);
        if(uIR>.5){o=vec4(vec3(.385+.05*max(nl,0.)*vis*min(vSunC.g*.06,1.)+(c.g-.3)*.03),a);return;}
        vec3 col=leafLight(al,vP,N,V,vis,1.,.13*c.a);o=vec4(col,a);}` });
    this.sm = surfaceMaterial({ uniforms: u, side: THREE.DoubleSide, vert: 'uniform float uTime;uniform vec3 uCam,uSun;' + MAPP + V('-uSun').replace('SUN', ''), frag: 'in vec2 vA;uniform sampler2D tC;void main(){if(texture(tC,vA).a<.42)discard;o=vec4(0.);}' });
  }
  /** Real geometry for the closest trees: low-polygon wood and cards with pictures of scanned leaf clusters */
  buildNear([b, c, n, bark]) {
    const hl = new DataView(b.buffer).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))), base = 4 + hl, R = rng(77), cap = this.q.nearMax;
    const POS = /* glsl */`in vec3 aN; in vec4 aU,aT,aK; uniform float uTime,uNear; out vec3 vP,vN,vL,vLN; out vec3 vU; out float vO; flat out vec4 vK; flat out float vF;
      void main(){vec3 b=mapPosC(aT.xy,aT.z);float D=length(b),s=aT.w*aK.w,c=cos(aK.y),n=sin(aK.y),ph=aT.x*.13+aT.y*.09;vF=smoothstep(uNear*.80,uNear*.97,D);vec3 q=position*s;if(aU.z>=0.)q+=sin(uTime*vec3(2.9,2.3,3.4)+position.zxy*37.+ph)*.0035*s*vec3(1.,.6,1.);
        vec3 w=vec3(q.x*c+q.z*n,q.y,q.z*c-q.x*n);w.x+=sin(uTime*1.3+ph)*.012*s*position.y;vP=b+w;vN=vec3(aN.x*c+aN.z*n,aN.y,aN.z*c-aN.x*n);vL=q;vLN=aN;vU=aU.xyz;vO=aU.w;vK=vec4(aK.z,D,position.y,aK.x);SUN gl_Position=vF>=1.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(vP,1.);}`;
    const FR = 'vec2 at(vec3 u){float k=floor(u.z+.5);return (vec2(mod(k,6.),floor(k/6.))+clamp(u.xy,.012,.988))/vec2(6.,3.);}\n', u = { tL: { value: c }, tM: { value: n }, tB: { value: bark }, uNear: this.u.uNear };
    const mat = surfaceMaterial({ uniforms: u, side: THREE.DoubleSide, alphaToCoverage: this.q.msaa > 0, vert: GLSL_SUNV + MAPP + POS.replace('SUN', 'sunVertex(vP);'), frag: GLSL_SURF + LEAF + FR + /* glsl */`
      in vec3 vP,vN,vL,vLN,vU; in float vO; flat in vec4 vK; flat in float vF; uniform sampler2D tL,tM,tB;
      void main(){if(vF>0.&&ign(gl_FragCoord.xy*1.7+11.+5.588238*uJitF)<vF)discard;vec3 V=-normalize(vP),N,al;float a=1.,ao=vO,th=0.;
        if(vU.z<0.){N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 w=abs(vLN);w/=w.x+w.z+.001;vec3 t=texture(tB,vL.zy*.9).rgb*w.x+texture(tB,vL.xy*.9+.37).rgb*w.z;float g=dot(t,vec3(.4));N=normalize(N+(vec3(dFdx(g))*normalize(dFdx(vP))+vec3(dFdy(g))*normalize(dFdy(vP)))*-2.2*exp(-vK.y*.06));al=t*t*(vK.w<.5?vec3(1.05,1.05,1.15):vK.w<1.5?vec3(1.5,1.7,2.2):vK.w<2.5?vec3(1.5,1.65,2.1):vec3(1.2,1.2,1.4));}
        else{vec2 uv=at(vU);vec4 c=texture(tL,uv);vec2 tw=fwidth(vU.xy)*256.;float mip=max(0.,log2(max(tw.x,tw.y)));a=c.a*(1.+mip*.30);${this.q.msaa > 0 ? 'a=clamp((a-.40)/max(fwidth(a),.08)+.5,0.,1.);if(a<.02)discard;' : this.q.taa ? 'if(a<.28+.24*ign(gl_FragCoord.xy+5.588238*uJitF))discard;' : 'if(a<.4)discard;'}
          vec3 F=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(F,V)<0.)F=-F;vec3 m=texture(tM,uv).xyz*2.-1.;N=normalize(vN*.95+perturb(F,vP,vU.xy,vec3(m.x,-m.y,m.z))*.80+vec3(0.,.15,0.));al=leafTone(c.rgb*c.rgb*1.12,vK.x,vK.z);th=.12*mix(.5,1.2,ao);}
        float vis=cloudShadow(vP)*sunShadow(vP+N*.04,N);if(uIR>.5){o=vec4(vec3(.385+.05*max(dot(N,uSun),0.)*vis*min(vSunC.g*.06,1.)+(al.g-.08)*.1),a);return;}
        vec3 c=leafLight(al,vP,N,V,vis,ao,th);o=vec4(c,${this.q.msaa > 0 ? 'a' : 'vU.z<0.?gAmb:min(gAmb,.7)'});}` });
    const sm = surfaceMaterial({ uniforms: u, side: THREE.DoubleSide, vert: 'uniform vec3 uCam;' + MAPP + POS.replace('SUN', ''), frag: FR + 'in vec3 vU; flat in vec4 vK; uniform sampler2D tL;void main(){if(vU.z>=0.&&texture(tL,at(vU)).a<.36)discard;o=vec4(0.);}' });
    this.nr = H.sp.map((S, sp) => {
      const I16 = (o, k) => new Int16Array(b.buffer.slice(base + o, base + o + k * 2)), P = I16(S.p, S.nv * 3), Q = new Int8Array(b.buffer.slice(base + S.n, base + S.n + S.nv * 3)), T = new Uint16Array(b.buffer.slice(base + S.t, base + S.t + S.nt * 6)), C = I16(S.c, S.k * 12), v = [], nn = [], uu = [], ix = [], cc = S.cc, er = S.er, k1 = 1 / 16384, dep = (x, y, z) => { const a = (x - cc[0]) / er[0], b = (y - cc[1]) / er[1], c = (z - cc[2]) / er[2]; return [Math.hypot(a, b, c), a, b, c]; }, occ = (r, y) => (.40 + .60 * smooth(.25, 1.0, r)) * (.78 + .22 * smooth(-.7, .4, y));
      for (let i = 0; i < S.nv; i++) { const x = P[i * 3] * k1, y = P[i * 3 + 1] * k1, z = P[i * 3 + 2] * k1, d = dep(x, y, z); v.push(x, y, z); nn.push(Q[i * 3] / 127, Q[i * 3 + 1] / 127, Q[i * 3 + 2] / 127); uu.push(0, 0, -1, Math.min(1, d[0] < 1.05 ? occ(d[0], d[2]) + .1 : 1)); } for (const t of T) ix.push(t);
      const [per, sc, row] = [[9, .42, 0], [5, .72, 1], [4, .78, 0], [3, .9, 2]][sp], nr3 = q => { const l = Math.hypot(...q) || 1; return q.map(t => t / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      for (let i = 0; i < S.k; i++) { // every cluster is a handful of twigs: small pictures turned at random inside its ellipsoid
        const g = q => [C[i * 12 + q * 3] * k1, C[i * 12 + q * 3 + 1] * k1, C[i * 12 + q * 3 + 2] * k1], c0 = g(0), A = g(1), B = g(2), Z = g(3), hw = Math.hypot(...A) * sc;
        for (let w = 0; w < per; w++) {
          const f = [R(), R(), R()].map(t => (t * 2 - 1) * (per > 5 ? .66 : .46)), q = [0, 1, 2].map(j => c0[j] + A[j] * f[0] + B[j] * f[1] + Z[j] * f[2]), d0 = dep(...q), l0 = Math.hypot(d0[1], d0[2], d0[3]) || 1, out = [d0[1] / l0, d0[2] / l0, d0[3] / l0], n = nr3([out[0] * .5 + R() * 2 - 1, out[1] * .5 + .35 + R() * 2 - 1, out[2] * .5 + R() * 2 - 1]), t = nr3(cr(n, [R() - .5, R() - .5, R() - .5])), b2 = cr(n, t), pic = row * 6 + (R() * 6 | 0), fx = R() < .5 ? -1 : 1, z = hw * (.8 + .4 * R()), o = v.length / 3, o0 = occ(d0[0], d0[2]);
          for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 1, 2].map(j => q[j] + (t[j] * a + b2[j] * e) * z), d = dep(...p), l = Math.hypot(d[1], d[2], d[3]) || 1; v.push(...p); nn.push(d[1] / l, d[2] / l + .18, d[3] / l); uu.push((a * fx + 1) / 2, (1 - e) / 2, pic, o0); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
      }
      const G = new THREE.InstancedBufferGeometry(), ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 8), 8).setUsage(THREE.DynamicDrawUsage); G.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); G.setAttribute('aN', new THREE.Float32BufferAttribute(nn, 3)); G.setAttribute('aU', new THREE.Float32BufferAttribute(uu, 4)); G.setIndex(ix); G.setAttribute('aT', new THREE.InterleavedBufferAttribute(ib, 4, 0)); G.setAttribute('aK', new THREE.InterleavedBufferAttribute(ib, 4, 4)); G.instanceCount = 0;
      const o = new THREE.Mesh(G, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 6; o.visible = false; o.userData.shadowMat = sm; this.group.add(o); return { o, ib, n: 0 };
    });
  }
  /** Choose the trees that are drawn as real geometry this time; the rest stay impostors */
  gather(m, cam, zoom) {
    if (!this.nr) return; const R0 = this.q.near * Math.min(zoom, 1.8), l = this._g; if (l && Math.abs(l.e - m.e) + Math.abs(l.n - m.n) + Math.abs(l.h - m.h) < 1.5 && l.R === R0 && this.tick - l.t < 40) return; this._g = { e: m.e, n: m.n, h: m.h, R: R0, t: this.tick };
    const Q = R0 + 4, out = [], see = a => { for (let q = 0; q < a.length; q += 8) { const x = a[q] - m.e, y = a[q + 1] - m.n; if (x > Q || x < -Q || y > Q || y < -Q) continue; const z = a[q + 2] - m.h, d = Math.sqrt(x * x + y * y + z * z); if (d < Q) out.push([d, a, q]); } };
    see(this.near.geometry.attributes.aT.data.array); for (let i = Math.floor((m.e - Q) / TS); i <= Math.floor((m.e + Q) / TS); i++) for (let j = Math.floor((m.n - Q) / TS); j <= Math.floor((m.n + Q) / TS); j++) { const t = this.tiles.get(i * 4096 + j); if (t && t.c) see(t.a); }
    out.sort((a, b) => a[0] - b[0]); const cap = this.q.nearMax; this.u.uNear.value = out.length > cap ? Math.min(R0, out[cap][0] - 2.2) : R0; for (const s of this.nr) s.n = 0;
    for (let i = 0; i < Math.min(cap, out.length); i++) { const [, a, q] = out[i], s = this.nr[a[q + 4] + .5 | 0], w = s.ib.array; for (let b = 0; b < 8; b++) w[s.n * 8 + b] = a[q + b]; s.n++; }
    for (const s of this.nr) { s.o.visible = s.n > 0; s.o.geometry.instanceCount = s.n; if (s.n) { s.ib.clearUpdateRanges(); s.ib.addUpdateRange(0, s.n * 8); s.ib.needsUpdate = true; } }
  }
  mk(arr, k) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', this.quad); g.setIndex(this.qi); const ib = new THREE.InstancedInterleavedBuffer(arr, 8); g.setAttribute('aT', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aK', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = k;
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 7; m.userData.shadowMat = this.sm; this.group.add(m); return m;
  }
  /** True on runways, tracks and vehicle pads */
  paved(e, n) { const u = e / 3000 + .5, v = .5 - (n + 200) / 3000; if (u < 0 || v < 0 || u >= 1 || v >= 1) return false; if (this.hard[(v * this.sn | 0) * this.sn + (u * this.sn | 0)]) return true; for (const p of CLEAR) if (Math.hypot(e - p[0], n - p[1]) < p[2]) return true; return false; }
  sample(a, e, n) { const x = (e / 40960 + .5) * 1024 - .5, y = (.5 - n / 40960) * 1024 - .5; if (x < 0 || y < 0 || x > 1022 || y > 1022) return 0; const i = x | 0, j = y | 0, u = x - i, v = y - j, p = j * 1024 + i; return ((a[p] * (1 - u) + a[p + 1] * u) * (1 - v) + (a[p + 1024] * (1 - u) + a[p + 1025] * u) * v) / 255; }
  tile(i, j) {
    const R = rng((i * 73856093 ^ j * 19349663) >>> 0), N = Math.floor(TS / SP), out = [], ter = this.e.terrain; let hi = -1e9, lo = 1e9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const e = (i + (x + R()) / N) * TS, n = (j + (y + R()) / N) * TS, r = R(), s = R(), k = R(), z = R(); let m = this.sample(this.mask, e, n); const w = this.sample(this.wet, e, n), u = this.sample(this.urb, e, n); if (w > .35) continue; m = Math.max(m, u * .16 * (1 - w)); if (Math.abs(e) < 1500 && Math.abs(n + 200) < 1500 && m < .6) m *= .12; if (r > m * .92 || this.paved(e, n)) continue; const h = ter.height(e, n); if (h < 1.2) continue; hi = Math.max(hi, h); lo = Math.min(lo, h);
      const sp = u > .3 ? (k < .5 ? 2 : 1) : k < .46 ? 0 : k < .80 ? 1 : k < .95 ? 2 : 3, size = [13, 9.5, 7.5, 3.2][sp] * (.62 + .75 * s) * (h > 1700 ? .6 : 1) * (.5 + .5 * smooth(250, 1100, Math.hypot(e + 252, n + 352))); out.push(e, n, h - .15, size, sp, z * 6.283, R(), 1);
    }
    // shuffled so that any prefix is an even subset
    const c = out.length / 8, a = new Float32Array(out.length), ix = [...Array(c).keys()]; for (let q = c - 1; q > 0; q--) { const p = R() * (q + 1) | 0; [ix[q], ix[p]] = [ix[p], ix[q]]; } ix.forEach((s, q) => { for (let b = 0; b < 8; b++) a[q * 8 + b] = out[s * 8 + b]; });
    const t = { c, m: c ? this.mk(a, c) : null, used: 0, e: (i + .5) * TS, n: (j + .5) * TS, h: c ? (hi + lo) / 2 : 0, r: TS * .72 + (c ? (hi - lo) / 2 : 0) + 10, lod: 1, a }; if (t.m) t.m.visible = false; return t;
  }
  /** Rows and clumps placed by hand around the battery so the position is not bare */
  manual() {
    const R = rng(21), v = [], ter = this.e.terrain, add = (e, n, sp, s) => v.push(e, n, ter.height(e, n) - .1, s, sp, R() * 6.28, R(), 1), row = (a, b, c, d, st, j, sp, s) => { const l = Math.hypot(c - a, d - b), k = Math.floor(l / st); for (let i = 0; i <= k; i++) { const e = a + (c - a) * i / k + (R() - .5) * j, n = b + (d - b) * i / k + (R() - .5) * j; if (R() < .14 || this.paved(e, n)) continue; add(e, n, R() < .75 ? sp : 1, s * (.75 + R() * .5)); } };
    row(-760, -470, -640, -690, 9, 4, 0, 7.6); row(-640, -690, -480, -860, 9, 4, 1, 7.2); row(-480, -860, -60, -900, 10, 5, 0, 11); row(-60, -900, 250, -860, 11, 6, 1, 9); row(-560, -330, -420, -280, 8, 3, 1, 6.8); row(-300, -520, -240, -640, 8, 3, 2, 6); row(-90, -480, 60, -560, 9, 4, 1, 7.6);
    for (let i = 0; i < 90; i++) { const a = R() * 6.28, r = 60 + R() * 420, e = -330 + Math.cos(a) * r, n = -560 + Math.sin(a) * r; if (this.paved(e, n)) continue; add(e, n, 3, 1.4 + R() * 1.8); }
    this.near = this.mk(new Float32Array(v), v.length / 8);
  }
  /** How much the trees around a ground camera get in the way when it looks towards (e1, n1): 0 is a clear view */
  hidden(e, n, e1, n1) {
    const l = Math.hypot(e1 - e, n1 - n) || 1, R = 34; let s = 0; const see = a => { for (let q = 0; q < a.length; q += 8) { const x = a[q] - e, y = a[q + 1] - n, d = Math.hypot(x, y); if (d > R || a[q + 3] < 2.5) continue; const c = (x * (e1 - e) + y * (n1 - n)) / (d * l + .01); s += (1 - d / R) * a[q + 3] * (d < 7 ? 3 : 1) * smooth(-.1, .7, c); } };
    see(this.near.geometry.attributes.aT.data.array); for (let i = Math.floor((e - R) / TS); i <= Math.floor((e + R) / TS); i++) for (let j = Math.floor((n - R) / TS); j <= Math.floor((n + R) / TS); j++) { const k = i * 4096 + j; let t = this.tiles.get(k); if (!t) this.tiles.set(k, t = this.tile(i, j)); see(t.a); } return s;
  }
  /** Trunks near a point as obstacles: e, n, e, n, radius */
  trunks(e, n, R) { const out = [], see = a => { for (let q = 0; q < a.length; q += 8) { const s = a[q + 3]; if (s < 3 || Math.abs(a[q] - e) > R || Math.abs(a[q + 1] - n) > R) continue; const o = this.meta[a[q + 4] + .5 | 0].o || [0, 0], c = Math.cos(a[q + 5]), k = Math.sin(a[q + 5]), e1 = a[q] + s * (o[0] * c - o[1] * k), n1 = a[q + 1] + s * (o[0] * k + o[1] * c); out.push([e1, n1, e1, n1, .12 + s * .018]); } }; see(this.near.geometry.attributes.aT.data.array); for (let i = Math.floor((e - R) / TS); i <= Math.floor((e + R) / TS); i++) for (let j = Math.floor((n - R) / TS); j <= Math.floor((n + R) / TS); j++) { const k = i * 4096 + j; let t = this.tiles.get(k); if (!t) this.tiles.set(k, t = this.tile(i, j)); see(t.a); } return out; }
  update(cam, camera) {
    const q = this.q, m = worldToMap(cam, this._m || (this._m = {})), agl = this.e.agl || 0, zoom = clamp(50 / camera.fov, 1, 5), R = 3300 * Math.sqrt(q.trees) * (agl > 2500 ? clamp(1 - (agl - 2500) / 2500, 0, 1) : 1) + (agl < 5000 ? 200 : 0), far = Math.min(R * zoom, 12000); this.u.uFar.value = far; this.group.visible = agl < 5000; if (!this.group.visible) return; this.gather(m, cam, zoom);
    const fr = this._f || (this._f = new THREE.Frustum()), pm = this._p || (this._p = new THREE.Matrix4()), sp = this._s || (this._s = new THREE.Sphere()), w = {}; pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm, THREE.WebGLCoordinateSystem, camera.reversedDepth); this.tick++;
    let made = 0; const i0 = Math.floor((m.e - far) / TS), i1 = Math.floor((m.e + far) / TS), j0 = Math.floor((m.n - far) / TS), j1 = Math.floor((m.n + far) / TS), want = []; for (const t of this.tiles.values()) if (t.m) t.m.visible = false;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const ce = (i + .5) * TS, cn = (j + .5) * TS, k = i * 4096 + j, t = this.tiles.get(k), d = Math.max(0, Math.hypot(ce - m.e, cn - m.n) - TS * .5); if (d > far || Math.abs(ce) > 20480 || Math.abs(cn) > 20480) continue; mapToWorld(ce, cn, t ? t.h : this.e.terrain.height(ce, cn), w); sp.center.set(w.x - cam.x, w.y - cam.y, w.z - cam.z); sp.radius = t ? t.r : TS * .72 + 400; if (!fr.intersectsSphere(sp) && d > 500) continue;
      if (!t) { want.push([d, i, j, k]); continue; } t.used = this.tick; if (!t.m) continue; const f = d / far, l = f < .3 ? 1 : f < .55 ? .6 : .34; if (l !== t.lod) { t.lod = l; t.m.geometry.instanceCount = Math.ceil(t.c * l); const s = l === 1 ? 1 : l === .6 ? 1.22 : 1.5; for (let q = 0; q < t.c; q++) t.a[q * 8 + 7] = s; const ib = t.m.geometry.attributes.aK.data; ib.needsUpdate = true; } t.m.visible = true; t.m.userData.noShadow = d > 900;
    }
    want.sort((a, b) => a[0] - b[0]); const lim = this.eager ? 400 : 2; for (const [, i, j, k] of want) { if (made++ >= lim) break; this.tiles.set(k, this.tile(i, j)); }
    if (this.tiles.size > 420) { const old = [...this.tiles.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, 120); for (const [k, t] of old) if (t.used < this.tick - 5) { if (t.m) { this.group.remove(t.m); t.m.geometry.dispose(); } this.tiles.delete(k); } }
  }
}
/** Turf around the camera: single blades up close, then scattered tufts of scanned grass and weeds; everything takes its tone from the ground */
export class Grass {
  constructor(engine) { this.e = engine; this.group = new THREE.Group(); }
  async load() {
    const q = this.e.q.grass; if (!q) return; const [c, n] = await Promise.all([L.texture('assets/fx/turf_c.webp', { aniso: 4 }), L.texture('assets/fx/turf_n.webp')]), T = this.e.terrain, k = Math.sqrt(q), R = rng(4);
    const u = { ...T.uH, tC0: { value: T.tC[0] }, tN0: { value: T.tN[0] }, tSite: { value: T.site }, uCM: { value: new THREE.Vector4() }, tRm: { value: null }, uRm: { value: new THREE.Vector3(1e6, 0, 1 / 160) }, tG: { value: c }, tM: { value: n } }; this.u = u;
    const HEAD = GLSL_SUNV + MAPP + GLSL_NOISE + /* glsl */`
      in vec2 aG; uniform vec4 uGrid,uCM; uniform vec3 uRm; uniform sampler2D tH0,tC0,tN0,tSite,tRm; uniform float uTime;
      float hb(sampler2D t,vec2 m,float E,float N){vec2 p=(vec2(m.x,-m.y)/E+.5)*N-.5;vec2 i=floor(p),f=p-i;ivec2 a=ivec2(i);return mix(mix(texelFetch(t,a,0).r,texelFetch(t,a+ivec2(1,0),0).r,f.x),mix(texelFetch(t,a+ivec2(0,1),0).r,texelFetch(t,a+ivec2(1,1),0).r,f.x),f.y);}
      /* paved ground, water and bare soil carry no grass */
      bool grows(vec2 m,out vec4 nm,out vec3 al,out float g0,out float dry,out float edge){nm=vec4(0.);al=vec3(0.);g0=dry=0.;edge=1.;vec2 rq=(m-uRm.xy)*uRm.z+.5;if(textureLod(tRm,rq,0.).r>.35)return false;vec2 su=(m-vec2(0.,-200.))/3000.+.5;if(all(greaterThan(su,vec2(0.)))&&all(lessThan(su,vec2(1.)))){vec4 st=textureLod(tSite,vec2(su.x,1.-su.y),0.);float k=max(st.r,st.b);if(k>.36)return false;edge=1.-smoothstep(.04,.36,k)*.6;}
        vec2 uv=vec2(m.x,-m.y)/40960.+.5;nm=textureLod(tN0,uv,0.);if(nm.z>.3)return false;al=textureLod(tC0,uv,0.).rgb;al=al*(al*(al*.305306011+.682171111)+.012522878);al=al/(2.2-1.2*al);g0=greenness(al);dry=dryness(m)*(1.-nm.w*.8);return true;}
      float wind(vec2 m){return sin(uTime*1.7+m.x*.33+m.y*.21)*.5+sin(uTime*2.9+m.x*1.1-m.y*.7)*.25;}
    `, SHEEN = /* glsl */`vec3 turf(vec3 P,vec3 V,vec3 N,vec3 al,float ao,float vis){vec3 E=vSunC*vis*mix(.50,1.05,ao),A=ambient(N)*mix(.42,1.,ao);float w=max(dot(N,uSun)*.88+.12,0.);vec3 c=al*.3183*(E*w+A)+al*vec3(1.1,1.2,.42)*E*.10*ao*pow(clamp(dot(-V,uSun)*.5+.5,0.,1.),4.)+ambient(reflect(-V,N))*.3183*.030*ao+al*.3183*flashDiffuse(P,N)+E*.010*ao*pow(max(dot(N,normalize(V+uSun)),0.),18.);gAmb=dot(A,vec3(.3,.6,.1))/max(dot(E*w+A,vec3(.3,.6,.1)),1e-6);return c;}\n`;
    const ring = (geo, s, rad, vert, frag) => { const m = Math.ceil(rad / s), cells = []; for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) if (Math.hypot(x, y) * s < rad + s) cells.push([x, y]); cells.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]); const g = new THREE.InstancedBufferGeometry(); for (const k in geo.a) g.setAttribute(k, new THREE.Float32BufferAttribute(geo.a[k][0], geo.a[k][1])); g.setIndex(geo.i); g.setAttribute('aG', new THREE.InstancedBufferAttribute(new Float32Array(cells.flat()), 2)); g.instanceCount = cells.length; const uu = { ...u, uGrid: { value: new THREE.Vector4(0, 0, s, rad) } }, o = new THREE.Mesh(g, surfaceMaterial({ uniforms: uu, side: THREE.DoubleSide, vert: HEAD + vert, frag: GLSL_SURF + SHEEN + frag })); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 9; o.userData.noShadow = true; this.group.add(o); return { o, s, u: uu }; };
    // blades: position = side, height along the blade, random; aB = root offset, heading, length; the first ring bends in three pieces, the second is made of single triangles
    const blades = (count, seg, spread) => { const v = [], b = [], ix = []; for (let i = 0; i < count; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * spread, B = [Math.cos(a) * d, Math.sin(a) * d, R() * 6.283, .45 + R() * .75], o = v.length / 3, h = R(); for (const [t, w] of seg) for (const z of w ? [-1, 1] : [0]) { v.push(z * (w || 1), t, h); b.push(...B); } if (seg.length > 2) ix.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 4); else ix.push(o, o + 1, o + 2); } return { a: { position: [v, 3], aB: [b, 4] }, i: ix }; };
    const bv = (r0, r1) => /* glsl */`in vec4 aB; out vec3 vP,vN,vC; out float vT;
      void main(){vec2 cell=uGrid.xy+aG,r=hash22(cell),m=(cell+r)*uGrid.z;float d=length(m-uCM.xy);gl_Position=vec4(2.,2.,2.,1.);vP=vC=vec3(0.);vN=vec3(0.,1.,0.);vT=0.;vSunC=vec3(0.);
        float fade=(1.-smoothstep(uGrid.w*.62,uGrid.w*.97,d))${r0 ? `*smoothstep(${r0.toFixed(1)},${r1.toFixed(1)},d)` : ''};float h1=hash12(cell*1.31+position.z*57.),h2=fract(h1*17.3),h3=fract(h1*5.71+.3);if(h2>fade)return;vec4 nm;vec3 al;float g0,dry,edge;if(!grows(m,nm,al,g0,dry,edge))return;
        float patchy=vnoise(m*.37)*.5+vnoise(m*1.7)*.5;if(patchy+g0*.9<.35+.45*h3)return;
        float w=.0026+.0018*h3,wm=d*uCM.w*.62;if(wm>w){if(h1*wm>w*1.35)return;w=wm;}/* thin blades become fewer, not thinner than a pixel */
        float ya=r.y*6.2831853,ca=cos(ya),sa=sin(ya),yb=aB.z+ya,t=position.y;vec2 off=vec2(aB.x*ca-aB.y*sa,aB.x*sa+aB.y*ca),dir=vec2(cos(yb),sin(yb)),sl=(nm.xy*2.-1.);float H=(.055+.120*aB.w*aB.w)*(.62+.95*patchy)*edge*mix(1.,.80,dry);H*=1.+step(.972,h2)*.9;
        float bd=.18+.75*h3*h3;vec2 p=off+vec2(-dir.y,dir.x)*position.x*w+dir*bd*H*t*t+vec2(.16,.07)*wind(m)*H*t*t*1.4;float z=hb(tH0,m,40960.,2048.)-dot(sl,off)+H*t*(1.-.30*bd*t)-.004;
        vP=mapPosC(m+p,z);vN=normalize(vec3(dir.x*(.55+bd*t),1.,-dir.y*(.55+bd*t))+vec3(-dir.y,0.,-dir.x)*position.x*.35);vT=t;
        vec3 T=coverTone(al,g0,dry)*(1.+g0*.50);float lm=dot(T,vec3(.3,.6,.1));bool st=h3<.07+.42*dry*dry;vec3 cg=T*mix(vec3(.80,.92,.62),vec3(1.12,1.10,.90),h2),cs=lm*vec3(1.36,1.02,.56)*1.30;vC=(st?cs:cg)*(.84+.36*h1)*1.36;sunVertex(vP);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
    const bf = /* glsl */`in vec3 vP,vN,vC; in float vT; void main(){vec3 V=-normalize(vP),N=normalize(vN);float D=length(vP),vis=sunVis(vP,uUp,D),ao=smoothstep(-.18,.85,vT);if(uIR>.5){o=vec4(vec3(.41+.10*max(uSun.y,0.)*vis),1.);return;}vec3 al=vC*mix(vec3(1.05,.98,.85)*.80,vec3(1.06),vT);vec3 c=turf(vP,V,N,al,ao,vis);o=vec4(c,min(gAmb,.6));}`;
    const strip = { a: { position: [[-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3] }, i: [0, 1, 2, 0, 2, 3] };
    const tv = /* glsl */`out vec3 vP,vC; out vec4 vU; flat out vec2 vD;
      void main(){vec2 cell=uGrid.xy+aG,r=hash22(cell),m=(cell+r)*uGrid.z;float d=length(m-uCM.xy);gl_Position=vec4(2.,2.,2.,1.);vP=vC=vec3(0.);vU=vec4(0.);vD=vec2(1.,0.);vSunC=vec3(0.);
        float fade=(1.-smoothstep(uGrid.w*.55,uGrid.w*.97,d));if(fade<=.02)return;vec4 nm;vec3 al;float g0,dry,edge;if(!grows(m,nm,al,g0,dry,edge))return;
        /* weeds and tall grass gather in patches */
        float h1=hash12(cell+7.7),h2=hash12(cell*1.3+3.1),pt=smoothstep(.40,.78,vnoise(m*.115)*.62+vnoise(m*.47)*.38);if(h1>.10+.80*pt||g0<.04)return;
        float q=h2+(dry-.40)*.60;float kd=q<.34?1.:q<.60?2.:q<.74?4.:q<.98?3.:5.;if(h2>.93&&dry<.40)kd=6.;float top=kd<.5?.36:kd<1.5?.63:kd<2.5?.82:kd<3.5?1.:kd<4.5?.52:kd<5.5?.62:.34;
        float sc=fade*edge*(.62+.62*r.x)*(.75+.45*pt);vec2 dv=(m-uCM.xy)/max(d,.3),dir=vec2(-dv.y,dv.x);float a=(r.y-.5)*1.5,ca=cos(a),sa=sin(a);dir=vec2(dir.x*ca-dir.y*sa,dir.x*sa+dir.y*ca);float t=position.y;vec2 p=m+dir*position.x*.27*(.8+.5*h1);float ht=.5*top*sc,st2=clamp(uCM.z/max(d,.5),0.,1.2);
        vec2 lean=(hash22(cell+19.)-.5)*.35+vec2(.16,.07)*wind(m)*1.2+dv*st2*.25;p+=lean*ht*t;vP=mapPosC(p,hb(tH0,p,40960.,2048.)+ht*t*(1.-.15*st2)-.012);vU=vec4(fract(h2*7.31+h1)*.46+(position.x*.5+.5)*.54,1.-top*t,kd,position.x);vD=dir;
        vC=coverTone(al,g0,dry)*(1.+g0*.50)*(.70+.25*r.x)/.075;sunVertex(vP);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
    const tf = /* glsl */`in vec3 vP,vC; in vec4 vU; flat in vec2 vD; uniform sampler2D tG,tM;
      void main(){float k=floor(vU.z+.5);vec2 uv=(vec2(mod(k,2.),floor(k*.5))+clamp(vU.xy,.004,.996))/vec2(2.,4.);vec4 c=texture(tG,uv);vec2 tw=fwidth(vU.xy)*vec2(512.,256.);float mip=max(0.,log2(max(tw.x,tw.y)));float y=(1.-vU.y)*2.,a=c.a*(1.+mip*.16)*(1.-smoothstep(.36,1.,abs(vU.w)*(.72+.6*y)))*(.62+.38*smoothstep(0.,.22,y)),D=length(vP);${this.e.q.msaa > 0 ? 'if(a<.24+.36*ign(gl_FragCoord.xy))discard;' : 'if(a<.22+.36*ign(gl_FragCoord.xy+5.588238*uJitF))discard;'}
        vec3 V=-normalize(vP),m=texture(tM,uv).xyz*2.-1.,X=vec3(vD.x,0.,-vD.y),F=vec3(vD.y,0.,vD.x);if(dot(F,V)<0.)F=-F;vec3 N=normalize(uUp+(X*m.x+uUp*m.y+F*m.z)*.45);
        vec3 hue=k<.5?vec3(.95,1.15,.26):k<1.5?vec3(.96,1.13,.31):k<2.5?vec3(1.04,1.08,.40):k<4.5?vec3(1.09,1.05,.43):k<5.5?vec3(1.28,.95,.46):vec3(.96,1.15,.24),al=c.rgb*c.rgb;al=mix(al,vec3(dot(al,vec3(.3,.6,.1))),.10)*vC/mix(vec3(1.),hue,.72);if(k>5.5&&c.r>c.g*.98&&c.r>.42)al=vec3(.62,.42,.02);
        float vis=sunVis(vP,uUp,D);if(uIR>.5){o=vec4(vec3(.41+.10*max(uSun.y,0.)*vis),1.);return;}vec3 cc=turf(vP,V,N,al,smoothstep(-.45,.30,y),vis);o=vec4(cc,min(gAmb,.6));}`;
    const A = 4.5 + 1.5 * k, B = 11 + 6 * k; this.rings = [ring(blades(Math.round(16 + 12 * k), [[0, 1], [.5, .72], [1, 0]], .17), .20, A, bv(0, 0), bf), ring(blades(Math.round(10 + 10 * k), [[0, 1], [1, 0]], .27), .32, B, bv(A * .6, A * .97), bf), ring(strip, .56, 30 + 24 * k, tv, tf)];
  }
  /** Mask of the streets around the camera, redrawn every ten metres */
  streets(m) {
    const c = this.e.city, r = this.u.uRm.value; if (!c || !c.rkind || Math.hypot(m.e - r.x, m.n - r.y) < 10) return; const N = 512, S = 160;
    if (!this.cv) { const k = this.cv = document.createElement('canvas'); k.width = k.height = N; this.cx = k.getContext('2d'); const t = this.u.tRm.value = new THREE.CanvasTexture(k); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; }
    r.x = Math.round(m.e); r.y = Math.round(m.n); c.pave(this.cx, r.x, r.y, S, N); this.u.tRm.value.needsUpdate = true;
  }
  update(cam, camera) { if (!this.rings) return; const m = worldToMap(cam, this._m || (this._m = {})), v = (this.e.agl || 0) < 34 && Math.abs(m.e) < 16000 && Math.abs(m.n) < 16000; this.group.visible = v; if (!v) return; this.streets(m); this.u.uCM.value.set(m.e, m.n, this.e.agl || 1.7, 2 * Math.tan((camera ? camera.fov : 60) * Math.PI / 360) / (this.e.view.h || 720)); for (const r of this.rings) { r.u.uGrid.value.x = Math.floor(m.e / r.s); r.u.uGrid.value.y = Math.floor(m.n / r.s); } this.rings[0].o.visible = this.rings[1].o.visible = (this.e.agl || 0) < 9; }
}
