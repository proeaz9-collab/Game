// Live screens in the cab: instrument cluster, launch console and map tablet, plus the covered launch button.
// The screens are small canvases that glow relative to the current exposure, like displays with automatic dimming.
import { THREE, U, clamp } from '../gfx/common.js';
import { surfaceMaterial, GLSL_SUNV, GLSL_SURF } from '../gfx/material.js';
import { num, km, clock, MONO, SANS } from './dom.js';
import { SHOTS } from '../game/data.js';
import { symbol } from './radar.js';

// Centre and normal in the cab frame (x forward, y up, z right), size in metres, width in pixels, redraws per second
const PANES = {
  dial: { c: [4.655, 2.005, -.62], n: [-.86, .51, 0], w: .56, h: .215, px: 896, hz: 16 },
  fire: { c: [4.63, 1.985, .03], n: [-.87, .42, -.27], w: .385, h: .292, px: 640, hz: 6, up: .0148 },
  nav: { c: [4.60, 2.03, .70], n: [-.90, .40, -.20], w: .31, h: .20, px: 640, hz: 5, up: .0058 },
};
const INK = '#dfe7e6', DIM = '#7f9096', OWN = '#8cc6e8', FOE = '#f08a70', GOOD = '#97d39b', WARN = '#e6c06a', BG = '#070b0d', D2R = Math.PI / 180, COVER = [4.37, 1.755, .13];
const AXIS = new THREE.Vector3(0, .11, .994).normalize(), PUSH = new THREE.Vector3(.42, -.90, .10).normalize(), V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion();
export class Dash {
  constructor(app) { this.a = app; this.p = null; this.lid = 0; this.hold = 0; this.push = 0; this.wait = 0; this.t = 0; }
  build(cab) {
    this.cab = cab; this.p = {}; const k = this.a.engine.q.low ? .5 : 1, up = new THREE.Vector3(0, 1, 0);
    for (const n in PANES) {
      const d = PANES[n], cv = document.createElement('canvas'), H = Math.round(d.px * d.h / d.w); cv.width = d.px * k; cv.height = H * k; const x = cv.getContext('2d'); x.scale(k, k); const tex = new THREE.CanvasTexture(cv); tex.flipY = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = this.a.engine.q.aniso;
      const m = surfaceMaterial({ uniforms: { tS: { value: tex }, tL: { value: null }, uB: { value: .5 } }, vert: GLSL_SUNV + 'out vec3 vP,vN;out vec2 vUv;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=mat3(modelMatrix)*normal;vUv=uv;sunVertex(vP);gl_Position=projectionMatrix*viewMatrix*p;}',
        frag: GLSL_SURF + /* glsl */`in vec3 vP,vN;in vec2 vUv;uniform sampler2D tS,tL;uniform float uB;
          void main(){vec3 N=normalize(vN),V=-normalize(vP);vec3 t=texture(tS,vUv).rgb;t*=t;float ex=.18/exp2(texelFetch(tL,ivec2(0),0).r);vec3 c=t*uB/ex;float f=.035+.6*pow(1.-max(dot(N,V),0.),5.);c+=envSky(reflect(-V,N),.12)*f*.55+vec3(.004)*ambient(N);if(uIR>.5)c=vec3(.42)+t*.05;o=vec4(c,-1.);}` });
      const N = new THREE.Vector3(...d.n).normalize(), X = new THREE.Vector3().crossVectors(up, N).normalize(), Y = new THREE.Vector3().crossVectors(N, X), o = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), m); o.position.set(...d.c).addScaledVector(N, d.up || .0014); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, N)); o.userData.noShadow = true; o.renderOrder = 1; cab.add(o); this.p[n] = { d, o, x, tex, m, W: d.px, H, N, X, Y, at: 0 };
    }
    this.b0 = cab.parts.btn.position.clone(); this.scale = this.face();
  }
  /** Dial plates never change, so they are drawn once */
  face() {
    const P = this.p.dial, c = document.createElement('canvas'); c.width = P.W; c.height = P.H; const x = c.getContext('2d'); x.fillStyle = BG; x.fillRect(0, 0, P.W, P.H);
    this.g = [{ x: 170, y: 182, r: 150, lo: 0, hi: 100, st: 20, k: 4, name: 'км/г' }, { x: P.W - 170, y: 182, r: 150, lo: 0, hi: 25, st: 5, k: 5, name: '× 100 об/хв', red: 21.5 }];
    for (const g of this.g) {
      const A = v => (135 + 270 * (v - g.lo) / (g.hi - g.lo)) * D2R; x.lineCap = 'butt'; x.strokeStyle = '#1b2529'; x.lineWidth = 16; x.beginPath(); x.arc(g.x, g.y, g.r - 10, A(g.lo), A(g.hi)); x.stroke(); if (g.red) { x.strokeStyle = '#a8412b'; x.lineWidth = 7; x.beginPath(); x.arc(g.x, g.y, g.r - 6, A(g.red), A(g.hi)); x.stroke(); }
      const n = (g.hi - g.lo) / g.st * g.k; for (let i = 0; i <= n; i++) { const v = g.lo + i * g.st / g.k, a = A(v), big = i % g.k === 0; x.strokeStyle = big ? INK : DIM; x.lineWidth = big ? 4.5 : 2.2; x.beginPath(); x.moveTo(g.x + Math.cos(a) * (g.r - 2), g.y + Math.sin(a) * (g.r - 2)); x.lineTo(g.x + Math.cos(a) * (g.r - (big ? 24 : 15)), g.y + Math.sin(a) * (g.r - (big ? 24 : 15))); x.stroke(); if (big) { x.fillStyle = INK; x.font = '600 28px ' + SANS; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(v), g.x + Math.cos(a) * (g.r - 47), g.y + Math.sin(a) * (g.r - 47)); } }
      x.fillStyle = DIM; x.font = '500 22px ' + SANS; x.fillText(g.name, g.x, g.y + g.r * .66);
    } return c;
  }
  dial(P, v) {
    const { x, W: w } = P; x.drawImage(this.scale, 0, 0, P.W, P.H); const val = [Math.abs(v.speed) * 3.6, v.rpm / 100]; x.lineCap = 'round';
    this.g.forEach((g, i) => { const a = (135 + 270 * clamp((val[i] - g.lo) / (g.hi - g.lo), -.01, 1.03)) * D2R; x.strokeStyle = '#f0693f'; x.lineWidth = 6; x.beginPath(); x.moveTo(g.x - Math.cos(a) * 20, g.y - Math.sin(a) * 20); x.lineTo(g.x + Math.cos(a) * (g.r - 30), g.y + Math.sin(a) * (g.r - 30)); x.stroke(); x.fillStyle = '#20292d'; x.beginPath(); x.arc(g.x, g.y, 15, 0, 7); x.fill(); });
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK; x.font = '500 86px ' + MONO; x.fillText(v.dep > 0 ? 'P' : v.gear < 0 ? 'R' : 'D' + v.gear, w / 2, 104); x.font = '500 25px ' + MONO; x.fillStyle = DIM; x.fillText(num(v.odo / 1000, 1) + ' км', w / 2, 168);
    const L = [['ФАРИ', this.a.fleet.lamps, GOOD], ['ОПОРИ', v.dep > 0, WARN], ['РАМА', v.dep > .26, WARN], ['ГАЛЬМА', v.brake > .3, FOE]]; x.font = '600 21px ' + SANS; L.forEach(([t, on, c], i) => { const X = w / 2 - 98 + (i & 1) * 101, Y = 208 + (i >> 1) * 48; x.fillStyle = on ? c : '#131b1e'; x.beginPath(); x.roundRect(X, Y, 95, 38, 5); x.fill(); x.fillStyle = on ? '#10181b' : '#44535a'; x.fillText(t, X + 47.5, Y + 20); });
  }
  fire(P, v) {
    const { x, W: w, H: h } = P, a = this.a, l = v.l, S = a.sim; x.fillStyle = BG; x.fillRect(0, 0, w, h); if (!l || !S) return; const T = a.sel && a.sel.state === 'fly' ? a.sel : null, [can, why] = a.duty(), text = (t, X, Y, c = INK, f = '500 26px ' + MONO, al = 'left') => { x.font = f; x.fillStyle = c; x.textAlign = al; x.fillText(t, X, Y); }; x.textBaseline = 'middle';
    text(l.name, 22, 36, INK, '700 36px ' + SANS); text('«' + SHOTS[l.type].name + '»', w - 22, 36, OWN, '600 32px ' + SANS, 'right'); x.fillStyle = '#1b2529'; x.fillRect(0, 66, w, 2);
    const st = !v.alive ? ['ЗНИЩЕНО', FOE] : v.dep >= 1 ? ['РОЗГОРНУТО', GOOD] : v.dep > 0 ? [(v.want ? 'РОЗГОРТАННЯ ' : 'ЗГОРТАННЯ ') + num((v.want ? v.dep : 1 - v.dep) * 100) + ' %', WARN] : ['ПОХІДНИЙ СТАН', DIM]; text(st[0], 22, 98, st[1], '600 27px ' + SANS); if (v.dep > 0 && v.dep < 1) { x.fillStyle = '#1b2529'; x.fillRect(22, 120, w - 44, 7); x.fillStyle = WARN; x.fillRect(22, 120, (w - 44) * v.dep, 7); }
    // rockets on the machine
    if (l.strike) { const on = l.tubes[0], X = w - 268, Y = 98; x.fillStyle = on ? OWN : '#1b2529'; x.beginPath(); x.moveTo(X + 246, Y); x.quadraticCurveTo(X + 214, Y - 13, X + 184, Y - 13); x.lineTo(X + 8, Y - 13); x.lineTo(X, Y - 21); x.lineTo(X, Y + 21); x.lineTo(X + 8, Y + 13); x.lineTo(X + 184, Y + 13); x.quadraticCurveTo(X + 214, Y + 13, X + 246, Y); x.fill(); } else l.tubes.forEach((on, i) => { const X = w - 22 - (4 - i) * 44; x.fillStyle = on ? OWN : BG; x.strokeStyle = on ? OWN : '#33434a'; x.lineWidth = 3; x.beginPath(); x.roundRect(X + 8, 82, 30, 32, 6); x.fill(); x.stroke(); });
    const Y0 = 146; x.fillStyle = '#0d1417'; x.fillRect(0, Y0, w, h - Y0 - 104);
    if (l.strike) { const s = a.site; if (!s) text(S.sites.length ? 'Платформу не вибрано' : 'Немає платформ у зоні', 22, Y0 + 40, DIM, '500 28px ' + SANS); else { const r = S.reach(s, l); text('Платформа «' + s.name + '»', 22, Y0 + 36, s.hp > 0 ? FOE : DIM, '600 34px ' + SANS); text(km(r.d) + ' км', 22, Y0 + 84); text('політ ' + clock(r.T), w - 22, Y0 + 84, DIM, '500 26px ' + MONO, 'right'); for (let i = 0; i < s.max; i++) { x.fillStyle = i < s.hp ? FOE : '#1b2529'; x.fillRect(22 + i * 80, Y0 + 116, 72, 12); } text(s.hp <= 0 ? 'потоплено' : 'ще пусків: ' + S.pending(s), w - 22, Y0 + 122, DIM, '500 24px ' + SANS, 'right'); const f = S.shots.filter(q => q.strike && q.site === s && q.state === 'fly'); if (f.length) text('влучання за ' + clock(Math.min(...f.map(q => q.tm)) - S.t), 22, Y0 + 162, OWN, '500 26px ' + SANS); } }
    else if (!T) text(S.live.some(t => t.seen) ? 'Ціль не вибрано' : 'Небо чисте', 22, Y0 + 40, DIM, '500 28px ' + SANS); else { const p = S.polar(T); x.save(); x.translate(40, Y0 + 36); symbol(x, T.known ? T.K.cls : T.id2 || '', 13); x.strokeStyle = FOE; x.lineWidth = 3; x.stroke(); if (T.known) { x.fillStyle = FOE; x.fill(); } x.restore(); text(T.id + '  ' + (T.known ? T.K.name : T.id2 || 'невідома'), 70, Y0 + 36, FOE, '600 34px ' + SANS); text(km(Math.hypot(p.r, T.p.h)) + ' км', 22, Y0 + 84); text('вис. ' + km(T.p.h) + ' км', w / 2 + 6, Y0 + 84, INK, '500 26px ' + MONO, 'center'); text(clock(T.path.T - (S.t - T.t0)), w - 22, Y0 + 84, INK, '500 26px ' + MONO, 'right'); x.fillStyle = '#1b2529'; x.fillRect(22, Y0 + 114, w - 44, 14); x.fillStyle = T.q > .6 ? OWN : '#4f7488'; x.fillRect(22, Y0 + 114, (w - 44) * T.q, 14); const f = S.shots.filter(q => q.T === T && q.state === 'fly'); text(f.length ? 'Зустріч за ' + num(Math.max(0, Math.min(...f.map(q => q.tm)) - S.t)) + ' с' : T.lock ? 'Супровід ' + num(T.q * 100) + ' %' : 'Супровід вимкнено', 22, Y0 + 156, f.length ? OWN : DIM, '500 26px ' + SANS); }
    x.fillStyle = can ? '#8d3322' : '#141d20'; x.fillRect(0, h - 104, w, 104); text(can ? 'ДОЗВІЛ НА ПУСК' : 'ПУСК ЗАБЛОКОВАНО', 22, h - 70, can ? '#fff2ec' : DIM, '700 31px ' + SANS); text(why, 22, h - 30, can ? '#ffd9cc' : INK, '500 26px ' + SANS); if (can) text('F', w - 24, h - 52, '#fff2ec', '700 56px ' + SANS, 'right');
  }
  /** Moving map, heading up */
  nav(P, v) {
    const { x, W: w, H: h } = P, a = this.a, ter = a.engine.terrain, city = a.engine.city, s = .92 / (1 + Math.min(1, Math.abs(v.speed) / 16)), e = v.e, n = v.n, R = Math.hypot(w, h) / 2 / s; x.fillStyle = '#17211f'; x.fillRect(0, 0, w, h); if (!this.site) this.ground();
    x.save(); x.translate(w / 2, h * .62); x.rotate(-v.az * D2R); x.scale(s, s); x.translate(-e, n); // metres: x east, y south
    try { const im = ter.tC[0].image, k = im.width / 40960, sx = clamp((e - R + 20480) * k, 0, im.width - 2), sy = clamp((20480 - n - R) * k, 0, im.height - 2), q = 2 * R * k; x.globalAlpha = .42; x.imageSmoothingEnabled = true; x.drawImage(im, sx, sy, q, q, sx / k - 20480, sy / k - 20480, 2 * R, 2 * R); } catch (z) { /* no picture */ } x.globalAlpha = 1; x.drawImage(this.site, -1500, -1300, 3000, 3000);
    x.strokeStyle = '#6d7c80'; x.lineCap = 'round'; const T = 2048; for (let i = Math.floor((e - R + 20480) / T); i <= Math.floor((e + R + 20480) / T); i++) for (let j = Math.floor((n - R + 20480) / T); j <= Math.floor((n + R + 20480) / T); j++) { const g = city.rsegs.get(i + j * 20); if (!g) continue; for (let q = 0; q < g.length; q += 6) { if (Math.abs(g[q] - e) > R + 40 || Math.abs(g[q + 1] - n) > R + 40) continue; x.lineWidth = g[q + 4]; x.beginPath(); x.moveTo(g[q], -g[q + 1]); x.lineTo(g[q + 2], -g[q + 3]); x.stroke(); } }
    const G = a.goal; if (G) { x.strokeStyle = WARN; x.lineWidth = 3 / s; x.setLineDash([10 / s, 8 / s]); x.beginPath(); x.moveTo(e, -n); x.lineTo(G.e, -G.n); x.stroke(); x.setLineDash([]); x.fillStyle = 'rgba(230,192,106,.32)'; x.beginPath(); x.arc(G.e, -G.n, G.r, 0, 7); x.fill(); x.stroke(); }
    for (const c of a.fleet.cars) if (c !== v) { x.save(); x.translate(c.e, -c.n); x.rotate(c.az * D2R); x.fillStyle = c.alive ? OWN : FOE; const z = Math.max(1, .75 / s); x.fillRect(-1.6 * z, -6 * z, 3.2 * z, 12 * z); x.restore(); } x.restore();
    x.save(); x.translate(w / 2, h * .62); x.fillStyle = INK; x.strokeStyle = BG; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -20); x.lineTo(13, 15); x.lineTo(0, 7); x.lineTo(-13, 15); x.closePath(); x.fill(); x.stroke(); x.restore();
    x.textBaseline = 'middle'; const tag = (t, X, Y, al, c = INK) => { x.font = '500 25px ' + MONO; x.textAlign = al; const W = x.measureText(t).width; x.fillStyle = 'rgba(7,11,13,.8)'; x.fillRect(al === 'left' ? X - 9 : X - W - 9, Y - 19, W + 18, 38); x.fillStyle = c; x.fillText(t, X, Y); }; tag('КУРС ' + String(Math.round(v.az) % 360).padStart(3, '0') + '°', 20, 30, 'left'); if (G) { const d = Math.hypot(G.e - e, G.n - n); tag(d < G.r ? 'НА МІСЦІ' : num(d) + ' м', w - 20, 30, 'right', WARN); } tag(num(100 / s / 10) * 10 + ' м', 20, h - 28, 'left', DIM);
  }
  /** Runways and tracks of the airfield recoloured for the tablet */
  ground() { const n = 1024, c = this.site = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); try { x.drawImage(this.a.engine.terrain.site.image, 0, 0, n, n); const d = x.getImageData(0, 0, n, n), p = d.data; for (let i = 0; i < p.length; i += 4) { const a = p[i], g = p[i + 1], b = p[i + 2], m = Math.max(a, b); p[i] = g > 110 ? 205 : a > b ? 92 : 122; p[i + 1] = g > 110 ? 212 : a > b ? 106 : 113; p[i + 2] = g > 110 ? 212 : a > b ? 111 : 92; p[i + 3] = clamp((m - 60) * 2.6, 0, 235); } x.putImageData(d, 0, 0); } catch (z) { /* tablet shows streets only */ } }
  /** Lift the cover, press the button and run f */
  launch(f) { this.hold = 3; if (this.lid > .8) { this.push = 1; f(); } else { this.wait = .32; this.todo = f; } }
  update(dt, on) {
    if (this.wait > 0 && (this.wait -= dt) <= 0) { this.push = 1; const f = this.todo; this.todo = null; f && f(); } this.hold -= dt; this.lid = clamp(this.lid + (this.hold > 0 ? dt * 4.5 : -dt * 2.2), 0, 1); this.push = Math.max(0, this.push - dt * 3.2); U.uCabL.value = this.p && on && this.a.engine.night ? .045 : 0; if (!this.p || !on) return; const v = this.a.fleet.cur, C = this.cab.parts, u = this.lid * this.lid * (3 - 2 * this.lid); this.t += dt;
    C.cover.quaternion.setFromAxisAngle(AXIS, u * 110 * D2R); C.btn.position.copy(this.b0).addScaledVector(PUSH, .007 * Math.min(1, this.push * 1.6)); const lum = this.a.engine.view.lum[0].texture, B = this.a.engine.night ? .55 : .66;
    for (const n in this.p) { const P = this.p[n]; P.m.uniforms.tL.value = lum; P.m.uniforms.uB.value = B; if (this.t < P.at) continue; P.at = this.t + 1 / P.d.hz; this[n](P, v); P.tex.needsUpdate = true; }
  }
  /** What the pointer is on inside the cab. nx, ny: -1..1 */
  at(nx, ny, shot, aspect) {
    if (!this.p) return null; const R = this.a.fleet.cur.L.rig, u = R.obj.userData, t = Math.tan(shot.fov * D2R / 2); Q.copy(u.q).invert(); V.set(shot.pos.x - u.wp.x, shot.pos.y - u.wp.y, shot.pos.z - u.wp.z).applyQuaternion(Q); V.x -= R.S.cab; W.set(nx * t * aspect, ny * t, -1).normalize().applyQuaternion(shot.quat).applyQuaternion(Q); let best = null, bd = 9;
    { const dx = COVER[0] - V.x, dy = COVER[1] - V.y, dz = COVER[2] - V.z, k = dx * W.x + dy * W.y + dz * W.z; if (k > 0 && Math.hypot(dx - W.x * k, dy - W.y * k, dz - W.z * k) < .075) { best = 'cover'; bd = k; } }
    for (const n in this.p) { const P = this.p[n], c = P.d.c, dn = W.dot(P.N); if (dn > -.05) continue; const k = ((c[0] - V.x) * P.N.x + (c[1] - V.y) * P.N.y + (c[2] - V.z) * P.N.z) / dn; if (k < 0 || k > bd) continue; const X = V.x + W.x * k - c[0], Y = V.y + W.y * k - c[1], Z = V.z + W.z * k - c[2]; if (Math.abs(X * P.X.x + Y * P.X.y + Z * P.X.z) < P.d.w / 2 && Math.abs(X * P.Y.x + Y * P.Y.y + Z * P.Y.z) < P.d.h / 2) { best = n; bd = k; } } return best;
  }
}
