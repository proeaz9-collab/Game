// Three-cascade sun shadows in one atlas, plus the shared cloud-shadow function.
import { THREE, U } from './common.js';

export const GLSL_SHADOW = /* glsl */`
uniform highp sampler2D tShadow; uniform mat4 uShM[3]; uniform vec4 uShP[3]; uniform float uShOn,uShRev,uJitF;
float shTap(vec2 uv,float z,int c){vec2 a=vec2((uv.x+float(c))/3.,uv.y);float d=textureLod(tShadow,a,0.).r;return uShRev>.5?step(d,z):step(z,d);}
float sunShadow(vec3 p,vec3 n){
 if(uShOn<.5)return 1.;
 for(int c=0;c<3;c++){vec4 P=uShP[c];vec3 q=(uShM[c]*vec4(p+n*P.y*1.7,1.)).xyz;
  if(all(greaterThan(q.xy,vec2(.006)))&&all(lessThan(q.xy,vec2(.994)))&&q.z>0.&&q.z<1.){
   float b=uShRev>.5?P.z:-P.z;float a=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uJitF,vec2(.06711056,.00583715))));mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));float s=0.;float r=P.x*(c==0?1.6:1.25);
   for(int i=0;i<8;i++){float f=sqrt((float(i)+.5)/8.),g=float(i)*2.399963;s+=shTap(clamp(q.xy+R*vec2(cos(g),sin(g))*f*r,vec2(.002),vec2(.998)),q.z+b,c);}
   s/=8.;vec2 e=min(q.xy,1.-q.xy);if(c==2)s=mix(1.,s,smoothstep(.0,.08,min(e.x,e.y)));return s;}}
 return 1.;}
`;
/* optical depth of launch smoke towards the sun: four slices across a sphere around the launch place */
export const GLSL_SMOKE = /* glsl */`
uniform sampler2D tSmoke; uniform vec4 uSmk; uniform vec3 uSmX,uSmY;
float smokeDepth(vec3 p){vec3 q=(p-uSmk.xyz)*uSmk.w;vec2 u=vec2(dot(q,uSmX),dot(q,uSmY)),e=smoothstep(vec2(1.),vec2(.86),abs(u));if(e.x*e.y<=0.)return 0.;float s=(.55-dot(q,uSun))/.4;if(s<=-1.)return 0.;vec4 t=textureLod(tSmoke,u*.5+.5,0.);return e.x*e.y*(s<0.?t.x*(1.+s):s<1.?mix(t.x,t.y,s):s<2.?mix(t.y,t.z,s-1.):s<3.?mix(t.z,t.w,s-2.):t.w);}
`;
export const GLSL_CLOUDSHADOW = GLSL_SMOKE + /* glsl */`
uniform sampler2D tWeather; uniform vec4 uCloud; uniform vec2 uCloudOff;
float covAt(vec2 m,float lod){float w=textureLod(tWeather,(m+uCloudOff)/52000.,lod).r,b=textureLod(tWeather,(m+uCloudOff).yx/471000.+.13,0.).r;float c=1.-uCloud.z*mix(.25+1.35*b,1.,uCloud.z*uCloud.z);return smoothstep(c,c+.38,w);}
float cloudShadow(vec3 p){float sm=uSmk.w>0.?exp(-smokeDepth(p)*.62):1.;if(uCloud.z<.01)return sm;vec3 w=p+uCam;float h=w.y+dot(w.xz,w.xz)/12742000.;float t=(uCloud.x+(uCloud.y-uCloud.x)*.25-h)/max(uSun.y,.06);if(t<0.)return sm;float c=covAt(w.xz+uSun.xz*t,1.);return sm*mix(1.,exp(-c*uCloud.w*3.2),.9);}
`;

export class Shadows {
  constructor(renderer, size, reversed) {
    this.r = renderer; this.n = size; this.rev = reversed; this.ext = [28, 130, 900];
    const d = new THREE.DepthTexture(size * 3, size, THREE.FloatType); d.format = THREE.DepthFormat; d.minFilter = d.magFilter = THREE.NearestFilter;
    this.rt = new THREE.WebGLRenderTarget(size * 3, size, { depthTexture: d, depthBuffer: true, type: THREE.UnsignedByteType, generateMipmaps: false });
    this.cams = this.ext.map(() => { const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); c.layers.enable(1); return c; }); // layer 1: casts a shadow but is not drawn
    U.tShadow.value = d; U.uShRev.value = reversed ? 1 : 0;
    this.mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); this.bias = new THREE.Matrix4();
    this.bias.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, reversed ? 1 : .5, reversed ? 0 : .5, 0, 0, 0, 1); this.flag = { value: 0 };
  }
  /** cam: camera world position; focus: distance scale for the cascades */
  render(scene, cam, sun, fwd, scale = 1) {
    const r = this.r, n = this.n, X = new THREE.Vector3(0, 1, 0).cross(sun).normalize(), Y = new THREE.Vector3().crossVectors(sun, X), vis = [], sw = []; if (X.lengthSq() < .5) X.set(1, 0, 0);
    // objects may bring their own depth-only material (userData.shadowMat) or stay out of the map (userData.noShadow)
    scene.traverseVisible(o => { if (o.userData.noShadow) vis.push(o); else if (o.isMesh) sw.push(o, o.material); }); for (const o of vis) o.visible = false; for (let i = 0; i < sw.length; i += 2) sw[i].material = sw[i].userData.shadowMat || this.mat; this.flag.value = 1; r.setRenderTarget(this.rt); r.clear(true, true, false);
    for (let c = 0; c < 3; c++) {
      const e = this.ext[c] * scale, k = this.cams[c], ctr = new THREE.Vector3().copy(fwd).multiplyScalar(e * .62), tx = 2 * e / n;
      // snap to texels in absolute coordinates so shadows do not crawl
      const ax = cam.x * X.x + cam.y * X.y + cam.z * X.z + ctr.dot(X), ay = cam.x * Y.x + cam.y * Y.y + cam.z * Y.z + ctr.dot(Y); ctr.addScaledVector(X, Math.round(ax / tx) * tx - ax).addScaledVector(Y, Math.round(ay / tx) * tx - ay);
      const D = Math.max(e * 3, 400); k.left = -e; k.right = e; k.top = e; k.bottom = -e; k.near = 0; k.far = 2 * D; k.position.copy(ctr).addScaledVector(sun, D); k.up.copy(Y); k.lookAt(ctr); k.updateProjectionMatrix(); k.updateMatrixWorld();
      this.rt.viewport.set(c * n, 0, n, n); this.rt.scissor.set(c * n, 0, n, n); this.rt.scissorTest = true; r.setRenderTarget(this.rt); r.autoClear = false; r.render(scene, k);
      U.uShM.value[c].copy(this.bias).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse); U.uShP.value[c].set(1.4 / n, tx, (tx * 1.4 + .02) / (2 * D), e);
    }
    this.rt.scissorTest = false; this.rt.viewport.set(0, 0, n * 3, n); this.rt.scissor.set(0, 0, n * 3, n); this.flag.value = 0; for (let i = 0; i < sw.length; i += 2) sw[i].material = sw[i + 1]; for (const o of vis) o.visible = true; U.uShOn.value = 1; r.setRenderTarget(null);
  }
}
