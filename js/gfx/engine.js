// Frame orchestration: atmosphere -> terrain/objects -> clouds -> composite -> effects -> post.
import { THREE, U, lerp, clamp, smooth, worldToMap } from './common.js';
import { Atmosphere, sunDirection } from './atmosphere.js';
import { Terrain } from './terrain.js';
import { Shadows } from './shadow.js';
import { Clouds } from './clouds.js';
import { View } from './post.js';
import { City } from './city.js';
import { Trees, Grass } from './vegetation.js';
import { FX } from './fx.js';

export const QUALITY = {
  low: { name: 'Низька', low: true, tex: 2048, aniso: 2, lod: .7, msaa: 0, fxaa: true, cloudRes: .25, cloudSteps: 26, shadow: 1024, scale: .75, trees: .35, grass: 0, city: .55, taa: false, ao: 0 },
  medium: { name: 'Середня', taa: true, ao: 1, tex: 2048, aniso: 4, lod: .9, msaa: 0, fxaa: false, cloudRes: .34, cloudSteps: 38, shadow: 1536, scale: .9, trees: .7, grass: .5, city: .8, near: 34, nearMax: 36 },
  high: { name: 'Висока', taa: true, ao: 2, tex: 4096, aniso: 8, lod: 1.15, msaa: 0, fxaa: false, cloudRes: .5, cloudSteps: 52, shadow: 2048, scale: 1, trees: 1, grass: 1, city: 1, near: 56, nearMax: 70 },
  ultra: { name: 'Ультра', taa: true, ao: 3, tex: 4096, aniso: 16, lod: 1.6, msaa: 4, fxaa: false, cloudRes: .66, cloudSteps: 72, shadow: 3072, scale: 1.25, trees: 1.4, grass: 1.5, city: 1.3, near: 80, nearMax: 120 },
};
export class Engine {
  constructor(canvas, qname) {
    this.qname = qname; this.q = { ...QUALITY[qname] }; const t = document.createElement('canvas').getContext('webgl2'); if (!t) throw new Error('WebGL2 недоступний у цьому браузері'); this.reversed = !!t.getExtension('EXT_clip_control'); if (!t.getExtension('EXT_color_buffer_float') && !t.getExtension('EXT_color_buffer_half_float')) throw new Error('Відеокарта не підтримує HDR-текстури'); const lose = t.getExtension('WEBGL_lose_context'); lose && lose.loseContext();
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance', reversedDepthBuffer: this.reversed, logarithmicDepthBuffer: !this.reversed, preserveDrawingBuffer: /shot/.test(location.search) });
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false; r.debug.checkShaderErrors = true;
    const cap = r.capabilities.maxTextureSize; if (cap < 4096) this.q.tex = 2048; this.q.aniso = Math.min(this.q.aniso, r.capabilities.getMaxAnisotropy()); this.q.shadow = Math.min(this.q.shadow, Math.floor(cap / 768) * 256); /* three cascades side by side must fit into one texture */
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.fx = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 16 / 9, .25, 6e6); this.atm = new Atmosphere(r); this.terrain = new Terrain(r, this.q); this.shadows = new Shadows(r, this.q.shadow, this.reversed); this.clouds = new Clouds(r, this.q);
    this.view = new View(this); this.sun = new THREE.Vector3(.5, .6, .4).normalize(); this.pos = { x: 0, y: 20, z: 0 }; this.scale = this.q.scale; this.preFx = []; this.onView = []; this.dt = .016; this.movers = []; this.black = new THREE.Color(0, 0, 0);
  }
  async load() { await Promise.all([this.terrain.load(), this.clouds.load()]); this.scene.add(this.terrain.group); this.city = new City(this.r, this.q, this.terrain); this.trees = new Trees(this); this.effects = new FX(this); await Promise.all([this.city.load(), this.trees.load(), this.effects.load()]); this.scene.add(this.city.group, this.trees.group); this.fx.add(this.city.lamps); this.grass = new Grass(this); await this.grass.load(); this.scene.add(this.grass.group); }
  /** hour: local solar time; weather: {cov, base, top, dens, haze, cirrus, wind} */
  setEnvironment({ hour = 10, day = 124, cov = .45, base = 1500, top = 3600, dens = 1, haze = 1.1, cirrus = 1, wind = [6, 2] } = {}) {
    let s = sunDirection(hour, day), k = 20, col = [1, .98, .95], night = 0; this.hour = hour;
    if (s.y < -.115) { night = 1; s = sunDirection(hour + 12.6, day + 182); if (s.y < .25) { s.y = .35; s.normalize(); } k = .020; col = [.72, .84, 1]; }
    this.night = night; this.lights = night ? 1 : smooth(.07, -.04, s.y); this.sun.copy(s); U.uSunE.value.set(col[0] * k, col[1] * k, col[2] * k); U.uHaze.value = haze; U.uMoon.value = night; U.uNightGlow.value = night ? .00035 : 0; this.view.s.uStar.value = night ? 1 : smooth(.0, -.1, s.y);
    U.uCloud.value.set(base, top, cov, dens); this.clouds.uCirrus.value = cirrus; if (!this.wind || this.wind[0] !== wind[0] || this.wind[1] !== wind[1]) { this.wind = wind; this.terrain.ocean.spectrum(wind[0], wind[1]); this.terrain.u.uWind.value.set(wind[0], wind[1]); if (this.effects) this.effects.uWind.value.set(wind[0], wind[1]); } this.atm.dirty = true; this.terrain.bakeShadows(s); this.view.pLum.u.uLo.value = night ? -7.6 : -4.5; this.view.first = true;
  }
  resize(w, h) { this.W = w; this.H = h; this.view.resize(w * this.scale, h * this.scale); this.clouds.resize(this.view.w, this.view.h); }
  setDepthUniform(c) { const n = c.near, f = c.far; if (this.reversed) U.uDepthP.value.set(1, f * n / (f - n), n / (f - n), 0); else U.uDepthP.value.set(2, Math.log2(f + 1), 0, 0); }
  /** Draw one frame. shot: { pos, quat, fov, near } ; mode: 0 eye, 1 daylight TV, 2 thermal */
  render(shot, mode = 0, target = null) {
    const c = this.cam, v = this.view, r = this.r, p = this.pos = shot.pos; r.info.reset(); U.uFrame.value++; if (mode !== this.mode) { this.mode = mode; v.first = true; } if (v.first) this.clouds.uReset.value = 1;
    c.fov = shot.fov; c.aspect = v.w / v.h; c.near = shot.near || .25; c.updateProjectionMatrix(); c.position.set(0, 0, 0); c.quaternion.copy(shot.quat); c.updateMatrixWorld(true); v.jitter(c); this.setDepthUniform(c); U.uRes.value.set(v.w, v.h); U.uIR.value = mode === 2 ? 1 : 0;
    this.atm.setView(p, this.sun); this.atm.update(c); this.terrain.update(p, c); this.city.update(p, c, this.lights || 0, v.main.depthTexture); this.movers.length = 0; for (const f of this.onView) f(shot, c, mode); this.movers.sort((a, b) => a.d - b.d); const m = worldToMap(p, this._m || (this._m = {})), agl = m.h - this.terrain.height(m.e, m.n); this.agl = agl; this.trees.update(p, c); this.grass.update(p, c); if (!this.night) v.pLum.u.uLo.value = lerp(-4.5, .9, smooth(15000, 80000, m.h));
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(shot.quat); if (agl < 4000 && this.sun.y > .01 && !this.noShadow) this.shadows.render(this.scene, p, this.sun, fwd, shot.shadowScale || clamp(agl / 120, 1, 9)); else U.uShOn.value = 0;
    r.setRenderTarget(v.main); r.setClearColor(this.black, 1); r.clear(true, true, false); r.render(this.scene, c); const cl = this.clouds.render(c, v.main.depthTexture, p); v.occlude(c, this.sun, mode !== 2); v.composite(c, cl);
    for (const f of this.preFx) f(c, p, v.main.depthTexture, cl); r.setRenderTarget(v.hdr); r.render(this.fx, c); v.f.uShim.value = mode && shot.shim ? shot.shim * v.h / 720 : 0; v.f.uEV.value = shot.ev || 0; v.pLum.u.uCab.value = shot.cab ? 1 : 0; v.finish(target, this.dt, mode, v.temporal(c, p, cl, this.movers));
  }
}
export const lookQuat = (() => { const m = new THREE.Matrix4(), z = new THREE.Vector3(); return (dir, up, q = new THREE.Quaternion()) => { m.lookAt(z.set(0, 0, 0), dir, up); return q.setFromRotationMatrix(m); }; })();
