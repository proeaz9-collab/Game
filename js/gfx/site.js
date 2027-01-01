// The battery on the airfield: vehicles, props and their moving parts.
import { THREE, mapToWorld, clamp } from './common.js';
import { loadModel, instantiate } from './models.js';
import { Rig } from './rig.js';

export const PADS = { cp: [-330, -430, 118], radar: [-170, -410, 150], eos: [-252, -352, 60], l1: [-575, -560, 40], l2: [-430, -705, 20], l3: [-190, -770, 340], l4: [70, -700, 320], l5: [-50, -520, 322], l6: [30, -590, 306], sup: [-395, -490, 100] };
const yawOf = az => (90 - az) * Math.PI / 180;
const NAMES = ['truck', 'launcher', 'radar', 'cmd', 'eos', 'support', 'props', 'missiles', 'heavy', 'strike', 'cabin', 'barge'];
export class Site {
  constructor(engine) { this.e = engine; this.items = []; this.models = {}; this.launchers = []; this.solids = []; this.t = 0; this.spin = 1; }
  /** Fetch models; may run while the terrain is still loading */
  preload(names = NAMES) { return Promise.all(names.map(async n => { this.models[n] = await loadModel(n, this.e.q); })); }
  async load(names = NAMES) {
    await this.preload(names.filter(n => !this.models[n])); this.mats = {}; for (const n of names) this.mats[n] = this.models[n].mat(); this.build();
  }
  /** Place a model at map coordinates; the object follows the camera-relative frame every update */
  put(obj, e, n, az = 0, h = 0) { const p = mapToWorld(e, n, this.e.terrain.height(e, n) + h); obj.userData.wp = p; obj.rotation.y = yawOf(az); this.e.scene.add(obj); this.items.push(obj); return obj; }
  build() {
    const M = this.models, m = this.mats, P = PADS, tr = (e, n, az, body) => { this.put(instantiate(M.truck, m.truck), e, n, az); return M[body] ? this.put(instantiate(M[body], m[body]), e, n, az) : null; }, prop = (name, e, n, az = 0, h = 0) => { const g = M.props && M.props.nodes[name].geo; if (!g) return; const b = g.boundingBox, a = az * Math.PI / 180, x = Math.max(b.max.x, -b.min.x), z = Math.max(b.max.z, -b.min.z), l = Math.max(x, z), r = Math.min(x, z), s = Math.max(0, l - r), t = x >= z ? a : a + Math.PI / 2; if (!/net|cone/.test(name)) this.solids.push([e - Math.sin(t) * s, n - Math.cos(t) * s, e + Math.sin(t) * s, n + Math.cos(t) * s, r]); return this.put(centred(M.props, m.props, name), e, n, az, h); };
    this.cmd = tr(...P.cp, 'cmd'); this.radar = tr(...P.radar, 'radar'); this.eos = tr(...P.eos, 'eos');
    for (const [key, kind, load, name] of [['l1', 'shchyt', 'berkut', 'Пускова 1'], ['l2', 'shchyt', 'berkut', 'Пускова 2'], ['l3', 'shchyt', 'sokil', 'Пускова 3'], ['l4', 'shchyt', 'sokil', 'Пускова 4'], ['l5', 'viz', 'stozhar', '«Віз» зі «Стожаром»'], ['l6', 'viz', 'perel', '«Віз» із «Перелесником»']]) { const rig = new Rig(this, kind, load); this.e.scene.add(rig.obj); this.items.push(rig.obj); this.launchers.push({ key, kind, load, name, rig, obj: rig.obj, caps: rig.caps, get e() { return this.veh.e; }, get n() { return this.veh.n; }, get az() { return this.veh.az; } }); }
    tr(P.sup[0], P.sup[1], P.sup[2], 'support'); tr(P.sup[0] - 9, P.sup[1] - 14, P.sup[2] + 4, 'support');
    const [ce, cn] = P.cp; prop('tent', ce - 26, cn + 8, 28); prop('tent', ce - 20, cn - 6, 28); prop('gen', ce + 9, cn + 11, 200); prop('gen', P.radar[0] + 10, P.radar[1] - 8, 60); prop('crates', ce - 14, cn + 12, 75); prop('drums', ce + 15, cn + 12); prop('cont', P.sup[0] + 14, P.sup[1] + 14, 100); prop('cont', P.sup[0] + 11, P.sup[1] + 17.2, 98); prop('light', ce - 10, cn + 16, 200); prop('light', P.radar[0] - 14, P.radar[1] + 12, 130); prop('light', P.sup[0] + 4, P.sup[1] - 18, 20); prop('net', P.sup[0] - 4, P.sup[1] - 7, P.sup[2] + 2);
    for (const [k, a] of [['eos', 0], ['eos', 120], ['eos', 240], ['cp', 40], ['cp', 75], ['radar', 210], ['radar', 245]]) { const c = P[k], r = k === 'eos' ? 9.5 : 13; prop('bags', c[0] + Math.sin(a * Math.PI / 180) * r, c[1] + Math.cos(a * Math.PI / 180) * r, a); }
    for (let i = 0; i < 7; i++) prop('barrier', ce - 40 + i * 3.1, cn - 32 + i * .5, 172); for (let i = 0; i < 8; i++) prop('cone', P.l2[0] - 14 + i * 4, P.l2[1] + 16 + Math.sin(i) * .4);
  }
  /** Points of interest for the vehicle camera */
  get views() { const V = this._v || (this._v = [...this.launchers.slice(0, 4).map(l => [l.name, l.obj, 4]), ['Радар', this.radar, 3.5], ['Станція ОЕС', this.eos, 6], ['Пункт управління', this.cmd, 3], ...this.launchers.slice(4).map(l => [l.name, l.obj, 4.5])].map(([name, o, h]) => ({ name, o, h, at: { x: 0, y: 0, z: 0 } }))); for (const v of V) { const p = v.o.userData.wp; v.at.x = p.x; v.at.y = p.y + v.h; v.at.z = p.z; } return V; }
  /** High above the old town, looking over the roofs to the sea */
  get balcony() { return this._b || (this._b = mapToWorld(3620, 3420, this.e.terrain.height(3620, 3420) + 96)); }
  /** World position of the electro-optical head */
  get eye() { const p = mapToWorld(PADS.eos[0], PADS.eos[1], this.e.terrain.height(PADS.eos[0], PADS.eos[1]) + 10.02), a = yawOf(PADS.eos[2]); p.x += -3 * Math.cos(a); p.z += 3 * Math.sin(a); return p; }
  /** Muzzle position of tube i on launcher L; for a heavy machine the centre of its rocket */
  tube(L, i) { return L.rig.tube(i); }
  aimEye(az, el) { if (!this.eos) return; this.eos.parts.yaw.rotation.y = yawOf(az) - this.eos.rotation.y; this.eos.parts.pitch.rotation.z = clamp(el, -.3, 1.5); }
  update(dt, cam) {
    this.t += dt; if (this.radar) this.radar.parts.ant.rotation.y -= dt * this.spin * .75; for (const o of this.items) { const w = o.userData.wp; o.position.set(w.x - cam.x, w.y - cam.y, w.z - cam.z); if (o.userData.q) o.quaternion.copy(o.userData.q); const d = o.position.length(); o.visible = d < 16000; }
  }
}
/** One named part of a sheet model, moved to the origin */
export function centred(model, mat, name) { const n = model.nodes[name], g = new THREE.Group(); g.add(new THREE.Mesh(n.geo, mat)); g.parts = { main: g.children[0] }; return g; }
