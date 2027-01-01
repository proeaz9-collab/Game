// Spherical quadtree terrain with four nested satellite/elevation levels.
import { THREE, U, GLSL_ATMO, GLSL_LIGHTS, GLSL_NOISE, Pass, rt, clamp, smooth, mapToWorld, worldToMap, R_EARTH } from './common.js';
import * as L from './loader.js';
import { GLSL_SHADOW, GLSL_CLOUDSHADOW } from './shadow.js';
import { Ocean } from './ocean.js';

export const EXT = [40960, 163840, 655360, 2621440];
const STEP = [.1, .5, 1, 1], GRID = 32, LEAF = 64, LV = 16;
export const SITE = { e: 0, n: -200, size: 3000 };

const GLSL_H = /* glsl */`
uniform sampler2D tH0,tH1,tH2,tH3; uniform vec3 uCam;
const float RE=6371000.;
float hbil(sampler2D t,vec2 m,float E,float N){vec2 p=(vec2(m.x,-m.y)/E+.5)*N-.5;p=clamp(p,vec2(0.),vec2(N-1.001));vec2 i=floor(p),f=p-i;ivec2 a=ivec2(i);
 return mix(mix(texelFetch(t,a,0).r,texelFetch(t,a+ivec2(1,0),0).r,f.x),mix(texelFetch(t,a+ivec2(0,1),0).r,texelFetch(t,a+ivec2(1,1),0).r,f.x),f.y);}
float hcub(sampler2D t,vec2 m,float E,float N){vec2 p=(vec2(m.x,-m.y)/E+.5)*N-.5;vec2 i=floor(p),f=p-i;vec4 wx=vec4((1.-f.x)*(1.-f.x)*(1.-f.x),3.*f.x*f.x*f.x-6.*f.x*f.x+4.,-3.*f.x*f.x*f.x+3.*f.x*f.x+3.*f.x+1.,f.x*f.x*f.x)/6.,wy=vec4((1.-f.y)*(1.-f.y)*(1.-f.y),3.*f.y*f.y*f.y-6.*f.y*f.y+4.,-3.*f.y*f.y*f.y+3.*f.y*f.y+3.*f.y+1.,f.y*f.y*f.y)/6.;
 float s=0.;int M=int(N)-1;for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=texelFetch(t,clamp(ivec2(i)+ivec2(x-1,y-1),ivec2(0),ivec2(M)),0).r*wx[x]*wy[y];return s;}
vec3 lvW(vec2 m){float a=max(abs(m.x),abs(m.y));return vec3(1.-smoothstep(17400.,19900.,a),1.-smoothstep(66000.,79500.,a),1.-smoothstep(262000.,318000.,a));}
float terrainH(vec2 m,float near){vec3 w=lvW(m);float h=0.;
 if(w.z<1.)h=hbil(tH3,m,2621440.,1024.);if(w.z>0.&&w.y<1.)h=mix(h,hbil(tH2,m,655360.,1024.),w.z);if(w.y>0.&&w.x<1.)h=mix(h,hbil(tH1,m,163840.,1024.),w.y);if(w.x>0.)h=mix(h,near>.5?hcub(tH0,m,40960.,2048.):hbil(tH0,m,40960.,2048.),w.x);return h;}
vec3 mapPos(vec2 m,float h){float d=length(m),a=d/RE;float s=a<1e-3?1.-a*a/6.:sin(a)/a;float q=sin(a*.5);vec2 x=m*s*(1.+h/RE);return vec3(x.x,h*cos(a)-2.*RE*q*q,-x.y)-uCam;}
`;

export class Terrain {
  constructor(renderer, q) { this.r = renderer; this.q = q; this.group = new THREE.Group(); this.nodes = 0; }
  async load() {
    const q = this.q, A = 'assets/terrain/', m = q.tex, col = [m, m, Math.min(m, 4096) / (m > 2048 ? 2 : 1), Math.min(m, 4096) / (m > 2048 ? 2 : 1)];
    const hs = await Promise.all([0, 1, 2, 3].map(k => L.png16(A + 'h' + k + '.png')));
    this.H = hs.map((g, k) => { const f = new Float32Array(g.data.length); for (let i = 0; i < f.length; i++) f[i] = g.data[i] * STEP[k] - 100; return { n: g.w, d: f, E: EXT[k] }; });
    this.tH = this.H.map(g => { const t = new THREE.DataTexture(g.d, g.n, g.n, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; });
    this.tC = []; this.tM = [];
    await Promise.all([0, 1, 2, 3].map(async k => { this.tC[k] = await L.texture(A + 'c' + k + '.webp', { max: col[k], aniso: q.aniso }); this.r.initTexture(this.tC[k]); }));
    await Promise.all([0, 1, 2, 3].map(async k => { this.tM[k] = await L.texture(A + 'm' + k + '.webp', { max: k ? 1024 : Math.min(m, 4096) }); }));
    const [site, det] = await Promise.all([L.texture('assets/tex/site.webp', { aniso: q.aniso }), detailArrays(q)]);
    this.site = site; this.det = det; this.ocean = new Ocean(this.r, q); this.minmax(); this.build();
  }
  /** Height above sea level at theatre map coordinates (same filters as the shader) */
  height(e, n) {
    const a = Math.max(Math.abs(e), Math.abs(n)), H = this.H; const w = [1 - smooth(17400, 19900, a), 1 - smooth(66000, 79500, a), 1 - smooth(262000, 318000, a)];
    let h = 0; if (w[2] < 1) h = bil(H[3], e, n); if (w[2] > 0 && w[1] < 1) h += (bil(H[2], e, n) - h) * w[2]; if (w[1] > 0 && w[0] < 1) h += (bil(H[1], e, n) - h) * w[1]; if (w[0] > 0) h += (cub(H[0], e, n) - h) * w[0]; return h;
  }
  minmax() {
    this.mm = this.H.map(g => { const c = 64, s = g.n / c, mn = new Float32Array(c * c).fill(1e9), mx = new Float32Array(c * c).fill(-1e9); for (let y = 0; y < g.n; y++) for (let x = 0; x < g.n; x++) { const i = (y / s | 0) * c + (x / s | 0), v = g.d[y * g.n + x]; if (v < mn[i]) mn[i] = v; if (v > mx[i]) mx[i] = v; } return { mn, mx, E: g.E }; });
  }
  range(e, n, s, o) {
    const a = Math.max(Math.abs(e), Math.abs(n), Math.abs(e + s), Math.abs(n + s)); let k = 0; while (k < 3 && (a > EXT[k] * .5 || s > EXT[k] / 6)) k++; const g = this.mm[k], cs = g.E / 64;
    const x0 = clamp(Math.floor((e + g.E / 2) / cs) - (k ? 1 : 0), 0, 63), x1 = clamp(Math.floor((e + s + g.E / 2) / cs) + (k ? 1 : 0), 0, 63), y0 = clamp(Math.floor((g.E / 2 - n - s) / cs) - (k ? 1 : 0), 0, 63), y1 = clamp(Math.floor((g.E / 2 - n) / cs) + (k ? 1 : 0), 0, 63);
    let mn = 1e9, mx = -1e9; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * 64 + x; if (g.mn[i] < mn) mn = g.mn[i]; if (g.mx[i] > mx) mx = g.mx[i]; } o.a = mn - 10; o.b = mx + 10;
  }
  build() {
    const r = this.r, uH = { tH0: { value: this.tH[0] }, tH1: { value: this.tH[1] }, tH2: { value: this.tH[2] }, tH3: { value: this.tH[3] } }; this.uH = uH;
    // normal + water + tree texture for every level
    this.tN = this.H.map((g, k) => {
      const n = k ? 1024 : 2048, t = rt(n, n, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: this.q.aniso });
      const p = new Pass(/* glsl */`uniform sampler2D tH,tM;uniform float N,E;float s(ivec2 p){return texelFetch(tH,clamp(p,ivec2(0),ivec2(int(N)-1)),0).r;}
        void main(){vec2 uv=vUv;vec2 p=uv*N;ivec2 i=ivec2(p);float d=E/N;float l=0.,b=0.;l=(s(i+ivec2(1,0))-s(i-ivec2(1,0)))*.5+.25*(s(i+ivec2(1,1))-s(i+ivec2(-1,1))+s(i+ivec2(1,-1))-s(i+ivec2(-1,-1)));b=(s(i+ivec2(0,1))-s(i-ivec2(0,1)))*.5+.25*(s(i+ivec2(1,1))-s(i+ivec2(1,-1))+s(i+ivec2(-1,1))-s(i+ivec2(-1,-1)));
        vec3 n=normalize(vec3(-l/(2.*d),b/(2.*d),1.));vec4 m=texture(tM,uv);o=vec4(n.xy*.5+.5,m.r,m.g);}`, { tH: { value: this.tH[k] }, tM: { value: this.tM[k] }, N: { value: g.n }, E: { value: g.E } });
      p.render(r, t); return t.texture;
    });
    this.tM.forEach(t => t.dispose());
    // long terrain shadows for the current sun, one level per channel
    this.shade = rt(this.q.low ? 512 : 1024, this.q.low ? 512 : 1024, { type: THREE.UnsignedByteType });
    this.pShade = new Pass(GLSL_H + /* glsl */`uniform vec3 uSunL;
      float trace(vec2 m,float E){float h0=terrainH(m,0.)+E/900.;vec2 d=uSunL.xy;float sl=uSunL.z;float vis=1.;float st=E/700.;float t=st;for(int i=0;i<90;i++){vec2 q=m+d*t;float h=h0+t*sl-t*t/(2.*RE)*0.;float g=terrainH(q,0.);vis=min(vis,.5+(h-g)/(t*.012+2.));if(vis<=0.||h>5700.)break;t+=st*(1.+float(i)*.06);}return clamp(vis,0.,1.);}
      void main(){vec2 u=vec2(vUv.x-.5,.5-vUv.y);o=vec4(trace(u*40960.,40960.),trace(u*163840.,163840.),trace(u*655360.,655360.),1.);}`, { ...uH, uCam: U.uCam, uSunL: { value: new THREE.Vector3() } });
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = [];
    for (let y = 0; y <= GRID; y++) for (let x = 0; x <= GRID; x++) v.push(x, y, 0);
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const a = y * (GRID + 1) + x, b = a + 1, c = a + GRID + 1, d = c + 1; if ((x + y) & 1) ix.push(a, b, d, a, d, c); else ix.push(a, b, c, b, d, c); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array(1600 * 4), 4); this.inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iNode', this.inst);
    const us = { ...U, ...uH, ...this.ocean.u, uSeaO: { value: new THREE.Vector2() }, tC0: { value: this.tC[0] }, tC1: { value: this.tC[1] }, tC2: { value: this.tC[2] }, tC3: { value: this.tC[3] }, tN0: { value: this.tN[0] }, tN1: { value: this.tN[1] }, tN2: { value: this.tN[2] }, tN3: { value: this.tN[3] }, tDet: { value: this.det }, tSite: { value: this.site }, tShade: { value: this.shade.texture }, uCamM: { value: new THREE.Vector3() }, uBase: { value: 1 }, uWind: { value: new THREE.Vector2(6, 2) } };
    this.u = us;
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: us, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        in vec4 iNode; out vec2 vM; out vec3 vP; out float vHt; flat out vec3 vA0,vA1,vA2,vA3,vA4,vA5; out vec3 vSunC; out float vDist;
        uniform vec3 uCamM; uniform float uBase; uniform sampler2D tTrans,tAmb; uniform vec3 uSun,uSunE;
        ${GLSL_H}
        const float RGk=6371.0,RTk=6471.0;
        vec3 tl(float r,float mu){float H=sqrt(RTk*RTk-RGk*RGk),rho=sqrt(max(r*r-RGk*RGk,0.));float d=max(0.,-r*mu+sqrt(max(r*r*(mu*mu-1.)+RTk*RTk,0.)));float a=RTk-r,b=rho+H;vec2 u=vec2((d-a)/max(b-a,1e-4),rho/H);return textureLod(tTrans,u*vec2(255./256.,63./64.)+vec2(.5/256.,.5/64.),0.).rgb;}
        void main(){
          float cs=iNode.z/float(${GRID});vec2 g=position.xy;vec2 m=iNode.xy+g*cs;float rg=uBase*exp2(iNode.w);
          float h=terrainH(m,1.);float d=length(vec3(m-uCamM.xy,h-uCamM.z));float k=clamp((d/rg-.62)/.33,0.,1.);
          vec2 g2=g-fract(g*.5)*2.*k;m=iNode.xy+g2*cs;h=terrainH(m,iNode.w<5.5?1.:0.);
          vM=m;vHt=h;vP=mapPos(m,h);vDist=length(vP);
          vec3 up=normalize(vP+uCam+vec3(0.,RE,0.));float mu=dot(up,uSun);float r=RGk+max(h,2.)*.001;float mh=-sqrt(max(0.,1.-(RGk/r)*(RGk/r)));vSunC=uSunE*tl(r,max(mu,mh))*smoothstep(-.0055,.0055,mu-mh);
          vA0=texelFetch(tAmb,ivec2(0,0),0).rgb;vA1=texelFetch(tAmb,ivec2(1,0),0).rgb;vA2=texelFetch(tAmb,ivec2(2,0),0).rgb;vA3=texelFetch(tAmb,ivec2(3,0),0).rgb;vA4=texelFetch(tAmb,ivec2(4,0),0).rgb;vA5=texelFetch(tAmb,ivec2(5,0),0).rgb;
          gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(vP,1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        precision highp sampler2DArray;
        #define DN ${this.det.image.depth / 2}.
        #define TN ${this.ocean.N}.
        #include <common>
        #include <logdepthbuf_pars_fragment>
        layout(location=0) out vec4 o;
        in vec2 vM; in vec3 vP; in float vHt; in float vDist; flat in vec3 vA0,vA1,vA2,vA3,vA4,vA5; in vec3 vSunC;
        uniform sampler2D tC0,tC1,tC2,tC3,tN0,tN1,tN2,tN3,tSite,tShade,tSky; uniform sampler2DArray tDet,tSea; uniform vec2 uSO[4]; uniform vec4 uSV; uniform float uSeaR,uSeaH,uSeaB; uniform vec3 uSun,uUp,uSunF,uSunS,uCam; uniform float uCamKm,uTime,uIR; uniform vec2 uWind; uniform float uNightGlow,uHullK; uniform vec4 uHull; uniform vec2 uSeaO; const vec4 SL=vec4(1310.,223.,37.3,6.1);
        ${GLSL_NOISE}${GLSL_LIGHTS}${GLSL_SHADOW}${GLSL_CLOUDSHADOW}
        vec3 toL(vec3 c){c=c*(c*(c*.305306011+.682171111)+.012522878);return c/(2.2-1.2*c);}
        vec3 lvW(vec2 m){float a=max(abs(m.x),abs(m.y));return vec3(1.-smoothstep(17400.,19900.,a),1.-smoothstep(66000.,79500.,a),1.-smoothstep(262000.,318000.,a));}
        vec2 uvL(vec2 m,float E){return vec2(m.x,-m.y)/E+.5;}
        vec3 amb(vec3 n){vec3 q=n*n;return q.x*(n.x<0.?vA1:vA0)+q.y*(n.y<0.?vA3:vA2)+q.z*(n.z<0.?vA5:vA4);}
        vec2 skyUV2(vec3 d){float r=6371.0+clamp(uCamKm,.002,99.);float vh=sqrt(r*r-6371.0*6371.0);float beta=acos(clamp(vh/r,-1.,1.));float zh=3.14159265-beta;float va=acos(clamp(dot(d,uUp),-1.,1.));float v;if(va<zh){float c=1.-va/zh;v=.5*(1.-sqrt(max(c,0.)));}else{float c=(va-zh)/beta;v=.5+.5*sqrt(clamp(c,0.,1.));}float az=atan(dot(d,uSunS),dot(d,uSunF));return vec2(abs(az)/3.14159265*(191./192.)+.5/192.,v*(143./144.)+.5/144.);}
        /* two rotated, offset samples hide tiling of a detail layer */
        vec4 det(vec2 p,float l,out vec3 nm){vec2 q=mat2(.8,.6,-.6,.8)*p*.37+3.7;float w=smoothstep(.35,.65,vnoise(p*.13+l*7.));vec3 a=texture(tDet,vec3(p,l)).rgb,b=texture(tDet,vec3(q,l)).rgb,na=texture(tDet,vec3(p,l+DN)).xyz,nb=texture(tDet,vec3(q,l+DN)).xyz;vec2 u=na.xy*2.-1.,v=mat2(.8,-.6,.6,.8)*(nb.xy*2.-1.);u=mix(u,v,w);nm=vec3(u,sqrt(max(1.-dot(u,u),.05)));return vec4(mix(a,b,w),mix(na.z,nb.z,w));}
        void main(){
          #include <logdepthbuf_fragment>
          vec3 w=lvW(vM);vec3 al=vec3(0.);vec4 nm=vec4(.5,.5,0.,0.);float sh=1.;
          if(w.z<1.){vec2 u=uvL(vM,2621440.);al=toL(texture(tC3,u).rgb);nm=texture(tN3,u);}
          if(w.z>0.&&w.y<1.){vec2 u=uvL(vM,655360.);al=mix(al,toL(texture(tC2,u).rgb),w.z);nm=mix(nm,texture(tN2,u),w.z);sh=mix(1.,texture(tShade,u).b,w.z);}
          if(w.y>0.&&w.x<1.){vec2 u=uvL(vM,163840.);al=mix(al,toL(texture(tC1,u).rgb),w.y);nm=mix(nm,texture(tN1,u),w.y);sh=mix(sh,texture(tShade,u).g,w.y);}
          if(w.x>0.){vec2 u=uvL(vM,40960.);al=mix(al,toL(texture(tC0,u).rgb),w.x);nm=mix(nm,texture(tN0,u),w.x);sh=mix(sh,texture(tShade,u).r,w.x);}
          float g0=greenness(al),dry=dryness(vM)*(1.-nm.w*.8)*(1.-smoothstep(9000.,24000.,vDist));al=coverTone(al,g0,dry);
          vec3 up=normalize(vP+uCam+vec3(0.,6371000.,0.));vec3 eh=normalize(vec3(1.,0.,0.)-up*up.x),nh=cross(up,eh);
          vec2 sl=nm.xy*2.-1.;/* waterline: the 20 m mask is broken up by noise near the camera and moves with the swash */float wz=nm.z,wq=1.-smoothstep(2200.,6500.,vDist);if(vHt<.8)wz=max(wz,.5*smoothstep(.8,.2,vHt)*smoothstep(.1,.4,wz)+wz*.5);float shore=clamp(1.6*(1.-abs(wz*2.-1.)),0.,1.);if(shore*wq>0.)wz+=wq*shore*((fbm(vM*.05,3)-.5)*.26+(vnoise(vM*.38)-.5)*.07+.022*sin(uTime*.62+vnoise(vM*.021)*9.));float water=smoothstep(.5-mix(.15,.028,wq),.5+mix(.15,.028,wq),wz),wet=smoothstep(.30,.47,wz)*(1.-water)*wq;
          vec3 V=-normalize(vP);float mu=dot(up,uSun);vec3 col;float ir,af=0.;float dist=vDist;
          float cs=cloudShadow(vP);float fw=length(fwidth(vM));
          if(water<.999){
            vec3 nL=vec3(sl,sqrt(max(1.-dot(sl,sl),.05)));float green=g0*.9;float snow=smoothstep(.22,.45,min(al.r,al.b));float tree=nm.w*(1.-snow);
            float rough=1.;float near=1.-smoothstep(500.,3200.,dist);float detAO=1.;vec3 dn=vec3(0.,0.,1.);
            vec2 su=(vM-vec2(${SITE.e.toFixed(1)},${SITE.n.toFixed(1)}))/${SITE.size.toFixed(1)}+.5;vec4 st=vec4(0.);bool inS=all(greaterThan(su,vec2(0.)))&&all(lessThan(su,vec2(1.)));if(inS)st=texture(tSite,vec2(su.x,1.-su.y));
            float aw=clamp(fw*.06,.012,.5),asph=0.,mark=0.,grav=0.;if(inS){asph=smoothstep(.5-aw,.5+aw,st.r);mark=smoothstep(.5-aw,.5+aw,st.g);float ag2=min(aw*2.,.5);grav=smoothstep(.5-ag2,.5+ag2,st.b+(vnoise(vM*1.7)-.5)*.10*step(.02,st.b));}
            if(near>0.){
              vec3 n1,n2,n3;vec4 g=det(vM/3.1,0.,n1);vec4 s=det(vM/4.3,1.,n2);vec4 f=det(vM/2.7,2.,n3);
              float wg=clamp(green*1.6+.12-dry*.55,0.,1.)*(1.-tree*.8);vec4 d=mix(s,g,wg);vec3 dnn=mix(n2,n1,wg);d=mix(d,f,tree*.75);dnn=mix(dnn,n3,tree*.75);
              if(nL.z<.93){vec3 nr;vec4 rk=det(vM/9.,3.,nr);float k=smoothstep(.93,.80,nL.z)*(1.-tree*.7);d=mix(d,rk,k);dnn=mix(dnn,nr,k);}
              al*=1.+green*near*(1.-tree)*.55;vec3 al2=al*mix(vec3(1.),d.rgb*2.,near);float macro=.82+.36*fbm(vM*.021,4);{float q=vnoise(vM*.34)*.55+vnoise(vM*1.15+7.)*.45;macro*=mix(1.,.70+.60*q,clamp(1.15-fw*.5,0.,1.)*green*(1.-tree));}al2*=mix(1.,macro,near);al=al2;dn=mix(vec3(0.,0.,1.),dnn,near*.9);detAO=mix(1.,.55+.45*d.a*1.6,near);
            }
            {float md=smoothstep(60.,500.,dist)*(1.-smoothstep(5000.,12000.,dist));if(md>0.){vec3 q1,q2;vec4 g=det(vM/47.,0.,q1),f=det(vM/38.,2.,q2);vec3 k=mix(g.rgb,f.rgb,tree);float v=vnoise(vM/19.)*.5+vnoise(vM/7.)*.5;al*=mix(vec3(1.),k*2.*(.72+.56*v),md*.75);dn.xy+=mix(q1.xy,q2.xy,tree)*md*.55;}}
            /* canopy relief seen from the air */
            float mid=smoothstep(1200.,2600.,dist)*(1.-smoothstep(9000.,22000.,dist))*tree;if(mid>0.){vec2 p=vM/9.;vec2 i=floor(p);float m=9.;vec2 mv=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=vec2(x,y);vec2 r=c+hash22(i+c)-fract(p);float d2=dot(r,r);if(d2<m){m=d2;mv=r;}}float k=mid*clamp(1.-fw/9.,0.,1.);dn.xy+=-mv*.9*k;al*=1.-k*.45*smoothstep(.15,.9,m);}
            if(asph>0.||grav>0.){vec3 na;vec4 a=det(vM/3.4,4.,na);float ag=vnoise(vM*.05)*.5+vnoise(vM*.4)*.5;vec3 ac=vec3(.105,.103,.10)*(.75+.5*ag)*mix(vec3(1.),a.rgb*2.,near);
              float tyre=0.;ac*=1.-tyre;ac=mix(ac,vec3(.62,.61,.57)*(.75+.35*vnoise(vM*2.3)),mark*.88);vec3 gc=vec3(.21,.195,.165)*(.7+.6*ag)*mix(vec3(1.),a.rgb*2.,near);
              al=mix(al,gc,grav);al=mix(al,ac,asph);dn=mix(dn,na*vec3(.7,.7,1.),max(asph,grav));rough=mix(rough,.82,asph);snow*=1.-asph;}
            al*=1.-.52*wet*(1.-asph);
            nL=normalize(nL+vec3(dn.xy,0.)*(.85)*(1.-.8*wet));vec3 n=normalize(eh*nL.x+nh*nL.y+up*nL.z);
            float nl=max(dot(n,uSun),0.);float cv=dist<4000.?sunShadow(vP,n):1.;float vis=sh*cs*cv;
            float soft=mix(1.,.8+.2*clamp(dot(V,uSun)*.5+.5,0.,1.),tree);
            vec3 E=vSunC*nl*vis;vec3 A=amb(n)*detAO*mix(1.,.75,tree);
            col=al*.31830989*(E*soft+A)+al*.3183*flashDiffuse(vP,n);af=dot(A,vec3(.3,.6,.1))/max(dot(E*soft+A,vec3(.3,.6,.1)),1e-6);
            /* leaves let light through towards the sun */
            col+=al*vec3(.9,1.,.35)*vSunC*vis*green*.035*pow(clamp(dot(-V,uSun),0.,1.),3.)*near;
            col+=amb(reflect(-V,n))*.3183*.028*green*(1.-max(asph,grav))*detAO;
            if(wet>0.){vec3 rw=reflect(-V,n);rw=normalize(rw+up*max(0.,.03-dot(rw,up)));col+=textureLod(tSky,skyUV2(rw),0.).rgb*wet*(.02+.5*pow(1.-max(dot(n,V),0.),5.))*(1.-asph);}
            /* snow sparkle and wet asphalt sheen */
            vec3 Hh=normalize(V+uSun);float nh2=max(dot(n,Hh),0.);col+=vSunC*vis*nl*(snow*.03*pow(nh2,18.)+asph*.05*pow(nh2,40.));
            #ifdef CITYLIGHT
            #endif
            ir=.42+.16*nl*vis*(1.-tree*.55)+asph*.09+(1.-green)*.05-snow*.22+ (d_noise(vM)-.5)*.05;
          }
          if(water>0.){
            /* open sea: the wave tiles from ocean.js. The long tiles first shift the point, which makes the crests sharp; what a pixel cannot resolve becomes roughness */
            vec2 p=vec2(vP.x,-vP.z),px=dFdx(p),py=dFdy(p),fq=p+uSeaO,wd=normalize(uWind+vec2(1e-3,0.)),g=vec2(0.);float t=uTime,open=abs(vHt)<.6?1.:0.,gu=fbm(vM*.0009-wd*t*.004,3)+.35*(vnoise(vM*.011-wd*t*.03)-.5),gust=.62+.80*gu,am=mix(.20,1.,open);
            float f1=max(length(px),length(py)),f0=min(length(px),length(py)),fl=log2(sqrt(f0*f1)*TN+1e-6);vec4 q0=textureLod(tSea,vec3(uSO[0]+p/SL.x,0.),fl-log2(SL.x)),q1=textureLod(tSea,vec3(uSO[1]+p/SL.y,2.),fl-log2(SL.y));vec2 p0=p+(q0.xy+q1.xy)*am*.95;float hs=(q0.z+q1.z*gust)*am,foamT=max(q0.w*clamp(.30+q1.z*uSeaB,0.,1.),q1.w)*gust,un=uSeaR*gust*gust;
            for(int i=0;i<4;i++){float k=SL[i],m=am*(i==0?1.:i==1?mix(1.,gust,.6):gust*(i==2?1.:gust));if(f0*9.>k){un+=uSV[i]*m*m;continue;}/* the whole tile is smaller than a few pixels */vec4 b=textureGrad(tSea,vec3(uSO[i]+p0/k,float(i*2+1)),px/k,py/k);g+=b.xy*m;un+=max(b.w-dot(b.xy,b.xy),0.)*m*m;}
            float hullD=1e3,hullF=0.;vec2 hq=vec2(0.);if(uHullK>0.){hq=vP.xz-uHull.xy;hq=vec2(hq.x*uHull.z-hq.y*uHull.w,hq.x*uHull.w+hq.y*uHull.z);vec2 b=abs(hq)-vec2(35.5,12.);hullD=length(max(b,0.))+min(max(b.x,b.y),0.);g*=mix(1.,.55,smoothstep(16.,2.,hullD)*uHullK);}
            vec3 n=normalize(eh*-g.x-nh*g.y+up);float nv=max(dot(n,V),.02);vec3 R=reflect(-V,n);float ru=dot(R,up);if(ru<.02)R=normalize(R+up*(.04-ru));
            float s2=un,F=.02+.98*pow(1.-nv,5.)/(1.+s2*20.);vec3 Rr=normalize(R+up*s2*1.6);
            vec3 sky=textureLod(tSky,skyUV2(Rr),0.).rgb;sky=mix(sky,vA2*.3183,.22)*mix(.70,1.,cs);
            /* mirror image of the platform: the reflected ray against three plain boxes */
            if(hullD<260.){vec3 ro=vec3(hq.x,0.,hq.y),rd=vec3(R.x*uHull.z-R.z*uHull.w,max(R.y,.004),R.x*uHull.w+R.z*uHull.z),iv=1./(rd+vec3(1e-5));float hit=0.;for(int i=0;i<3;i++){vec3 lo=i==0?vec3(-36.,0.,-12.4):i==1?vec3(-10.,0.,-4.2):vec3(-34.,0.,-6.),hi=i==0?vec3(36.,4.4,12.4):i==1?vec3(22.,16.4,4.2):vec3(-22.,13.,6.),a=(lo-ro)*iv,b=(hi-ro)*iv,mn=min(a,b),mx=max(a,b);float t0=max(max(mn.x,mn.y),mn.z),t1=min(min(mx.x,mx.y),mx.z);if(t1>max(t0,0.))hit=1.;}sky=mix(sky,vec3(.085,.092,.095)*.3183*(vA2+vSunC*.35*cs),hit*.92*uHullK*smoothstep(260.,200.,hullD));}
            vec3 H=normalize(V+uSun);float nhh=max(dot(n,H),1e-3);float c2=nhh*nhh,t2=(1.-c2)/c2;float D=exp(-t2/s2)/(3.14159*s2*c2*c2);float vh=max(dot(V,H),.01);float Fs=.02+.98*pow(1.-vh,5.);float nls=max(dot(n,uSun),0.);
            float cv=dist<3000.?sunShadow(vP,up):1.;float vis=cs*sh*cv;vec3 spec=vSunC*vis*smoothstep(.2,.9,cs)*min(D*Fs/(4.*max(nv,.08)),700.)*step(0.,mu);
            /* light scattered inside the crests */ float cr=clamp(.40+hs*1.15/uSeaH,0.,1.);vec3 body=al*.3183*(vSunC*max(mu,0.)*vis*.9+vA2);body*=.80+.42*cr;{float st=clamp(length(g)*3.2-.25,0.,1.)*smoothstep(.55,1.,cr);body+=vec3(.003,.022,.019)*st*(vSunC*vis*(.08+.6*pow(clamp(dot(-V,uSun)*.5+.5,0.,1.),3.))+vA2*.10);}
            /* whitecaps on steep crests, more of them in the gusts */ float ft=clamp(1.-fw/5.,0.,1.),fm=vnoise(fq*.9+wd*t*.4)*.5+vnoise(fq*2.7)*.3+vnoise(fq*6.1)*.2,lace=pow(1.-abs(2.*vnoise(fq*1.7+fm*1.6)-1.),3.)*.6+pow(1.-abs(2.*vnoise(fq*4.1-fm*2.)-1.),3.)*.5,foam=mix(foamT*.6,clamp(foamT*1.6,0.,1.)*mix(lace,smoothstep(.70,.35,fm-.1),smoothstep(.45,.85,foamT)),ft)*open;{float sq=wz+.05*(fm-.5),lip=smoothstep(.10,.0,sq-.5)*(.35+.65*fm),br=smoothstep(.74,1.,sin(sq*34.+t*.75+vnoise(vM*.03)*5.))*smoothstep(.92,.62,sq)*smoothstep(.30,.60,fm)*(.15+.85*mix(.4,lace,ft));foam=max(foam,max(lip*.9,br*clamp(uSeaH*.8,.25,.9))*open*wq);}foam=max(foam,smoothstep(3.4,.1,hullD+(fm-.5)*3.2)*(.35+.65*fm)*uHullK);body=mix(body,vec3(.62)*.3183*(vSunC*max(mu,0.)*vis+vA2),foam*.8);F*=1.-foam*.8;spec*=1.-foam;vec2 sN=-g;
            vec3 wc=body*(1.-F)+sky*F+spec+vec3(.02)*flashDiffuse(vP,n);col=mix(col,wc,water);float irw=.36-.10*pow(1.-nv,3.)+dot(sN,vec2(.06));ir=water<.999?mix(ir,irw,water):irw;
          }
          if(uIR>.5){o=vec4(vec3(ir+dot(flashDiffuse(vP,up),vec3(.02))),1.);return;}
          o=vec4(col,water>.5?-1.:af);
        }`.replace('d_noise(vM)', 'fbm(vM*.05,3)'),
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 5; this.mesh.userData.noShadow = true; this.group.add(this.mesh); this.geo = g;
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sp = new THREE.Sphere();
  }
  bakeShadows(sun) { const h = Math.hypot(sun.x, sun.z) || 1e-6; this.pShade.u.uSunL.value.set(sun.x / h, -sun.z / h, Math.max(sun.y, .0) / h); this.pShade.render(this.r, this.shade); }
  /** Pick visible quadtree nodes. cam: world position (double precision) */
  update(cam, camera) {
    const m = worldToMap(cam, this._m || (this._m = {})), base = 175 * this.q.lod, a = this.inst.array; let c = 0; this.u.uCamM.value.set(m.e, m.n, m.h); this.u.uBase.value = base;
    this.ocean.update(m, U.uTime.value); this.u.uSeaO.value.set(m.e % 1024, m.n % 1024);
    this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm, THREE.WebGLCoordinateSystem, camera.reversedDepth);
    const hor = Math.sqrt(2 * R_EARTH * Math.max(m.h, 2)) + 265000, o = {}, w = {}, fr = this.fr, sp = this.sp;
    const visit = (e, n, s, l) => {
      this.range(e, n, s, o); const dx = Math.max(e - m.e, 0, m.e - e - s), dy = Math.max(n - m.n, 0, m.n - n - s), dz = Math.max(o.a - m.h, 0, m.h - o.b), d2 = dx * dx + dy * dy, d = Math.sqrt(d2 + dz * dz);
      if (Math.sqrt(d2) > hor && s < 600000) return; const hm = (o.a + o.b) / 2, a0 = o.a, b0 = o.b; mapToWorld(e + s / 2, n + s / 2, hm, w); sp.center.set(w.x - cam.x, w.y - cam.y, w.z - cam.z); sp.radius = Math.hypot(s * .7072, (b0 - a0) / 2) + s * s / (4 * R_EARTH);
      if (l < 14 && !fr.intersectsSphere(sp)) return;
      if (l > 0 && d < base * 2 ** (l - 1)) { const q = s / 2; visit(e, n, q, l - 1); visit(e + q, n, q, l - 1); visit(e, n + q, q, l - 1); visit(e + q, n + q, q, l - 1); return; }
      if (c < 1600) { a[c * 4] = e; a[c * 4 + 1] = n; a[c * 4 + 2] = s; a[c * 4 + 3] = l; c++; }
    };
    const S = LEAF * 2 ** LV; visit(-S / 2, -S / 2, S / 2, LV - 1); visit(0, -S / 2, S / 2, LV - 1); visit(-S / 2, 0, S / 2, LV - 1); visit(0, 0, S / 2, LV - 1);
    this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, c * 4); this.inst.needsUpdate = true; this.geo.instanceCount = c; this.nodes = c;
  }
}
function bil(g, e, n) { const N = g.n, x = clamp((e / g.E + .5) * N - .5, 0, N - 1.001), y = clamp((.5 - n / g.E) * N - .5, 0, N - 1.001), i = x | 0, j = y | 0, u = x - i, v = y - j, d = g.d, p = j * N + i; return (d[p] * (1 - u) + d[p + 1] * u) * (1 - v) + (d[p + N] * (1 - u) + d[p + N + 1] * u) * v; }
const W4 = (f, o) => { const q = 1 - f; o[0] = q * q * q / 6; o[1] = (3 * f * f * f - 6 * f * f + 4) / 6; o[2] = (-3 * f * f * f + 3 * f * f + 3 * f + 1) / 6; o[3] = f * f * f / 6; return o; }, wx = [0, 0, 0, 0], wy = [0, 0, 0, 0];
function cub(g, e, n) { const N = g.n, x = (e / g.E + .5) * N - .5, y = (.5 - n / g.E) * N - .5, i = Math.floor(x), j = Math.floor(y); W4(x - i, wx); W4(y - j, wy); let s = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) s += g.d[clamp(j + b - 1, 0, N - 1) * N + clamp(i + a - 1, 0, N - 1)] * wx[a] * wy[b]; return s; }
async function detailArrays(q) {
  // one array: colour and height layers first, then the normal layers (the shader is at the limit of 16 textures)
  const ims = await Promise.all(['assets/tex/detail_a.webp', 'assets/tex/detail_n.webp'].map(u => L.image(u))), S = ims[0].width, N = ims[0].height / S | 0, s = q.low ? S / 2 : S, D = new Uint8Array(s * s * N * 8);
  ims.forEach((im, i) => { const c = document.createElement('canvas'); c.width = s; c.height = s * N; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, s, s * N); D.set(x.getImageData(0, 0, s, s * N).data, i * s * s * N * 4); });
  const t = new THREE.DataArrayTexture(D, s, s, N * 2); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = q.aniso; t.needsUpdate = true; return t;
}
