// Driving model of the invented trucks: a rigid body on ray-cast wheels with springs, dampers, anti-roll bars,
// a friction circle, a diesel with an automatic gearbox, and simple collisions. Frame: x east, y up, z south, metres.
import { THREE, clamp, lerp, smooth, mapToWorld, R_EARTH } from '../gfx/common.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), D2R = Math.PI / 180, H = 1 / 120, G = 9.81;
/* Two chassis. wheels: x of the axles, half track, radius; mass and engine are chosen for a believable feel */
export const CHASSIS = {
  shchyt: { name: 'Пускова установка', len: [5.7, -6.7], wid: 1.42, ax: [3.62, 1.72, -2.35, -3.95], steer: [1, .62, 0, 0], tr: 1.10, R: .66, mass: 21000, cg: [-.45, 1.45], inert: [30000, 210000, 200000], spring: 150000, damp: 15500, bar: 42000, power: 335e3, torque: 2150, final: 6.1, max: 24.5, lock: 33, jack: .45, jx: [2.6, -4.9], eye: [4.0, 2.50, -.62], up: 9, wheel: 1 },
  viz: { name: 'Важка машина «Віз»', len: [7.3, -6.75], wid: 1.44, ax: [5.22, 3.32, -1.90, -3.45, -5.00], steer: [1, .66, 0, 0, -.30], tr: 1.10, R: .74, mass: 34000, cg: [-.35, 1.50], inert: [52000, 470000, 455000], spring: 190000, damp: 19500, bar: 60000, power: 420e3, torque: 2900, final: 7.2, max: 22, lock: 32, jack: .45, jx: [2.42, -5.98], eye: [5.6, 2.50, -.62], up: 13, wheel: 1.12 },
};
for (const k in CHASSIS) { const c = CHASSIS[k]; c.sag = c.mass * G / (c.ax.length * 2 * c.spring); c.base = c.ax[0] - (c.ax[c.ax.length - 1] + c.ax[c.ax.length - 2]) / 2; }
const GEARS = [6.6, 4.3, 3.05, 2.2, 1.6, 1.18, .88, .68], REV = 6.0;
const torqueAt = r => clamp(.55 + .45 * smooth(550, 1150, r) - .30 * smooth(1600, 2300, r), .1, 1);
/** Small bumps that the elevation grid does not hold; paved ground is almost flat */
export function bumps(e, n, rough) { return rough * (Math.sin(e * .83 + n * .31) * .018 + Math.sin(n * 1.21 - e * .47 + 1.7) * .014 + Math.sin(e * 2.9 + n * 1.3) * .008 + Math.sin(n * 3.7 - e * 2.1 + .6) * .007); }

export class Vehicle {
  constructor(kind, world, e, n, az) {
    this.kind = kind; this.C = CHASSIS[kind]; this.w = world; this.p = V(); this.q = new THREE.Quaternion(); this.v = V(); this.om = V(); this.wheels = []; const C = this.C;
    C.ax.forEach((x, i) => { for (const s of [-1, 1]) this.wheels.push({ i, x, s, z: s * C.tr, comp: .16, load: 0, rot: Math.random() * 6, slip: 0, y: C.R, st: 0, ground: 0, soft: 0, grip: 1, cx: 0, cz: 0, lat: 0 }); });
    this.steer = 0; this.throttle = 0; this.brake = 0; this.hand = true; this.gear = 1; this.rpm = 650; this.shift = 0; this.speed = 0; this.dep = 0; this.want = 0; this.state = 'drive'; this.alive = true; this.odo = 0; this.crash = 0; this.roll = 0; this.input = { steer: 0, gas: 0, brake: 0 }; this.hit = 0; this.acc = 0; this.tick = 0; this.place(e, n, az);
  }
  get e() { return this.p.x; } get n() { return -this.p.z; }
  /** Heading in degrees, clockwise from north */
  get az() { const f = V(1, 0, 0).applyQuaternion(this.q); return (Math.atan2(f.x, -f.z) / D2R + 360) % 360; }
  get moving() { return Math.abs(this.speed) > .25; }
  get ready() { return this.dep >= 1; }
  ground(x, z) { const o = this._g || (this._g = {}); this.w.ground(x, -z, o); return o; }
  place(e, n, az) {
    const g = this.w.height(e, n), C = this.C; this.q.setFromAxisAngle(UP, (90 - az) * D2R); this.p.set(e, g, -n); this.v.set(0, 0, 0); this.om.set(0, 0, 0); this.acc = 0; this.speed = 0;
    // settle on the slope: fit a plane through the corners
    const f = V(1, 0, 0).applyQuaternion(this.q), r = V(0, 0, 1).applyQuaternion(this.q), at = (a, b) => this.w.height(e + f.x * a + r.x * b, n - f.z * a - r.z * b), a = C.ax[0], b = C.ax[C.ax.length - 1], dx = (at(a, 0) - at(b, 0)) / (a - b), dz = (at(0, C.tr) - at(0, -C.tr)) / (2 * C.tr);
    const F = f.clone().addScaledVector(UP, dx).normalize(), R = r.clone().addScaledVector(UP, dz).normalize(), U = V().crossVectors(R, F).normalize(); R.crossVectors(F, U); this.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, U, R)); this.p.y = at(0, 0) - .02; for (let i = 0; i < 260; i++) this.sub(H, true); this.level(); return this;
  }
  /** Pose on the jacks: horizontal, lifted a little so that the wheels hang almost free */
  level() { const f = V(1, 0, 0).applyQuaternion(this.q); f.y = 0; f.normalize(); this.lq = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-f.z, f.x)); let h = -1e9, l = 1e9; const r = V(0, 0, 1).applyQuaternion(this.lq); for (const x of this.C.jx) for (const s of [-1.5, 1.5]) { const g = this.w.height(this.p.x + f.x * x + r.x * s, -(this.p.z + f.z * x + r.z * s)); h = Math.max(h, g); l = Math.min(l, g); } this.slope = h - l; this.ly = (h + l) / 2 + .015; this.from = { y: this.p.y, q: this.q.clone() }; }
  /** Start raising (1) or folding (0) the launch frame; returns a reason when it cannot be done */
  deploy(on) {
    if (!this.alive) return 'Машину знищено'; if (on === !!this.want && (this.want ? this.dep > 0 : this.dep < 1) && this.state !== 'drive') return null; if (on) { if (this.dep <= 0) { if (Math.abs(this.speed) > .6) return 'Спершу зупиніться'; this.level(); if (this.slope > .55) return 'Тут завеликий нахил, пошукайте рівніше місце'; if (this.w.blocked && this.w.blocked(this)) return 'Замало місця, від\'їдьте від перешкоди'; } this.want = 1; this.state = 'up'; } else { this.want = 0; if (this.dep > 0) this.state = 'down'; } return null;
  }
  /** Fractions of the two phases: jacks and frame, 0..1 */
  get jacks() { return smooth(0, .28, this.dep); } get frame() { return smooth(.24, 1, this.dep); }
  update(dt) {
    const C = this.C; if (dt <= 0) return; if (this.alive && this.want !== (this.dep >= 1 ? 1 : this.dep <= 0 ? 0 : -1)) this.dep = clamp(this.dep + (this.want ? dt / C.up : -dt / (C.up * .8)), 0, 1); if (this.dep >= 1) this.state = 'ready'; else if (this.dep <= 0 && !this.want) this.state = 'drive';
    if (this.dep > 0) { const k = this.jacks; this.p.y = lerp(this.from.y, this.ly, k); this.q.copy(this.from.q).slerp(this.lq, k); this.v.set(0, 0, 0); this.om.set(0, 0, 0); this.speed = 0; this.steer *= Math.exp(-dt * 3); this.throttle = 0; this.rpm += (((this.dep < 1 ? 1150 : 700) * (this.alive ? 1 : 0)) - this.rpm) * Math.min(1, dt * 3); for (const w of this.wheels) { const c = V(w.x, 0, w.z).applyQuaternion(this.q).add(this.p), g = this.w.height(c.x, -c.z); w.y = clamp(g + C.R - c.y, C.R - .16, C.R + .14); w.slip = 0; w.st = C.steer[w.i] * this.steer; } this.acc = 0; return; }
    this.acc = Math.min(this.acc + dt, .25); while (this.acc >= H) { this.acc -= H; this.sub(H, false); }
  }
  /** One fixed step */
  sub(h, settle) {
    const C = this.C, p = this.p, q = this.q, v = this.v, om = this.om, I = this.input, f = this._f = (this._f || V()).set(1, 0, 0).applyQuaternion(q), u = (this._u = (this._u || V())).set(0, 1, 0).applyQuaternion(q), r = (this._r = (this._r || V())).set(0, 0, 1).applyQuaternion(q);
    const cg = (this._c || (this._c = V())).copy(p).addScaledVector(f, C.cg[0]).addScaledVector(u, C.cg[1]), F = (this._F || (this._F = V())).set(0, -C.mass * G, 0), T = (this._T || (this._T = V())).set(0, 0, 0), vf = v.dot(f); this.speed = vf; const on = this.alive && !settle;
    // pedals: the same key brakes first and then reverses
    let gas = on ? I.gas : 0, br = on ? I.brake : 1, rev = this.gear < 0; if (on) { if (vf < .6 && br > .05 && gas < .05) { if (!rev) { this.gear = -1; } rev = true; } if (gas > .05 && vf > -.6 && rev) { this.gear = 1; rev = false; } if (rev) { const t = gas; gas = br; br = t; } }
    const idle = gas < .02; this.throttle += (gas - this.throttle) * Math.min(1, h * (gas > this.throttle ? 4 : 9)); this.brake += (br - this.brake) * Math.min(1, h * 7); if (idle && Math.abs(vf) < .7) this.brake = Math.max(this.brake, .8);
    // steering: slower and smaller at speed
    const lim = Math.min(C.lock * D2R / (1 + Math.pow(Math.abs(vf) / 14, 2)), Math.atan(C.base * 3.3 / (vf * vf + .1))), tgt = clamp(on ? I.steer : 0, -1, 1) * lim, rate = (Math.sign(tgt) === Math.sign(this.steer) && Math.abs(tgt) > Math.abs(this.steer) ? .75 : 1.25) * h; this.steer += clamp(tgt - this.steer, -rate, rate);
    // engine and gearbox
    const wr = Math.abs(vf) / C.R, gi = rev ? GEARS[0] * 1.05 : GEARS[clamp(this.gear, 1, 8) - 1], rp = wr * gi * C.final * 60 / 6.2832 / 1.0; this.shift = Math.max(0, this.shift - h); if (!rev && this.shift <= 0 && this.wait !== 1) { if (rp > 1650 + 450 * this.throttle && this.gear < 8) { this.gear++; this.shift = .42; this.hold = .9; } else if (rp < 860 + 330 * this.throttle && this.gear > 1 && !(this.hold > 0)) { this.gear--; this.shift = .34; } } this.hold = (this.hold || 0) - h;
    const slip = smooth(1.6, 0, Math.abs(vf)), want = this.alive ? Math.max(650 + 500 * this.throttle * slip, Math.min(rp, 2350)) + (this.shift > 0 ? -140 : 0) : 0; this.rpm += (want - this.rpm) * Math.min(1, h * 7);
    let drive = on && this.shift <= 0 ? this.throttle * C.torque * torqueAt(this.rpm) * gi * C.final * .86 / C.R : 0; drive = Math.min(drive, C.power * .86 / Math.max(Math.abs(vf), 1.2)); if (rp > 2300 || Math.abs(vf) > C.max) drive *= .05; if (rev) { drive = -drive; if (vf < -REV) drive = 0; } const engBrake = on && idle && Math.abs(vf) > 1 ? 9000 + 5200 * gi * .4 : 0;
    // wheels
    const N = this.wheels.length, m = C.mass / N, L = C.sag + C.R + .20; let down = 0, soft = 0; const comp = this._k || (this._k = new Float64Array(12));
    for (let i = 0; i < N; i++) {
      const w = this.wheels[i], hx = p.x + f.x * w.x + r.x * w.z + u.x * (C.R + .20), hy = p.y + f.y * w.x + r.y * w.z + u.y * (C.R + .20), hz = p.z + f.z * w.x + r.z * w.z + u.z * (C.R + .20), g = this.ground(hx - u.x * L, hz - u.z * L); w.ground = g.h; w.soft = g.soft; w.grip = g.grip; const d = (hy - g.h) / Math.max(u.y, .35), c = L - d; comp[i] = Math.max(0, c); w.nx = g.nx; w.ny = g.ny; w.nz = g.nz;
    }
    for (let i = 0; i < N; i++) {
      const w = this.wheels[i], c = comp[i], o = comp[i ^ 1], prev = w.comp; w.comp = c; w.y = C.R + clamp(c - C.sag, -.17, .26); const st = C.steer[w.i] * this.steer; w.st = st; if (c <= 0) { w.load = 0; w.slip *= .98; w.rot += (vf / C.R) * h; continue; } down++;
      const cx = p.x + f.x * w.x + r.x * w.z, cy = w.ground, cz = p.z + f.z * w.x + r.z * w.z, rx = cx - cg.x, ry = cy - cg.y, rz = cz - cg.z; w.cx = cx; w.cz = cz; let P = C.spring * c + (c > .40 ? 900000 * (c - .40) : 0) + C.damp * clamp((c - prev) / h, -3, 3) + C.bar * (c - o); P = clamp(P, 0, C.mass * G * 1.2); w.load = P;
      // velocity of the contact patch
      const px = v.x + om.y * rz - om.z * ry, py = v.y + om.z * rx - om.x * rz, pz = v.z + om.x * ry - om.y * rx, cs = Math.cos(st), sn = Math.sin(st); let ax = f.x * cs + r.x * sn, ay = f.y * cs + r.y * sn, az = f.z * cs + r.z * sn; const k = ax * w.nx + ay * w.ny + az * w.nz; ax -= w.nx * k; ay -= w.ny * k; az -= w.nz * k; const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al; const sx = w.ny * az - w.nz * ay, sy = w.nz * ax - w.nx * az, sz = w.nx * ay - w.ny * ax;
      const vl = px * ax + py * ay + pz * az, vs = px * sx + py * sy + pz * sz, mu = .82 * w.grip, cap = mu * P; soft += w.soft; let fx = drive / N - Math.sign(vl) * Math.min(Math.abs(vl) * m / h * .4, P * (.011 + .055 * w.soft) + engBrake / N); const bk = this.brake * C.mass * G * .72 / N * (P / (m * G)); if (bk > 0) fx -= Math.sign(vl) * Math.min(Math.abs(vl) * m / h * .45, bk);
      let fs = -clamp(vs * m / h * .30, -cap, cap); const tot = Math.hypot(fx, fs), over = tot > cap ? cap / tot : 1; fx *= over; fs *= over; const sl = over < 1 ? clamp((1 - over) * 3 + Math.abs(vs) * .15, 0, 1) : clamp(Math.abs(vs) - .5, 0, 1) * .5; w.slip += (sl - w.slip) * Math.min(1, h * 12); w.lat = vs; w.rot += (vl / C.R * (this.brake > .85 && over < 1 ? .3 : 1) + (over < 1 && drive ? Math.sign(drive) * 3 : 0)) * h;
      const X = ax * fx + sx * fs + w.nx * P, Y = ay * fx + sy * fs + w.ny * P, Z = az * fx + sz * fs + w.nz * P; F.x += X; F.y += Y; F.z += Z; T.x += ry * Z - rz * Y; T.y += rz * X - rx * Z; T.z += rx * Y - ry * X;
    }
    const sp = v.length(); F.addScaledVector(v, -(4.4 * sp + 60)); this.down = down; this.softness = down ? soft / down : 0;
    // semi-implicit integration; torque is taken in body axes
    v.addScaledVector(F, h / C.mass); const tx = T.dot(f) / C.inert[0], ty = T.dot(u) / C.inert[1], tz = T.dot(r) / C.inert[2]; om.addScaledVector(f, tx * h).addScaledVector(u, ty * h).addScaledVector(r, tz * h).multiplyScalar(1 - h * (down ? .35 : .05));
    if (settle) { v.x *= .9; v.z *= .9; om.y *= .9; }
    cg.addScaledVector(v, h); const w2 = om.length(); if (w2 > 1e-7) { const a = w2 * h, dq = this._q || (this._q = new THREE.Quaternion()); dq.setFromAxisAngle(this._a ? this._a.copy(om).divideScalar(w2) : (this._a = om.clone().divideScalar(w2)), a); q.premultiply(dq).normalize(); }
    f.set(1, 0, 0).applyQuaternion(q); u.set(0, 1, 0).applyQuaternion(q); p.copy(cg).addScaledVector(f, -C.cg[0]).addScaledVector(u, -C.cg[1]); this.odo += Math.abs(vf) * h; if (!settle && (++this.tick & 1)) this.collide(); this.roll = u.y; if (u.y < .45 && sp < 1.5) this.flip = (this.flip || 0) + h; else this.flip = 0; if (this.flip > 2.2) { this.flip = 0; const a = this.az; this.place(this.e, this.n, a); this.w.note && this.w.note('Машину поставлено на колеса'); }
    if (!(Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z) < 1e7)) this.place(0, 0, 0);
  }
  /** Capsule against walls, trunks and other machines: push out and lose speed */
  collide() {
    const C = this.C, p = this.p, f = this._f, r = .16 + C.wid, a = C.len[0] - r, b = C.len[1] + r, list = this.w.near(p.x, -p.z, 9.5, this), K = 4; this.crash = Math.max(0, this.crash - .02); if (!list.length) return; const hx = f.x / (Math.hypot(f.x, f.z) || 1), hz = f.z / (Math.hypot(f.x, f.z) || 1);
    for (let i = 0; i < K; i++) {
      const s = lerp(b, a, i / (K - 1)); for (const o of list) {
        const x = p.x + hx * s, y = -(p.z + hz * s), dx = o[2] - o[0], dy = o[3] - o[1], l = dx * dx + dy * dy, t = l > 0 ? clamp(((x - o[0]) * dx + (y - o[1]) * dy) / l, 0, 1) : 0, nx = x - o[0] - dx * t, ny = y - o[1] - dy * t, d = Math.hypot(nx, ny), R = r + o[4]; if (d >= R || d < 1e-4) continue;
        const ux = nx / d, uz = -ny / d, pen = R - d, rx = hx * s, rz = hz * s, vx = this.v.x + this.om.y * rz, vz = this.v.z - this.om.y * rx, vn = vx * ux + vz * uz, rn = rz * ux - rx * uz, inv = 1 / C.mass + rn * rn / C.inert[1]; p.x += ux * pen * .5; p.z += uz * pen * .5; if (vn < 0) { const j = -vn * 1.12 / inv; this.v.x += ux * j / C.mass; this.v.z += uz * j / C.mass; this.om.y += rn * j / C.inert[1]; const tx = -uz, tz = ux, vt = vx * tx + vz * tz; this.v.x -= tx * vt * .10; this.v.z -= tz * vt * .10; if (vn < -1.2) { this.crash = Math.min(1, -vn / 8); this.hit = Math.max(this.hit, -vn); } }
      }
    }
  }
  /** World pose for drawing: position on the sphere and orientation with the local vertical */
  pose(o) { mapToWorld(this.p.x, -this.p.z, this.p.y, o.wp || (o.wp = {})); const l = Math.hypot(o.wp.x, o.wp.y + R_EARTH, o.wp.z); this._t = this._t || new THREE.Quaternion(); this._t.setFromUnitVectors(UP, (this._n || (this._n = V())).set(o.wp.x / l, (o.wp.y + R_EARTH) / l, o.wp.z / l)); (o.q || (o.q = new THREE.Quaternion())).copy(this._t).multiply(this.q); return o; }
}

/** What the wheels feel: terrain, roads, obstacles. Built once for the theatre */
export class World {
  constructor(engine) { this.e = engine; this.ob = new Map(); this.cars = []; this.list = []; this.S = 64; }
  height(e, n) { return Math.max(-.35, this.e.terrain.height(e, n)); }
  /** Ground under a wheel: height, normal, softness 0..1, grip */
  ground(e, n, o) {
    const T = this.e.terrain, road = this.e.city.onRoad ? this.e.city.onRoad(e, n) : 0, hard = road > 0 || this.e.trees.paved(e, n), rough = hard ? .12 : 1, d = 1.2, h = T.height(e, n), hx = T.height(e + d, n), hn = T.height(e, n + d); o.h = Math.max(h, -.5) + bumps(e, n, rough) + (road ? .17 : 0); const a = (hx - h) / d, b = (hn - h) / d, l = 1 / Math.hypot(a, b, 1); o.nx = -a * l; o.ny = l; o.nz = b * l; o.soft = hard ? 0 : h < 1 ? 1 : .55; o.grip = hard ? 1 : h < .25 ? .35 : .72; return o;
  }
  key(e, n) { return Math.floor(e / this.S) * 65536 + Math.floor(n / this.S); }
  /** Obstacle as a thick line: e0, n0, e1, n1, radius */
  add(e0, n0, e1, n1, r) { const o = [e0, n0, e1, n1, r], S = this.S, k = new Set(); const L = Math.hypot(e1 - e0, n1 - n0), m = Math.max(1, Math.ceil(L / 32)); for (let i = 0; i <= m; i++) k.add(this.key(e0 + (e1 - e0) * i / m, n0 + (n1 - n0) * i / m)); for (const x of k) { let a = this.ob.get(x); if (!a) this.ob.set(x, a = []); a.push(o); } return o; }
  near(e, n, R, self) {
    const c = this._c, k = Math.floor(e / 6) * 65536 + Math.floor(n / 6); let L; if (c && c.k === k && c.n-- > 0) L = c.L; else {
      L = []; const Q = R + 8, S = this.S, seen = new Set(); for (let i = Math.floor((e - Q) / S); i <= Math.floor((e + Q) / S); i++) for (let j = Math.floor((n - Q) / S); j <= Math.floor((n + Q) / S); j++) { const a = this.ob.get(i * 65536 + j); if (a) for (const o of a) if (!seen.has(o)) { seen.add(o); L.push(o); } }
      const city = this.e.city.walls ? this.e.city.walls(e, n, Q) : null; if (city) L.push(...city); this.e.trees.trunks && L.push(...this.e.trees.trunks(e, n, Q)); L = L.filter(o => { const dx = o[2] - o[0], dy = o[3] - o[1], l = dx * dx + dy * dy, t = l > 0 ? clamp(((e - o[0]) * dx + (n - o[1]) * dy) / l, 0, 1) : 0; return Math.hypot(e - o[0] - dx * t, n - o[1] - dy * t) < Q + o[4]; }); this._c = { k, L, n: 90 };
    }
    let M = L; for (const v of this.cars) if (v !== self && Math.abs(v.e - e) < 30 && Math.abs(v.n - n) < 30) { if (M === L) M = L.slice(); const f = V(1, 0, 0).applyQuaternion(v.q), a = v.C.len[0] - 1.3, b = v.C.len[1] + 1.3; M.push([v.e + f.x * b, v.n - f.z * b, v.e + f.x * a, v.n - f.z * a, 1.3]); } return M;
  }
  /** No room for the raised frame next to a wall or another machine */
  blocked(v) { const f = V(1, 0, 0).applyQuaternion(v.q), a = v.C.len[0] - 1.2, b = v.C.len[1] + .4; for (let i = 0; i < 5; i++) { const s = lerp(b, a, i / 4), x = v.e + f.x * s, y = v.n - f.z * s; for (const o of this.near(v.e, v.n, 9.5, v)) { const dx = o[2] - o[0], dy = o[3] - o[1], l = dx * dx + dy * dy, t = l > 0 ? clamp(((x - o[0]) * dx + (y - o[1]) * dy) / l, 0, 1) : 0; if (Math.hypot(x - o[0] - dx * t, y - o[1] - dy * t) < o[4] + 1.5) return true; } } return false; }
}
