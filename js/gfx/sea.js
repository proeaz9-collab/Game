// Enemy launch platforms at sea: drawn when a camera comes near, rock on the swell, burn, list and sink.
import { THREE, U, mapToWorld, clamp, smooth, R_EARTH } from './common.js';
import { instantiate } from './models.js';

const UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), Q1 = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), rnd = (a = 1) => (Math.random() * 2 - 1) * a;
export class Platforms {
  constructor(engine, site) { this.e = engine; this.s = site; this.list = []; this.pool = []; this.show = null; }
  bind(sim) { for (const p of this.list) this.drop(p); this.list = sim.sites.map(s => this.mk(s, (s.az + 100 + s.i * 23) % 360)); }
  mk(s, yaw) { const o = this.pool.pop() || this.build(); this.e.scene.add(o); o.visible = false; return { s, o, yaw: (90 - yaw) * Math.PI / 180, hit: 0, sink: 0, fire: 0, w: { x: 0, y: 0, z: 0 }, q: new THREE.Quaternion() }; }
  build() { const o = instantiate(this.s.models.barge, this.s.mats.barge); o.traverse(m => { if (m.isMesh) m.frustumCulled = true; }); return o; }
  drop(p) { this.e.scene.remove(p.o); this.pool.push(p.o); }
  /** Platform on its own for the reference pages */
  exhibit(at) { if (this.show) { this.drop(this.show); this.show = null; } if (at) this.show = this.mk({ e: at.e, n: at.n, hp: 2, max: 2 }, 40); return this.show; }
  get(site) { return this.list.find(p => p.s === site); }
  /** Point of the platform frame in world coordinates: x towards the bow, y up, z to starboard */
  point(p, x, y, z, o = {}) { V.set(x, y, z).applyQuaternion(p.q); o.x = p.w.x + V.x; o.y = p.w.y + V.y; o.z = p.w.z + V.z; return o; }
  pose(p, t) {
    const s = p.s, k = p.sink, b = Math.sin(t * .62 + s.e * .01) * .22 + Math.sin(t * .39) * .16; mapToWorld(s.e, s.n, -.35 + b - 19 * k * k, p.w); const l = Math.hypot(p.w.x, p.w.y + R_EARTH, p.w.z); p.q.setFromUnitVectors(UP, N.set(p.w.x / l, (p.w.y + R_EARTH) / l, p.w.z / l)).multiply(Q1.setFromAxisAngle(UP, p.yaw)).multiply(Q1.setFromEuler(E.set(.012 * Math.sin(t * .55) + .42 * smooth(0, .8, k) + (s.max - Math.max(s.hp, 0) ? .035 : 0), 0, .008 * Math.sin(t * .47 + 1) - .20 * smooth(.15, 1, k))));
  }
  update(dt, cam, t) {
    const all = this.show ? [...this.list, this.show] : this.list; let best = 5000; U.uHullK.value = 0; for (const p of all) { const s = p.s; if (s.hp > 0) { if (p.sink > 0) p.sink = 0; } else p.sink = Math.min(1, p.sink + dt / 85); this.pose(p, t); const o = p.o, d = Math.hypot(p.w.x - cam.x, p.w.y - cam.y, p.w.z - cam.z); p.d = d; o.visible = d < 60000 && p.sink < .999; if (!o.visible) continue; o.position.set(p.w.x - cam.x, p.w.y - cam.y, p.w.z - cam.z); o.quaternion.copy(p.q); if (d < best) { best = d; U.uHull.value.set(o.position.x, o.position.z, Math.cos(p.yaw), Math.sin(p.yaw)); U.uHullK.value = 1 - smooth(.25, .85, p.sink); } if (o.parts.ant && s.hp > 0) o.parts.ant.rotation.y -= dt * 1.4; }
  }
  /** Smoke over burning decks; called by the stage. fire: function that adds one burning place */
  smoke(dt, fx) {
    for (const p of this.list) { const s = p.s, dmg = s.max - Math.max(0, s.hp); if (!dmg || p.sink > .8 || p.d > 90000) continue; const k = s.hp > 0 ? .5 : 1.25 * (1 - smooth(.35, .8, p.sink)); p.fire += dt * 6 * k; while (p.fire > 1) { p.fire--; const w = this.point(p, rnd(16) * k + (s.hp > 0 ? 8 : 0), 6.5, rnd(7)); fx.puff(w, { x: rnd(1.2), y: 7 + Math.random() * 5, z: rnd(1.2) }, { size: 3.4 * k + 1.2, grow: 17 * k + 3, life: 42 + Math.random() * 24, grey: .11 + Math.random() * .08, den: .66, drag: .08, heat: .9 }); } }
  }
  glows(fx) { for (const p of this.list) { const s = p.s; if (s.hp >= s.max || p.sink > .75 || p.d > 60000) continue; const k = (s.hp > 0 ? .5 : 1.2) * (.75 + Math.random() * .5) * (1 - smooth(.3, .75, p.sink)); for (const x of [-9, 6]) { const w = this.point(p, x + (s.hp > 0 ? 9 : 0), 8, x * .3); fx.addGlow(w, 9 * k + 2, [7 * k, 2.6 * k, .7 * k], 2.4); if (x > 0) fx.glowLight(w, [1, .5, .2], 5200 * k, 14); } } }
}
