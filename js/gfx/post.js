// Composite (sky + air + clouds), bloom, adaptive exposure, tone mapping and sensor looks.
import { THREE, U, GLSL_ATMO, GLSL_DEPTH, GLSL_NOISE, Pass, rt } from './common.js';

export class View {
  constructor(engine, o = {}) { this.e = engine; this.o = o; this.exposure = null; this.first = true; this.uIV = { value: new THREE.Matrix4() }; this.uTan = { value: new THREE.Vector2(1, 1) }; this.build(); }
  build() {
    const s = this.s = { tCol: { value: null }, tDep: { value: null }, tCl: { value: null }, tClD: { value: null }, uIV: this.uIV, uTan: this.uTan, uStar: { value: 0 }, uIRvis: { value: 26000 }, uDisk: { value: 1 }, uClear: { value: .62 }, uSoft: { value: this.e.q.cloudRes < .3 ? 1 : this.e.q.cloudRes < .4 ? .85 : .3 }, tAO: { value: null }, uAO: { value: 0 } };
    this.pComp = new Pass(GLSL_ATMO + GLSL_DEPTH + GLSL_NOISE + /* glsl */`
      uniform sampler2D tCol,tDep,tCl,tClD;uniform mat4 uIV;uniform vec2 uTan;uniform float uStar,uIR,uIRvis,uTime,uDisk,uClear,uSoft,uAO;uniform sampler2D tAO;
      /* occlusion is computed at half size; the four nearest results are weighted by how well their depth fits this pixel */
      vec2 occ(float z){vec2 n=vec2(textureSize(tAO,0)),p=vUv*n-.5,i=floor(p),f=p-i;vec2 s=vec2(0.);float w=0.;for(int k=0;k<4;k++){vec2 c=vec2(k&1,k>>1);vec2 b=mix(1.-f,f,c);ivec2 t=clamp(ivec2(i+c),ivec2(0),ivec2(n)-1);vec4 a=texelFetch(tAO,t,0);float q=b.x*b.y*exp(-abs(a.z-log2(z+1.))*26.)+1e-5;s+=a.xy*q;w+=q;}return s/w;}
      /* The cloud layer is drawn small. Enlarge it with a soft kernel, and near depth edges use only texels from the same depth, so that objects in front of clouds get no halo */
      vec4 cloudAt(float D,out float cd){vec2 n=vec2(textureSize(tCl,0)),p=vUv*n-.5,i=floor(p),f=p-i,g=1.-f;vec3 m=textureLod(tClD,vUv,0.).rgb;
        vec4 wx=mix(vec4(0.,g.x,f.x,0.),vec4(g.x*g.x*g.x,4.-3.*f.x*f.x*(2.-f.x),4.-3.*g.x*g.x*(2.-g.x),f.x*f.x*f.x)/6.,uSoft),wy=mix(vec4(0.,g.y,f.y,0.),vec4(g.y*g.y*g.y,4.-3.*f.y*f.y*(2.-f.y),4.-3.*g.y*g.y*(2.-g.y),f.y*f.y*f.y)/6.,uSoft);
        if(m.b<.01){cd=m.r*1000.;vec2 a=vec2(wx.x+wx.y,wx.z+wx.w),b=vec2(wy.x+wy.y,wy.z+wy.w),u=(i.x+vec2(-.5,1.5)+vec2(wx.y,wx.w)/max(a,1e-5))/n.x,v=(i.y+vec2(-.5,1.5)+vec2(wy.y,wy.w)/max(b,1e-5))/n.y;
          return (textureLod(tCl,vec2(u.x,v.x),0.)*a.x+textureLod(tCl,vec2(u.y,v.x),0.)*a.y)*b.x+(textureLod(tCl,vec2(u.x,v.y),0.)*a.x+textureLod(tCl,vec2(u.y,v.y),0.)*a.y)*b.y;}
        vec4 s=vec4(0.);float w=0.,e=0.;for(int y=0;y<4;y++)for(int x=0;x<4;x++){ivec2 t=clamp(ivec2(i)+ivec2(x-1,y-1),ivec2(0),ivec2(n)-1);vec2 q=texelFetch(tClD,t,0).rg*1000.;float r=min(D,1e7)/max(q.y,1.),k=(wx[x]*wy[y]+1e-4)*(r>.6&&r<1.67?1.:1e-4);s+=texelFetch(tCl,t,0)*k;e+=q.x*k;w+=k;}cd=e/w;return s/w;}
      vec3 stars(vec3 d){vec3 a=abs(d);vec2 u;float f;if(a.x>a.y&&a.x>a.z){u=d.yz/a.x;f=d.x>0.?0.:1.;}else if(a.y>a.z){u=d.xz/a.y;f=d.y>0.?2.:3.;}else{u=d.xy/a.z;f=d.z>0.?4.:5.;}
        u=u*120.;vec2 i=floor(u);vec3 h=hash32(i+f*517.);if(h.x>.16)return vec3(0.);vec2 c=i+.2+.6*h.yz;float r=length(u-c);float m=pow(hash12(i+f*91.),14.);float px=max(length(fwidth(u)),.004);float w=max(px*.45,.010);vec3 t=mix(vec3(1.,.78,.55),vec3(.7,.82,1.),hash12(i+7.));return t*m*exp(-r*r/(w*w))*(.02*.02)/(w*w)*60.;}
      void main(){float wet=0.;vec4 q=uIV*vec4(vUv*2.-1.,.5,1.);vec3 d=normalize(q.xyz/q.w);vec2 a=(vUv*2.-1.)*uTan;float rk=sqrt(1.+dot(a,a));float z=textureLod(tDep,vUv,0.).r;float D=linDepth(z)*rk;bool sky=D>4.0e6;vec3 c;float mu=dot(d,uUp);float r=RG+max(uCamKm,.002);bool gnd=mu<0.&&r*r*(mu*mu-1.)+RG*RG>0.;
        float cd;vec4 cl=cloudAt(D,cd);
        if(uIR>.5){float el=clamp(mu,0.,1.);float air=mix(.345,.13,pow(el,.42));float alt=exp(-uCamKm/7.);air*=mix(.35,1.,alt);vec3 s=vec3(air);
          float cs=dot(d,uSun);s+=vec3(6.)*smoothstep(.99985,.99996,cs)*uDisk+.05*pow(max(cs,0.),60.)*uDisk;
          if(!sky){vec4 m=textureLod(tCol,vUv,0.);c=m.rgb;if(m.a<-1.5)wet=3.;float t=exp(-D/uIRvis*mix(1.,.25,1.-alt));c=mix(vec3(.345*mix(.6,1.,alt)),c,t);}else c=s;
          if(sky||D>cd*.85)c=c*cl.a+cl.rgb;o=vec4(c,wet);return;}
        if(sky){vec4 L=vec4(0.);float rr=r;if(r>RT){float disc=r*r*(mu*mu-1.)+RT*RT;if(mu<0.&&disc>0.)c=skyLUT(d);else c=vec3(0.);}else c=skyLUT(d);
          float cs=dot(d,uSun);if(!gnd){vec3 tr=sunT(min(r,RT-.01),mu);float ang=acos(clamp(cs,-1.,1.));float rad=.00465*uDisk;float px=length(fwidth(d));float e=1.-smoothstep(rad-px,rad+px,ang);if(e>0.&&uDisk>0.){float x=clamp(ang/rad,0.,1.);float ld=.4+.6*sqrt(1.-x*x);c+=min(uSunE*tr*ld*mix(12000.,60.,uMoon),vec3(28000.))*e*mix(1.,.55+.6*fbm(d.xz*900.,3),uMoon);}
            if(uStar>0.)c+=stars(d)*uStar*tr*.0075;}
        }else{vec4 m=textureLod(tCol,vUv,0.);c=m.rgb;wet=m.a<-1.5?3.:m.a<0.?.62:0.;if(uAO>.5&&m.a>=0.){vec2 a=occ(D/rk);c*=(1.-m.a*(1.-a.x))*(1.-(1.-min(m.a,1.))*(1.-a.y));}vec4 ap=aerial(vUv,D*uClear);c=c*ap.a+ap.rgb;}
        if(sky||D>cd*.85)c=c*cl.a+cl.rgb;
        o=vec4(min(c,vec3(30000.)),wet);}`, { ...U, ...s });
    this.pDown = new Pass(/* glsl */`uniform sampler2D t;uniform vec2 p;uniform float k;vec3 S(vec2 q){return min(textureLod(t,vUv+q*p,0.).rgb,vec3(6000.));}float w(vec3 c){return 1./(1.+max(c.r,max(c.g,c.b))*k);}
      void main(){vec3 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),e=S(vec2(0,0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2)),j=S(vec2(-1,1)),l=S(vec2(1,1)),m=S(vec2(-1,-1)),n=S(vec2(1,-1));
      if(k>0.){vec3 g0=(j+l+m+n)*.25,g1=(a+b+d+e)*.25,g2=(b+c+e+f)*.25,g3=(d+e+g+h)*.25,g4=(e+f+h+i)*.25;float w0=.5*w(g0),w1=.125*w(g1),w2=.125*w(g2),w3=.125*w(g3),w4=.125*w(g4);o=vec4((g0*w0+g1*w1+g2*w2+g3*w3+g4*w4)/(w0+w1+w2+w3+w4),1.);}
      else o=vec4((j+l+m+n)*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+e*.125,1.);}`, { t: { value: null }, p: { value: new THREE.Vector2() }, k: { value: 0 } });
    this.pUp = new Pass(/* glsl */`uniform sampler2D t,b;uniform vec2 p;uniform float r;void main(){vec3 s=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=textureLod(t,vUv+vec2(x,y)*p*1.0,0.).rgb*float((2-abs(x))*(2-abs(y)))/16.;o=vec4(textureLod(b,vUv,0.).rgb+s*r,1.);}`, { t: { value: null }, b: { value: null }, p: { value: new THREE.Vector2() }, r: { value: 1 } });
    this.pLum = new Pass(/* glsl */`uniform sampler2D t,h;uniform float k,uLo,uHi,uIR,uCab;void main(){float s=0.,w=0.,m=0.;float p0=texelFetch(h,ivec2(0),0).r;for(int y=0;y<9;y++)for(int x=0;x<16;x++){vec2 u=(vec2(x,y)+.5)/vec2(16.,9.);vec3 c=textureLod(t,u,0.).rgb;float l=dot(c,vec3(.2126,.7152,.0722));vec2 q=(u-.5)*vec2(1.,.8);float g=1.2-dot(q,q)*2.;if(uIR>.5){s+=l*g;m+=l*l*g;}else{l=log2(max(min(l,60.),1e-5));if(k<.99)l=min(l,p0+2.2);if(uCab>.5)g*=smoothstep(.42,.62,u.y)*smoothstep(p0-4.5,p0-2.5,l)+.02;s+=l*g;m+=l*l*g;}w+=g;}s/=w;m=sqrt(max(m/w-s*s,0.));float v=uIR>.5?s:clamp(s,uLo,uHi);vec4 p=texelFetch(h,ivec2(0),0);o=vec4(mix(p.r,v,k),mix(p.g,m,k),0.,1.);}`, { t: { value: null }, h: { value: null }, k: { value: 1 }, uLo: { value: -6 }, uHi: { value: 6 }, uCab: { value: 0 }, uIR: U.uIR });
    this.f = { t: { value: null }, tB: { value: null }, tL: { value: null }, uEV: { value: 0 }, uBloom: { value: .045 }, uMode: { value: 0 }, uTime: U.uTime, uGain: { value: 1 }, uLevel: { value: 0 }, uPol: { value: 0 }, uPx: { value: new THREE.Vector2() }, uSharp: { value: .25 }, uFlash: { value: 0 }, uGrain: { value: .012 }, uSun2: { value: new THREE.Vector3() }, uSat: { value: 1.08 }, uShk: { value: new THREE.Vector4() }, uShim: { value: 0 }, uGr: { value: new THREE.Vector4(.42, 1.28, 1.13, .6) } };
    this.pFin = new Pass(GLSL_NOISE + /* glsl */`uniform sampler2D t,tB,tL;uniform float uEV,uBloom,uMode,uTime,uGain,uLevel,uPol,uSharp,uFlash,uGrain,uSat;uniform vec2 uPx;uniform vec3 uSun2;uniform vec4 uShk,uGr;uniform float uShim;
      vec3 agx(vec3 v){const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=A*max(v,vec3(1e-10));v=clamp(log2(v),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 x2=v*v,x4=x2*x2;return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;}
      vec3 agxE(vec3 v){const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return B*v;}
      vec3 tap(vec2 u){return textureLod(t,u,0.).rgb;}
      void main(){vec2 uv=vUv;
        if(uShk.w>0.){vec2 q=uv-uShk.xy;q.x*=uPx.y/uPx.x;float r=length(q);float w=uShk.z;float g=exp(-pow((r-w)/.018,2.))*uShk.w;uv-=normalize(q+1e-5)*g*vec2(uPx.x/uPx.y,1.)*.02;}
        if(uShim>.01){vec2 q=vUv*vec2(uPx.y/uPx.x,1.)*vec2(22.,34.);uv+=(vec2(vnoise(q+vec2(uTime*.9,uTime*3.1)),vnoise(q*1.27+vec2(9.-uTime*.7,uTime*2.6)))+.5*vec2(vnoise(q*2.6-uTime*4.3),vnoise(q*2.9+uTime*3.9))-.75)*uShim*uPx;}
        vec4 L=texelFetch(tL,ivec2(0),0);vec3 bl=textureLod(tB,uv,0.).rgb;
        if(uMode>1.5){ /* thermal */
          vec2 p=uPx*1.1;float c=(tap(uv).r*2.+tap(uv+vec2(p.x,0.)).r+tap(uv-vec2(p.x,0.)).r+tap(uv+vec2(0.,p.y)).r+tap(uv-vec2(0.,p.y)).r)/6.;float bn=bl.r*uBloom/.0672;c+=(bn-c)*.06+max(bn-.6,0.)*.12;
          float sd=max(L.g,.028);float v=.42+(c-L.r)/(sd*5.2)*uGain+uLevel;float n=hash12(gl_FragCoord.xy+fract(uTime*7.13)*311.)-.5;float fp=hash12(vec2(gl_FragCoord.x,3.))-.5,fq=hash12(vec2(5.,gl_FragCoord.y))-.5;v+=n*.045*uGain+(fp+fq*.6)*.012*uGain;v=v<.75?v:.75+.25*(1.-exp(-(v-.75)*2.2));v=clamp(v,0.,1.);if(uPol>.5)v=1.-v;v=pow(v,1.05)*.94+.02;vec2 z=vUv-.5;v*=1.-dot(z,z)*.35;o=vec4(vec3(v)*vec3(.97,1.,.985),1.);return;}
        float ex=.18*exp2(uEV)/exp2(L.r);vec3 c=tap(uv);
        if(uSharp>0.){vec3 a=tap(uv+vec2(uPx.x,0.)),b=tap(uv-vec2(uPx.x,0.)),d=tap(uv+vec2(0.,uPx.y)),e=tap(uv-vec2(0.,uPx.y));vec3 m=min(c,min(min(a,b),min(d,e))),M=max(c,max(max(a,b),max(d,e)));vec3 s=c+(c-(a+b+d+e)*.25)*uSharp;c=clamp(s,m,M);}
        c=mix(c,bl,uBloom);c*=ex;if(uMode>.5)c=.18*pow(max(c/.18,vec3(1e-4)),vec3(clamp(1.1/(L.g+.32),.8,2.3)));/* automatic contrast of the TV channel: a hazy scene is stretched, bright sky over dark ground is evened out */c+=uFlash;vec2 z=(vUv-.5)*vec2(1.,.85);float vg=1.-dot(z,z)*.55;c*=vg;
        if(uMode<.5)c*=exp2(uGr.x);vec3 k=pow(max(agx(c),0.),vec3(uMode<.5?uGr.y:1.12));float lm=dot(k,vec3(.2126,.7152,.0722));k=lm+(k-lm)*(uMode<.5?uGr.z:1.16)*uSat;if(uMode<.5)k*=mix(vec3(1.),mix(vec3(.985,.998,1.022),vec3(1.022,1.002,.955),smoothstep(.10,.62,lm)),uGr.w);/* shadows a little cooler, sunlit parts a little warmer */k=agxE(k);k=clamp(k,0.,1.);
        if(uMode>.5){ /* daylight TV channel */ float y=dot(k,vec3(.3,.59,.11));k=mix(vec3(y),k,.52);k=(k-.5)*1.10+.52;k+=(hash12(gl_FragCoord.xy+fract(uTime*5.7)*97.)-.5)*.035;k*=1.-.03*step(.5,fract(gl_FragCoord.y*.5));}
        else k+=(hash12(gl_FragCoord.xy+fract(uTime*3.1)*173.)-.5)*uGrain;
        k+=(hash12(gl_FragCoord.yx+17.)-.5)/255.;o=vec4(clamp(k,0.,1.),dot(clamp(k,0.,1.),vec3(.299,.587,.114)));}`, this.f);
    // Edge smoothing for the lower quality levels: walk along the edge to both of its ends and shift the sample by the part of the pixel that the edge covers
    this.pFx = new Pass(/* glsl */`uniform sampler2D t;uniform vec2 p;float L(vec2 u){return textureLod(t,u,0.).a;}
      void main(){vec4 m=textureLod(t,vUv,0.);float n=L(vUv+vec2(0.,p.y)),s=L(vUv-vec2(0.,p.y)),e=L(vUv+vec2(p.x,0.)),w=L(vUv-vec2(p.x,0.));float mn=min(m.a,min(min(n,s),min(e,w))),mx=max(m.a,max(max(n,s),max(e,w))),r=mx-mn;if(r<max(.045,mx*.13)){o=vec4(m.rgb,1.);return;}
      float nw=L(vUv+vec2(-p.x,p.y)),ne=L(vUv+p),sw=L(vUv-p),se=L(vUv+vec2(p.x,-p.y));bool h=abs(nw+sw-2.*w)+2.*abs(n+s-2.*m.a)+abs(ne+se-2.*e)>=abs(nw+ne-2.*n)+2.*abs(w+e-2.*m.a)+abs(sw+se-2.*s);
      float a=h?s:w,b=h?n:e,ga=abs(a-m.a),gb=abs(b-m.a),st=h?p.y:p.x,av=.5*(b+m.a),gs=.25*max(ga,gb);if(ga>=gb){st=-st;av=.5*(a+m.a);}vec2 q=vUv+(h?vec2(0.,st*.5):vec2(st*.5,0.)),f=h?vec2(p.x,0.):vec2(0.,p.y),u=q-f,v=q+f;float du=L(u)-av,dv=L(v)-av,k=1.;
      for(int i=0;i<7;i++){bool x=abs(du)<gs,y=abs(dv)<gs;if(!x&&!y)break;k=i<1?1.5:i<4?2.:4.;if(x){u-=f*k;du=L(u)-av;}if(y){v+=f*k;dv=L(v)-av;}}
      float x=h?vUv.x-u.x:vUv.y-u.y,y=h?v.x-vUv.x:v.y-vUv.y;float g=((x<y?du:dv)<0.)!=(m.a<av)?.5-min(x,y)/(x+y):0.;float c=clamp(abs((2.*(n+s+e+w)+nw+ne+sw+se)/12.-m.a)/r,0.,1.);c=c*c*(3.-2.*c);g=max(g,c*c*.7);
      o=vec4(textureLod(t,vUv+(h?vec2(0.,g*st):vec2(g*st,0.)),0.).rgb,1.);}`, { t: { value: null }, p: { value: new THREE.Vector2() } });
    // Ambient occlusion (horizon search in a few slices) and short sun shadows traced in screen space, both at half size
    const q = this.e.q, un = this.a = { tDep: { value: null }, uTan: this.uTan, uPx: { value: new THREE.Vector2() }, uPrj: { value: 1 }, uSunV: { value: new THREE.Vector3() }, uDepthP: U.uDepthP, uJitF: U.uJitF, uShOn: U.uShOn };
    if (q.ao) this.pAO = new Pass(GLSL_DEPTH + GLSL_NOISE + /* glsl */`uniform sampler2D tDep;uniform vec2 uTan,uPx;uniform float uPrj,uJitF,uShOn;uniform vec3 uSunV;const float PI=3.14159265;
      vec3 vp(vec2 u){float z=linDepth(textureLod(tDep,u,0.).r);return vec3((u*2.-1.)*uTan*z,-z);}
      void main(){vec2 u=(floor(gl_FragCoord.xy)*2.+1.)*uPx-uPx*.5;vec3 P=vp(u);float z=-P.z;if(z>5000.){o=vec4(1.,1.,log2(min(z,1e6)+1.),1.);return;}
        vec3 a=vp(u+vec2(uPx.x,0.))-P,b=P-vp(u-vec2(uPx.x,0.)),c=vp(u+vec2(0.,uPx.y))-P,d=P-vp(u-vec2(0.,uPx.y));vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d)),V=normalize(-P);
        float R=.42+z*.016,px=min(R*uPrj/z,170.),n0=ign(gl_FragCoord.xy+5.588238*uJitF),n1=fract(n0*7.31+hash12(gl_FragCoord.yx+uJitF)),v=0.;P+=N*z*.0008;
        for(int s=0;s<${q.ao};s++){float ph=(float(s)+n0)*PI/${q.ao}.;vec2 w=vec2(cos(ph),sin(ph));vec3 D=vec3(w,0.),ax=normalize(cross(D,V)),pN=N-ax*dot(N,ax);float pl=max(length(pN),1e-4),cn=clamp(dot(pN,V)/pl,0.,1.),n=sign(dot(D-V*dot(D,V),pN))*acos(cn);vec2 h=vec2(-1.);
          for(int j=0;j<4;j++){float f=(float(j)+n1)/4.;f=f*f+1.6/px;vec2 of=w*f*px*uPx;vec3 S=vp(u+of)-P,T=vp(u-of)-P;float l=length(S),m=length(T);h.x=max(h.x,mix(-1.,dot(S,V)/l,clamp(1.6-1.6*l/R,0.,1.)));h.y=max(h.y,mix(-1.,dot(T,V)/m,clamp(1.6-1.6*m/R,0.,1.)));}
          float h1=n+clamp(acos(h.x)-n,-PI*.5,PI*.5),h0=n+clamp(-acos(h.y)-n,-PI*.5,PI*.5);v+=pl*.25*((cn+2.*h0*sin(n)-cos(2.*h0-n))+(cn+2.*h1*sin(n)-cos(2.*h1-n)));}
        v=clamp(v/${q.ao}.,0.,1.);v=mix(v,1.,smoothstep(2500.,5000.,z));
        float cs=1.;if(uShOn>.5&&z<900.&&dot(N,uSunV)>.03){float L=clamp(z*.032,.14,4.);vec3 st=uSunV*L/9.,q=P+N*(z*.0012+.003)+st*(n1*.9+.1);for(int k=0;k<9;k++){vec2 t=q.xy/(-q.z*uTan)*.5+.5;if(any(lessThan(t,vec2(0.)))||any(greaterThan(t,vec2(1.))))break;float e=-q.z-linDepth(textureLod(tDep,t,0.).r);if(e>z*.0014+.004&&e<L*.45+.04){cs=smoothstep(5.,9.,float(k));break;}q+=st;}cs=mix(cs,1.,smoothstep(450.,900.,z));}
        o=vec4(v,cs,log2(z+1.),1.);}`, un);
    if (q.ao) this.pAOb = new Pass(/* glsl */`uniform sampler2D t;void main(){ivec2 p=ivec2(gl_FragCoord.xy),n=textureSize(t,0)-1;vec4 c=texelFetch(t,p,0);vec2 s=c.xy*1.4;float w=1.4;for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec4 a=texelFetch(t,clamp(p+ivec2(x,y),ivec2(0),n),0);float k=exp(-abs(a.z-c.z)*42.);s+=a.xy*k;w+=k;}s/=w;o=vec4(s.x,s.y,c.z,1.);}`, { t: { value: null } });
    // Temporal anti-aliasing: every frame is drawn with a sub-pixel shift and blended with the reprojected previous result
    this.m = { t: { value: null }, tDep: { value: null }, tH: { value: null }, tL: { value: null }, tClD: { value: null }, tCl: { value: null }, uDepthP: U.uDepthP, uTan: this.uTan, uIVj: { value: new THREE.Matrix4() }, uCur: { value: new THREE.Matrix4() }, uOld: { value: new THREE.Matrix4() }, uDC: { value: new THREE.Vector3() }, uPx: { value: new THREE.Vector2() }, uK: { value: 0 }, uN: { value: 0 }, uMi: { value: Array.from({ length: 4 }, () => new THREE.Matrix4()) }, uMo: { value: Array.from({ length: 4 }, () => new THREE.Matrix4()) }, uMc: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) }, uMh: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) } };
    if (q.taa) this.pTaa = new Pass(GLSL_DEPTH + /* glsl */`uniform sampler2D t,tDep,tH,tL,tCl,tClD;uniform mat4 uIVj,uCur,uOld,uMi[4],uMo[4];uniform vec3 uDC,uMc[4],uMh[4];uniform vec2 uPx,uTan;uniform float uK;uniform int uN;
      vec3 Y(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),.5*(c.r-c.b),-.25*c.r+.5*c.g-.25*c.b);}vec3 X(vec3 c){float a=c.x-c.z;return vec3(a+c.y,c.x+c.z,a-c.y);}
      void main(){float ex=.18/exp2(texelFetch(tL,ivec2(0),0).r);vec4 c0=textureLod(t,vUv,0.);
        #define TM(c) (c)*ex/(1.+dot(c,vec3(.25,.5,.25))*ex)
        vec3 c=Y(TM(c0.rgb)),m1=c,m2=c*c,lo=c,hi=c;float z=textureLod(tDep,vUv,0.).r,Z=linDepth(z);vec2 zo=vec2(0.);
        for(int i=0;i<9;i++){if(i==4)continue;vec2 k=vec2(i%3-1,i/3-1);vec3 s=Y(TM(textureLod(t,vUv+k*uPx,0.).rgb));m1+=s;m2+=s*s;lo=min(lo,s);hi=max(hi,s);if((i&1)==0){float e=linDepth(textureLod(tDep,vUv+k*uPx,0.).r);if(e<Z){Z=e;zo=k;}}}
        if(uK<=0.){o=c0;return;}
        vec2 su=vUv+zo*uPx;vec4 q=uIVj*vec4(su*2.-1.,.5,1.);vec3 d=normalize(q.xyz/q.w);vec2 rq=(su*2.-1.)*uTan;float D=Z*sqrt(1.+dot(rq,rq));if(D>3.9e6)D=textureLod(tCl,su,0.).a<.6?textureLod(tClD,su,0.).r*1000.:4e7;vec3 P=d*min(D,4e7),O=P+uDC;
        for(int i=0;i<uN;i++){vec3 w=(uMi[i]*vec4(P,1.)).xyz;if(all(lessThan(abs(w-uMc[i]),uMh[i]))){O=(uMo[i]*vec4(w,1.)).xyz;break;}}
        vec4 a=uCur*vec4(P,1.),b=uOld*vec4(O,1.);vec2 mv=(b.xy/b.w-a.xy/a.w)*.5,h=vUv+mv;if(b.w<=0.||any(lessThan(h,vec2(0.)))||any(greaterThan(h,vec2(1.)))){o=c0;return;}
        /* sharp history lookup: Catmull-Rom in five fetches */
        vec2 n=1./uPx,p=h*n-.5,f0=floor(p),f=p-f0;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,t0=(f0-.5)*uPx,t3=(f0+2.5)*uPx,t12=(f0+.5+w2/w12)*uPx;
        vec3 H=textureLod(tH,vec2(t12.x,t0.y),0.).rgb*(w12.x*w0.y)+textureLod(tH,vec2(t0.x,t12.y),0.).rgb*(w0.x*w12.y)+textureLod(tH,t12,0.).rgb*(w12.x*w12.y)+textureLod(tH,vec2(t3.x,t12.y),0.).rgb*(w3.x*w12.y)+textureLod(tH,vec2(t12.x,t3.y),0.).rgb*(w12.x*w3.y);H/=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;H=Y(TM(max(H,vec3(0.))));
        m1/=9.;vec3 sd=sqrt(max(m2/9.-m1*m1,0.));float mo=length(mv*n),g=mix(1.5,1.,clamp(mo*.4,0.,1.));vec3 e=max(sd*g,vec3(.0015)),bl=max(lo-.002,m1-e),bh=min(hi+.002,m1+e),ct=(bl+bh)*.5,ha=(bh-bl)*.5,df=H-ct,u3=abs(df/max(ha,vec3(1e-5)));float mx=max(u3.x,max(u3.y,u3.z));if(mx>1.)H=ct+df/mx;
        float k=uK*(c0.a>1.2?.12:mix(1.,.72,clamp(c0.a,0.,1.)))*mix(1.,.94,clamp(mo*.12,0.,1.));vec3 r=X(mix(c,H,k));r=max(r,vec3(0.));float l=dot(r,vec3(.25,.5,.25));o=vec4(r/max(1.-l,1e-4)/ex,c0.a);}`, this.m);
    this.lum = [0, 1].map(() => rt(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.FloatType }));
  }
  resize(w, h) {
    w = Math.max(16, w | 0); h = Math.max(16, h | 0); if (w === this.w && h === this.h) return; this.w = w; this.h = h; const q = this.e.q; this.dispose();
    const d = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter;
    this.main = rt(w, h, { depthBuffer: true, depthTexture: d, samples: this.o.pip ? 0 : q.msaa }); this.hdr = rt(w, h); this.ldr = rt(w, h, { type: THREE.UnsignedByteType }); this.his = q.taa ? [rt(w, h), rt(w, h)] : []; this.aot = q.ao ? [0, 1].map(() => rt((w + 1) >> 1, (h + 1) >> 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })) : [];
    this.mips = []; let a = w, b = h; for (let i = 0; i < 7 && Math.min(a, b) > 12; i++) { a = a >> 1; b = b >> 1; this.mips.push([rt(a, b), rt(a, b)]); }
    this.first = true;
  }
  dispose() { for (const t of [this.main, this.hdr, this.ldr, ...(this.his || []), ...(this.aot || []), ...(this.mips || []).flat()]) if (t) { t.depthTexture && t.depthTexture.dispose(); t.dispose(); } }
  /** Half-size occlusion of the sky light and short contact shadows */
  occlude(camera, sun, on) {
    this.s.uAO.value = on && this.pAO ? 1 : 0; if (!on || !this.pAO) return; const u = this.a, t = Math.tan(camera.fov * Math.PI / 360), r = this.e.r; this.uTan.value.set(t * camera.aspect, t); u.tDep.value = this.main.depthTexture; u.uPx.value.set(1 / this.w, 1 / this.h); u.uPrj.value = this.h / 2 / t; u.uSunV.value.copy(sun).transformDirection(camera.matrixWorldInverse); this.pAO.render(r, this.aot[0]); this.pAOb.u.t.value = this.aot[0].texture; this.pAOb.render(r, this.aot[1]); this.s.tAO.value = this.aot[1].texture;
  }
  /** Shift the projection by a fraction of a pixel; the plain matrix is kept for reprojection */
  jitter(c) {
    if (!this.pTaa) { U.uJitF.value = 0; return; } const i = this.ji = ((this.ji || 0) + 1) % 16, hal = (n, b) => { let f = 1, r = 0; while (n > 0) { f /= b; r += f * (n % b); n = n / b | 0; } return r; }; U.uJitF.value = U.uFrame.value % 64; this.m.uCur.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const e = c.projectionMatrix.elements; e[8] += (hal(i + 1, 2) - .5) * 2 / this.w; e[9] += (hal(i + 1, 3) - .5) * 2 / this.h; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }
  /** Blend the new frame with the history. pos: camera position; movers: boxes of objects with their own motion */
  temporal(c, pos, clouds, movers) {
    if (!this.pTaa) return this.hdr; const m = this.m, L = this.lp, M1 = this._m1 || (this._m1 = new THREE.Matrix4()), P = this._pv || (this._pv = new THREE.Vector3()), S = this._sv || (this._sv = new THREE.Vector3(1, 1, 1)); m.t.value = this.hdr.texture; m.tDep.value = this.main.depthTexture; m.tH.value = this.his[0].texture; m.tL.value = this.lum[0].texture; m.tCl.value = clouds.textures[0]; m.tClD.value = clouds.textures[1]; m.uIVj.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); m.uPx.value.set(1 / this.w, 1 / this.h); m.uK.value = this.first || !L ? 0 : .93; if (L) m.uDC.value.set(pos.x - L.x, pos.y - L.y, pos.z - L.z);
    let n = 0; const seen = this.mo || (this.mo = new Map()), next = new Map(); for (const o of movers) { const old = seen.get(o.key), cur = { x: o.p.x, y: o.p.y, z: o.p.z, q: o.q.clone() }; next.set(o.key, cur); if (n > 3 || !old || !L) continue; m.uMi.value[n].copy(M1.compose(P.set(o.p.x - pos.x, o.p.y - pos.y, o.p.z - pos.z), o.q, S)).invert(); m.uMo.value[n].compose(P.set(old.x - L.x, old.y - L.y, old.z - L.z), old.q, S); m.uMc.value[n].set(...o.c); m.uMh.value[n].set(...o.h); n++; } this.mo = next; m.uN.value = n;
    this.pTaa.render(this.e.r, this.his[1]); this.his.reverse(); m.uOld.value.copy(m.uCur.value); this.lp = { x: pos.x, y: pos.y, z: pos.z }; return this.his[0];
  }
  composite(camera, clouds) {
    const s = this.s, t = Math.tan(camera.fov * Math.PI / 360); s.tCol.value = this.main.texture; s.tDep.value = this.main.depthTexture; s.tCl.value = clouds.textures[0]; s.tClD.value = clouds.textures[1]; this.uTan.value.set(t * camera.aspect, t); this.uIV.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); this.pComp.render(this.e.r, this.hdr);
  }
  finish(target, dt, mode, pic = this.hdr) {
    const r = this.e.r, M = this.mips, D = this.pDown, Up = this.pUp; let src = pic;
    for (let i = 0; i < M.length; i++) { D.u.t.value = src.texture; D.u.p.value.set(1 / src.width, 1 / src.height); D.u.k.value = i ? 0 : .25; D.render(r, M[i][0]); src = M[i][0]; }
    const L = this.pLum, mi = Math.min(3, M.length - 1); L.u.t.value = M[mi][0].texture; L.u.h.value = this.lum[0].texture; L.u.k.value = this.first ? 1 : 1 - Math.exp(-dt * (mode === 2 ? 5 : 1.8)); L.render(r, this.lum[1]); this.lum.reverse(); this.first = false;
    let up = M[M.length - 1][0]; for (let i = M.length - 2; i >= 0; i--) { Up.u.t.value = up.texture; Up.u.b.value = M[i][0].texture; Up.u.p.value.set(1 / up.width, 1 / up.height); Up.u.r.value = 1; Up.render(r, M[i][1]); up = M[i][1]; }
    const f = this.f; f.t.value = pic.texture; f.tB.value = up.texture; f.tL.value = this.lum[0].texture; f.uPx.value.set(1 / this.w, 1 / this.h); f.uMode.value = mode; f.uBloom.value = (mode === 1 ? .03 : .042) / M.length * 1.6;
    if (this.e.q.fxaa && mode !== 2) { this.pFin.render(r, this.ldr); this.pFx.u.t.value = this.ldr.texture; this.pFx.u.p.value.set(1 / this.w, 1 / this.h); this.pFx.render(r, target); } else this.pFin.render(r, target);
  }
}
