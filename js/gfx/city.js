// City built from map footprints: instanced walls and hipped roofs, procedural facades, roads, street lights.
import { THREE, U, R_EARTH, mapToWorld, worldToMap, rng, GLSL_NOISE } from './common.js';
import * as L from './loader.js';
import { surfaceMaterial, GLSL_SURF, GLSL_SUNV } from './material.js';
import { SITE } from './terrain.js';

const GLSL_MAP = /* glsl */`
vec3 mapPosC(vec2 m,float h){float d=length(m),a=d/6371000.;float s=a<1e-3?1.-a*a/6.:sin(a)/a;float q=sin(a*.5);vec2 x=m*s*(1.+h/6371000.);return vec3(x.x,h*cos(a)-2.*6371000.*q*q,-x.y)-uCam;}
`;
const T = 2048, NT = 20, FL = 3.1, asInt = a => { a.gpuType = THREE.IntType; return a; };
export class City {
  constructor(renderer, q, terrain) { this.r = renderer; this.q = q; this.ter = terrain; this.group = new THREE.Group(); this.uNight = { value: 0 }; }
  async load() {
    const [b, r] = await Promise.all([L.pngBytes('assets/terrain/city.png'), L.pngBytes('assets/terrain/roads.png')]); this.parse(b); this.roads(r);
  }
  parse(b) {
    const dv = new DataView(b.buffer, b.byteOffset), n = dv.getUint32(4, true), tiles = new Map(), ter = this.ter; let pp = 8 + n * 8; this.count = n; const pts = [], R = rng(7), foot = this.foot = new Map();
    const tile = (e, nn, tall) => { const k = Math.floor((e + 20480) / T) + Math.floor((nn + 20480) / T) * NT + (tall ? 1000 : 0); let t = tiles.get(k); if (!t) tiles.set(k, t = { k, tall, w: [], wd: [], h: [], hd: [], f: [], fd: [], e: ((k % 1000) % NT + .5) * T - 20480, n: (((k % 1000) / NT | 0) + .5) * T - 20480, top: 0, bot: 1e9 }); return t; };
    const box = (t, P, y0, y1, kind, seed, fl) => { for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; t.w.push(a[0], a[1], c[0], c[1], y0, y1); t.wd.push(kind, seed, fl, 0); } };
    const flat = (t, P, y, kind, seed) => { const c = P.map(p => new THREE.Vector2(p[0], p[1])); for (const f of THREE.ShapeUtils.triangulateShape(c, [])) for (const i of f) { t.f.push(P[i][0], P[i][1], y); t.fd.push(kind, seed); } };
    for (let i = 0; i < n; i++) {
      const o = 8 + i * 8, x = dv.getUint16(o, true) / 1.6 - 20480, y = dv.getUint16(o + 2, true) / 1.6 - 20480, k = b[o + 4], kf = b[o + 5], kind = kf & 7, rect = kf & 8, lv = b[o + 6] / 4, seed = b[o + 7]; pts.length = 0;
      let g = 1e9; for (let j = 0; j < k; j++, pp += 4) { const e = x + dv.getInt16(pp, true) / 10, m = y + dv.getInt16(pp + 2, true) / 10; pts.push([e, m]); if (j < 4) g = Math.min(g, ter.height(e, m)); }
      { const q = Math.floor((x + 20480) / T) + Math.floor((y + 20480) / T) * NT; let f = foot.get(q); if (!f) foot.set(q, f = []); f.push(x, y, k, ...pts.flat()); }
      const fh = kind === 3 ? 4.2 : kind === 4 ? 3.7 : FL, H = Math.max(2.6, lv * fh), t = tile(x, y, lv >= 7), top = g + H; t.top = Math.max(t.top, top + 5); t.bot = Math.min(t.bot, g);
      if (kind === 0 && rect && k === 4) {
        const d01 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), d12 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]), q = d01 >= d12 ? [0, 1, 2, 3] : [1, 2, 3, 0], a = q.map(i => pts[i]), s = Math.min(d01, d12), l = Math.max(d01, d12), rise = Math.min(3.4, s * .5 * (.42 + (seed & 15) / 60));
        box(t, pts, g, top, 0, seed, Math.max(1, Math.round(lv))); const cx = (a[0][0] + a[1][0] + a[2][0] + a[3][0]) / 4, cy = (a[0][1] + a[1][1] + a[2][1] + a[3][1]) / 4, ang = Math.atan2(a[1][1] - a[0][1], a[1][0] - a[0][0]); t.h.push(cx, cy, ang, l / 2 + .45, s / 2 + .45, top - .12, rise); t.hd.push(seed, (seed & 7) < 3 ? 1 : 0, 0, 0);
      } else {
        box(t, pts, g, top + (kind === 6 ? 0 : .8), kind, seed, Math.max(1, Math.round(lv))); flat(t, pts, top, kind, seed);
        if ((kind === 1 || kind === 2 || kind === 4) && lv >= 3) { const m = Math.min(3, 1 + k / 8 | 0); for (let j = 0; j < m; j++) { const u = pts[(j * 3 + (seed & 3)) % k], f = .35 + R() * .3, cx = u[0] + (x - u[0]) * (1 - f * .35), cy = u[1] + (y - u[1]) * (1 - f * .35), w = 1.6 + R() * 2, d = 1.4 + R() * 1.6, an = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]), c = Math.cos(an), s = Math.sin(an), P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(v => [cx + v[0] * c - v[1] * s, cy + v[0] * s + v[1] * c]); const hh = 1.4 + R() * 1.8; box(t, P, top, top + hh, 7, seed, 1); flat(t, P, top + hh, 7, seed); } }
      }
    }
    this.materials(); const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    // hipped roof template: x,y corner selectors (-1..1), z: 0 eave, 1 ridge; ridge ends are pulled in by the half width
    const E = [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, 0, 1], [1, 0, 1]], F = [[0, 1, 5], [0, 5, 4], [2, 3, 4], [2, 4, 5], [1, 2, 5], [3, 0, 4], [0, 2, 1], [0, 3, 2]], hv = [], hs = []; F.forEach((f, i) => f.forEach(j => { hv.push(...E[j]); hs.push(i < 2 ? 0 : i < 4 ? 1 : i < 5 ? 2 : i < 6 ? 3 : 4); }));
    this.tiles = []; for (const t of tiles.values()) {
      const add = (g, m, sm) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.userData.shadowMat = sm; o.visible = false; this.group.add(o); return o; }, inst = (src, n, o) => { const g = new THREE.InstancedBufferGeometry(); for (const k in src) g.setAttribute(k, src[k]); if (n) g.setIndex(n); Object.assign(g, o); return g; };
      const wa = new THREE.InstancedInterleavedBuffer(new Float32Array(t.w), 6), g1 = inst({ position: quad.attributes.position, aE: new THREE.InterleavedBufferAttribute(wa, 4, 0), aY: new THREE.InterleavedBufferAttribute(wa, 2, 4), aD: asInt(new THREE.InstancedBufferAttribute(new Uint8Array(t.wd), 4)) }, quad.index); g1.instanceCount = t.wd.length / 4; t.m = [add(g1, this.mWall, this.sWall)];
      if (t.h.length) { const ha = new THREE.InstancedInterleavedBuffer(new Float32Array(t.h), 7), g2 = inst({ position: this._hp || (this._hp = new THREE.Float32BufferAttribute(hv, 3)), aS: this._hs || (this._hs = new THREE.Float32BufferAttribute(hs, 1)), aC: new THREE.InterleavedBufferAttribute(ha, 4, 0), aR: new THREE.InterleavedBufferAttribute(ha, 3, 4), aD: asInt(new THREE.InstancedBufferAttribute(new Uint8Array(t.hd), 4)) }); g2.instanceCount = t.hd.length / 4; t.m.push(add(g2, this.mHip, this.sHip)); }
      if (t.f.length) { const g3 = new THREE.BufferGeometry(); g3.setAttribute('position', new THREE.BufferAttribute(new Float32Array(t.f), 3)); g3.setAttribute('aD', asInt(new THREE.BufferAttribute(new Uint8Array(t.fd), 2))); t.m.push(add(g3, this.mFlat, this.sFlat)); }
      t.w = t.wd = t.h = t.hd = t.f = t.fd = null; this.tiles.push(t);
    }
  }
  materials() {
    const un = { uNight: this.uNight };
    const wallV = /* glsl */`in vec4 aE; in vec2 aY; in uvec4 aD; out vec3 vP,vN; out vec2 vW; flat out vec4 vI; flat out uvec4 vD;
      void main(){vec2 d=aE.zw-aE.xy;float l=length(d);float x=position.x,y=position.y;vec2 m=mix(aE.xy,aE.zw,x);float h=mix(aY.x-2.,aY.y,y);vP=mapPosC(m,h);vN=vec3(d.y,0.,d.x)/max(l,.01);vW=vec2(x*l,h-aY.x);vI=vec4(l,aY.y-aY.x,aE.xy);vD=aD;SUN gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
    const hipV = /* glsl */`in float aS; in vec4 aC; in vec3 aR; in uvec4 aD; out vec3 vP,vN; out vec2 vW; flat out uvec4 vD; flat out float vS;
      void main(){vec3 p=position;float a=aC.w,b=aR.x;vec2 q=vec2(p.x*(p.z>.5?max(a-b,.05):a),p.y*b);float c=cos(aC.z),s=sin(aC.z);vec2 m=aC.xy+vec2(q.x*c-q.y*s,q.x*s+q.y*c);float h=aR.y+p.z*aR.z;vP=mapPosC(m,h);float k=inversesqrt(aR.z*aR.z+b*b);vec3 n=aS<.5?vec3(0.,-aR.z,b)*k:aS<1.5?vec3(0.,aR.z,b)*k:aS<2.5?vec3(aR.z,0.,b)*k:aS<3.5?vec3(-aR.z,0.,b)*k:vec3(0.,0.,-1.);vN=vec3(n.x*c-n.y*s,n.z,-(n.x*s+n.y*c));vW=aS<1.5?vec2(q.x,(1.-p.z)*b/max(b*k,.1)):vec2(q.y,(1.-p.z)*b/max(b*k,.1));vD=aD;vS=aS;SUN gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
    const flatV = /* glsl */`in uvec2 aD; out vec3 vP,vN; out vec2 vW; flat out uvec2 vD; void main(){vP=mapPosC(position.xy,position.z);vN=vec3(0.,1.,0.);vW=position.xy;vD=aD;SUN gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
    const SV = GLSL_SUNV + GLSL_MAP, sun = v => SV + v.replace('SUN', 'sunVertex(vP);'), dep = v => 'uniform vec3 uCam;' + GLSL_MAP + v.replace('SUN', '');
    const PAL = /* glsl */`
      vec3 plaster(float s,uint k){float h=fract(s*7.31),v=fract(s*3.77);vec3 c=h<.20?vec3(.80,.77,.70):h<.38?vec3(.79,.70,.53):h<.50?vec3(.74,.57,.35):h<.60?vec3(.64,.38,.26):h<.68?vec3(.75,.58,.50):h<.78?vec3(.57,.56,.54):h<.86?vec3(.52,.62,.67):h<.93?vec3(.57,.63,.49):vec3(.38,.19,.13);
        if(k==1u)c=mix(c,vec3(.64,.62,.58),.38);if(k==2u)c=mix(c,vec3(.80,.79,.77),.5);if(k==3u)c=h<.4?vec3(.50,.54,.58):h<.7?vec3(.66,.62,.52):vec3(.42,.50,.46);if(k==4u)c=mix(c,vec3(.62,.62,.62),.6);if(k==6u)c=h<.4?vec3(.32,.33,.33):h<.7?vec3(.40,.31,.23):vec3(.30,.36,.30);if(k==7u)c=vec3(.54,.53,.52);return pow(c,vec3(1.35))*(.70+.28*v);}
      vec3 accent(float h){return h<.17?vec3(.46,.13,.08):h<.33?vec3(.55,.33,.10):h<.48?vec3(.09,.24,.30):h<.62?vec3(.12,.20,.38):h<.74?vec3(.17,.26,.13):h<.88?vec3(.62,.61,.58):vec3(.20,.19,.19);}
      /* view ray through an opening of half size h: where it lands (q), how deep, and on what: 0 back wall, 1 side, 2 floor or ceiling */
      float recess(vec2 p,vec2 h,float D,vec3 d,out vec2 q,out float f){vec2 s=d.xy/max(d.z,.04),g=vec2(s.x<0.?-1.:1.,s.y<0.?-1.:1.),t=(g*h-p)/(abs(s)*g+g*1e-4);float m=max(min(t.x,t.y),0.);f=0.;if(m<D){f=t.x<t.y?1.:2.;D=m;}q=p+s*D;return D;}`;
    this.mWall = surfaceMaterial({ uniforms: un, vert: sun(wallV), frag: GLSL_SURF + PAL + /* glsl */`
      in vec3 vP,vN; in vec2 vW; flat in vec4 vI; flat in uvec4 vD; uniform float uNight;
      void main(){uint k=vD.x;float s=float(vD.y)/255.+.0013,fl=float(vD.z);vec3 N=normalize(vN),n=N;float dist=length(vP);vec2 p=vW;float H=vI.y;vec3 al=plaster(s,k),acc=accent(fract(s*23.7)),em=vec3(0.);float ro=.9,me=0.,ao=1.,vs=1.;
        float fw=max(length(dFdx(p)),length(dFdy(p))),aa=max(fw,.02),det=1.-smoothstep(.35,1.6,fw),fine=1.-smoothstep(.05,.24,fw);
        float st=fbm(vec2(p.x*.7+s*91.,p.y*.12),3);al*=.84+.32*st;if(fine>0.)al*=1.+(.16*vnoise(p*7.3)+.14*vnoise(p*23.)-.15)*fine;
        float parap=k==0u?0.:.8,body=H-parap,fh=body/max(fl,1.),mod_=k==0u?2.9+s:k==1u?2.7+fract(s*5.)*.7:k==2u?2.9+fract(s*9.)*.9:k==4u?1.6+fract(s*5.)*.9:k==3u?5.5:k==5u?3.2:99.;
        float nc=max(1.,floor(vI.x/mod_)),cw=vI.x/nc,cx=p.x/cw,ci=floor(cx),fx=(fract(cx)-.5)*cw,fy0=p.y/fh,fi=floor(fy0),fy=fract(fy0)*fh,g=hash12(vec2(ci*1.7+s*311.,fi*2.3+vI.z*.013+vI.w*.017)),bay=ci+floor(s*77.),pat=floor(fract(s*41.7)*4.);
        al=mix(al,vec3(.27,.26,.245)*(.8+.4*st),(k<3u?1.:.0)*(1.-smoothstep(.55,.60+aa,p.y))*det);al*=mix(.80,1.,smoothstep(0.,1.6,p.y));
        bool win=p.y>.05&&p.y<body-.12&&k<6u&&vI.x>1.6;
        if(win){
          bool gr0=fi<.5,shop=gr0&&(k==1u||k==2u||k==4u)&&fract(s*7.7)<.5&&nc>2.5,log_=!gr0&&nc>1.5&&(k==1u?(pat<.5?false:pat<1.5?mod(bay,3.)<.5:pat<2.5?mod(bay,2.)<.5:mod(bay,5.)<1.5):k==2u?pat<2.5:false),gate=k==3u&&gr0&&mod(bay,3.)<.5,door=k==0u&&gr0&&ci==floor(fract(s*5.3+vI.z*.01)*nc);
          vec2 hs=k==0u?vec2(.55,.62):k==1u?vec2(.72,.68):k==2u?vec2(cw*.38,.92):k==4u?vec2(cw*.47,fh*.40):k==3u?vec2(1.7,.45):vec2(.58,.85);float cy=k==0u?1.50:k==2u?fh*.52:k==3u?fh*.76:k==4u?fh*.5:1.55,D=.17;
          if(log_){hs=vec2(cw*.5-.14,fh*.5-.13);cy=fh*.5;D=1.15;}if(shop){hs=vec2(cw*.47,fh*.37);cy=fh*.385;D=.30;}if(gate){hs=vec2(1.95,min(1.9,fh*.42));cy=hs.y+.05;D=.22;}if(door){hs=vec2(.52,1.06);cy=1.10;D=.14;}
          vec2 o2=vec2(fx,fy-cy);float e=max(abs(o2.x)-hs.x,abs(o2.y)-hs.y),w=1.-smoothstep(-aa,aa,e),cov=clamp((hs.x*hs.y*4.)/(cw*fh),0.,1.),plain=k==4u||k==2u||shop?0.:1.;w=mix(cov,w,det);
          float fr=(1.-smoothstep(-aa,aa,e-.09))*(1.-w)*det*(log_||shop||k==3u?0.:1.);al=mix(al,k==0u?vec3(.62):al*1.18,fr*.7);
          /* what is seen inside the opening */
          vec3 T=vec3(N.z,0.,-N.x),V=vP/dist,d=vec3(dot(V,T),V.y,-dot(V,N)),S=vec3(dot(uSun,T),uSun.y,dot(uSun,N));vec2 q=o2;float f=0.,z=D;if(fine>0.)z=recess(o2,hs,D,d,q,f);
          float rail=log_?1.-smoothstep(-aa,aa,o2.y+hs.y-.98):0.,lo=-hs.y+(log_?.98:0.);vec2 ex=q+S.xy/max(S.z,.02)*z;float sl=(1.-smoothstep(-.02-fw,.02+fw,max(abs(ex.x)-hs.x,max(ex.y-hs.y,lo-ex.y))));sl=mix(log_?.35:.8,sl,fine);
          vec3 gl=vec3(.016,.020,.024)*(1.+3.*step(.72,g));float cur=step(.45,fract(g*7.))*step(g,.80),cl=fract(g*53.);gl=mix(gl,mix(vec3(.60,.57,.50),mix(acc,vec3(.5,.42,.34),.6),step(.75,cl))*.30,cur*.75*(k==4u||shop?.3:1.)*(step(abs(q.x),hs.x*(.35+.65*fract(g*91.)))*.5+.5));
          vec3 a=gl;float r=.08,occ=1.;bool back=f<.5;vec3 m=n;
          if(back){
            float mu_=log_?1.-smoothstep(.03,.03+aa,min(abs(q.x),abs(abs(q.x)-hs.x*.55))):shop?1.-smoothstep(.03,.03+aa,abs(abs(q.x)-hs.x*.5)):k==4u?1.-smoothstep(.025,.025+aa,min(abs(q.x),abs(q.y+hs.y*.45))):1.-smoothstep(.03,.03+aa,min(abs(q.x),plain>.5?abs(q.y-hs.y*.42):1.));float bd=1.-smoothstep(.05,.05+aa,min(hs.x-abs(q.x),hs.y-abs(q.y)));float fm=max(mu_,log_?0.:bd)*det;vec3 fc=k==4u||shop?vec3(.13,.135,.14):vec3(.60,.60,.58)*(.75+.25*fract(s*71.));
            if(log_){float wy=q.y+hs.y;float gw=(1.-smoothstep(hs.x*.80,hs.x*.80+aa,abs(q.x)))*(1.-smoothstep(2.15,2.15+aa,wy))*step(.06,wy);fm*=gw;a=mix(al*.92,a,mix(.6,gw,det));r=mix(.9,.08,mix(.6,gw,det));}
            if(gate){float rb=abs(fract(q.y*3.1)-.5);a=acc*(.65+.5*smoothstep(.08,.2,rb))*(.8+.3*st);r=.55;fm=0.;}if(door){a=mix(vec3(.12,.07,.045),acc*.7,step(.6,fract(s*31.)))*(.8+.3*st);r=.6;fm=0.;}
            a=mix(a,fc,fm);r=mix(r,.5,fm);
          }else{a=al*(k==0u?1.1:.95);r=.9;m=f<1.5?T*(d.x>0.?-1.:1.):vec3(0.,d.y>0.?-1.:1.,0.);if(log_&&f>1.5)a=vec3(.42,.41,.39)*(.8+.3*st);}
          occ=log_?mix(1.,.34,clamp(z/D,0.,1.)*(.55+.45*smoothstep(-hs.y,hs.y,q.y))):mix(1.,.72,clamp(z/max(D,.01),0.,1.)*(1.-r));if(fine<=0.&&log_){a=mix(a,al*.8,.35);occ=.5;}
          if(log_){float ty=fract(s*19.3);vec3 pc=ty<.34?acc*.95:ty<.62?al*1.12:ty<.80?vec3(.30,.36,.37):vec3(.58,.57,.55);float gz=step(fract(g*37.),.32);if(gz>.5&&rail<.5){float gb=1.-smoothstep(.03,.03+aa,min(abs(fract(o2.x/hs.x*1.5)-.5)*hs.x*.66,abs(o2.y-hs.y)));a=mix(gl,vec3(.62),gb*det);r=mix(.08,.5,gb);m=N;sl=1.;occ=.85;}
            float bars=ty>.80?mix(.45,smoothstep(.10,.22,abs(fract(o2.x*7.)-.5)),fine):1.;float top=smoothstep(.90,.93,o2.y+hs.y);a=mix(a,mix(pc,pc*.75+.1,top)*(.85+.25*st),rail*mix(1.,.30+.70*(1.-bars),step(.80,ty)));r=mix(r,ty>.62&&ty<.80?.15:.8,rail);if(rail>.5){m=N;sl=1.;occ=.95;}}
          /* light in the windows at night */
          float pl=uNight*(k==4u?.22:k==3u?.08:shop?.45:mix(.08,.34,fract(s*3.13))),lit=mix(step(1.-pl,fract(g*13.7)),pl,smoothstep(1.,3.2,fw));vec3 warm=mix(vec3(1.,.62,.30),vec3(.85,.92,1.),step(.78,fract(g*31.)));if(!gate&&!door)em=warm*lit*w*(.30+.70*fract(g*17.))*uNight*.046*(back?1.:.35)*(1.-rail)*(1.-.5*smoothstep(.2,.5,r));
          al=mix(al,a,w);ro=mix(ro,r,w*mix(.55,1.,det));ao*=mix(1.,occ,w);if(w>.5){n=m;}vs=mix(1.,sl,w);
          /* shadow of the lintel line, sills, sign boards, air conditioners, joints between panels */
          if(!log_&&!shop&&!gate&&k!=4u){float si=(1.-smoothstep(.03,.03+aa,abs(o2.y+hs.y+.05)))*step(abs(o2.x),hs.x+.10)*(1.-w);al=mix(al,vec3(.60,.59,.57),si*det*.8);al*=1.-.30*det*(1.-smoothstep(0.,.45,-(o2.y+hs.y+.08)))*step(o2.y,-hs.y-.08)*step(abs(o2.x),hs.x+.05);
            if(k==1u&&fract(g*43.)<.13&&!gr0&&fine>0.){vec2 b=o2-vec2(0.,-hs.y-.48);float ab=max(abs(b.x)-.42,abs(b.y)-.29);float aw=(1.-smoothstep(-aa,aa,ab))*fine;float fan=1.-smoothstep(.20,.20+aa,length(b-vec2(-.10,0.)));al=mix(al,mix(vec3(.62,.62,.60),vec3(.10),fan*.8),aw);al*=1.-.4*fine*(1.-aw)*(1.-smoothstep(.0,.22,length(max(abs(b+vec2(-S.x,.22)*.35)-vec2(.40,.26),0.))));}}
          if(shop){float sb=smoothstep(fh*.77,fh*.77+aa,fy)*(1.-smoothstep(fh*.95,fh*.95+aa,fy));vec3 sc=accent(hash12(vec2(floor(ci/3.),s*37.)));float tx=step(.45,vnoise(vec2(p.x*5.,floor(ci/3.)*7.)))*(1.-smoothstep(.16,.20,abs(fy-fh*.86)))*step(.22,abs(fract(ci/3.+fx/cw/3.)-.0));al=mix(al,mix(sc,vec3(.75),tx*fine*.8),sb*det);em+=mix(sc,vec3(1.),tx*.6)*uNight*.05*sb*step(.4,fract(s*23.));al*=1.-.35*det*smoothstep(.35,0.,fh*.77-fy)*step(fy,fh*.77);}
          float slab=(1.-smoothstep(.05,.05+aa,min(fy,fh-fy)))*det;if(k==1u){al*=1.-.22*slab;al*=1.-.15*det*(1.-smoothstep(.02,.02+aa,cw*.5-abs(fx)));}else if(k==2u||k==0u)al*=1.+.10*slab*step(.5,fi);
        }
        if(k==3u||k==6u){float c=abs(fract(p.x*3.2)-.5);al*=mix(1.,.78+.44*c,det);ro=min(ro,.55);me=.15;}
        if(k<6u&&k!=0u)al=mix(al,vec3(.50,.49,.47),smoothstep(H-.16-aa,H-.16,p.y)*det);al*=1.-.38*exp(-max(body-p.y,0.)*3.)*step(p.y,body)*step(.5,parap)*det;
        ao*=mix(.66,1.,smoothstep(-.5,3.5,p.y));
        if(k<6u)em+=al*.3183*mix(vec3(1.,.56,.22),vec3(.95,.88,.76),step(.6,fract(s*61.)))*uNight*.17*exp(-max(p.y,0.)*.19)*(.25+.75*fract(s*17.3))*(.6+.4*sin(p.x*.19+s*40.));/* spill of the street lights */
        float vis=sunVis(vP,N,dist)*vs;if(uIR>.5){o=vec4(vec3(.405+.14*max(dot(N,uSun),0.)*vis*min(vSunC.g*.06,1.)+dot(em,vec3(1.2))+(1.-ro)*-.02+(st-.5)*.03),1.);return;}
        vec3 c=shade(vP,n,al,ro,me,ao,vis);o=vec4(c+em,gAmb);}` });
    this.mHip = surfaceMaterial({ uniforms: un, side: THREE.DoubleSide, vert: sun(hipV), frag: GLSL_SURF + /* glsl */`
      in vec3 vP,vN; in vec2 vW; flat in uvec4 vD; flat in float vS;
      void main(){float s=float(vD.x)/255.;vec3 N=normalize(vN);float h=fract(s*5.17);vec3 al=h<.40?vec3(.30,.105,.06):h<.55?vec3(.36,.17,.10):h<.75?vec3(.30,.31,.32):h<.85?vec3(.14,.20,.15):h<.93?vec3(.13,.16,.24):vec3(.42,.40,.37);bool tile=h<.55;
        float fw=max(length(dFdx(vW)),length(dFdy(vW)));float det=1.-smoothstep(.06,.30,fw);al*=.75+.5*fbm(vW*vec2(.8,.35)+s*50.,3);
        if(tile){float r=fract(vW.y/.34);al*=mix(1.,.62+.45*r,det);float c=abs(fract(vW.x/.22)-.5)*2.;al*=mix(1.,.78+.3*c,det);}else{float c=smoothstep(.0,.12,abs(fract(vW.x/.45)-.5));al*=mix(1.,.65+.38*c,det);}
        float vis=sunVis(vP,N,length(vP));if(uIR>.5){o=vec4(vec3(.41+.17*max(dot(N,uSun),0.)*vis*min(vSunC.g*.06,1.)),1.);return;}
        vec3 c=shade(vP,N,al,tile?.85:.45,tile?0.:.35,vS>3.5?.4:1.,vis);o=vec4(c,gAmb);}` });
    this.mFlat = surfaceMaterial({ uniforms: un, vert: sun(flatV), side: THREE.DoubleSide, frag: GLSL_SURF + /* glsl */`
      in vec3 vP,vN; in vec2 vW; flat in uvec2 vD;
      void main(){float s=float(vD.y)/255.;float h=fract(s*4.3);vec3 al=vD.x==3u?mix(vec3(.42,.43,.44),vec3(.26,.30,.36),step(.6,h)):vD.x==7u?vec3(.35):h<.35?vec3(.16,.155,.15):h<.7?vec3(.30,.29,.27):vec3(.42,.41,.39);al*=.7+.6*fbm(vW*.35+s*40.,4);
        float vis=sunVis(vP,vN,length(vP));if(uIR>.5){o=vec4(vec3(.42+.15*max(uSun.y,0.)*vis*min(vSunC.g*.06,1.)),1.);return;}vec3 c=shade(vP,normalize(vN),al,.92,0.,1.,vis);o=vec4(c,gAmb);}` });
    const sm = (v, side) => surfaceMaterial({ vert: dep(v), frag: 'void main(){o=vec4(0.);}', side }); this.sWall = sm(wallV, THREE.DoubleSide); this.sHip = sm(hipV, THREE.DoubleSide); this.sFlat = sm(flatV, THREE.DoubleSide);
  }
  roads(b) {
    const dv = new DataView(b.buffer, b.byteOffset), n = dv.getUint32(0, true), tiles = new Map(), lights = []; let p = 4 + n * 4; const inS = (e, m) => Math.abs(e - SITE.e) < SITE.size / 2 - 5 && Math.abs(m - SITE.n) < SITE.size / 2 - 5;
    for (let i = 0; i < n; i++) {
      const k = dv.getUint16(4 + i * 4, true), w = b[6 + i * 4] / 8, fl = b[7 + i * 4], kind = fl & 15, lit = fl >> 5 & 1; let px = 0, py = 0, L0 = 0, ls = 12;
      for (let j = 0; j < k; j++, p += 4) {
        const x = dv.getUint16(p, true) / 1.6 - 20480, y = dv.getUint16(p + 2, true) / 1.6 - 20480;
        if (j) {
          const l = Math.hypot(x - px, y - py), m = Math.max(1, Math.ceil(l / 36)), dx = (x - px) / (l || 1), dy = (y - py) / (l || 1);
          if (l > .5) { for (let q = 0; q < m; q++) { const a = l * q / m, c = l * (q + 1) / m, ex = px + dx * a, ey = py + dy * a, fx = px + dx * c, fy = py + dy * c; if (inS(ex, ey) && inS(fx, fy)) continue; const key = Math.floor((ex + 20480) / T) + Math.floor((ey + 20480) / T) * NT; let t = tiles.get(key); if (!t) tiles.set(key, t = { v: [], d: [] }); t.v.push(ex, ey, fx, fy, w, L0 + a); t.d.push(kind | (lit ? 8 : 0), m === 1 ? 3 : q === 0 ? 1 : q === m - 1 ? 2 : 0); }
            if (lit) while (ls < L0 + l) { const a = ls - L0, sd = (Math.round(ls / 34) & 1 ? 1 : -1) * (w / 2 + .6); if (a >= 0) lights.push(px + dx * a - dy * sd, py + dy * a + dx * sd, kind, Math.atan2(-dx * sd, dy * sd)); ls += kind < 2 ? 34 : 46; } }
          L0 += l;
        }
        px = x; py = y;
      }
    }
    const g0 = new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3), ix = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1), uH = this.ter.uH; this.rtiles = [];
    const GL_H = /* glsl */`uniform sampler2D tH0,tH1;float hb(sampler2D t,vec2 m,float E,float N){vec2 p=(vec2(m.x,-m.y)/E+.5)*N-.5;p=clamp(p,vec2(0.),vec2(N-1.001));vec2 i=floor(p),f=p-i;ivec2 a=ivec2(i);return mix(mix(texelFetch(t,a,0).r,texelFetch(t,a+ivec2(1,0),0).r,f.x),mix(texelFetch(t,a+ivec2(0,1),0).r,texelFetch(t,a+ivec2(1,1),0).r,f.x),f.y);}`;
    const TU = this.ter.mat.uniforms, road = walk => surfaceMaterial({ uniforms: { ...uH, uNight: this.uNight, tDet: TU.tDet }, defines: { DN: TU.tDet.value.image.depth / 2 + '.', ...(walk ? { WALK: 1 } : {}) }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vert: GLSL_SUNV + GLSL_MAP + GL_H + /* glsl */`uniform float uNight; in vec4 aE; in vec2 aW; in uvec2 aD; out vec3 vP,vT; out vec3 vW; flat out uint vK; flat out float vLt;
        void main(){vec2 d=normalize(aE.zw-aE.xy);float hw=aW.x*.5;uint kd=aD.x&7u;vLt=(aD.x&8u)!=0u?aW.x*.5:0.;
        #ifdef WALK
          hw=kd<3u&&(aD.x&8u)!=0u?hw+(uNight>.02?14.:2.1):0.;
        #endif
          float x=position.x,y=position.y;vec2 m=mix(aE.xy,aE.zw,x);float ex=(x<.5&&(aD.y&1u)!=0u)||(x>.5&&(aD.y&2u)!=0u)?hw*.5:0.;m+=d*(x<.5?-ex:ex);m+=vec2(-d.y,d.x)*hw*y;float h=hb(tH0,m,40960.,2048.)+.18;vP=mapPosC(m,h);float D=length(vP);vP*=1.-min(.004+D*2.5e-7,.02);vW=vec3(aW.y+x*length(aE.zw-aE.xy),y*hw,hw);vT=vec3(d.x,0.,-d.y);vK=kd;sunVertex(vP);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
      frag: GLSL_SURF + /* glsl */`in vec3 vP,vT; in vec3 vW; flat in uint vK; flat in float vLt; uniform float uNight; uniform highp sampler2DArray tDet;
        void main(){float D=length(vP),fw=max(length(fwidth(vW.xy)),.004),e=vW.z-abs(vW.y),near=1.-smoothstep(60.,420.,D);vec2 q=vW.xy;vec3 T=normalize(vT-uUp*dot(vT,uUp)),B=cross(uUp,T),al,n=uUp;float ro=.86,ao=1.,a;
          vec3 t1=vec3(.5),n1=vec3(.5,.5,1.);if(near>0.){float w=smoothstep(.35,.65,vnoise(q*.21));t1=mix(texture(tDet,vec3(q/2.6,4.)).rgb,texture(tDet,vec3(q.yx/3.3+.37,4.)).rgb,w);n1=texture(tDet,vec3(q/2.6,4.+DN)).xyz;}
        #ifdef WALK
          float y=abs(vW.y)-vLt,k=max(fw,.012);/* distance from the edge of the carriageway */ bool spill=y>2.1;if(y<-.6||(spill&&uNight<.02))discard;a=1.-smoothstep(2.1-max(fw*1.2,.12),2.1,y);
          vec2 g=abs(fract(vec2(q.x,y-.2)/vec2(.60,.40)+vec2(.5*floor((y-.2)/.40),0.))-.5)*vec2(.60,.40);float jt=smoothstep(0.,.012+k,min(.30-g.x,.20-g.y)),id=hash12(floor(vec2(q.x/.60+.5*floor((y-.2)/.40),(y-.2)/.40)));
          al=vec3(.335,.325,.305)*(.80+.30*vnoise(q*.6)+.16*(id-.5)*near)*mix(1.,.62+.38*jt,near)*mix(vec3(1.),t1*1.9,near*.55);
          float kb=1.-smoothstep(.17,.17+k,y);al=mix(al,vec3(.47,.46,.44)*(.85+.25*vnoise(q*3.))*(1.-.5*near*(1.-smoothstep(.0,.015+k,abs(fract(q.x)-.5)*1.-.0))),kb);al*=1.-.55*(1.-smoothstep(.0,.05+k,abs(y+.02)))*near;ro=.9;
          if(spill){/* light of the lamps on the ground beside the street */a=.05*(1.-smoothstep(7.,13.8,y));al=vec3(.050,.060,.032)/.05;}
        #else
          a=smoothstep(0.,max(fw*1.2,vK<3u?.05:.35),e+(vK<3u?0.:(vnoise(q*1.3)-.5)*.7));float n0=vnoise(q*vec2(.35,1.3))*.5+vnoise(q*vec2(.05,.4))*.5;al=vK==3u?vec3(.30,.285,.26):vK==4u?vec3(.33,.28,.21):vK==2u?vec3(.150,.146,.142):vec3(.108,.107,.108);al*=(.76+.48*n0)*mix(vec3(1.),t1*2.,near*(vK<3u?.85:1.));
          if(vK<3u){float lane=vW.z>5.?vW.z*.5:vW.z*.42,tr=exp(-pow((abs(abs(vW.y)-lane)-.85)*2.6,2.));al*=1.-.13*tr;ro-=.10*tr;/* worn wheel tracks */
            float oil=exp(-pow((abs(vW.y)-lane)*2.2,2.))*vnoise(q*vec2(.22,.9)+3.);al*=1.-.20*oil;
            if(near>0.){float c1=abs(vnoise(q*vec2(.55,.8)+vnoise(q*.23)*5.)-.5),cr=(1.-smoothstep(.0,.010+fw*.35,c1))*smoothstep(.52,.70,vnoise(q*.09+31.));al*=1.-.55*cr*near*(1.-smoothstep(.02,.12,fw));
              vec2 pc=floor(q/vec2(17.,2.6)),pf=abs(fract(q/vec2(17.,2.6))-.5);float pt=step(.86,hash12(pc+7.))*step(max(pf.x-.28*hash12(pc),pf.y-.36),0.);al=mix(al,al*.62,pt*near);}
            al*=1.-.30*(1.-smoothstep(.05,.7,e))*(.4+.6*vnoise(q*vec2(.3,2.)));}
          float det=1.-smoothstep(.25,.9,fw);if(vK<2u){float c=1.-smoothstep(.07,.07+fw,abs(vW.y));c*=step(fract(vW.x/9.),.5);float b=1.-smoothstep(.06,.06+fw,abs(e-.40));float wr=.55+.45*smoothstep(.25,.55,vnoise(q*2.7)+.25*t1.r);al=mix(al,vec3(.58,.57,.54)*(.85+.3*t1.g),max(c,b)*.88*det*wr);}
        #endif
          if(near>0.){vec2 u=(n1.xy*2.-1.)*.7*near;n=normalize(uUp+T*u.x+B*u.y);}
          float vis=sunVis(vP,uUp,D);a*=1.-smoothstep(5200.,7000.,D);if(uIR>.5){o=vec4(vec3(.47+.12*max(uSun.y,0.)*vis*min(vSunC.g*.06,1.)),a);return;}vec3 em=vec3(0.);if(uNight>.02&&vLt>0.){/* pools of light: the lamps stand at fixed steps along the street, see the loop in roads() */float st=vK<2u?34.:46.;for(int i=-1;i<2;i++){float ls=12.+(floor((q.x-12.)/st+.5)+float(i))*st;if(ls<12.)continue;float sd=mod(floor(ls/34.+.5),2.)>.5?1.:-1.;vec2 g=vec2(q.x-ls,q.y-sd*(vLt-.95));float r2=dot(g,g)+63.;em+=vec3(7.95/(r2*sqrt(r2)));}em*=(vK<2u?vec3(.95,.90,.80):vec3(1.,.56,.22))*al*.3183*66.*uNight;}
        #ifdef WALK
          if(spill){o=vec4(em,a);return;}
        #endif
          o=vec4(shade(vP,n,al,ro,0.,ao,vis)+em,a);}` });
    this.mRoad = road(false); this.mWalk = road(true);
    this.rsegs = new Map([...tiles].map(([k, t]) => [k, new Float32Array(t.v)])); this.rkind = new Map([...tiles].map(([k, t]) => [k, new Uint8Array(t.d)]));
    for (const [key, t] of tiles) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', g0); g.setIndex(ix); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(t.v), 6); g.setAttribute('aE', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aW', new THREE.InterleavedBufferAttribute(ib, 2, 4)); g.setAttribute('aD', asInt(new THREE.InstancedBufferAttribute(new Uint8Array(t.d), 2))); g.instanceCount = t.d.length / 2; const ms = [this.mWalk, this.mRoad].map((mt, i) => { const o = new THREE.Mesh(g, mt); o.frustumCulled = false; o.matrixAutoUpdate = false; o.userData.noShadow = true; o.visible = false; o.renderOrder = 7 + i; this.group.add(o); return o; }); this.rtiles.push({ m: ms, e: (key % NT + .5) * T - 20480, n: ((key / NT | 0) + .5) * T - 20480, top: 100, bot: 0 }); }
    // street lights: additive sprites drawn with the effects
    const LN = lights.length / 4, LP = this.lp = new Map(), lp = new Float32Array(LN * 4), R = rng(3); for (let i = 0; i < LN; i++) { const e = lights[i * 4], m = lights[i * 4 + 1], a = lights[i * 4 + 3], gh = this.ter.height(e, m), ck = Math.floor(e / 256) + Math.floor(m / 256) * 4096; let L = LP.get(ck); if (!L) LP.set(ck, L = []); L.push(e, m, gh, a); lp[i * 4] = e + Math.cos(a) * 1.55; lp[i * 4 + 1] = m + Math.sin(a) * 1.55; lp[i * 4 + 2] = gh + 7.95; lp[i * 4 + 3] = (lights[i * 4 + 2] < 2 ? 0 : 1) + R() * .9; } this.nLights = LN;
    const lg = new THREE.InstancedBufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); lg.setIndex([0, 1, 2, 0, 2, 3]); lg.setAttribute('aL', new THREE.InstancedBufferAttribute(lp, 4)); lg.instanceCount = LN; this.uDep = { value: null };
    this.lamps = new THREE.Mesh(lg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, uNight: this.uNight, tDepth: this.uDep }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'in vec4 aL;uniform vec3 uCam;uniform vec2 uRes;out vec2 vQ;out vec3 vC;out float vZ;' + GLSL_MAP + /* glsl */`void main(){vec3 p=mapPosC(aL.xy,aL.z);float D=length(p);vec4 c=projectionMatrix*viewMatrix*vec4(p,1.);float px=uRes.y*.5*projectionMatrix[1][1]*.55/D;float s=clamp(px*1.6,1.15,90.);float f=min(1.,px*px/(1.15*1.15));c.xy+=position.xy*s*2.2/uRes*c.w;vQ=position.xy;vZ=D;vec3 col=aL.w<1.?vec3(.95,.90,.80):vec3(1.,.50,.17);vC=col*(aL.w<1.?1.3:.8)*f*.55*exp(-D/60000.);gl_Position=D>38000.?vec4(2.,2.,2.,1.):c;}`,
      fragmentShader: 'precision highp float;layout(location=0) out vec4 o;in vec2 vQ;in vec3 vC;in float vZ;uniform sampler2D tDepth;uniform vec2 uRes;uniform vec4 uDepthP;uniform float uNight,uIR;float linDepth(float z){return uDepthP.x>1.5?exp2(z*uDepthP.y)-1.:uDepthP.x>.5?uDepthP.y/(z+uDepthP.z):uDepthP.y/(uDepthP.z-z);}void main(){float r=dot(vQ,vQ);if(r>1.)discard;if(linDepth(texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r)<vZ*.97-12.)discard;o=vec4(vC*uNight*(uIR>.5?.2:1.)*(pow(1.-r,2.5)*.16+pow(max(1.-r*9.,0.),1.5)),0.);}' }));
    this.lamps.frustumCulled = false; this.lamps.renderOrder = -5; this.lamps.visible = false; this.posts();
  }
  /** Street lamp posts: a small instanced model, only the posts around the camera are drawn */
  posts() {
    const G = [], put = (g, x, y, z, rz = 0) => { if (rz) g.rotateZ(rz); g.translate(x, y, z); G.push(g.toNonIndexed ? g.toNonIndexed() : g); };
    put(new THREE.CylinderGeometry(.055, .095, 7.4, 8, 1, true), 0, 3.7, 0); put(new THREE.CylinderGeometry(.15, .17, .9, 8), 0, .45, 0); put(new THREE.CylinderGeometry(.05, .055, .75, 6, 1, true), .14, 7.68, 0, -.42); put(new THREE.CylinderGeometry(.045, .05, 1.0, 6, 1, true), .74, 8.06, 0, -1.40); put(new THREE.BoxGeometry(.72, .11, .26), 1.50, 8.10, 0);
    const n = G.reduce((a, g) => a + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0; for (const g of G) { P.set(g.attributes.position.array, o); N.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.BufferAttribute(N, 3)); this.pi = new THREE.InstancedBufferAttribute(new Float32Array(420 * 4), 4); this.pi.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aL', this.pi); g.instanceCount = 0;
    const V = 'uniform vec3 uCam;' + GLSL_MAP + 'in vec3 aN;in vec4 aL;', B = 'float c=cos(aL.w),s=sin(aL.w);vec3 p=position,v=mapPosC(aL.xy,aL.z)+vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);';
    const m = surfaceMaterial({ vert: GLSL_SUNV + V.replace('uniform vec3 uCam;', '') + 'out vec3 vP,vN;out float vY;void main(){' + B + 'vP=v;vN=vec3(aN.x*c+aN.z*s,aN.y,-aN.x*s+aN.z*c);vY=p.y;sunVertex(vP);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}', side: THREE.DoubleSide,
      frag: GLSL_SURF + 'in vec3 vP,vN;in float vY;void main(){float D=length(vP);vec3 N=normalize(vN);if(dot(N,vP)>0.)N=-N;vec3 al=mix(vec3(.30,.31,.31),vec3(.15,.16,.16),step(vY,.9))*(.85+.3*vnoise(vP.xz*3.+vY*2.));if(vY>8.03&&N.y<-.8)al=vec3(.72);float vis=sunVis(vP,N,D);if(uIR>.5){o=vec4(vec3(.41+.1*vis*max(dot(N,uSun),0.)),1.);return;}o=vec4(shade(vP,N,al,.48,.35,1.,vis),gAmb);}' });
    const sm = surfaceMaterial({ vert: V + 'void main(){' + B + 'gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}', frag: 'void main(){o=vec4(0.);}', side: THREE.DoubleSide });
    const q = this.poles = new THREE.Mesh(g, m); q.frustumCulled = false; q.matrixAutoUpdate = false; q.userData.shadowMat = sm; this.group.add(q);
  }
  near(e, n, R, f) { for (let i = Math.floor((e - R) / 256); i <= Math.floor((e + R) / 256); i++) for (let j = Math.floor((n - R) / 256); j <= Math.floor((n + R) / 256); j++) { const L = this.lp.get(i + j * 4096); if (L) for (let k = 0; k < L.length; k += 4) if (Math.abs(L[k] - e) < R && Math.abs(L[k + 1] - n) < R) f(L[k], L[k + 1], L[k + 2], L[k + 3]); } }
  /** Walls of the buildings near a point as thin obstacles for vehicles */
  walls(e, n, R) {
    const out = []; for (let i = Math.floor((e - R - 60 + 20480) / T); i <= Math.floor((e + R + 60 + 20480) / T); i++) for (let j = Math.floor((n - R - 60 + 20480) / T); j <= Math.floor((n + R + 60 + 20480) / T); j++) { let f = this.foot.get(i + j * NT); if (!f) continue; if (!f.length || Array.isArray(f)) this.foot.set(i + j * NT, f = new Float32Array(f)); for (let p = 0; p < f.length;) { const k = f[p + 2]; if (Math.abs(f[p] - e) < R + 80 && Math.abs(f[p + 1] - n) < R + 80) for (let q = 0; q < k; q++) { const a = p + 3 + q * 2, b = p + 3 + (q + 1) % k * 2; out.push([f[a], f[a + 1], f[b], f[b + 1], .05]); } p += 3 + k * 2; } } if (this.lp) this.near(e, n, R, (x, y) => out.push([x - .05, y, x + .05, y, .1])); return out;
  }
  /** Draw the streets around a point into a small canvas (white = paved): grass does not grow there */
  pave(x, e, n, S, N) {
    const k = N / S; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.setTransform(k, 0, 0, -k, N / 2 - e * k, N / 2 + n * k); x.strokeStyle = '#fff'; x.lineCap = 'round';
    for (let i = Math.floor((e - S / 2 - 40 + 20480) / T); i <= Math.floor((e + S / 2 + 40 + 20480) / T); i++) for (let j = Math.floor((n - S / 2 - 40 + 20480) / T); j <= Math.floor((n + S / 2 + 40 + 20480) / T); j++) { const v = this.rsegs.get(i + j * NT), d = this.rkind.get(i + j * NT); if (!v) continue; for (let q = 0, a = 0; q < v.length; q += 6, a += 2) if (Math.min(v[q], v[q + 2]) < e + S / 2 + 8 && Math.max(v[q], v[q + 2]) > e - S / 2 - 8 && Math.min(v[q + 1], v[q + 3]) < n + S / 2 + 8 && Math.max(v[q + 1], v[q + 3]) > n - S / 2 - 8) { x.lineWidth = v[q + 4] + ((d[a] & 7) < 3 && d[a] & 8 ? 4.2 : (d[a] & 7) < 3 ? .3 : -1.2); x.beginPath(); x.moveTo(v[q], v[q + 1]); x.lineTo(v[q + 2], v[q + 3]); x.stroke(); } }
  }
  /** Is the point on a paved street? Each tile gets its own small index the first time a vehicle enters it */
  onRoad(e, n) {
    const i = Math.floor((e + 20480) / T), j = Math.floor((n + 20480) / T), K = i + j * NT, G = this.rgrid || (this.rgrid = new Map()); let g = G.get(K); if (!g) { G.set(K, g = new Map()); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const v = this.rsegs.get(K + a + b * NT); if (!v) continue; for (let q = 0; q < v.length; q += 6) { const x0 = Math.min(v[q], v[q + 2]) - v[q + 4] / 2, x1 = Math.max(v[q], v[q + 2]) + v[q + 4] / 2, y0 = Math.min(v[q + 1], v[q + 3]) - v[q + 4] / 2, y1 = Math.max(v[q + 1], v[q + 3]) + v[q + 4] / 2; for (let x = Math.floor(x0 / 32); x <= Math.floor(x1 / 32); x++) for (let y = Math.floor(y0 / 32); y <= Math.floor(y1 / 32); y++) { const k = x * 4096 + y; let l = g.get(k); if (!l) g.set(k, l = []); l.push([v[q], v[q + 1], v[q + 2], v[q + 3], v[q + 4] / 2]); } } } }
    const l = g.get(Math.floor(e / 32) * 4096 + Math.floor(n / 32)); if (!l) return 0; for (const s of l) { const dx = s[2] - s[0], dy = s[3] - s[1], q = dx * dx + dy * dy, t = q > 0 ? Math.min(1, Math.max(0, ((e - s[0]) * dx + (n - s[1]) * dy) / q)) : 0, x = e - s[0] - dx * t, y = n - s[1] - dy * t; if (x * x + y * y < s[4] * s[4]) return 1; } return 0;
  }
  /** Tile culling. night: 0..1 lit windows and street lights */
  update(cam, camera, night, depth) {
    if (this.poles) { const q = worldToMap(cam, this._q || (this._q = {})), P = this.poles; if (q.h > 1200) P.visible = false; else { P.visible = true; const o = this._o; if (!o || Math.hypot(q.e - o[0], q.n - o[1]) > 25) { this._o = [q.e, q.n]; const a = this.pi.array; let c = 0; this.near(q.e, q.n, 430, (x, y, h, w) => { if (c < 420) { a[c * 4] = x; a[c * 4 + 1] = y; a[c * 4 + 2] = h; a[c * 4 + 3] = w; c++; } }); P.geometry.instanceCount = c; this.pi.needsUpdate = true; } } }
    this.uNight.value = night; if (this.lamps) { this.lamps.visible = night > .02; this.uDep.value = depth; }
    const m = this._m || (this._m = new THREE.Matrix4()), fr = this._f || (this._f = new THREE.Frustum()), sp = this._s || (this._s = new THREE.Sphere()), w = {}; m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(m, THREE.WebGLCoordinateSystem, camera.reversedDepth);
    const k = this.q.city * Math.max(1, 34 / Math.max(camera.fov, 1.2)); let c = 0;
    const cull = (t, far) => { mapToWorld(t.e, t.n, (t.top + t.bot) / 2, w); sp.center.set(w.x - cam.x, w.y - cam.y, w.z - cam.z); const d = sp.center.length() - T * .75; sp.radius = T * .75 + (t.top - t.bot) / 2; const v = d < far && fr.intersectsSphere(sp); t.d = d; t.m[0].visible = v; if (t.m[1]) t.m[1].visible = v; if (t.m[2]) t.m[2].visible = v; if (v) c++; };
    for (const t of this.tiles || []) { cull(t, (t.tall ? 26000 : 11000) * k); if (t.m[0].visible) for (const o of t.m) o.userData.noShadow = t.d > 5500; } for (const t of this.rtiles || []) cull(t, 6500 * Math.min(k, 3)); this.drawn = c;
  }
}
