// Reader for the compact model files exported from Blender.
import { THREE } from './common.js';
import * as L from './loader.js';
import { modelMaterial } from './material.js';

export async function loadModel(name, q) {
  const A = 'assets/models/' + name, [b, c, n, o] = await Promise.all([L.pngBytes(A + '.png'), L.texture(A + '_c.webp', { aniso: q.aniso, max: q.low ? 1024 : 0 }), L.texture(A + '_n.webp', { aniso: q.aniso, max: q.low ? 1024 : 0 }), L.texture(A + '_o.webp', { aniso: 2, max: q.low ? 512 : 0 })]);
  const dv = new DataView(b.buffer, b.byteOffset), hn = dv.getUint32(4, true), hd = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + hn))), base = 8 + hn, nodes = {};
  for (const k of hd.nodes) {
    const nd = nodes[k.name] = { name: k.name, pivot: k.pivot, parent: k.parent, geo: null }; if (!k.vn) continue;
    const V = b.slice(base + k.off, base + k.off + k.vn * 16), u16 = new Uint16Array(V.buffer), i8 = new Int8Array(V.buffer), inst = k.inst || [[0, 0, 0, 0]], own = !k.inst, vn = k.vn, P = new Float32Array(vn * 3 * inst.length), N = new Int8Array(vn * 4 * inst.length), T = new Uint16Array(vn * 2 * inst.length), H = new Uint8Array(vn * inst.length);
    const src = k.i32 ? new Uint32Array(b.slice(base + k.ioff, base + k.ioff + k.tn * 4).buffer) : new Uint16Array(b.slice(base + k.ioff, base + k.ioff + k.tn * 2).buffer), I = new Uint32Array(src.length * inst.length);
    inst.forEach((s, j) => {
      const yaw = s[3] * Math.PI / 180, cs = Math.cos(yaw), sn = Math.sin(yaw), ox = own ? 0 : s[0], oy = own ? 0 : s[1], oz = own ? 0 : s[2];
      for (let i = 0; i < vn; i++) {
        const v = j * vn + i, x = k.lo[0] + u16[i * 8] / 65535 * k.sz[0], y = k.lo[1] + u16[i * 8 + 1] / 65535 * k.sz[1], z = k.lo[2] + u16[i * 8 + 2] / 65535 * k.sz[2], a = i8[i * 16 + 8], c1 = i8[i * 16 + 9], d = i8[i * 16 + 10];
        P[v * 3] = x * cs + z * sn + ox; P[v * 3 + 1] = y + oy; P[v * 3 + 2] = -x * sn + z * cs + oz; N[v * 4] = a * cs + d * sn; N[v * 4 + 1] = c1; N[v * 4 + 2] = -a * sn + d * cs; H[v] = i8[i * 16 + 11] * 2; T[v * 2] = u16[i * 8 + 6]; T[v * 2 + 1] = u16[i * 8 + 7];
      }
      for (let i = 0; i < src.length; i++) I[j * src.length + i] = src[i] + j * vn;
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2, true)); g.setAttribute('aHeat', new THREE.BufferAttribute(H, 1, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); nd.geo = g;
    // repeated parts (wheels) are merged for parked vehicles and also kept as a single piece for moving ones
    if (!own) { nd.pivot = [0, 0, 0]; nd.inst = inst; const o = new THREE.BufferGeometry(), cut = (a, n) => new THREE.BufferAttribute(a.array.slice(0, vn * n), n, a.normalized), q = P.slice(0, vn * 3), [ox, oy, oz] = inst[0]; for (let i = 0; i < vn; i++) { q[i * 3] -= ox; q[i * 3 + 1] -= oy; q[i * 3 + 2] -= oz; } o.setAttribute('position', new THREE.BufferAttribute(q, 3)); o.setAttribute('normal', cut(g.attributes.normal, 4)); o.setAttribute('uv', cut(g.attributes.uv, 2)); o.setAttribute('aHeat', cut(g.attributes.aHeat, 1)); o.setIndex(new THREE.BufferAttribute(I.slice(0, src.length), 1)); o.computeBoundingSphere(); o.computeBoundingBox(); nd.one = o; }
  }
  return { nodes, tex: { c, n, o }, mat: () => modelMaterial({ c, n, o }) };
}
/** Build an Object3D tree from a model. pick: list of node names, default all */
export function instantiate(model, mat, pick) {
  const root = new THREE.Group(), parts = {}; for (const k in model.nodes) { const n = model.nodes[k]; if (pick && !pick.includes(k)) continue; const m = n.geo ? new THREE.Mesh(n.geo, mat) : new THREE.Group(); parts[k] = m; }
  for (const k in parts) { const n = model.nodes[k], p = n.parent && parts[n.parent]; const o = p ? model.nodes[n.parent].pivot : [0, 0, 0]; parts[k].position.set(n.pivot[0] - o[0], n.pivot[1] - o[1], n.pivot[2] - o[2]); (p || root).add(parts[k]); }
  root.parts = parts; return root;
}
