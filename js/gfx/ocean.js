// The open sea: a wind-driven spectrum of up to a quarter of a million waves, summed on the graphics card by an
// inverse Fourier transform every frame. Four square tiles of different size carry long swell down to ripples.
// Result: a texture array with mip levels, two layers per tile:
//   even: horizontal displacement (east, north), height, foam;  odd: slope (east, north), compression, squared slope
// The averaged squared slope of the mip levels says how rough the water is inside a pixel, so nothing shimmers far away.
import { THREE, U, Pass, rt, rng } from './common.js';

const G = 9.81, TAU = Math.PI * 2;
export const SEA_TILES = [1310, 223, 37.3, 6.1];
/* cos^2s spreading, normalised over the circle */
const lg = x => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, .001208650973866179, -.000005395239384953]; let y = x, t = x + 5.5, s = 1.000000000190015; t -= (x + .5) * Math.log(t); for (const k of c) s += k / ++y; return -t + Math.log(2.5066282746310005 * s / x); };
const spread = (th, s) => Math.exp(lg(s + 1) - lg(s + .5)) / (2 * Math.sqrt(Math.PI)) * Math.pow(Math.abs(Math.cos(th / 2)), 2 * s);
/* a sea grown by wind v (m/s) over the fetch F (m): energy per wave number and direction */
function windSea(v, dir, F, gam) {
  const a = .076 * Math.pow(v * v / (F * G), .22), wp = 22 * Math.cbrt(G * G / (v * F));
  return (k, th) => { const w = Math.sqrt(G * k), r = Math.exp(-((w - wp) ** 2) / (2 * (w <= wp ? .0049 : .0081) * wp * wp)), S = a * G * G / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(gam, r), x = w / wp, s = Math.max(1.1, x < 1 ? 9.8 * x ** 4.1 : 9.8 * x ** -1.9); let d = th - dir; return S * G / (2 * w) / k * spread(Math.atan2(Math.sin(d), Math.cos(d)), s); };
}
/* how many standard deviations a crest must exceed so that only the share p of the sea breaks */
const rare = p => { const t = Math.sqrt(-2 * Math.log(p)); return t - (2.515517 + .802853 * t + .010328 * t * t) / (1 + 1.432788 * t + .189269 * t * t + .001308 * t ** 3); };
export class Ocean {
  constructor(renderer, q) {
    this.r = renderer; const N = this.N = q.low ? 128 : 256, W = N * 4, fl = renderer.extensions.has('EXT_color_buffer_float'), type = fl ? THREE.FloatType : THREE.HalfFloatType, near = { type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.a = rt(W, N, { ...near, count: 2 }); this.b = rt(W, N, { ...near, count: 2 }); this.foam = [0, 1].map(() => rt(W, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    const o = this.out = new THREE.WebGLArrayRenderTarget(N, N, 8, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: true }); o.texture.anisotropy = Math.max(2, Math.min(8, q.aniso / 2)); o.texture.wrapS = o.texture.wrapT = THREE.RepeatWrapping;
    this.h0 = new THREE.DataTexture(new Float32Array(W * N * 4), W, N, THREE.RGBAFormat, THREE.FloatType); this.h0.minFilter = this.h0.magFilter = THREE.NearestFilter; const D = `const int N=${N};`, OUT = { out: 'layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;' };
    this.pTime = new Pass(D + /* glsl */`uniform sampler2D tH; uniform float uT,uL[4];
      void main(){ivec2 q=ivec2(gl_FragCoord.xy);int c=q.x/N,x=q.x-c*N,y=q.y;vec2 k=6.28318530718/uL[c]*vec2(float(x<N/2?x:x-N),float(y<N/2?y:y-N));float l=length(k);if(l<1e-6){o0=o1=vec4(0.);return;}
        float w=mod(sqrt(9.81*l)*uT,6.28318530718),cs=cos(w),sn=sin(w);vec4 h=texelFetch(tH,q,0);vec2 H=vec2(h.x*cs+h.y*sn,h.y*cs-h.x*sn)+vec2(h.z*cs-h.w*sn,h.z*sn+h.w*cs),I=vec2(-H.y,H.x),u=k/l;
        vec2 dx=-I*u.x,dy=-I*u.y,sx=I*k.x,sy=I*k.y,xx=H*k.x*u.x,yy=H*k.y*u.y,xy=H*k.x*u.y;
        o0=vec4(dx.x-dy.y,dx.y+dy.x,H.x-xy.y,H.y+xy.x);o1=vec4(sx.x-sy.y,sx.y+sy.x,xx.x-yy.y,xx.y+yy.x);}`, { tH: { value: this.h0 }, uT: { value: 0 }, uL: { value: SEA_TILES } }, OUT);
    this.pFft = new Pass(D + /* glsl */`uniform sampler2D t0,t1; uniform int uV,uS,uR;
      void main(){ivec2 q=ivec2(gl_FragCoord.xy);int c=uV==0?q.x/N:0,i=uV==0?q.x-c*N:q.y,m=uS*uR,j=(i/m)*uS+i%uS,st=N/uR;float a=6.28318530718*float(i%m)/float(m);vec4 s0=vec4(0.),s1=vec4(0.);
        for(int r=0;r<uR;r++){int p=j+r*st;ivec2 u=uV==0?ivec2(c*N+p,q.y):ivec2(q.x,p);float f=a*float(r),cs=cos(f),sn=sin(f);vec4 A=texelFetch(t0,u,0),B=texelFetch(t1,u,0);s0+=A*cs+vec4(-A.y,A.x,-A.w,A.z)*sn;s1+=B*cs+vec4(-B.y,B.x,-B.w,B.z)*sn;}
        o0=s0;o1=s1;}`, { t0: { value: null }, t1: { value: null }, uV: { value: 0 }, uS: { value: 1 }, uR: { value: 4 } }, OUT);
    // breaking crests leave foam that fades within seconds
    this.pFoam = new Pass(D + /* glsl */`uniform sampler2D t0,t1,tP; uniform float uDt; uniform vec2 uBr;
      void main(){ivec2 q=ivec2(gl_FragCoord.xy);int c=q.x/N;if(c>1){o=vec4(0.);return;}vec4 B=texelFetch(t1,q,0);float T=c==0?uBr.x:uBr.y,f=clamp((B.z+B.w-T)/(T*.18)+.40,0.,1.)*step(T,B.z+B.w);o=vec4(max(texelFetch(tP,q,0).r*exp(-uDt*.42),f));}`, { t0: { value: null }, t1: { value: null }, tP: { value: null }, uDt: { value: 0 }, uBr: { value: new THREE.Vector2(9, 9) } });
    this.pOut = new Pass(D + /* glsl */`uniform sampler2D t0,t1,tP; uniform int uC;
      void main(){ivec2 q=ivec2(gl_FragCoord.xy)+ivec2((uC/2)*N,0);if((uC&1)==0){vec4 A=texelFetch(t0,q,0);o=vec4(A.xyz,texelFetch(tP,q,0).r);}else{vec4 B=texelFetch(t1,q,0);vec2 s=B.xy/max(vec2(1.)-.9*B.zw,vec2(.35));o=vec4(s,B.z+B.w,dot(s,s));}}`, { t0: { value: null }, t1: { value: null }, tP: { value: null }, uC: { value: 0 } });
    this.u = { tSea: { value: o.texture }, uSO: { value: SEA_TILES.map(() => new THREE.Vector2()) }, uSeaR: { value: .01 }, uSeaH: { value: .8 }, uSV: { value: new THREE.Vector4() }, uSeaB: { value: 5 } }; this.last = -1;
  }
  /** wind in m/s towards (east, north) */
  spectrum(wx, wy) {
    const N = this.N, W = N * 4, d = this.h0.image.data, R = rng(20261), v = Math.max(2.5, Math.hypot(wx, wy)), dir = Math.atan2(wy, wx), sea = windSea(v, dir, 9e4, 2.6), swell = windSea(7.4, dir + .95, 2.2e5, 5.5), gauss = () => { const u = Math.sqrt(-2 * Math.log(1 - R())), a = TAU * R(); return [u * Math.cos(a), u * Math.sin(a)]; }; let lo = 0, mss = 0, vr = 0;
    SEA_TILES.forEach((L, c) => {
      const dk = TAU / L, hi = TAU / (4.3 * L / N), A = new Float32Array(N * N * 2), m0 = mss, v0 = vr;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = gauss(), kx = dk * (x < N / 2 ? x : x - N), ky = dk * (y < N / 2 ? y : y - N), k = Math.hypot(kx, ky); if (k < 1e-6 || k < lo || k >= hi) continue; const th = Math.atan2(ky, kx), P = sea(k, th) * Math.exp(-k * k * 1.2e-5) + .10 * swell(k, th) * Math.exp(-k * 3), s = .5 * Math.sqrt(Math.max(P, 0)) * dk, i = (y * N + x) * 2; A[i] = g[0] * s; A[i + 1] = g[1] * s; mss += k * k * P * dk * dk; vr += P * dk * dk; }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 2, j = (((N - y) % N) * N + (N - x) % N) * 2, o = (y * W + c * N + x) * 4; d[o] = A[i]; d[o + 1] = A[i + 1]; d[o + 2] = A[j]; d[o + 3] = -A[j + 1]; }
      this.u.uSV.value.setComponent(c, (mss - m0) * 1.08); if (c < 2) this.pFoam.u.uBr.value.setComponent(c, c || v > 6.5 ? Math.sqrt(mss - m0) * rare(Math.min(.03, (c ? 3e-6 : 1.6e-6) * v ** 3.41)) : 9); /* long waves break only in a strong wind */ if (c === 1) this.u.uSeaB.value = .9 / Math.sqrt(vr - v0); lo = hi;
    });
    this.mss = mss; this.hs = this.u.uSeaH.value = 4 * Math.sqrt(vr); this.h0.needsUpdate = true; this.u.uSeaR.value = Math.max(.0016, .003 + .00512 * v - mss); this.last = -1;
  }
  /** m: map position of the camera in double precision; t: game time */
  update(m, t) {
    const S = this.u.uSO.value; for (let i = 0; i < 4; i++) { const L = SEA_TILES[i]; S[i].set((m.e / L) % 1, (m.n / L) % 1); } if (t === this.last) return; const r = this.r, dt = this.last < 0 ? 9 : Math.min(9, Math.abs(t - this.last)); this.last = t;
    let a = this.a, b = this.b; this.pTime.u.uT.value = t; this.pTime.render(r, a); const P = this.pFft.u, R = this.N === 256 ? [4, 4, 4, 4] : [4, 4, 4, 2];
    for (let v = 0; v < 2; v++) { let s = 1; for (const x of R) { P.t0.value = a.textures[0]; P.t1.value = a.textures[1]; P.uV.value = v; P.uS.value = s; P.uR.value = x; this.pFft.render(r, b); [a, b] = [b, a]; s *= x; } }
    const F = this.foam, f = this.pFoam.u; f.t0.value = a.textures[0]; f.t1.value = a.textures[1]; f.tP.value = F[0].texture; f.uDt.value = dt; this.pFoam.render(r, F[1]); F.reverse(); const o = this.pOut.u, T = this.out.texture; o.t0.value = a.textures[0]; o.t1.value = a.textures[1]; o.tP.value = F[0].texture;
    for (let i = 0; i < 8; i++) { o.uC.value = i; T.generateMipmaps = i === 7 || !this.warm; this.pOut.render(r, this.out, i); } this.warm = true;
  }
}
