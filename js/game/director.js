// Automatic film camera: used behind the menu and by the "Кіно" view.
import { THREE, clamp, mapToWorld, smooth } from '../gfx/common.js';
import { lookQuat } from '../gfx/engine.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = a => (Math.random() * 2 - 1) * a;
export class Director {
  constructor(cams) { this.c = cams; this.t = 0; this.len = 0; this.n = 0; this.shot = { pos: { x: 0, y: 0, z: 0 }, quat: new THREE.Quaternion(), fov: 45, near: .3, shadowScale: 0 }; }
  /** Launches are worth watching: cut to a ground camera beside the launcher */
  bind(sim) { this.sim = sim; this.len = 0; sim.on('launch', s => { if (this.kind !== 'launch' || this.t > 7) this.cut('launch', s); }).on('kill', T => { this.lastKill = T; }); }
  cut(kind, o) {
    this.kind = kind; this.t = 0; this.o = o; this.see = null; this.end = 0; this.c.e.view.first = true; const e = this.c.e, S = this.c.s, H = (a, b) => Math.max(0, e.terrain.height(a, b)); this.len = 11;
    if (kind === 'launch') { const l = S.launchers.find(x => x.key === o.L.key), m = o.M ? this.c.mapOf(o.M) : { e: l.e - 1, n: l.n + 1 }, a = Math.atan2(m.n - l.n, m.e - l.e) + Math.PI; let b = null; for (let i = 0; i < 9; i++) { const q = a + rnd(1.3), r = 38 + Math.random() * 16, E = l.e + Math.cos(q) * r, N = l.n + Math.sin(q) * r, z = e.trees.hidden(E, N, l.e, l.n); if (!b || z < b.z) b = { E, N, z }; } this.p = mapToWorld(b.E, b.N, H(b.E, b.N) + 1.7); this.len = 8.5; this.fov = 52; this.last = null; }
    else if (kind === 'chase') { this.len = 9; this.yaw = 165 + rnd(40); this.d = 26 + Math.random() * 30; }
    else if (kind === 'air') { const a = [[-1050, -1420, 70, 210, 40], [-900, 300, 120, -60, 14], [900, -900, 60, -160, 90]][this.n % 3]; this.a = a; this.len = 14; this.fov = 46; }
    else if (kind === 'city') { this.az = 316 + rnd(8); this.len = 12; this.fov = 44; }
    else { const v = S.views; this.v = v[(this.n * 3 + 1) % v.length]; this.yaw = Math.random() * 360; this.pit = 3 + Math.random() * 9; this.d = 15 + Math.random() * 9; this.dir = Math.random() < .5 ? -1 : 1; this.fov = 42; }
    this.n++;
  }
  next() { const f = this.sim && this.sim.shots.filter(s => s.state === 'fly' && s.tm - this.sim.t > 6), T = this.sim && this.sim.threats.filter(t => t.state === 'fly' && t.k !== 'blip' && (t.k === 'blysk' || t.u > .6)); if (f && f.length && this.kind !== 'chase') return this.cut('chase', f[f.length - 1]); if (T && T.length && this.n % 3 === 1 && this.kind !== 'chase') return this.cut('chase', T[0]); const L = ['orbit', 'air', 'orbit', 'city']; this.i = ((this.i ?? -1) + 1) % L.length; this.cut(L[this.i]); }
  look(p, w, fov) { const S = this.shot, u = this.c.up(p); S.pos = p; lookQuat(V(w.x - p.x, w.y - p.y, w.z - p.z).normalize(), u, S.quat); S.fov = fov; return S; }
  update(dt, stage) {
    this.t += dt; if (this.t >= this.len || !this.kind) this.next(); const S = this.shot, t = this.t, e = this.c.e; S.shadowScale = 0; let sh = stage ? stage.shake : 0;
    if (this.kind === 'launch') { const s = this.o, w = s.state === 'fly' ? s.w : (this.last || s.P); if (s.state === 'fly') this.last = { ...s.w }; if (!this.aim || t < dt * 1.5) this.aim = V(s.P.x, s.P.y, s.P.z); const k = 1 - Math.exp(-dt * (2.2 + t)); this.aim.x += (w.x - this.aim.x) * k; this.aim.y += (w.y - this.aim.y) * k; this.aim.z += (w.z - this.aim.z) * k; const d = Math.hypot(w.x - this.p.x, w.y - this.p.y, w.z - this.p.z); this.look(this.p, this.aim, clamp(50 - d * .012, 9, 46)); }
    else if (this.kind === 'chase') { const o = this.o; const fin = o.strike && o.state === 'fly' && o.tm - this.sim.t < 2.7; if (o.state !== 'fly' || fin || (this.see && this.see.s === o)) { if (!this.see) { this.see = fin ? this.c.finale(o) : this.c.outside(stage, { p: { ...S.pos }, w: { ...o.w } }); if (fin) e.view.first = true; } if (o.state === 'fly') this.end = t; else if (!this.end) this.end = t; this.len = Math.max(this.len, t + 1); if (t - this.end > this.see.stay) { this.end = 0; this.see = null; this.next(); return this.update(0, stage); } S.shadowScale = 6; this.look(this.see.p, this.see.w, 48); } else { this.end = 0; const v = V(o.v.x, o.v.y, o.v.z).normalize(), u = this.c.up(o.w); let r = V(0, 0, 0).crossVectors(v, u); if (r.lengthSq() < .02) r.set(1, 0, 0); r.normalize(); const w = V(0, 0, 0).crossVectors(r, v), a = (this.yaw + t * 4) * Math.PI / 180, p = V(o.w.x, o.w.y, o.w.z).addScaledVector(v, Math.cos(a) * this.d).addScaledVector(r, Math.sin(a) * this.d).addScaledVector(w, this.d * .18); this.look(this.c.lift({ x: p.x, y: p.y, z: p.z }, 2), o.w, 46); } }
    else if (this.kind === 'air') { const a = this.a, k = t * 6, p = mapToWorld(a[0] + k, a[1] + k * .5, Math.max(0, e.terrain.height(a[0], a[1])) + a[2]), w = mapToWorld(a[3], a[4] - 300, 20); this.look(p, w, this.fov); }
    else if (this.kind === 'city') { const p = this.c.s.balcony, d = this.c.dir(p, this.az + t * .7, 5); S.pos = p; lookQuat(d, this.c.up(p), S.quat); S.fov = this.fov; S.shadowScale = 5; }
    else { const c = this.v.at, d = this.c.dir(c, this.yaw + this.dir * t * 2.4, -this.pit), p = { x: c.x - d.x * this.d, y: c.y - d.y * this.d, z: c.z - d.z * this.d }; this.look(this.c.lift(p, .9), c, this.fov); }
    return this.c.shake(S, sh);
  }
}
