// A drivable launcher as the player sees it: truck, rolling wheels, jacks, tilting frame with its ram, rockets, cab.
import { THREE, clamp } from './common.js';
import { CHASSIS } from '../game/drive.js';

// Pivots in the vehicle frame (x forward, y up): frame hinge, foot of the ram, head of the ram with the frame raised
const SPEC = {
  shchyt: { hinge: [-4.85, 1.98], b0: [-1.90, 1.62], b1: [-4.73, 3.18], cab: 0, lamp: [5.52, 1.05, .98], tail: [-5.3, 1.05, 1.1] },
  viz: { hinge: [-6.05, 1.70], b0: [-1.60, 1.36], b1: [-5.88, 3.70], cab: 1.6, lamp: [7.12, 1.05, .98], tail: [-6.6, 1.05, 1.1], wheel: 1.121 },
};
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
export class Rig {
  constructor(site, kind, load) {
    const MD = site.models, mt = site.mats, D = this.S = SPEC[kind]; this.kind = kind; this.load = load; const g = this.obj = new THREE.Group(); g.userData = { wp: { x: 0, y: 0, z: 0 }, q: new THREE.Quaternion() }; this.site = site;
    const mesh = (m, n, to = g, piv) => { const nd = MD[m].nodes[n], o = new THREE.Mesh(nd.geo, mt[m]), p = piv || [0, 0, 0]; o.position.set(nd.pivot[0] - p[0], nd.pivot[1] - p[1], nd.pivot[2] - p[2]); to.add(o); return o; }, base = kind === 'viz' ? 'heavy' : 'truck', top = kind === 'viz' ? 'heavy' : 'launcher';
    this.body = [mesh(base, 'body')]; if (kind !== 'viz') this.body.push(mesh(top, 'body')); this.jack = mesh(base, 'jacks'); const E = this.erect = mesh(top, 'erect'), hp = MD[top].nodes.erect.pivot; this.cyl = mesh(top, 'cyl'); this.rod = mesh(top, 'rod'); this.mid = kind === 'viz' ? mesh(top, 'mid') : null;
    this.caps = kind === 'viz' ? [] : [0, 1, 2, 3].map(i => mesh(top, 'cap' + i, E, hp));
    this.wheels = new THREE.InstancedMesh(MD.truck.nodes.wheel.one, mt.truck, CHASSIS[kind].ax.length * 2); this.wheels.frustumCulled = false; g.add(this.wheels); this.wk = D.wheel || 1;
    if (kind === 'viz') { const r = this.rocket = new THREE.Group(), n = MD.strike.nodes; r.position.set(-6.77 - hp[0], 5.2 - hp[1], 0); r.rotation.z = Math.PI / 2; for (const [k, x] of load === 'stozhar' ? [['stozhar', 0]] : [['pereb', 0], ['perel', 2.75]]) { const o = new THREE.Mesh(n[k].geo, mt.strike); o.position.x = x; r.add(o); } E.add(r); }
    this.a0 = Math.atan2(D.b1[1] - D.b0[1], D.b1[0] - D.b0[0]); this.k = -1; this.setFrame(1, 1); this.light = false;
  }
  /** jacks: 0 lifted, 1 on the ground; k: 0 frame on the truck bed, 1 upright */
  setFrame(jacks, k) {
    this.jack.position.y = .45 * (1 - jacks); if (k === this.k) return; this.k = k; const D = this.S, a = -Math.PI / 2 * (1 - k), c = Math.cos(a), s = Math.sin(a), hx = D.b1[0] - D.hinge[0], hy = D.b1[1] - D.hinge[1], x = D.hinge[0] + hx * c - hy * s, y = D.hinge[1] + hx * s + hy * c, r = Math.atan2(y - D.b0[1], x - D.b0[0]) - this.a0;
    this.erect.rotation.z = a; this.cyl.rotation.z = this.rod.rotation.z = r; this.rod.position.set(x, y, this.rod.position.z); if (this.mid) { this.mid.rotation.z = r; this.mid.position.set((x + D.b0[0]) / 2, (y + D.b0[1]) / 2, this.mid.position.z); }
  }
  /** Copy the pose of the physical model */
  sync(v) {
    const u = this.obj.userData; this.pose = v.pose(this.pose || {}); Object.assign(u.wp, this.pose.wp); u.q.copy(this.pose.q); const k = this.wk; v.wheels.forEach((w, i) => { const right = w.s > 0; Q.setFromAxisAngle(AY, -w.st + (right ? Math.PI : 0)); Q2.setFromAxisAngle(AZ, right ? w.rot : -w.rot); M.compose(P.set(w.x, w.y, w.z), Q.multiply(Q2), S.set(k, k, k)); this.wheels.setMatrixAt(i, M); }); this.wheels.instanceMatrix.needsUpdate = true; this.setFrame(v.jacks, v.frame);
    if (this.cab) { this.cab.parts.steer.quaternion.setFromAxisAngle(this.sa, -v.steer * 13); }
  }
  /** Point of the vehicle frame in world coordinates */
  world(x, y, z, o = {}) { const u = this.obj.userData; P.set(x, y, z).applyQuaternion(u.q); o.x = u.wp.x + P.x; o.y = u.wp.y + P.y; o.z = u.wp.z + P.z; return o; }
  /** Centre of tube i, or of the rocket on the heavy machine */
  tube(i) { if (this.kind === 'viz') return this.world(-6.77, 5.2, 0); const c = this.site.models.launcher.nodes['cap' + clamp(i, 0, 3)].pivot; return this.world(c[0], c[1], c[2]); }
  /** Burnt-out look for a destroyed machine. Materials are shared, so the wreck gets its own dark copies */
  burn(on) { if (!on && !this.dark) return; this.dark = on; const st = this.site, B = st.burnt || (st.burnt = new Map()); this.obj.traverse(o => { if (!o.isMesh || o.isInstancedMesh && !o.material.u) return; if (on) { const m = o.material; if (!m.u || o.userData.clean) return; let b = B.get(m); if (!b) { const k = Object.keys(st.mats).find(k => st.mats[k] === m); if (!k) return; b = st.models[k].mat(); b.u.uTint.value.set(.13, .115, .105); B.set(m, b); } o.userData.clean = m; o.material = b; } else if (o.userData.clean) { o.material = o.userData.clean; o.userData.clean = null; } }); }
  /** Put the cab interior in place of the outer body while the player sits inside. The body still casts its shadow */
  inside(cab) {
    if (this.cab && this.cab !== cab) { this.obj.remove(this.cab); this.cab = null; } if (cab && !this.cab) { cab.position.set(this.S.cab, 0, 0); this.obj.add(cab); this.cab = cab; this.sa = this.sa || new THREE.Vector3(-.55, .835, 0).normalize(); } const m = cab ? 2 : 1; this.body[0].layers.mask = m;
  }
}
