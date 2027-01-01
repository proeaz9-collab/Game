// The launch vehicles as a group: which one the player sits in, driving input, dust, tracks and lights.
import { THREE, U, clamp } from '../gfx/common.js';
import { PADS } from '../gfx/site.js';
import { instantiate } from '../gfx/models.js';
import { Vehicle, World } from './drive.js';

const DIR = new THREE.Vector3(), rnd = (a = 1) => (Math.random() * 2 - 1) * a;
export class Fleet {
  constructor(engine, site, stage) {
    this.e = engine; this.site = site; this.stage = stage; const w = this.world = new World(engine); this.i = 0; this.in = false; this.lamps = false;
    this.cars = site.launchers.map(L => { const v = new Vehicle(L.kind, w, ...PADS[L.key]); v.L = L; L.veh = v; v.key = L.key; return v; }); w.cars = this.cars; w.note = () => this.note && this.note('flip', this.cur);
    // parked support vehicles and camp gear are solid too
    const box = (k, a, b, r) => { const p = PADS[k], t = p[2] * Math.PI / 180, s = Math.sin(t), c = Math.cos(t); w.add(p[0] + s * b, p[1] + c * b, p[0] + s * a, p[1] + c * a, r); }; for (const k of ['cp', 'radar', 'eos', 'sup']) box(k, 4.4, -4.2, 1.35);
    { const p = PADS.sup, t = (p[2] + 4) * Math.PI / 180; w.add(p[0] - 9 - Math.sin(t) * 4.2, p[1] - 14 - Math.cos(t) * 4.2, p[0] - 9 + Math.sin(t) * 4.4, p[1] - 14 + Math.cos(t) * 4.4, 1.35); } for (const o of site.solids || []) w.add(...o);
    this.reset();
  }
  get cur() { return this.cars[this.i]; }
  /** Back to the starting places. park: { l1: [e, n, az, deployed] } from the mission */
  reset(park = {}) {
    for (const v of this.cars) { const p = park[v.key] || [...PADS[v.key], 1]; v.alive = true; v.hit = 0; v.input.steer = v.input.gas = v.input.brake = 0; v.steer = 0; v.gear = 1; v.want = 0; v.dep = 0; v.state = 'drive'; v.place(p[0], p[1], p[2]); if (p[3]) { v.level(); v.want = 1; v.dep = 1; v.state = 'ready'; v.update(1e-4); } v.odo = 0; v.crash = 0; v.L.rig.burn(false); v.L.rig.sync(v); v.sleep = 0; }
    this.pull = null; this.lamps = this.e.night > 0;
  }
  /** A blast on the ground destroys machines standing close to it */
  strike(e, n, R) { for (const v of this.cars) if (v.alive && Math.hypot(v.e - e, v.n - n) < R) { v.alive = false; v.input.gas = 0; v.lost = 1; this.link(); this.note && this.note('lost', v); this.stage.wreck(v); } }
  bind(sim, park) { this.sim = sim; this.reset(park); this.link(); }
  /** The rules only need to know whether a launcher stands ready */
  link() { if (this.sim) for (const l of this.sim.launchers) { const v = this.cars.find(c => c.key === l.key); if (v) { l.up = v.alive && v.ready ? 1 : 0; l.veh = v; v.l = l; } } }
  pick(i) { this.cur.input.gas = this.cur.input.steer = this.cur.input.brake = 0; this.i = ((i % this.cars.length) + this.cars.length) % this.cars.length; return this.cur; }
  /** Show the interior of the current machine instead of its outer body */
  seat(on) { if (on && !this.cab) { this.cab = instantiate(this.site.models.cabin, this.site.mats.cabin); for (const m of Object.values(this.site.mats.cabin.u ? { m: this.site.mats.cabin } : this.site.mats.cabin)) if (m && m.u && m.u.uIn) m.u.uIn.value = .8; this.onCab && this.onCab(this.cab); } if (on === this.in && this.sat === this.i) return; this.in = on; this.sat = this.i; this.cars.forEach((v, i) => v.L.rig.inside(on && i === this.i ? this.cab : null)); }
  update(dt, cam) {
    if (dt > 0) for (const v of this.cars) { const I = v.input, busy = I.gas || I.brake || I.steer || Math.abs(v.speed) > .02 || v.v.lengthSq() > 4e-4 || (v.dep > 0 && v.dep < 1) || v.want !== (v.dep >= 1 ? 1 : 0); v.sleep = busy ? 0 : v.sleep + dt; if (v.sleep > 1.2) { if (v.ready && v !== this.cur) v.rpm = 0; continue; } const was = v.ready, sp = Math.abs(v.speed), hit = v.crash; v.update(dt); v.L.rig.sync(v); if (this.note && v === this.cur) { if (v.ready && !was) this.note('ready', v); if (v.crash > hit + .05) this.note('crash', v); if (sp > .5 && Math.abs(v.speed) <= .5 && v.brake > .4) this.note('stop', v); } if (Math.abs(v.speed) > 2 && cam) this.dust(v, dt, cam); }
    this.link();
  }
  /** Headlights and lamp glow, rebuilt every frame. c: camera position, f: effects */
  glows(f, c) {
    for (const v of this.cars) { const u = v.L.obj.userData, d = Math.hypot(u.wp.x - c.x, u.wp.y - c.y, u.wp.z - c.z); if (v.sleep < 1 && d < 250) this.e.movers.push({ key: v, d: v === this.cur ? 0 : d, p: u.wp, q: u.q, c: [.4, 5.62, 0], h: [8.4, 5.5, 2.3] }); }
    const H = U.uHLp.value, D = U.uHLd.value; H.w = 0; const v = this.cur; if (!v || !v.L.obj.userData.wp) return; const R = v.L.rig, S = R.S, near = Math.hypot(v.L.obj.userData.wp.x - c.x, v.L.obj.userData.wp.y - c.y, v.L.obj.userData.wp.z - c.z); if (near > 6000) return; const F = DIR.set(1, 0, 0).applyQuaternion(v.L.obj.userData.q), P = this._p || (this._p = {}), day = this.e.night ? 1 : clamp(1 - U.uSunE.value.x / 40 - this.e.sun.y * 2, .25, 1);
    const spot = (x, y, z, dir, col, k, w) => { R.world(x, y, z, P); const dx = c.x - P.x, dy = c.y - P.y, dz = c.z - P.z, d = Math.hypot(dx, dy, dz) || 1, a = (dx * F.x + dy * F.y + dz * F.z) / d * dir; if (a <= .02) return; const q = k * (.12 + .88 * Math.pow(a, dir > 0 ? 14 : 2)); f.addGlow(P, w * (1 + d * .006), [col[0] * q, col[1] * q, col[2] * q], 2.4); };
    if (this.lamps && v.alive) { R.world(S.lamp[0] - .35, S.lamp[1] + .05, 0, P); H.set(P.x - c.x, P.y - c.y, P.z - c.z, this.e.night ? 560 : 900); D.set(F.x, F.y - .035, F.z, .80); const l = Math.hypot(D.x, D.y, D.z); D.x /= l; D.y /= l; D.z /= l; if (!this.in) for (const s of [-1, 1]) spot(S.lamp[0] + .06, S.lamp[1], S.lamp[2] * s, 1, [1, .94, .82], 16 * day, .26); }
    if (v.alive && !this.in) { const b = v.brake > .15 && v.dep <= 0 && Math.abs(v.speed) > .3 ? 1 : 0, k = (b ? 3.2 : 0) + (this.lamps ? .8 : 0); if (k) for (const s of [-1, 1]) spot(S.tail[0], S.tail[1], S.tail[2] * s, -1, [1, .06, .03], k * (this.e.night ? .6 : 1.4), .17); if (v.gear < 0 && v.dep <= 0 && v.speed < -.1) spot(S.tail[0], S.tail[1], S.tail[2] - .3, -1, [1, .96, .9], 2, .15); }
  }
  dust(v, dt, cam) {
    const f = this.stage.fx, sp = Math.abs(v.speed), k = v.softness, d = v.L.obj.userData.wp, D = Math.hypot(d.x - cam.x, d.y - cam.y, d.z - cam.z); if (D > 1200) return; const slip = v.wheels.reduce((s, w) => Math.max(s, w.slip), 0); v.du = (v.du || 0) + dt * (sp * .55 * k + slip * 10) * (D > 300 ? .4 : 1); while (v.du > 1) {
      v.du--; const w = v.wheels[Math.random() * v.wheels.length | 0]; if (!w.load) continue; const g = v.L.rig.world(w.x - .3, w.y - v.C.R + .1, w.z + rnd(.2)), h = v.v; f.puff(g, { x: h.x * .28 + rnd(.8), y: .5 + Math.random() * 1.3, z: h.z * .28 + rnd(.8) }, { size: .45, grow: 1.3 + sp * .06, life: 2.2 + Math.random() * 2.6, grey: .52, den: .10 + .10 * k, drag: 1.4, warm: .75 });
    }
  }
}
