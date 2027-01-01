// Shared renderer state: uniforms, GLSL chunks and full-screen pass helpers.
import * as THREE from '../../vendor/three.min.js';
export { THREE };
export const R_EARTH = 6371000;

// Uniform objects are shared by reference between every material in the game.
export const U = {
  uCam: { value: new THREE.Vector3() },        // camera position, metres, theatre frame
  uUp: { value: new THREE.Vector3(0, 1, 0) },  // local vertical at the camera
  uCamKm: { value: 0.01 },                     // camera altitude, km
  uTime: { value: 0 },
  uFrame: { value: 0 },
  tSmoke: { value: null }, uSmk: { value: new THREE.Vector4() }, uSmX: { value: new THREE.Vector3(1, 0, 0) }, uSmY: { value: new THREE.Vector3(0, 0, 1) }, // how much smoke lies between a point and the sun, around the latest launch
  uCabL: { value: 0 },                                                   // glow of the cab screens on the interior
  uHull: { value: new THREE.Vector4(0, 0, 1, 0) }, uHullK: { value: 0 },   // nearest floating platform: place, heading, visibility; the sea draws its foam and mirror image
  uJitF: { value: 0 },                         // sub-frame index for noise that the temporal filter averages out
  uSun: { value: new THREE.Vector3(0.4, 0.6, 0.5).normalize() },
  uSunE: { value: new THREE.Vector3(20, 20, 20) },
  uSunF: { value: new THREE.Vector3(1, 0, 0) }, // horizontal sun azimuth at the camera
  uSunS: { value: new THREE.Vector3(0, 0, 1) },
  uHaze: { value: 1.6 },
  uMoon: { value: 0 },
  uNightGlow: { value: 0 },
  tTrans: { value: null }, tMulti: { value: null }, tSky: { value: null }, tAP: { value: null }, tAmb: { value: null },
  uAPMax: { value: 120 },                      // km
  uRes: { value: new THREE.Vector2(1, 1) },
  uDepthP: { value: new THREE.Vector4() },     // depth linearisation parameters
  uIR: { value: 0 },                           // 1 while the thermal channel is drawn
  uLP: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },   // flash lights: relative position, radius
  uLC: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },   // flash lights: colour
  uHLp: { value: new THREE.Vector4() }, uHLd: { value: new THREE.Vector4(1, 0, 0, .8) },                  // headlights: relative position, strength; direction, edge of the beam
  tShadow: { value: null },
  uShM: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] },
  uShP: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) },
  uShOn: { value: 0 },
  uShRev: { value: 0 },
  tWeather: { value: null },
  uCloud: { value: new THREE.Vector4(1500, 3600, 0.5, 1) },  // base, top, coverage, density
  uCloudOff: { value: new THREE.Vector2() },
};

export const GLSL_ATMO = /* glsl */`
#ifndef ATMO
#define ATMO
const float RG=6371.0; const float RT=6471.0;
const vec3 B_R=vec3(5.802e-3,13.558e-3,33.1e-3); const float B_M=3.996e-3; const float B_MA=0.45e-3; const vec3 B_O=vec3(0.650e-3,1.881e-3,0.085e-3);
uniform sampler2D tTrans; uniform sampler2D tMulti; uniform sampler2D tSky; uniform sampler2D tAP; uniform sampler2D tAmb;
uniform vec3 uSun,uSunE,uUp,uSunF,uSunS,uCam; uniform float uCamKm,uHaze,uAPMax,uMoon,uNightGlow;
void medium(float h,out vec3 sR,out float sM,out vec3 ext){h=max(h,0.);float r=exp(-h/8.),m=exp(-h/1.2)*uHaze;float o=max(0.,1.-abs(h-25.)/15.);sR=B_R*r;sM=B_M*m;ext=sR+(B_M+B_MA)*m+B_O*o;}
float phR(float c){return .0596831*(1.+c*c);}
float phM(float c){const float g=.80;float d=1.+g*g-2.*g*c;return .1193662*(1.-g*g)*(1.+c*c)/((2.+g*g)*pow(max(d,1e-4),1.5));}
vec2 transUV(float r,float mu){float H=sqrt(RT*RT-RG*RG),rho=sqrt(max(r*r-RG*RG,0.));float d=max(0.,-r*mu+sqrt(max(r*r*(mu*mu-1.)+RT*RT,0.)));float a=RT-r,b=rho+H;return vec2((d-a)/max(b-a,1e-4),rho/H);}
vec3 transLUT(float r,float mu){r=clamp(r,RG+.001,RT-.001);return textureLod(tTrans,transUV(r,mu)*vec2(255./256.,63./64.)+vec2(.5/256.,.5/64.),0.).rgb;}
vec3 sunT(float r,float mu){r=clamp(r,RG+.001,RT-.001);float mh=-sqrt(max(0.,1.-(RG/r)*(RG/r)));return transLUT(r,max(mu,mh))*smoothstep(-.0055,.0055,mu-mh);}
/* sun illuminance reaching a point at altitude h metres near the camera */
vec3 sunAt(float hm,float mu){return uSunE*sunT(RG+hm*.001,mu);}
vec2 skyUV(vec3 d){float r=RG+clamp(uCamKm,.002,99.);float vh=sqrt(r*r-RG*RG);float beta=acos(clamp(vh/r,-1.,1.));float zh=3.14159265-beta;float va=acos(clamp(dot(d,uUp),-1.,1.));float v;
 if(va<zh){float c=1.-va/zh;v=.5*(1.-sqrt(max(c,0.)));}else{float c=(va-zh)/beta;v=.5+.5*sqrt(clamp(c,0.,1.));}
 float az=atan(dot(d,uSunS),dot(d,uSunF));return vec2(abs(az)/3.14159265,v);}
vec3 skyLUT(vec3 d){vec2 u=skyUV(d);u=vec2(u.x*(191./192.)+.5/192.,u.y*(143./144.)+.5/144.);return textureLod(tSky,u,0.).rgb;}
/* ambient cube: six cosine-weighted sky irradiance samples */
vec3 ambient(vec3 n){vec3 q=n*n;ivec3 s=ivec3(lessThan(n,vec3(0.)));return q.x*texelFetch(tAmb,ivec2(s.x,0),0).rgb+q.y*texelFetch(tAmb,ivec2(2+s.y,0),0).rgb+q.z*texelFetch(tAmb,ivec2(4+s.z,0),0).rgb;}
/* aerial perspective atlas: 32 slices of 40x24, 8 per row */
vec4 apTile(vec2 uv,float s){float i=clamp(s,0.,31.);vec2 t=vec2(mod(i,8.),floor(i/8.));vec2 p=clamp(uv*vec2(40.,24.),vec2(.5),vec2(39.5,23.5));return textureLod(tAP,(t*vec2(40.,24.)+p)/vec2(320.,96.),0.);}
vec4 aerial(vec2 uv,float dm){float x=sqrt(clamp(dm*.001/uAPMax,0.,1.))*32.;float s=x-1.;float k=clamp(x,0.,1.);float f=floor(max(s,0.));vec4 a=mix(apTile(uv,f),apTile(uv,min(f+1.,31.)),max(s,0.)-f);return vec4(a.rgb*k,mix(1.,a.a,k));}
#endif
`;

export const GLSL_DEPTH = /* glsl */`
uniform vec4 uDepthP;
float linDepth(float z){ return uDepthP.x>1.5 ? exp2(z*uDepthP.y)-1. : uDepthP.x>.5 ? uDepthP.y/(z+uDepthP.z) : uDepthP.y/(uDepthP.z-z); }
`;

export const GLSL_LIGHTS = /* glsl */`
uniform vec4 uLP[4]; uniform vec4 uLC[4]; uniform vec4 uHLp,uHLd;
/* headlights: wide beam, weaker towards the ground in front of the bumper so that the road is lit evenly */
vec4 headBeam(vec3 p){vec3 d=p-uHLp.xyz;float r2=dot(d,d);d*=inversesqrt(r2);float c=dot(d,uHLd.xyz),t=max(-dot(d,uUp),0.);float s=smoothstep(uHLd.w,uHLd.w+.12,c);s*=.30+.70*smoothstep(uHLd.w+.10,.992,c);return vec4(d,uHLp.w*s/(1.+t*t*300.)/(r2+5.));}
vec3 flashDiffuse(vec3 p,vec3 n){vec3 s=vec3(0.);if(uHLp.w>0.){vec4 h=headBeam(p);s=vec3(1.,.93,.80)*h.w*max(-dot(n,h.xyz),0.);}for(int i=0;i<4;i++){if(uLC[i].a<=0.)continue;vec3 d=uLP[i].xyz-p;float r2=dot(d,d)+uLP[i].w*uLP[i].w;s+=uLC[i].rgb*max(dot(n,d)/sqrt(r2),0.)/r2;}return s;}
vec3 flashVol(vec3 p){vec3 s=vec3(0.);if(uHLp.w>0.)s=vec3(1.,.93,.80)*headBeam(p).w*.5;for(int i=0;i<4;i++){if(uLC[i].a<=0.)continue;vec3 d=uLP[i].xyz-p;s+=uLC[i].rgb/(dot(d,d)+uLP[i].w*uLP[i].w);}return s*.25;}
`;

export const GLSL_NOISE = /* glsl */`
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 hash32(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p,int o){float s=0.,a=.5;for(int i=0;i<o;i++){s+=a*vnoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
/* living ground cover, the same for the terrain and for the turf standing on it: olive grass with drier and barer patches */
float dryness(vec2 m){return smoothstep(.36,.66,fbm(m*.0043,3)*.50+fbm(m*.027,3)*.42+vnoise(m*.23)*.13);}
float greenness(vec3 al){return clamp((al.g-max(al.r,al.b))*24.,0.,1.);}
vec3 coverTone(vec3 al,float g0,float dry){float lm=dot(al,vec3(.3,.6,.1));vec3 t=mix(vec3(1.02,1.08,.50),vec3(1.24,1.01,.62),dry);return mix(al,lm*t,g0*.84)*(1.+g0*(.50+.22*dry));}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;

const quadGeo = new THREE.BufferGeometry();
quadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export class Pass {
  constructor(frag, uniforms = {}, opts = {}) {
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms,
      vertexShader: 'out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'precision highp float;precision highp int;precision highp sampler3D;precision highp sampler2DArray;in vec2 vUv;' + (opts.out || 'layout(location=0) out vec4 o;') + frag,
      depthTest: false, depthWrite: false, toneMapped: false, ...(opts.mat || {}),
    });
    this.mesh = new THREE.Mesh(quadGeo, this.mat); this.mesh.frustumCulled = false; this.u = uniforms;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false;
  }
  render(r, target = null, layer = 0) { r.setRenderTarget(target, layer); r.render(this.scene, fsCam); }
}
export function rt(w, h, o = {}) {
  const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
  for (const x of t.textures) { x.wrapS = x.wrapT = o.wrap || THREE.ClampToEdgeWrapping; }
  return t;
}
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Theatre map (east, north, height) <-> world frame (x east, y up, z south) on a sphere.
export function mapToWorld(e, n, h, out = {}) {
  const d = Math.hypot(e, n), a = d / R_EARTH, s = d > 1e-6 ? Math.sin(a) / d : 1 / R_EARTH, r = R_EARTH + h, q = Math.sin(a / 2);
  out.x = r * s * e; out.z = -r * s * n; out.y = h * Math.cos(a) - 2 * R_EARTH * q * q; return out;
}
export function worldToMap(p, out = {}) {
  const y = p.y + R_EARTH, hz = Math.hypot(p.x, p.z), r = Math.hypot(hz, y), a = Math.atan2(hz, y), k = hz > 1e-6 ? a * R_EARTH / hz : 1;
  out.e = p.x * k; out.n = -p.z * k; out.h = (hz * hz + p.y * (p.y + 2 * R_EARTH)) / (r + R_EARTH); return out;
}
