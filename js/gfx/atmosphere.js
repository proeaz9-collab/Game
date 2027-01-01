// Physically based sky: transmittance, multiple scattering, sky-view and aerial-perspective tables.
import { THREE, U, GLSL_ATMO, Pass, rt, R_EARTH } from './common.js';

const pick = (...k) => Object.fromEntries(k.map(n => [n, U[n]]));
const F = THREE.HalfFloatType;
const base = ['uSun', 'uSunE', 'uUp', 'uSunF', 'uSunS', 'uCam', 'uCamKm', 'uHaze', 'uAPMax', 'uMoon', 'uNightGlow'];

export class Atmosphere {
  constructor(renderer) {
    this.r = renderer;
    const o = { type: F, format: THREE.RGBAFormat };
    this.trans = rt(256, 64, o); this.multi = rt(32, 32, o); this.sky = rt(192, 144, o); this.ap = rt(320, 96, o);
    this.amb = rt(6, 1, { ...o, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.pTrans = new Pass(GLSL_ATMO + /* glsl */`
      void main(){vec2 uv=(gl_FragCoord.xy-.5)/vec2(255.,63.);float H=sqrt(RT*RT-RG*RG),rho=H*uv.y,r=sqrt(rho*rho+RG*RG);
        float a=RT-r,b=rho+H,d=a+uv.x*(b-a);float mu=d<1e-4?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
        vec3 t=vec3(0.);const int N=48;for(int i=0;i<N;i++){float s=(float(i)+.5)/float(N)*d;float h=sqrt(r*r+s*s+2.*r*mu*s)-RG;vec3 sR,e;float sM;medium(h,sR,sM,e);t+=e*d/float(N);}
        o=vec4(exp(-t),1.);}`, pick(...base));
    this.pMulti = new Pass(GLSL_ATMO + /* glsl */`
      float hit(float r,float mu,out bool g){float dg=r*r*(mu*mu-1.)+RG*RG;g=mu<0.&&dg>0.;return g?-r*mu-sqrt(dg):-r*mu+sqrt(max(r*r*(mu*mu-1.)+RT*RT,0.));}
      void main(){vec2 uv=(gl_FragCoord.xy-.5)/31.;float muS=uv.x*2.-1.;float r=RG+.002+uv.y*(RT-RG-.01);vec3 L=vec3(0.),f=vec3(0.);const int S=8;vec3 sd=vec3(sqrt(max(0.,1.-muS*muS)),muS,0.);
        for(int i=0;i<S;i++)for(int j=0;j<S;j++){float ph=6.2831853*(float(i)+.5)/float(S),ct=1.-2.*(float(j)+.5)/float(S),st=sqrt(1.-ct*ct);vec3 d=vec3(cos(ph)*st,ct,sin(ph)*st);
          bool g;float D=hit(r,d.y,g);vec3 T=vec3(1.),l=vec3(0.),ff=vec3(0.);const int N=20;float dt=D/float(N);
          for(int k=0;k<N;k++){float s=(float(k)+.5)*dt;vec3 p=vec3(0.,r,0.)+d*s;float R=length(p);vec3 sR,e;float sM;medium(R-RG,sR,sM,e);vec3 st2=exp(-e*dt);vec3 sc=sR+sM;vec3 t0=sunT(R,dot(p,sd)/R);vec3 si=sc*t0*.0795775;vec3 ie=(1.-st2)/max(e,1e-7);l+=T*si*ie;ff+=T*sc*ie;T*=st2;}
          if(g){vec3 p=vec3(0.,r,0.)+d*D;vec3 n=normalize(p);l+=T*sunT(RG,dot(n,sd))*max(dot(n,sd),0.)*.15*.3183;}
          L+=l/64.;f+=ff*.0795775*12.56637/64.;}
        o=vec4(L/(1.-min(f,vec3(.98))),1.);}`, { ...pick(...base), tTrans: { value: this.trans.texture } });
    const MARCH = /* glsl */`
      vec3 multi(float r,float mu){return textureLod(tMulti,(vec2(mu*.5+.5,(r-RG)/(RT-RG))*31.+.5)/32.,0.).rgb;}
      vec4 march(vec3 d,float D,int N,float r0,out vec3 Tr){float mu0=dot(d,uUp);float cs=dot(d,uSun);vec3 T=vec3(1.),L=vec3(0.);float pr=phR(cs),pm=phM(cs);float prev=0.;float sy=dot(uSun,uUp);
        for(int k=0;k<N;k++){float q=(float(k)+1.)/float(N);float s1=D*q*q;float dt=s1-prev;float s=prev+dt*.5;prev=s1;float R=sqrt(r0*r0+s*s+2.*r0*mu0*s);vec3 sR,e;float sM;medium(R-RG,sR,sM,e);
          float muS=(r0*sy+s*cs)/R;vec3 st=exp(-e*dt);vec3 S=(sunT(R,muS)*(sR*pr+sM*pm)+multi(R,muS)*(sR+sM));L+=T*(S*(1.-st)/max(e,1e-7));T*=st;}
        Tr=T;return vec4(L*uSunE,dot(T,vec3(.3333)));}
      float hitD(float r,float mu,out bool g){float dg=r*r*(mu*mu-1.)+RG*RG;g=mu<0.&&dg>0.;return g?-r*mu-sqrt(dg):-r*mu+sqrt(max(r*r*(mu*mu-1.)+RT*RT,0.));}`;
    const lu = { ...pick(...base), tTrans: { value: this.trans.texture }, tMulti: { value: this.multi.texture } };
    this.pSky = new Pass(GLSL_ATMO + MARCH + /* glsl */`
      void main(){vec2 uv=(gl_FragCoord.xy-.5)/vec2(191.,143.);float r=RG+clamp(uCamKm,.002,99.);float vh=sqrt(r*r-RG*RG);float beta=acos(clamp(vh/r,-1.,1.)),zh=3.14159265-beta;float va;
        if(uv.y<.5){float c=1.-2.*uv.y;va=zh*(1.-c*c);}else{float c=2.*uv.y-1.;va=zh+beta*c*c;}
        float az=uv.x*3.14159265;vec3 d=uUp*cos(va)+sin(va)*(uSunF*cos(az)+uSunS*sin(az));bool g;float D=hitD(r,cos(va),g);vec3 T;vec4 l=march(d,D,40,r,T);o=vec4(l.rgb+uNightGlow*vec3(.35,.45,.8)*(1.-T.b*.6),dot(T,vec3(.333)));}`, lu);
    this.uIV = { value: new THREE.Matrix4() };
    this.pAP = new Pass(GLSL_ATMO + MARCH + /* glsl */`uniform mat4 uIV;
      void main(){vec2 c=floor(gl_FragCoord.xy);vec2 t=floor(c/vec2(40.,24.));float s=t.y*8.+t.x;vec2 uv=(c-t*vec2(40.,24.)+.5)/vec2(40.,24.);vec4 q=uIV*vec4(uv*2.-1.,.5,1.);vec3 d=normalize(q.xyz/q.w);
        float x=(s+1.)/32.;float D=uAPMax*x*x;float r=RG+max(uCamKm,.002);float mu=dot(d,uUp);bool g;vec3 T;float r0=r;float skip=0.;
        if(r>RT){float disc=r*r*(mu*mu-1.)+RT*RT;if(mu>=0.||disc<=0.){o=vec4(0.,0.,0.,1.);return;}skip=-r*mu-sqrt(disc);if(skip>=D){o=vec4(0.,0.,0.,1.);return;}}
        /* start inside the atmosphere when the camera is above it */
        if(skip>0.){vec3 p=uUp*r+d*skip;r0=length(p);float m2=dot(d,p)/r0;float L=D-skip;vec3 TT=vec3(1.),S=vec3(0.);float cs=dot(d,uSun);float pr=phR(cs),pm=phM(cs);const int N=20;for(int k=0;k<N;k++){float a=(float(k)+.5)/float(N)*L,dt=L/float(N);vec3 w=p+d*a;float R=length(w);vec3 sR,e;float sM;medium(R-RG,sR,sM,e);float ms=dot(w,uSun)/R;vec3 st=exp(-e*dt);S+=TT*(sunT(R,ms)*(sR*pr+sM*pm)+multi(R,ms)*(sR+sM))*(1.-st)/max(e,1e-7);TT*=st;}o=vec4(S*uSunE,dot(TT,vec3(.3333)));return;}
        vec4 l=march(d,D,10+int(s*.5),r0,T);o=l;}`, { ...lu, uIV: this.uIV });
    this.pAmb = new Pass(GLSL_ATMO + /* glsl */`
      void main(){int i=int(gl_FragCoord.x);vec3 n=i==0?vec3(1,0,0):i==1?vec3(-1,0,0):i==2?vec3(0,1,0):i==3?vec3(0,-1,0):i==4?vec3(0,0,1):vec3(0,0,-1);vec3 a=abs(n.y)>.5?vec3(1,0,0):vec3(0,1,0);vec3 t=normalize(cross(a,n)),b=cross(n,t);vec3 L=vec3(0.);
        /* light bounced from sunlit ground */
        vec3 gd=(sunAt(uCamKm*1000.,dot(uSun,uUp))*max(dot(uSun,uUp),0.)+vec3(.0))*vec3(.075,.085,.06)*.3183;
        const int N=96;for(int k=0;k<N;k++){float u=(float(k)+.5)/float(N),f=float(k)*2.399963;float sr=sqrt(u);vec3 d=t*cos(f)*sr+b*sin(f)*sr+n*sqrt(1.-u);float el=dot(d,uUp);vec3 s;if(el>0.)s=min(skyLUT(d),vec3(60.));else s=gd+min(skyLUT(normalize(d-uUp*(el-.02))),vec3(20.))*.12;L+=s;}
        o=vec4(L/float(N)*3.14159265*(1.+.9*uCloud.z),1.);}`.replace('void main(){int i', 'uniform vec4 uCloud;void main(){int i'), { ...pick(...base), uCloud: U.uCloud, tTrans: { value: this.trans.texture }, tSky: { value: this.sky.texture } });
    U.tTrans.value = this.trans.texture; U.tMulti.value = this.multi.texture; U.tSky.value = this.sky.texture; U.tAP.value = this.ap.texture; U.tAmb.value = this.amb.texture;
    this.dirty = true;
  }
  /** cam: world position in metres (doubles); sunDir: unit vector in the theatre frame */
  setView(cam, sun) {
    const y = cam.y + R_EARTH, l = Math.hypot(cam.x, y, cam.z), up = U.uUp.value.set(cam.x / l, y / l, cam.z / l);
    U.uCam.value.set(cam.x, cam.y, cam.z); this.alt = l - R_EARTH; U.uCamKm.value = this.alt / 1000; U.uSun.value.copy(sun);
    const f = U.uSunF.value.copy(sun).addScaledVector(up, -sun.dot(up)); if (f.lengthSq() < 1e-8) f.set(1, 0, 0); f.normalize(); U.uSunS.value.crossVectors(up, f).normalize();
    const h = Math.max(this.alt, 2) / 1000; U.uAPMax.value = Math.min(2600, 130 + Math.sqrt(2 * 6371 * h) * 1.35);
  }
  update(camera) {
    if (this.dirty) { this.pTrans.render(this.r, this.trans); this.pMulti.render(this.r, this.multi); this.dirty = false; }
    this.pSky.render(this.r, this.sky); this.pAmb.render(this.r, this.amb);
    this.uIV.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); this.pAP.render(this.r, this.ap);
  }
}
/** Sun direction in the theatre frame from local solar time and day of year */
export function sunDirection(hour, day = 124, lat = 41.61) {
  const dec = -23.44 * Math.cos((day + 10) / 365 * 2 * Math.PI) * Math.PI / 180, ha = (hour - 12) * 15 * Math.PI / 180, la = lat * Math.PI / 180;
  const up = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha), e = -Math.cos(dec) * Math.sin(ha), n = Math.cos(la) * Math.sin(dec) - Math.sin(la) * Math.cos(dec) * Math.cos(ha);
  return new THREE.Vector3(e, up, -n).normalize();
}
