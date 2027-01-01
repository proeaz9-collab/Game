// Ray-marched cloud layer with temporal accumulation, plus thin high cirrus.
import { THREE, U, GLSL_ATMO, GLSL_DEPTH, GLSL_LIGHTS, Pass, rt } from './common.js';
import * as L from './loader.js';
async function volume(url, n, cols) {
  const im = await L.image(url), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(n * n * n); for (let z = 0; z < n; z++) { const ox = (z % cols) * n, oy = (z / cols | 0) * n; for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) o[z * n * n + y * n + i] = d[((oy + y) * c.width + ox + i) * 4]; }
  const t = new THREE.Data3DTexture(o, n, n, n); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
export class Clouds {
  constructor(renderer, q) { this.r = renderer; this.q = q; }
  async load() {
    const [b, d, w] = await Promise.all([volume('assets/fx/cloud_base.webp', 128, 16), volume('assets/fx/cloud_detail.webp', 64, 8), L.texture('assets/fx/weather.webp', { repeat: true })]); U.tWeather.value = w;
    { const im = w.image, c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 256, 256); const p = x.getImageData(0, 0, 256, 256).data; this.wm = new Float32Array(65536); for (let i = 0; i < 65536; i++) this.wm[i] = p[i * 4] / 255; }
    this.uIV = { value: new THREE.Matrix4() }; this.uPV = { value: new THREE.Matrix4() }; this.uDC = { value: new THREE.Vector3() }; this.steps = { value: this.q.cloudSteps }; this.tDepth = { value: null }; this.uReset = { value: 1 }; this.uJit = { value: 0 };
    const un = { ...U, tBase: { value: b }, tDetail: { value: d }, uIV: this.uIV, uSteps: this.steps, tDepth: this.tDepth, uJit: this.uJit };
    this.pMarch = new Pass(GLSL_ATMO + GLSL_DEPTH + GLSL_LIGHTS + /* glsl */`
      uniform sampler3D tBase,tDetail; uniform sampler2D tWeather,tDepth; uniform mat4 uIV; uniform vec4 uCloud; uniform vec2 uCloudOff; uniform float uTime,uSteps,uJit,uFrame,uIR;
      const float R0=6371000.,SIG=.040;
      float hgt(vec3 p){vec2 q=p.xz;return p.y+dot(q,q)/(2.*(R0+p.y));}
      /* the weather map changes slowly: it is read once per step and shared by the samples towards the sun */
      vec3 w;float bg;void look(vec3 p,float lod){w=textureLod(tWeather,(p.xz+uCloudOff)/52000.,lod*.5).rgb;bg=textureLod(tWeather,(p.xz+uCloudOff).yx/471000.+.13,0.).r;}
      float dens(vec3 p,float h,float lod,bool hi,bool fine){float f=(h-uCloud.x)/(uCloud.y-uCloud.x);if(f<0.||f>1.)return 0.;float c0=1.-uCloud.z*mix(.25+1.35*bg,1.,uCloud.z*uCloud.z);float cov=smoothstep(c0,c0+.38,w.r);if(cov<=.01)return 0.;
        float ty=mix(.35,1.,w.g);float g=smoothstep(0.,.09,f)*smoothstep(ty,ty*.45,f);vec3 q=vec3(p.x+uCloudOff.x,h*1.15,p.z+uCloudOff.y)/5200.;float n=textureLod(tBase,q,lod).r;n=clamp(n+(textureLod(tBase,q.zyx*2.9+.31+n*.45,lod+.4).r-.60)*.42*smoothstep(2.3,1.1,lod),0.,1.);/* towers and gaps of a second size */n=mix(n,.63,smoothstep(1.6,3.1,lod));/* far away only the weather map counts: the repeated volume would line up in rows */
        float d=clamp((n*g-(1.-cov*.92))/max(cov*.92,.05),0.,1.);if(d<=0.)return 0.;
        if(hi){/* billows on billows: three sizes of the same noise eat into the edge */float e=textureLod(tDetail,q*7.3+vec3(0.,-uTime*.002,0.),lod).r;if(fine){float e2=textureLod(tDetail,q*20.9+vec3(uTime*.003,0.,.4),lod+.3).r;e=e*.50+e2*.30+.20*textureLod(tDetail,q*57.+vec3(0.,uTime*.006,.7),lod+.7).r;}e=clamp((e-.51)*2.5+.5,0.,1.);e=mix(1.-e,e,clamp(f*5.,0.,1.));float er=.60*(1.-d*.45);d=clamp((d-e*er)/(1.-e*er),0.,1.);d=1.-pow(1.-d,2.6);/* the rim of a cumulus is sharp */}
        return d*uCloud.w*mix(.55,1.2,f);}
      float hgp(float c,float g){float d=1.+g*g-2.*g*c;return .0795775*(1.-g*g)/pow(d,1.5);}
      void main(){
        vec4 q=uIV*vec4(vUv*2.-1.,.5,1.);vec3 d=normalize(q.xyz/q.w);float dz=textureLod(tDepth,vUv,0.).r;float maxD=linDepth(dz)*length(q.xyz/q.w)/max(abs((q.xyz/q.w).z),1e-5);
        maxD=min(maxD,1e7);vec3 dw=(mat3(uIVw)*vec3(0.));vec3 up=uUp;float r=R0+uCamKm*1000.;float mu=dot(d,up);
        float a=0.,b=0.;float rb=R0+uCloud.x,rt=R0+uCloud.y;float db=r*r*(mu*mu-1.)+rb*rb,dt=r*r*(mu*mu-1.)+rt*rt;
        vec4 res=vec4(0.,0.,0.,1.);float md=0.,mw=0.;float cs=dot(d,uSun);
        bool hitB=mu<0.&&db>0.;
        if(dt>0.){if(r<rb){a=-r*mu+sqrt(max(db,0.));b=-r*mu+sqrt(dt);if(mu<0.&&r*r*(mu*mu-1.)+R0*R0>0.)a=b=0.;}
          else if(r<rt){a=0.;b=hitB?-r*mu-sqrt(db):-r*mu+sqrt(dt);}
          else{if(mu<0.){a=-r*mu-sqrt(dt);b=hitB?-r*mu-sqrt(db):-r*mu+sqrt(dt);}}}
        float far=r<rb?90000.:420000.;b=min(b,min(maxD,a+far));
        if(b>a&&a<far*1.6&&uCloud.z>.01){
          float N=uSteps*mix(1.,.75,abs(mu)),span=b-a,big=max((uCloud.y-uCloud.x)/uSteps*1.3,span/N/1.9),jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJit);
          float tt=a+big*jit;float Tr=1.;vec3 S=vec3(0.);float pf=mix(hgp(cs,.78),hgp(cs,-.25),.42);float pb=mix(hgp(cs,.35),hgp(cs,-.12),.5);
          vec3 ambT=textureLod(tAmb,vec2(2.5/6.,.5),0.).rgb*.3183,ambB=textureLod(tAmb,vec2(3.5/6.,.5),0.).rgb*.3183;
          float hm=(uCloud.x+uCloud.y)*.0005;vec3 pm=d*(a+b)*.5;vec3 un=normalize(uUp*r+pm);vec3 sc=uSunE*sunT(RG+hm,dot(un,uSun));int miss=99;bool emp=true;
          /* long strides look for the coarse shape only; where it begins, the ray goes one stride back and takes short steps with all the detail */
          for(int i=0;i<240;i++){if(tt>b||Tr<.012||float(i)>uSteps*2.4)break;vec3 rp=d*tt;vec3 p=rp+uCam;float t=tt,h=hgt(p);float lod=clamp(log2(max(t,1.)/14000.)-uZoom,0.,4.),len=max(big*.27,t*.0014);look(p,lod);
            if(miss>5){if(dens(p,h,lod,false,false)<=0.){tt+=big;emp=true;continue;}if(emp)tt=max(a,tt-big+len*jit);emp=false;miss=0;continue;}tt+=len;
            float de=dens(p,h,lod,t<60000.*(1.+uZoom),t<26000.*(1.+uZoom*2.));
            if(de>.003){float sig=de*SIG;float od=0.;float ls=max(26.,len*.6);vec3 lp=p+uSun*ls*.5;for(int k=0;k<4;k++){od+=dens(lp,hgt(lp),lod+.5,k<3,k<1)*ls;lp+=uSun*ls*1.75;ls*=2.5;}od*=SIG;
              float f=clamp((h-uCloud.x)/(uCloud.y-uCloud.x),0.,1.);float pw=1.-exp(-od*2.2-de*1.5);vec3 l=sc*(pf*exp(-od)+pb*.62*exp(-od*.28)+.0795775*.42*exp(-od*.08))*mix(1.,pw,.42)*3.25;
              l+=mix(ambB*.75,ambT*1.05,f*.75+.25)*mix(.74,1.,f);l+=flashVol(rp)*3.;
              float at=exp(-sig*len);S+=Tr*(1.-at)*l;float w=Tr*(1.-at);md+=w*t;mw+=w;Tr*=at;miss=0;}
            else miss++;}
          Tr=smoothstep(.012,1.,Tr);float D=mw>0.?md/mw:b;vec4 ap=aerial(vUv,D);res=vec4(S*ap.a+ap.rgb*(1.-Tr),Tr);md=D;
        } else md=1e6;
        /* cirrus sheet at nine kilometres */
        float rc=R0+9200.;float dc=r*r*(mu*mu-1.)+rc*rc;float tc=-1.;if(r<rc&&(mu>0.||r*r*(mu*mu-1.)+R0*R0<0.))tc=-r*mu+sqrt(dc);else if(r>rc&&mu<0.&&dc>0.)tc=-r*mu-sqrt(dc);
        if(tc>0.&&tc<maxD&&tc<600000.){vec3 p=d*tc+uCam;float c=textureLod(tWeather,(p.xz+uCloudOff*1.7)/140000.,clamp(log2(tc/60000.),0.,5.)).b;c*=textureLod(tWeather,(p.zx-uCloudOff)/43000.,1.).b*.8+.35;float al=1.-exp(-c*.42*uCirrus);if(al>.002){vec3 un=normalize(uUp*r+d*tc);vec3 s2=uSunE*sunT(RG+9.2,dot(un,uSun));vec3 l=s2*(hgp(cs,.72)*.55+.055)+textureLod(tAmb,vec2(2.5/6.,.5),0.).rgb*.12;vec4 ap=aerial(vUv,tc);vec3 cc=l*ap.a+ap.rgb;
          if(r<rc){res.rgb+=res.a*al*cc;res.a*=1.-al;if(md>9e5)md=tc;}else{res.rgb=cc*al+res.rgb*(1.-al);res.a*=1.-al;md=min(md,tc);}}}
        if(uIR>.5){float m=1.-res.a;float el=clamp(mu,0.,1.);res.rgb=vec3(mix(.30,.20,el))*m;}
        o=res;o1=vec4(md*.001,maxD*.001,0.,1.);
      }`.replace('vec3 dw=(mat3(uIVw)*vec3(0.));', '').replace('length(q.xyz/q.w)/max(abs((q.xyz/q.w).z),1e-5)', 'uRayK(vUv)'), un, { out: 'layout(location=0) out vec4 o;layout(location=1) out vec4 o1;uniform float uCirrus,uZoom;uniform vec2 uTan;float uRayK(vec2 u){vec2 a=(u*2.-1.)*uTan;return sqrt(1.+dot(a,a));}\n' });
    un.uCirrus = this.uCirrus = { value: 1 }; un.uZoom = this.uZoom = { value: 0 }; un.uTan = this.uTan = { value: new THREE.Vector2(1, 1) }; Object.assign(this.pMarch.mat.uniforms, un);
    this.pTemp = new Pass(/* glsl */`uniform sampler2D tCur,tCurD,tHist;uniform mat4 uIV,uPV;uniform vec3 uDC;uniform float uReset;uniform vec2 uPx;
      /* o1: cloud distance, scene distance, and whether the scene distance jumps around this texel (used when the layer is enlarged) */
      void main(){vec4 c=textureLod(tCur,vUv,0.);vec2 cD=textureLod(tCurD,vUv,0.).rg;float D=cD.x*1000.,lo=cD.y,hi=cD.y;for(int i=0;i<4;i++){float g=textureLod(tCurD,vUv+vec2(i&1,i>>1)*2.*uPx-uPx,0.).g;lo=min(lo,g);hi=max(hi,g);}o1=vec4(cD,step(lo*1.6,hi),1.);if(uReset>.5){o=c;return;}vec4 q=uIV*vec4(vUv*2.-1.,.5,1.);vec3 d=normalize(q.xyz/q.w);vec4 h=uPV*vec4(d*min(D,4e5)+uDC,1.);vec2 u=h.xy/h.w*.5+.5;
        vec4 mn=c,mx=c,m1=vec4(0.),m2=vec4(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec4 s=textureLod(tCur,vUv+vec2(x,y)*uPx,0.);m1+=s;m2+=s*s;}m1/=9.;vec4 sd=sqrt(max(m2/9.-m1*m1,0.));
        float k=h.w>0.&&all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))?.9:0.;vec4 p=textureLod(tHist,u,0.);p=clamp(p,m1-sd*1.6-.004,m1+sd*1.6+.004);o=mix(c,p,k);}`,
      { tCur: { value: null }, tCurD: { value: null }, tHist: { value: null }, uIV: this.uIV, uPV: this.uPV, uDC: this.uDC, uReset: this.uReset, uPx: { value: new THREE.Vector2() } }, { out: 'layout(location=0) out vec4 o;layout(location=1) out vec4 o1;' });
  }
  /** 0..1: how much cloud lies between two world points (a coarse copy of the shader's coverage map) */
  block(a, b) {
    const c = U.uCloud.value, h = p => p.y + (p.x * p.x + p.z * p.z) / 12742000, ha = h(a), hb = h(b), lo = Math.min(ha, hb), hi = Math.max(ha, hb); if (c.z < .01 || hi < c.x || lo > c.y || !this.wm) return 0; let s = 0; const o = U.uCloudOff.value, w = (x, y) => { x = ((x % 1) + 1) % 1 * 256; y = ((y % 1) + 1) % 1 * 256; return this.wm[(y | 0) * 256 + (x | 0)]; };
    for (let i = 0; i < 4; i++) { const y = c.x + (c.y - c.x) * (.15 + i * .2), t = (y - ha) / ((hb - ha) || 1); if (t < 0 || t > 1) continue; const x = a.x + (b.x - a.x) * t + o.x, z = a.z + (b.z - a.z) * t + o.y, bg = w(z / 471000 + .13, x / 471000 + .13), c0 = 1 - c.z * ((.25 + 1.35 * bg) * (1 - c.z * c.z) + c.z * c.z), v = Math.min(1, Math.max(0, (w(x / 52000, z / 52000) - c0) / .38)); s = Math.max(s, v * v * (3 - 2 * v)); } return s;
  }
  resize(w, h) {
    const k = this.q.cloudRes, a = Math.max(64, Math.round(w * k)), b = Math.max(36, Math.round(h * k)); if (this.a === a && this.b === b) return; this.a = a; this.b = b; [this.cur, this.h0, this.h1].forEach(t => t && t.dispose());
    [this.cur, this.h0, this.h1] = [0, 1, 2].map(() => rt(a, b, { count: 2 })); this.uReset.value = 1; this.pTemp.u.uPx.value.set(1 / a, 1 / b);
  }
  render(camera, depth, camPos) {
    this.frame = (this.frame || 0) + 1; this.uIV.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); this.tDepth.value = depth; this.uJit.value = (this.frame * .61803398875) % 1; const t = Math.tan(camera.fov * Math.PI / 360); this.uTan.value.set(t * camera.aspect, t); const z = Math.min(1, Math.max(0, Math.log2(7 / camera.fov) / 3)); this.uZoom.value = z * 1.2; this.steps.value = this.q.cloudSteps * (1 + z * .9);
    if (this.uReset.value) this.steps.value *= 1.5; /* the first picture after a cut has no history to lean on */ this.pMarch.render(this.r, this.cur); if (this.last) this.uDC.value.set(camPos.x - this.last.x, camPos.y - this.last.y, camPos.z - this.last.z); const u = this.pTemp.u; u.tCur.value = this.cur.textures[0]; u.tCurD.value = this.cur.textures[1]; u.tHist.value = this.h0.textures[0];
    this.pTemp.render(this.r, this.h1); const s = this.h0; this.h0 = this.h1; this.h1 = s; this.uReset.value = 0; this.last = { x: camPos.x, y: camPos.y, z: camPos.z }; this.uPV.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    return this.h0;
  }
}
