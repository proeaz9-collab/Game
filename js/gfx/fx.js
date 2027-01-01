// Smoke, plumes, explosions, glow: GPU-animated sprites lit by sun, sky and nearby flashes.
import { THREE, U, GLSL_ATMO, GLSL_DEPTH, GLSL_LIGHTS, GLSL_NOISE, clamp, rng } from './common.js';
import * as L from './loader.js';
import { GLSL_SMOKE } from './shadow.js';

const QUAD = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3), QIX = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
const R = rng(99), H = GLSL_ATMO + GLSL_DEPTH, BK = 40, NB = 20 * BK;
const COMMON_F = 'precision highp float;precision highp int;layout(location=0) out vec4 o;' + H + GLSL_LIGHTS + GLSL_NOISE + /* glsl */`
uniform sampler2D tDepth; uniform vec2 uRes; uniform float uIR,uTime;
float sceneZ(){return linDepth(texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r);}
vec3 airOver(vec3 c,float a,float D){vec2 uv=gl_FragCoord.xy/uRes;vec4 ap=aerial(uv,D*.62);return c*ap.a+ap.rgb*a;}
/* six-direction lightmaps: brightness for light arriving along l, given in sprite space */
float six(vec3 A,float back,float bottom,vec3 l){vec3 p=max(l,0.),n=max(-l,0.);return p.x*p.x*A.r+n.x*n.x*A.g+p.y*p.y*A.b+n.y*n.y*bottom+p.z*p.z*max(A.r,A.g)*1.05+n.z*n.z*back;}
`;
/* wind and slow swirling drift of a parcel after `a` seconds */
const DRIFT = /* glsl */`
uniform vec2 uWindW; vec3 swirl(vec3 p,float a){return vec3(sin(p.y*.021+p.z*.017+a*.21),sin(p.x*.019+a*.17+1.7)*.6,sin(p.x*.016-p.y*.023+a*.19+4.1));}
vec3 drift(vec3 w,float a,float k){float g=min(max(w.y,0.)/1500.,1.);return vec3(uWindW.x,0.,-uWindW.y)*a*(.55+1.1*g)+swirl(w,a)*k*(1.-exp(-a*.12));}
`;
export class FX {
  constructor(engine) { this.e = engine; this.scene = engine.fx; this.cam = new THREE.Vector3(); this.now = 0; this.lights = []; this.boom = []; this.uDep = { value: null }; this.uNow = { value: 0 }; this.uWind = { value: new THREE.Vector2(6, 2) }; this.off = new THREE.Vector3(); this.shake = 0; }
  async load() {
    const T = u => L.texture('assets/fx/' + u + '.webp', { aniso: 2 }), [pa, pb, aa, ab, ga, gb] = await Promise.all(['puff_a', 'puff_b', 'air_a', 'air_b', 'ground_a', 'ground_b'].map(T)); this.tx = { pa, pb, aa, ab, ga, gb };
    for (const k in this.tx) this.e.r.initTexture(this.tx[k]); this.som = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }); U.tSmoke.value = this.som.texture; this.puffs = this.makePuffs(this.e.q.low ? 9000 : 26000); this.glow = this.makeGlow(900); this.sprites = []; this.engine();
  }
  uniforms(x) { return { ...U, tDepth: this.uDep, uNow: this.uNow, uWindW: this.uWind, ...x }; }
  /* ---- smoke parcels: ring buffer, everything after birth is computed on the GPU */
  makePuffs(n) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', QUAD); g.setIndex(QIX); const a = new Float32Array(n * 16), ib = new THREE.InstancedInterleavedBuffer(new Float32Array(n * 16), 16); ib.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aV', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.setAttribute('aS', new THREE.InterleavedBufferAttribute(ib, 4, 8)); g.setAttribute('aC', new THREE.InterleavedBufferAttribute(ib, 4, 12)); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: this.uniforms({ tA: { value: this.tx.pa }, tB: { value: this.tx.pb }, uOrg: { value: new THREE.Vector3() } }), transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, // alpha collects how much of a pixel is covered by effects: such pixels rely less on the previous frame
      // aP: origin-relative birth position, birth time; aV: velocity, drag; aS: size0, growth, life, seed; aC: grey, density, heat, warmth + 4 * stretch
      // A young trail parcel is stretched along the trail, so that a fast missile leaves a ribbon and not a string of beads
      vertexShader: H + DRIFT + GLSL_SMOKE + /* glsl */`in vec4 aP,aV,aS,aC; uniform float uNow; uniform vec3 uOrg; uniform vec2 uRes; out vec2 vUv; out float vOd; flat out vec4 vF; flat out vec4 vK; flat out vec3 vL; flat out vec3 vSunC; flat out vec3 vP; flat out vec2 vRt;
        void main(){float a=uNow-aP.w;float life=aS.z;if(a<0.||a>life||aS.x<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 w0=aP.xyz+uOrg+uCam;float k=aV.w;vec3 p=aP.xyz+uOrg+aV.xyz*(1.-exp(-k*a))/max(k,.01)+drift(w0,a,aS.x*1.3+aS.y*.6);
          float alt=max(w0.y,0.);float thin=1.+alt/16000.;float sz=(aS.x+aS.y*(1.-exp(-a*.55))+aS.y*.32*sqrt(a))*min(thin,5.);vec4 c=viewMatrix*vec4(p,1.);float D=max(-c.z,.01);float seed=aS.w;float r=seed*6.2831+a*(fract(seed*17.)-.5)*.10;float cs=cos(r),sn=sin(r);
          float px=sz*projectionMatrix[1][1]*uRes.y*.5/D;float mn=.75;float boost=max(px,mn)/px;vec2 q=mat2(cs,sn,-sn,cs)*position.xy*sz*boost;float st=floor(aC.w*.25);if(st>.5){vec3 ax=mat3(viewMatrix)*normalize(aV.xyz);vec2 s=ax.xy-c.xy*(ax.z/c.z);float m=length(s);if(m>.02){s/=m;q+=s*dot(q,s)*max(st*min(m,1.)/(sz*boost)-1.,0.);}}c.xy+=q;gl_Position=D<.3?vec4(2.,2.,2.,1.):projectionMatrix*c;
          vUv=position.xy*.5+.5;float v=floor(fract(seed*7.77)*16.);vF=vec4(mod(v,4.),floor(v/4.),D,sz);float fade=smoothstep(0.,.06*life+.02,a)*(1.-smoothstep(life*.35,life,a));fade=mix(fade,smoothstep(0.,.045,a)*(1.-smoothstep(life*.35,life,a)),step(.5,aC.z))*exp(-max(alt-25000.,0.)/20000.)*smoothstep(.25,1.5,D/sz);/* smoke is thin high up, and parcels around the camera do not block the view */float den=aC.y*fade*pow(aS.x/max(sz/min(thin,5.),aS.x),.55)/min(thin,5.)/boost;if(den<.002)gl_Position=vec4(2.,2.,2.,1.);vK=vec4(aC.x,den,aC.z*exp(-a*15.)/sqrt(min(thin,5.)),aC.w-4.*st);
          vec3 l=mat3(viewMatrix)*uSun;vL=vec3(l.x*cs+l.y*sn,-l.x*sn+l.y*cs,l.z);vRt=vec2(cs,sn);vP=p;vOd=uSmk.w>0.?smokeDepth(p+transpose(mat3(viewMatrix))*vec3(mat2(cs,sn,-sn,cs)*position.xy*sz*.62,sz*.25)+uSun*sz*.35):0.;vec3 wc=w0+vec3(0.,6371000.,0.);vSunC=sunAt(alt,dot(normalize(wc),uSun));}`,
      fragmentShader: COMMON_F + /* glsl */`uniform sampler2D tA,tB; in vec2 vUv; in float vOd; flat in vec4 vF,vK; flat in vec3 vL,vSunC,vP; flat in vec2 vRt;
        void main(){vec2 u=(vF.xy+clamp(vec2(vUv.x,1.-vUv.y),.008,.992))/4.;vec4 b=texture(tB,u);float a=b.r;float px=vF.w/max(vF.z,.1)*uRes.y;if(px>120.){vec2 q=vUv*7.+vF.xy*9.;float n=vnoise(q)*.5+vnoise(q*2.7+3.)*.3+vnoise(q*6.9)*.2;a*=mix(1.,smoothstep(.12,.72,n+a*.42),smoothstep(120.,420.,px)*.85);}float z=sceneZ();float soft=clamp((z-vF.z)/max(vF.w*.7,.5)+.35,0.,1.);soft*=smoothstep(.4,3.,vF.z);a=1.-pow(1.-min(a,.985),vK.y*1.6);a*=soft;if(a<.003)discard;
          if(uIR>.5){float t=mix(.34,.40,clamp(vK.x,0.,1.))+vK.z*.9;o=vec4(vec3(t)*a*.65,a*.65);return;}
          vec3 A=texture(tA,u).rgb;A*=A;float bk=b.b*b.b;float s=six(A,bk,.30,normalize(vL));float fwd=pow(clamp(dot(normalize(vP),uSun),0.,1.),6.);vec3 al=mix(vec3(vK.x),vec3(vK.x)*vec3(1.,.84,.64),vK.w);
          float tr=exp(-vOd*.75)*.86+.14*exp(-vOd*.16);float occ=mix(.55,1.,A.b)*mix(.42,1.,exp(-vOd*.30));vec3 c=al*(vSunC*.3183*(s*1.45+fwd*.55*(1.-a))*tr+(ambient(vec3(0,1,0))*(.55+.45*A.b)+ambient(vec3(0,-1,0))*.35)*.3183*occ);
          c+=al*flashVol(vP)*1.25;c+=vK.z*vec3(1.,.42,.12)*5.*b.r;c=airOver(c*a,a,vF.z);o=vec4(c,a);}`,
    });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 2; this.scene.add(o);
    // the same parcels seen from the sun: their optical depth goes into four slices
    const sm = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, uNow: this.uNow, uWindW: this.uWind, uOrg: m.uniforms.uOrg }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'uniform vec3 uSun,uCam;' + DRIFT + /* glsl */`in vec4 aP,aV,aS,aC; uniform float uNow; uniform vec3 uOrg,uSmX,uSmY; uniform vec4 uSmk; out vec2 vQ; flat out vec3 vD;
        void main(){float a=uNow-aP.w,life=aS.z;gl_Position=vec4(2.,2.,2.,1.);if(a<0.||a>life||aS.x<=0.)return;vec3 w0=aP.xyz+uOrg+uCam;float k=aV.w;vec3 p=aP.xyz+uOrg+aV.xyz*(1.-exp(-k*a))/max(k,.01)+drift(w0,a,aS.x*1.3+aS.y*.6);float sz=aS.x+aS.y*(1.-exp(-a*.55))+aS.y*.32*sqrt(a);
          vec3 q=(p-uSmk.xyz)*uSmk.w;float s=sz*uSmk.w;vec2 u=vec2(dot(q,uSmX),dot(q,uSmY));if(max(abs(u.x),abs(u.y))>1.+s)return;float f=smoothstep(0.,.06*life+.02,a)*(1.-smoothstep(life*.35,life,a));vD=vec3(dot(q,uSun),max(s,.02),aC.y*f*pow(aS.x/max(sz,aS.x),.55));vQ=position.xy;gl_Position=vec4(u+position.xy*s,0.,1.);}`,
      fragmentShader: /* glsl */`precision highp float;layout(location=0) out vec4 o; in vec2 vQ; flat in vec3 vD; void main(){float r=dot(vQ,vQ);if(r>1.)discard;o=vec4(2.3*vD.z*(exp(-r*2.6)-.074))*clamp((vD.x-vec4(.55,.15,-.25,-.65))/(2.*vD.y)+.5,0.,1.);}` }), so = new THREE.Mesh(g, sm); so.frustumCulled = false; this.sunScene = new THREE.Scene(); this.sunScene.add(so); this.sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    return { o, a, ib, n, head: 0, used: 0, org: new THREE.Vector3(), u: m.uniforms, key: new Uint16Array(n), cnt: new Uint32Array(NB + 1) };
  }
  /** Remember where the latest launch or hit happened: smoke there shades itself and the ground */
  focus(p, r, life = 70) { const F = this.foc; if (F && this.now < F.t && Math.hypot(p.x - F.p.x, p.y - F.p.y, p.z - F.p.z) < F.r * .6 && F.r >= r) { F.t = this.now + life; return; } this.foc = { p: { x: p.x, y: p.y, z: p.z }, r, t: this.now + life }; }
  /** Copy the living parcels, farthest first, into the buffer that is drawn; then draw their optical depth as seen from the sun */
  upload(c) {
    const P = this.puffs, a = P.a, d = P.ib.array, key = P.key, cnt = P.cnt, now = this.now, W = this.uWind.value, ox = P.org.x - c.x, oy = P.org.y - c.y, oz = P.org.z - c.z; cnt.fill(0); let n = 0;
    for (let i = 0, k = 0; i < P.used; i++, k += 16) { const t = now - a[k + 3]; if (!(t >= 0 && t <= a[k + 10]) || a[k + 8] <= 0) { key[i] = 65535; continue; } const g = a[k + 7] || .01, e = (1 - Math.exp(-g * t)) / g, h = .55 + 1.1 * Math.min(Math.max(a[k + 1] + P.org.y, 0) / 1500, 1), x = a[k] + ox + a[k + 4] * e + W.x * t * h, y = a[k + 1] + oy + a[k + 5] * e, z = a[k + 2] + oz + a[k + 6] * e - W.y * t * h, b = NB - 1 - Math.min(NB - 1, Math.max(0, Math.log2(x * x + y * y + z * z + 1) * .5 * BK | 0)); key[i] = b; cnt[b + 1]++; n++; }
    P.o.geometry.instanceCount = n; if (n) { for (let b = 0; b < NB; b++) cnt[b + 1] += cnt[b]; for (let i = 0; i < P.used; i++) { const b = key[i]; if (b === 65535) continue; let q = cnt[b]++ * 16, k = i * 16; for (let j = 0; j < 16; j++) d[q + j] = a[k + j]; } P.ib.clearUpdateRanges(); P.ib.addUpdateRange(0, n * 16); P.ib.needsUpdate = true; }
    const F = this.foc, S = U.uSmk.value; S.w = 0; if (!F || !n || now > F.t || this.e.night || this.e.q.low || this.e.sun.y < .02 || Math.hypot(F.p.x - c.x, F.p.y - c.y, F.p.z - c.z) > 6000) return; const s = this.e.sun, X = U.uSmX.value.set(0, 1, 0).cross(s).normalize(); U.uSmY.value.crossVectors(s, X); S.set(F.p.x - c.x, F.p.y - c.y, F.p.z - c.z, 1 / F.r);
    const r = this.e.r; r.setRenderTarget(this.som); r.setClearColor(0, 0); r.clear(true, false, false); r.render(this.sunScene, this.sunCam); r.setClearColor(this.e.black, 1);
  }
  /** Emit one parcel. p: world position; v: velocity */
  puff(p, v, o) {
    const P = this.puffs, i = P.head, a = P.a, k = i * 16; P.head = (i + 1) % P.n; P.used = Math.max(P.used, i + 1); a[k] = p.x - P.org.x; a[k + 1] = p.y - P.org.y; a[k + 2] = p.z - P.org.z; a[k + 3] = o.t !== undefined ? o.t : this.now;
    a[k + 4] = v.x; a[k + 5] = v.y; a[k + 6] = v.z; a[k + 7] = o.drag || .8; a[k + 8] = o.size; a[k + 9] = o.grow; a[k + 10] = o.life; a[k + 11] = R(); a[k + 12] = o.grey; a[k + 13] = o.den; a[k + 14] = o.heat || 0; a[k + 15] = (o.warm || 0) + 4 * Math.round(o.stretch || 0);
  }
  /* ---- additive glows: engines, sparks, plasma, sun-lit glints. Rewritten every frame */
  makeGlow(n) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', QUAD); g.setIndex(QIX); const a = new Float32Array(n * 12), ib = new THREE.InstancedInterleavedBuffer(a, 12); ib.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aD', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.setAttribute('aC', new THREE.InterleavedBufferAttribute(ib, 4, 8)); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: this.uniforms({}), transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      // aP: relative position, half width; aD: axis * length (0 = round), kind; aC: colour, softness
      vertexShader: H + /* glsl */`in vec4 aP,aD,aC; uniform vec2 uRes; out vec2 vQ; flat out vec4 vC; flat out vec3 vI; out float vZ;
        void main(){vec3 p=aP.xyz;float w=aP.w;float D=max(length(p),.01);float pxw=w*projectionMatrix[1][1]*uRes.y*.5/D;float b=max(1.,1.3/max(pxw,1e-6));w*=b;float L=length(aD.xyz);vec3 v=normalize(p);vec3 x,y;float e=1.;if(L>1e-4){/* ribbon between the two real end points, so it stays attached at close range */ vec3 ax=aD.xyz/L;vec3 P=p+aD.xyz*.5*position.y;v=normalize(P);x=cross(ax,v);float s=length(x);x=s>1e-3?x/s:normalize(cross(v,vec3(.3,1.,.2)));y=s>1e-3?(ax-v*dot(ax,v))/s:cross(v,x);p=P+x*w*position.x+y*position.y*w*(1.-smoothstep(.05,.5,s));vI=vec3(aD.w,max(L*s,w)*.5/w,b);}
          else{x=normalize(cross(vec3(0.,1.,0.),v)+vec3(1e-5));y=cross(v,x);p+=(x*position.x+y*position.y)*w;vI=vec3(aD.w,1.,b);}vQ=position.xy;vC=vec4(aC.rgb/(b*mix(1.,b,step(L,1e-4))),aC.a);vec4 c=viewMatrix*vec4(p,1.);vZ=-c.z;gl_Position=projectionMatrix*c;}`,
      fragmentShader: COMMON_F + /* glsl */`in vec2 vQ; flat in vec4 vC; flat in vec3 vI; in float vZ;
        void main(){float z=sceneZ();if(z<vZ*.985-2.)discard;float I,core=0.;if(vI.x<.5||vI.x>3.5){float r=length(vQ);I=pow(max(1.-r,0.),vC.a);}
          else if(vI.x<1.5){ /* exhaust jet, tail at y=-1: a narrow white-hot core with shock cells inside a torn envelope */ float t=(1.-vQ.y)*.5,run=t*vI.y*1.6-uTime*34.;float n=vnoise(vec2(vQ.x*3.+7.,run*.55))*.6+vnoise(vec2(vQ.x*7.,run*1.3))*.4;float w=mix(.26,.98,pow(t,.62))*(1.-.30*t),x=vQ.x+(n-.5)*.30*t,r=abs(x)/w;float env=exp(-r*r*3.4)*pow(1.-t,1.25)*smoothstep(0.,.015,t)*(.55+.9*n);float cw=mix(.20,.34,t),cr=abs(x)/cw,cell=pow(.5+.5*cos(t*vI.y*6.2-1.),5.)*exp(-t*3.2);core=exp(-cr*cr*2.6)*exp(-t*3.6)*smoothstep(0.,.012,t)*(1.+1.5*cell*step(vI.x,1.1));I=env*.8+core*1.4;}
          else if(vI.x>2.5){float r=length(vQ);I=exp(-pow((r-.94)/.022,2.))+.35*exp(-pow(max(.94-r,0.)/.10,1.3))*step(r,.94);}
          else { /* plasma sheath, bow at y=+1 */ float t=(1.-vQ.y)*.5;float hw=sqrt(clamp(t*3.4,0.,1.))*.62+.04;float r=abs(vQ.x)/hw;float shell=exp(-pow((r-.88)/.13,2.))+.07*exp(-r*r*1.4)+1.6*exp(-t*26.)*exp(-r*r*2.);I=shell*exp(-t*6.5)*smoothstep(-.02,.05,t)*(1.-smoothstep(.8,1.,abs(vQ.x)));I*=.8+.4*vnoise(vec2(vQ.x*6.,t*16.-uTime*30.));}
          if(I<=0.)discard;vec3 c=vC.rgb*I;c+=vec3(1.,.86,.66)*dot(vC.rgb,vec3(.33))*core*3.2;float lum=dot(c,vec3(.33));if(uIR>.5)c=vec3(min(lum*.05,3.));else c*=aerial(gl_FragCoord.xy/uRes,vZ*.62).a;o=vec4(c,vI.x>3.5?step(.08,I)*3.:min(lum*.4,.6));/* a lone moving point must not be averaged away over several frames */}` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; this.scene.add(o); return { o, a, ib, n, c: 0 };
  }
  /** kind 0 round, 1 jet, 2 plasma, 3 shock ring, 4 round and always drawn fresh. axis points forward along the flight path and carries the length */
  addGlow(p, w, col, k = 2, axis = null, kind = 0) { const g = this.glow; if (g.c >= g.n) return; const i = g.c++ * 12, a = g.a, c = this.cam; a[i] = p.x - c.x; a[i + 1] = p.y - c.y; a[i + 2] = p.z - c.z; a[i + 3] = w; if (axis) { a[i + 4] = axis.x; a[i + 5] = axis.y; a[i + 6] = axis.z; } else a[i + 4] = a[i + 5] = a[i + 6] = 0; a[i + 7] = kind; a[i + 8] = col[0]; a[i + 9] = col[1]; a[i + 10] = col[2]; a[i + 11] = k; }
  /* ---- animated explosions from fluid simulation */
  blast(p, { size = 30, dur = 5, ground = false, heat = 1, grey = .35, seed = R(), thin = 1, warm = .8 } = {}) {
    if (this.sprites.length > 26) this.kill(this.sprites[0]);
    if (!this._bg) { this._bg = new THREE.BufferGeometry(); this._bg.setAttribute('position', QUAD); this._bg.setIndex(QIX); this._bm = [0, 1].map(k => () => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: this.uniforms({ tA: { value: k ? this.tx.ga : this.tx.aa }, tB: { value: k ? this.tx.gb : this.tx.ab }, uP: { value: new THREE.Vector4() }, uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() } }), transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: H + /* glsl */`uniform vec4 uP,uA,uB; out vec2 vQ; flat out vec3 vL,vSunC,vC; flat out float vD; const float GR=${k}.;
        void main(){vec3 p=uP.xyz;float s=uP.w;vec3 v=normalize(p);vec3 up=GR>.5?uUp:vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);vec3 x=normalize(cross(v,up)),y=GR>.5?normalize(mix(cross(x,v),up,.8)):cross(x,v);float r=GR>.5?0.:uA.w*6.283;float cs=cos(r),sn=sin(r);float fl=uA.w>.5?1.:-1.;vec2 q=vec2(position.x*fl,position.y);vec3 X=x*cs+y*sn,Y=-x*sn+y*cs;vec3 w=p+X*q.x*s+Y*(q.y*s*(GR>.5?1.25:1.)+(GR>.5?s*1.02:0.));vQ=position.xy*.5+.5;vL=vec3(dot(uSun,X)*fl,dot(uSun,Y),-dot(uSun,v));vC=p;vD=length(p);vec3 c=p+uCam;vSunC=sunAt(max(c.y,2.),dot(normalize(c+vec3(0.,6371000.,0.)),uSun));vec4 e=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*e;}`,
      fragmentShader: COMMON_F + /* glsl */`uniform sampler2D tA,tB; uniform vec4 uP,uA,uB; in vec2 vQ; flat in vec3 vL,vSunC,vC; flat in float vD;
        void main(){float f=uA.x*63.;float i=floor(f),t=f-i;/* the simulated cloud is broken into finer sooty billows; as it cools, fire is left only in the gaps between them */vec2 nq=vQ*vec2(5.2,6.2)+uA.w*23.-vec2(0.,uA.x*2.4);float n1=vnoise(nq),n2=vnoise(nq*2.2+n1*1.7+5.),n3=vnoise(nq*4.9-n2*2.3+11.),n4=vnoise(nq*10.9+n3*2.6+3.),bil=abs(n2*2.-1.)*.48+abs(n3*2.-1.)*.33+abs(n4*2.-1.)*.19;vec2 wq=((vec2(n2,n3)-.5)*.040+(vec2(n4,n1)-.5)*.014)*smoothstep(.0,.05,uA.x)*smoothstep(0.,.16,vQ.y);vec2 q=clamp(vec2(vQ.x,1.-vQ.y)+wq,.006,.994);vec2 c0=vec2(mod(i,8.),floor(i/8.)),c1=vec2(mod(min(i+1.,63.),8.),floor(min(i+1.,63.)/8.));vec3 A=mix(texture(tA,(c0+q)/8.).rgb,texture(tA,(c1+q)/8.).rgb,t);vec3 B=mix(texture(tB,(c0+q)/8.).rgb,texture(tB,(c1+q)/8.).rgb,t);
          vec2 ed=smoothstep(vec2(0.),vec2(.10),vQ)*smoothstep(vec2(0.),vec2(.10),1.-vQ);float z=sceneZ();float soft=clamp((z-vD)/(uP.w*.5)+.6,0.,1.);B.r=max(B.r-.04,0.)*1.0417;B.r=clamp(B.r+(bil-.40)*4.2*B.r*(1.-B.r),0.,1.);float a=B.r*uA.y*soft*ed.x*${k ? '1.' : 'ed.y'};if(a<.002)discard;A*=A;float h=B.g*B.g*uA.z;float gap=1.-smoothstep(.10,.50,bil);h*=mix(.22+gap*2.3,1.,smoothstep(.35,1.,h));
          if(uIR>.5){float t2=.38+h*3.2+uB.y*.5;o=vec4(vec3(t2)*a,a);return;}
          float s=six(A,B.b*B.b,.3,normalize(vL));vec3 al=vec3(uB.x)*mix(vec3(1.),vec3(1.,.86,.68),uB.z)*mix(.72,1.2,n1);s*=mix(.42,1.22,smoothstep(.08,.62,bil));vec3 c=al*(vSunC*.3183*s*1.35+(ambient(vec3(0,1,0))*(.5+.5*A.b)+ambient(vec3(0,-1,0))*.4)*.3183*.9)+al*flashVol(vC)*(.12+.75*gap);
          float g=clamp(h,0.,1.6);vec3 fire=vec3(1.,.30,.055)*pow(g,1.25)*8.+vec3(1.,.62,.28)*pow(max(g-.42,0.),1.9)*30.;c=c*a+fire*a;c=airOver(c,a,vD);o=vec4(c,a);}` })); }
    const m = this._bm[ground ? 1 : 0](); m.uniforms.uB.value.set(grey, 0, ground ? warm : .15, 0); const o = new THREE.Mesh(this._bg, m); o.frustumCulled = false; o.renderOrder = 4; this.scene.add(o);
    const s = { o, u: m.uniforms, p: { x: p.x, y: p.y, z: p.z }, t0: this.now, size, dur, heat, seed, ground, thin }; this.sprites.push(s); return s;
  }
  kill(s) { this.scene.remove(s.o); s.o.material.dispose(); this.sprites.splice(this.sprites.indexOf(s), 1); }
  /** Short light that also illuminates ground, vehicles and smoke */
  flash(p, col, power, dur, radius = 6) { this.lights.push({ p: { x: p.x, y: p.y, z: p.z }, col, power, t0: this.now, dur, radius }); if (this.lights.length > 40) this.lights.shift(); }
  /** Light that is set again every frame, for example by an engine */
  glowLight(p, col, power, radius) { (this.frameLights || (this.frameLights = [])).push({ p, col, power, radius }); }
  engine() {
    this.e.preFx.push((c, p, depth) => {
      this.uDep.value = depth; this.cam.set(p.x, p.y, p.z);
      for (const s of this.sprites) { const t = clamp((this.now - s.t0) / s.dur, 0, 1), w = this.uWind.value, k = (this.now - s.t0) * (s.ground ? .25 : .8); s.u.uP.value.set(s.p.x + w.x * k - p.x, s.p.y - p.y, s.p.z - w.y * k - p.z, s.size); s.u.uA.value.set(t, (1 - Math.pow(t, 3)) * (1 - (1 - s.thin) * Math.min(1, t * 6)), s.heat * Math.exp(-Math.max(0, this.now - s.t0 - .25) / (.45 + s.size * .011)), s.seed); s.u.uB.value.y = .5 * Math.exp(-(this.now - s.t0) / (2 + s.size * .05)); }
      this.sprites.sort((a, b) => a.o.renderOrder - b.o.renderOrder); const d = s => { const q = s.u.uP.value; return q.x * q.x + q.y * q.y + q.z * q.z; }; [...this.sprites].sort((a, b) => d(b) - d(a)).forEach((s, i) => { s.o.renderOrder = 3 + i * .01; });
    });
    this.e.onView.push((shot) => { const p = shot.pos; this.cam.set(p.x, p.y, p.z); this.writeLights(p); this.build && this.build(p); const P = this.puffs; P.u.uOrg.value.set(P.org.x - p.x, P.org.y - p.y, P.org.z - p.z); this.upload(p); });
  }
  writeLights(cam) {
    const all = []; for (const l of this.lights) { const t = (this.now - l.t0) / l.dur; if (t >= 1 || t < 0) continue; all.push([l, l.power * Math.pow(1 - t, 2.2)]); } for (const l of this.frameLights || []) all.push([l, l.power]);
    const imp = ([l, w]) => { const d = Math.hypot(l.p.x - cam.x, l.p.y - cam.y, l.p.z - cam.z); return w / (d * d + 1e4); }; all.sort((a, b) => imp(b) - imp(a)); for (let i = 0; i < 4; i++) { const v = U.uLP.value[i], c = U.uLC.value[i], a = all[i]; if (!a) { c.set(0, 0, 0, 0); continue; } const [l, w] = a; v.set(l.p.x - cam.x, l.p.y - cam.y, l.p.z - cam.z, l.radius); c.set(l.col[0] * w, l.col[1] * w, l.col[2] * w, 1); }
  }
  begin() { this.glow.c = 0; this.frameLights = []; }
  update(dt) {
    this.now += dt; this.uNow.value = this.now;
    for (const s of [...this.sprites]) if (this.now - s.t0 > s.dur) this.kill(s); this.lights = this.lights.filter(l => this.now - l.t0 < l.dur);
  }
  flushGlow() { const g = this.glow; g.ib.clearUpdateRanges(); g.ib.addUpdateRange(0, g.c * 12); g.ib.needsUpdate = true; g.o.geometry.instanceCount = g.c; }
  reset() { for (const s of [...this.sprites]) this.kill(s); const P = this.puffs; P.a.fill(0); P.head = P.used = 0; P.o.geometry.instanceCount = 0; this.foc = null; this.lights = []; this.glow.c = 0; this.flushGlow(); }
}
