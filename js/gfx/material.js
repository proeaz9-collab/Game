// Shared surface shading: sun, shadows, sky light and reflections, flashes, thermal look.
import { THREE, U, GLSL_ATMO, GLSL_LIGHTS, GLSL_NOISE } from './common.js';
import { GLSL_SHADOW, GLSL_CLOUDSHADOW } from './shadow.js';

// Vertex stage: P is the camera-relative position. Writes sunlight reaching this altitude.
export const GLSL_SUNV = GLSL_ATMO + /* glsl */`
out vec3 vSunC;
void sunVertex(vec3 P){vec3 w=P+uCam;vec3 c=vec3(w.x,w.y+6371000.,w.z);float h=w.y+dot(w.xz,w.xz)/12742000.;vSunC=sunAt(max(h,2.),dot(normalize(c),uSun));}
`;
export const GLSL_SURF = GLSL_ATMO + GLSL_NOISE + GLSL_LIGHTS + GLSL_SHADOW + GLSL_CLOUDSHADOW + /* glsl */`
in vec3 vSunC; uniform float uIR,uTime; float gAmb=1.;/* share of ambient light in the last shade() call */ float gIn=0.; uniform float uCabL;/* inside a cab: light bounced between the walls loses the blue of the sky; faint glow of the screens at night */
vec3 envSky(vec3 R,float ro){float e=dot(R,uUp);vec3 s=skyLUT(normalize(R+uUp*max(0.,.03-e)));vec3 g=ambient(-uUp)*.3183;s=mix(g,s,smoothstep(-.06-ro*.5,.04+ro*.5,e));return mix(s,ambient(R)*.3183,smoothstep(.12,.7,ro));}
vec2 envAB(float nv,float ro){const vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04);vec4 r=ro*c0+c1;float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;return vec2(-1.04,1.04)*a+r.zw;}
vec3 perturb(vec3 N,vec3 P,vec2 uv,vec3 m){vec3 a=dFdx(P),b=dFdy(P);vec2 s=dFdx(uv),t=dFdy(uv);vec3 bp=cross(b,N),ap=cross(N,a);vec3 T=bp*s.x+ap*t.x,B=bp*s.y+ap*t.y;float d=max(dot(T,T),dot(B,B));float k=d<=0.?0.:inversesqrt(d);return normalize(T*(m.x*k)+B*(m.y*k)+N*m.z);}
/* lit colour of an opaque surface; vis = shadowing of the sun, 0..1 */
vec3 shade(vec3 P,vec3 N,vec3 al,float ro,float me,float ao,float vis){
 vec3 V=-normalize(P);float nv=max(dot(N,V),.02),nl=max(dot(N,uSun),0.);vec3 f0=mix(vec3(.04),al,me);vec3 df=al*(1.-me);
 vec3 H=normalize(V+uSun);float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);float a=max(ro*ro,.002),a2=a*a;float d=nh*nh*(a2-1.)+1.;float D=a2/(3.14159*d*d);float k=(ro+1.)*(ro+1.)/8.;float G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
 vec3 E=vSunC*nl*vis;vec3 c=E*(df*.31831*(1.-F)+min(D*G,220.)*F);
 vec3 R=reflect(-V,N);vec2 ab=envAB(nv,ro);float so=clamp(pow(nv+ao,exp2(-16.*ro-1.))-1.+ao,0.,1.);
 const vec3 LW=vec3(.3,.6,.1);vec3 A=ambient(N),Q=envSky(R,ro);if(gIn>0.){A=mix(A,dot(A,LW)*vec3(1.06,1.,.90),gIn);Q=mix(Q,dot(Q,LW)*vec3(1.05,1.,.92),gIn*.8)*(1.-.45*gIn);A+=uCabL*gIn*vec3(.62,.86,1.)*(.55+.45*N.y);}vec3 am=df*.31831*A*ao+Q*(f0*ab.x+ab.y)*mix(ao,so,.7);gAmb=dot(am,LW)/max(dot(am+c,LW),1e-6);c+=am;
 c+=(df*.31831+f0*.15)*flashDiffuse(P,N);return c;}
float sunVis(vec3 P,vec3 N,float dist){return dot(N,uSun)<=0.?0.:cloudShadow(P)*(dist<9000.?sunShadow(P,N):1.);}
`;
const FRAG_HEAD = 'precision highp float;precision highp int;precision highp sampler2DArray;layout(location=0) out vec4 o;\n';
/** Shader material that follows the engine conventions */
export function surfaceMaterial({ vert, frag, uniforms = {}, defines, ...rest }) {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, ...(defines ? { defines } : {}), uniforms: { ...U, ...uniforms }, vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\n' + vert.replace(/}\s*$/, '\n#include <logdepthbuf_vertex>\n}'),
    fragmentShader: FRAG_HEAD + '#include <common>\n#include <logdepthbuf_pars_fragment>\n' + frag.replace(/void main\(\)\s*{/, 'void main(){\n#include <logdepthbuf_fragment>\n'), ...rest,
  }); return m;
}
// Textured model: colour, normal, and occlusion/roughness/metal atlases baked offline.
export function modelMaterial(tex, opts = {}) {
  const u = { tC: { value: tex.c }, tN: { value: tex.n }, tO: { value: tex.o }, uHeat: { value: 0 }, uAero: { value: 0 }, uIn: { value: 0 }, uFar: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uNoseX: { value: new THREE.Vector2(0, 1) }, uLampOn: { value: 0 } };
  const m = surfaceMaterial({
    uniforms: u, side: opts.side || THREE.FrontSide,
    vert: GLSL_SUNV + /* glsl */`
      in float aHeat; out vec3 vP,vN; out vec2 vUv; out float vHeat; out float vX; uniform vec2 uNoseX;
      void main(){mat4 M=modelMatrix;
        #ifdef USE_INSTANCING
        M=M*instanceMatrix;
        #endif
        vec4 p=M*vec4(position,1.);vP=p.xyz;vN=mat3(M)*normal;vUv=uv;vHeat=aHeat;vX=clamp((position.x-uNoseX.x)/(uNoseX.y-uNoseX.x),0.,1.);sunVertex(vP);gl_Position=projectionMatrix*viewMatrix*p;}`,
    frag: GLSL_SURF + /* glsl */`
      in vec3 vP,vN; in vec2 vUv; in float vHeat,vX; uniform sampler2D tC,tN,tO; uniform float uHeat,uAero,uIn,uFar; uniform vec3 uTint;
      void main(){gIn=uIn;vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 al=texture(tC,vUv).rgb;al=al*(al*(al*.305306011+.682171111)+.012522878)*uTint;vec3 orm=texture(tO,vUv).rgb;vec3 nm=texture(tN,vUv).xyz*2.-1.;nm.y=-nm.y;
        float dist=length(vP);N=perturb(N,vP,vUv,vec3(nm.xy,max(nm.z,.2)));float vis=sunVis(vP,N,dist);
        float aero=uAero*(.35+.65*vX*vX);
        if(uIR>.5){float t=.40+.13*max(dot(N,uSun),0.)*vis*min(vSunC.g*.06,1.)+.05*(orm.r-.6)+vHeat*uHeat*1.1+aero*1.6+(1.-orm.g)*.03+dot(flashDiffuse(vP,N),vec3(.01));o=vec4(vec3(t),uFar>.5?-2.:1.);return;}
        vec3 c=shade(vP,N,al,clamp(orm.g,.04,1.),orm.b,orm.r,vis);
        float g=max(max(aero,vHeat*max(uHeat-.4,0.)*.35)-.12,0.)*1.14;/* metal starts to glow only when it is really hot */c+=vec3(1.,.22*g+.10,.05*g*g)*pow(g,2.2)*22.;
        o=vec4(c,uFar>.5?-2.:g>.02?-1.:gAmb);}`,
  });
  m.u = u; return m;
}
