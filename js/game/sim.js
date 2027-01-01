// Game rules. Targets fly pre-scripted curves; interceptors are animated along a smooth curve to a point
// that is already known on that script, and the outcome is an odds roll shaped by how well the player tracked it.
import { mapToWorld, worldToMap, clamp, lerp, smooth, rng } from '../gfx/common.js';
import { KINDS, SHOTS, PLACES, RELOAD, RELOAD2, DIFFICULTY } from './data.js';

const D2R = Math.PI / 180, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), bump = (u, a, b) => smooth(a, a + (b - a) * .35, u) * (1 - smooth(b - (b - a) * .3, b, u));
/* ---- scripted flight paths: T seconds long, at(t, out) gives map position */
export function arcPath(a, b, T, apex, wob) {
  const L = Math.hypot(b.e - a.e, b.n - a.n), px = -(b.n - a.n) / L, py = (b.e - a.e) / L;
  return { T, at(t, o) { const u = clamp(t / T, 0, 1), k = wob ? wob(u) : 0; o.e = lerp(a.e, b.e, u) + px * k; o.n = lerp(a.n, b.n, u) + py * k; o.h = b.h * u + 4 * apex * u * (1 - u) * (1 + .12 * Math.sin(Math.PI * 2 * u)); return o; } };
}
export function glidePath(a, b, T, R, low = false) {
  const L = Math.hypot(b.e - a.e, b.n - a.n), px = -(b.n - a.n) / L, py = (b.e - a.e) / L, A = (R() < .5 ? -1 : 1) * (9000 + R() * 9000), ph = R() * 6, cr = 27000 + R() * 5000;
  return { T, at(t, o) { const u = clamp(t / T, 0, 1), k = A * Math.sin(u * 7.2 + ph) * bump(u, .12, .93); o.e = lerp(a.e, b.e, u) + px * k; o.n = lerp(a.n, b.n, u) + py * k; const g = lerp(62000, cr, smooth(0, .26, u)) * (low ? 1 - Math.pow(1 - Math.min(1, u / .17), 2.2) : 1) + 1500 * Math.sin(u * 19) * bump(u, .2, .85), d = clamp((u - .845) / .155, 0, 1); o.h = lerp(g, b.h, Math.pow(d, 1.55)); return o; } };
}
export function lowPath(a, b, speed, clear, height, R, wander = 1) {
  const L = Math.hypot(b.e - a.e, b.n - a.n), px = -(b.n - a.n) / L, py = (b.e - a.e) / L, T = L * 1.02 / speed, st = speed > 120 ? 1 : 2, N = Math.ceil(T / st), pts = [], A = L * .055 * wander * (R() * 2 - 1), B = L * .022 * wander * (R() * 2 - 1), ph = R() * 6;
  for (let i = 0; i <= N; i++) { const u = i / N, k = (A * Math.sin(Math.PI * u) + B * Math.sin(u * 11 + ph)) * (1 - smooth(.8, 1, u)), e = lerp(a.e, b.e, u) + px * k, n = lerp(a.n, b.n, u) + py * k; pts.push([e, n, Math.max(0, height(e, n)) + clear]); }
  const h = pts.map((_, i) => { let m = 0; for (let j = Math.max(0, i - 2); j <= Math.min(N, i + 7); j++) m = Math.max(m, pts[j][2]); return m; }); for (let q = 0; q < 6; q++) for (let i = 1; i < N; i++) h[i] = Math.max(pts[i][2] - clear * .35, (h[i - 1] + 2 * h[i] + h[i + 1]) / 4);
  const m = Math.max(3, Math.round((speed > 120 ? 2600 : 900) / (speed * st))); for (let i = Math.max(0, N - m); i <= N; i++) { const u = (i - (N - m)) / m, hop = speed > 120 ? 260 * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (1 - u * .4) : 0; h[i] = lerp(h[N - m] + hop, b.h, Math.pow(u, 1.7)); }
  return { T, at(t, o) { const x = clamp(t / T, 0, 1) * N, i = Math.min(N - 1, x | 0), f = x - i, c = j => { j = clamp(j, 0, N); return [pts[j][0], pts[j][1], h[j]]; }, p0 = c(i - 1), p1 = c(i), p2 = c(i + 1), p3 = c(i + 2), s = q => .5 * (2 * p1[q] + (p2[q] - p0[q]) * f + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * f * f + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * f * f * f); o.e = s(0); o.n = s(1); o.h = s(2); return o; } };
}
/** Slow lift-off: the first b seconds of a path are travelled with growing speed. The path itself lasts T - b / 2 */
const rise = (P, T, b) => ({ T, at: (t, o) => { t = clamp(t, 0, T); return P.at(t < b ? t * t / (2 * b) : t - b / 2, o); } });
/** Scripted flight of a strike missile from the map point a to b: a drawn curve (steep climb, then an arc or a long glide)
    travelled with a simple speed profile. T follows from the length of the curve */
export function strikePath(a, b, S, R) {
  const L = Math.hypot(b.e - a.e, b.n - a.n), ux = (b.e - a.e) / L, uy = (b.n - a.n) / L, P = [], bz = (p0, p1, p2, p3, u) => { const v = 1 - u; return v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3; };
  if (S.glide) { const x1 = L * .2, A = (R() < .5 ? -1 : 1) * Math.min(12000, L * .055), ph = R() * 3; for (let i = 0; i <= 90; i++) { const u = i / 90; P.push([bz(0, 0, x1 * .42, x1, u), 0, bz(a.h, 20000, 43000, 44000, u)]); } for (let i = 1; i <= 260; i++) { const u = i / 260, x = lerp(x1, L, u), g = lerp(44000, 31000, smooth(0, .3, u)) + 1500 * Math.sin(u * 17) * bump(u, .16, .82), d = clamp((u - .83) / .17, 0, 1); P.push([x, A * Math.sin(u * 6.6 + ph) * bump(u, .10, .92), lerp(g, b.h, Math.pow(d, 1.6))]); } }
  else { const H = L * S.apex; for (let i = 0; i <= 300; i++) { const u = i / 300; P.push([bz(0, L * .01, L * .80, L, u), 0, bz(a.h, H * .9, H * 1.55, b.h, u)]); } }
  const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2])); const len = s[s.length - 1], N = [], dt = .1; let d = 0, i = 0, t = 0; const put = q => { while (i < s.length - 2 && s[i + 1] < q) i++; const f = clamp((q - s[i]) / (s[i + 1] - s[i]), 0, 1), x = lerp(P[i][0], P[i + 1][0], f), y = lerp(P[i][1], P[i + 1][1], f); N.push(a.e + ux * x - uy * y, a.n + uy * x + ux * y, lerp(P[i][2], P[i + 1][2], f)); };
  put(0); while (d < len && t < 600) { t += dt; const k = Math.min(1, t / S.burn), f = d / len; d += S.vmax * Math.pow(k, 1.55) * (1 - (S.glide ? .12 * smooth(.3, 1, f) : .22 * Math.sin(Math.PI * f))) * dt; put(Math.min(d, len)); }
  const n = N.length / 3, T = (n - 1) * dt, q = new Float64Array(N), g = (j, c) => q[clamp(j, 0, n - 1) * 3 + c];
  return { T, L, len, at(t, o) { const x = clamp(t, 0, T) / dt, j = Math.min(n - 2, x | 0), f = x - j, v = c => { const p0 = g(j - 1, c), p1 = g(j, c), p2 = g(j + 1, c), p3 = g(j + 2, c); return .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); }; o.e = v(0); o.n = v(1); o.h = v(2); return o; } };
}
/* ---- distance flown by an interceptor t seconds after its motor starts */
const runs = {}; function flown(type, t) { let r = runs[type]; const S = SHOTS[type]; if (!r) { r = runs[type] = [0]; let v = 40, s = 0; for (let i = 1; i < 1600; i++) { const q = i * .1; v += q < S.burn ? (S.vmax - v) / S.tau * .1 : -(v - S.vmax * .5) * .012 * .1; s += v * .1; r.push(s); } } const x = clamp(t * 10, 0, 1598), i = x | 0; return lerp(r[i], r[i + 1], x - i); }

export class Sim {
  constructor({ mission, height, difficulty = 'normal', seed = (Math.random() * 1e9) | 0, tubes }) {
    this.m = mission; this.height = height; this.D = DIFFICULTY[difficulty] || DIFFICULTY.normal; this.R = rng(seed); this.t = 0; this.threats = []; this.shots = []; this.cb = {}; this.nextId = 101; this.sweep = 0; this.max = 6; this.lesson = !!mission.lesson; this.log = []; this.over = null; this.score = 0; this.auto = false; this.ammo = { stozhar: 0, perel: 0, ...mission.ammo }; this.tubes = tubes || (() => ({ x: 0, y: 0, z: 0 }));
    this.stats = { killed: 0, leaked: 0, fired: 0, blips: 0, total: 0, wasted: 0, strikes: 0, sunk: 0 }; this.places = {}; for (const k in PLACES) { const p = PLACES[k]; this.places[k] = { ...p, key: k, max: p.hp, h: Math.max(0, height(p.e, p.n)) }; }
    this.launchers = [['l1', 'berkut'], ['l2', 'berkut'], ['l3', 'sokil'], ['l4', 'sokil']].map(([key, type], i) => ({ i, key, type, name: 'ПУ-' + (i + 1), tubes: [0, 0, 0, 0], load: 0, next: 0 }));
    for (const [key, type] of [['l5', 'stozhar'], ['l6', 'perel']]) this.launchers.push({ i: this.launchers.length, key, type, name: 'Віз-' + (this.launchers.length - 3), strike: true, tubes: [0], load: 0, next: 0 }); this.sites = []; for (const q of mission.sites || []) this.addSite(q);
    for (const l of this.launchers) this.fill(l, true);
    this.queue = []; for (const w of mission.waves) for (let i = 0; i < (w.n || 1); i++) this.queue.push({ ...w, t: w.t / this.D.pace + i * (w.gap || 5), i }); this.queue.sort((a, b) => a.t - b.t); this.stats.total = this.queue.length; this.radar = mapToWorld(-170, -410, 9); this.end = 0;
  }
  on(k, f) { (this.cb[k] || (this.cb[k] = [])).push(f); return this; } fire(k, ...a) { for (const f of this.cb[k] || []) f(...a); }
  say(text, kind = 'info') { const m = { t: this.t, text, kind }; this.log.push(m); this.fire('say', m); }
  fill(l, free) { let c = 0; for (let i = 0; i < l.tubes.length; i++) if (!l.tubes[i] && this.ammo[l.type] > 0) { l.tubes[i] = 1; this.ammo[l.type]--; c++; } l.load = 0; return c; }
  left(type) { return this.launchers.reduce((s, l) => s + (l.type === type ? l.tubes.reduce((a, b) => a + b, 0) : 0), 0); }
  /** Launch platform at sea: azimuth in degrees, distance in km from the battery */
  addSite(q) { const a = q.az * D2R, e = Math.sin(a) * q.r * 1000, n = Math.cos(a) * q.r * 1000, s = { ...q, i: this.sites.length, e, n, h: 0, hp: 2, max: 2, w: mapToWorld(e, n, 6), t: 0 }; this.sites.push(s); return s; }
  moveSite(s) { const a = s.az * D2R; s.e = Math.sin(a) * s.r * 1000; s.n = Math.cos(a) * s.r * 1000; mapToWorld(s.e, s.n, 6, s.w); s.hp = s.max; s.t = this.t; }
  site(k) { return this.sites.find(s => s.k === k); }
  /** Waves that a platform can still send */
  pending(s) { return this.queue.reduce((c, w) => c + (w.from === s.k ? 1 : 0), 0); }
  spawn(w) {
    const st = w.from && this.site(w.from); if (st && st.hp <= 0) return null; const K = KINDS[w.k], R = this.R, P = this.places[w.to] || this.places.center, az = (w.az + (R() - .5) * 5) * D2R, sp = w.sp || 260, b = { e: P.e + (R() - .5) * sp, n: P.n + (R() - .5) * sp }; b.h = Math.max(0, this.height(b.e, b.n)); const r = w.r * 1000, off = (R() - .5) * (w.n > 1 ? r * .10 : 0), a = st ? { e: st.e, n: st.n } : { e: Math.sin(az) * r + Math.cos(az) * off, n: Math.cos(az) * r - Math.sin(az) * off }; let path; const pace = this.D.pace, lift = st ? 15 : 0, fly = d => (w.T || d) / pace - lift / 2;
    if (w.k === 'kometa') path = arcPath(a, b, fly(160), 72000 + R() * 16000); else if (w.k === 'gadyuka') { const A = (R() < .5 ? -1 : 1) * (2300 + R() * 1500), ph = R() * 3; path = arcPath(a, b, fly(160), 46000 + R() * 8000, u => A * Math.sin(u * 46 + ph) * bump(u, .60, .985)); } else if (w.k === 'blysk') path = glidePath(a, b, fly(135), R, !!st); else path = lowPath(a, b, K.speed * pace, w.k === 'stryzh' ? 55 : 190 + R() * 160, this.height, R);
    if (st) path = rise(path, path.T + lift / 2, lift);
    const t = this.add(w.k, path, P.key); if (w.k === 'gadyuka') t.drop = { at: path.T * .50, n: w.blips || 3 }; t.site = st || null; this.fire('spawn', t); return t;
  }
  add(k, path, to) { const T = { id: this.nextId++, k, K: KINDS[k], path, to, t0: this.t, p: { e: 0, n: 0, h: 0 }, w: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, speed: 0, state: 'fly', seen: false, blip: null, hist: [], sweeps: 0, known: false, id2: null, lock: false, q: 0, eo: 0, shots: 0, u: 0 }; this.place(T, 0); this.threats.push(T); return T; }
  place(T, t) { const o = T.p, a = T._a || (T._a = {}), b = T._b || (T._b = {}); T.path.at(t, o); mapToWorld(o.e, o.n, o.h, T.w); const d = .05; T.path.at(Math.min(T.path.T, t + d), a); mapToWorld(a.e, a.n, a.h, b); const s = Math.min(T.path.T, t + d) - t; if (s > .001) { T.v.x = (b.x - T.w.x) / s; T.v.y = (b.y - T.w.y) / s; T.v.z = (b.z - T.w.z) / s; } T.speed = Math.hypot(T.v.x, T.v.y, T.v.z); T.u = t / T.path.T; }
  where(T, time, o = {}) { T.path.at(clamp(time - T.t0, 0, T.path.T), o); return mapToWorld(o.e, o.n, o.h, {}); }
  get live() { return this.threats.filter(t => t.state === 'fly'); }
  jammed(az) { for (const [a, b, c, w] of this.m.jam || []) if (this.t > a && this.t < b) { const d = Math.abs(((az - c) % 360 + 540) % 360 - 180); if (d < w / 2) return 1 - d / w; } return 0; }
  polar(T) { const e = T.p.e + 170, n = T.p.n + 410; return { r: Math.hypot(e, n), az: (Math.atan2(e, n) / D2R + 360) % 360 }; }
  /* ---- player actions */
  setLock(T, on = !T.lock) { if (on && !T.lock) { if (this.live.filter(x => x.lock).length >= this.max) { this.say('Усі канали супроводу зайняті', 'warn'); return false; } T.lock = true; this.fire('lock', T); } else if (!on) T.lock = false; return true; }
  /** Pick the moment on the target's script that an interceptor can reach first */
  plan(T, type, L) {
    const S = SHOTS[type], P = this.tubes(L, L.tubes.findIndex(x => x)), t1 = T.t0 + T.path.T - .6, o = {}; let far = false, low = false, high = false;
    for (let t = this.t + 2.2; t < t1; t += .2) { const w = this.where(T, t, o), d = dist(w, P) * 1.035; if (flown(type, t - this.t - 1) < d) continue; if (d > S.range) { far = true; continue; } if (o.h < S.lo) { low = true; continue; } if (o.h > S.hi) { high = true; continue; } return { t, w, d, h: o.h, P }; }
    return { why: far ? 'Ціль ще задалеко' : high ? 'Ціль зависоко' : low ? 'Ціль занизько для цього типу' : 'Не встигає' };
  }
  odds(T, type) { const S = SHOTS[type], heavy = T.k === 'kometa' || T.k === 'gadyuka' || T.k === 'blysk', fit = heavy ? (type === 'berkut' ? 1 : .62) : type === 'sokil' ? 1 : .8, hard = { kometa: .97, gadyuka: .90, blysk: .84, stryzh: .97, shershen: .96, blip: 1 }[T.k]; return clamp(S.base * fit * hard * this.D.hit * (.22 + .78 * T.q), 0, .97); }
  /** key: fire from this very launcher (the one the player sits in) */
  launch(T, type, key) {
    if (this.over || !T || T.state !== 'fly') return null; if (!T.lock) { this.say('Спершу захопіть ціль на супровід', 'warn'); return null; } if (T.q < .25) { this.say('Супровід ще не налагоджено', 'warn'); return null; }
    const own = this.launchers.filter(l => l.type === type && (!key || l.key === key)), L = own.filter(l => l.up !== 0 && l.tubes.some(x => x) && this.t >= l.next).sort((a, b) => b.tubes.reduce((x, y) => x + y) - a.tubes.reduce((x, y) => x + y))[0]; if (!L) { const full = own.filter(l => l.tubes.some(x => x)); this.say(!full.length ? (own.some(l => l.load > 0) ? 'Контейнери ще заряджають' : 'Немає готових «' + SHOTS[type].name + '»') : full.every(l => l.up === 0) ? 'Спершу розгорніть пускову' : 'Пускова ще не готова', 'warn'); return null; }
    const pl = this.plan(T, type, L); if (!pl.w) { this.say(pl.why, 'warn'); return null; } const i = L.tubes.findIndex(x => x); L.tubes[i] = 0; L.next = this.t + 1.6; if (!L.tubes.some(x => x) && this.ammo[type] > 0) L.load = RELOAD;
    const up = 26, P0 = { x: pl.P.x, y: pl.P.y + up, z: pl.P.z }, M = pl.w, d = pl.d, dx = M.x - P0.x, dy = M.y - P0.y, dz = M.z - P0.z, hl = Math.hypot(dx, dz) || 1, lift = clamp(d * .16, 260, 9000), lob = Math.max(0, .16 * hl - dy * .3) * (dy / hl < .35 ? 1 : 0);
    const P1 = { x: P0.x + dx * .04, y: P0.y + lift, z: P0.z + dz * .04 }, P2 = { x: M.x - dx * .34, y: M.y - dy * .34 + lob * .8, z: M.z - dz * .34 }, B = [P0, P1, P2, M], at = u => { const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, e = u * u * u; return { x: a * P0.x + b * P1.x + c * P2.x + e * M.x, y: a * P0.y + b * P1.y + c * P2.y + e * M.y, z: a * P0.z + b * P1.z + c * P2.z + e * M.z }; }, N = 96, tab = [0]; let q = at(0); for (let k = 1; k <= N; k++) { const w = at(k / N); tab.push(tab[k - 1] + dist(w, q)); q = w; }
    const s = { id: 'П' + (this.stats.fired + 1), type, S: SHOTS[type], T, L, tube: i, t0: this.t, tm: pl.t, at, tab, len: tab[N], P: pl.P, up, w: { ...pl.P }, v: { x: 0, y: 1, z: 0 }, state: 'fly', roll: this.R(), miss: [this.R() - .5, this.R() - .5, this.R() - .5], burn: true, M: pl.w }; this.shots.push(s); this.stats.fired++; T.shots++; this.say('Пуск! «' + SHOTS[type].name + '» по цілі ' + T.id, 'own'); this.fire('launch', s); return s;
  }
  /** Distance, flight time and odds of a strike on a platform, for the consoles */
  reach(site, l) { const S = SHOTS[l.type], d = Math.hypot(site.e + 170, site.n + 410); return { d, ok: d < S.range, T: S.burn * .6 + d * (S.glide ? 1.13 : 1.24) / S.vmax, k: clamp(S.hit * this.D.hit, 0, .98) }; }
  /** Send a strike missile to a platform. key: a certain machine, otherwise the first one that is ready */
  strike(site, key, type) {
    if (this.over) return null; const no = t => { this.say(t, 'warn'); return null; }; if (!this.sites.length) return no('У цій місії немає ворожих платформ'); if (!site || site.hp <= 0) return no('Виберіть платформу на мапі'); const all = this.launchers.filter(l => l.strike && (!key || l.key === key) && (!type || l.type === type)), L = all.find(l => l.up !== 0 && l.tubes[0]);
    if (!L) return no(!all.some(l => l.tubes[0]) ? (all.some(l => l.load > 0) ? 'Ракету ще встановлюють на стіл' : 'Ударних ракет більше немає') : 'Спершу розгорніть машину'); const S = SHOTS[L.type]; if (!this.reach(site, L).ok) return no('Платформа задалеко для «' + S.name + '»');
    const P = this.tubes(L, 0), a = worldToMap(P, {}), b = { e: site.e + (this.R() - .5) * 26, n: site.n + (this.R() - .5) * 10, h: 7 }, path = strikePath(a, b, S, this.R); L.tubes[0] = 0; if (this.ammo[L.type] > 0) L.load = RELOAD2; const ok = this.lesson || this.R() < clamp(S.hit * this.D.hit, 0, .98);
    const s = { id: 'У' + (this.stats.strikes + 1), type: L.type, S, strike: true, site, L, tube: 0, t0: this.t, tm: this.t + path.T, path, P: { ...P }, w: { ...P }, v: { x: 0, y: 1, z: 0 }, state: 'fly', burn: true, ok, tx: this.t + path.T - 3.2 - this.R() * 2.4, M: { ...site.w }, az: (Math.atan2(b.e - a.e, b.n - a.n) / D2R + 360) % 360 }; this.shots.push(s); this.stats.strikes++; this.say('Пуск! «' + S.name + '» по платформі «' + site.name + '»', 'own'); this.fire('launch', s); this.fire('ignite', s); s.lit = true; return s;
  }
  stepStrike(s, now) {
    const a = s._a || (s._a = {}), t = now - s.t0; this.posShot(s, now, s.w); this.posShot(s, Math.min(now + .05, s.tm), a); const d = Math.min(now + .05, s.tm) - now; if (d > .004) { s.v.x = (a.x - s.w.x) / d; s.v.y = (a.y - s.w.y) / d; s.v.z = (a.z - s.w.z) / d; } if (Math.hypot(s.v.x, s.v.y, s.v.z) < 2) { s.v.x = 0; s.v.y = 2; s.v.z = 0; } s.burn = t < s.S.burn; if (s.S.sep && !s.sep && t > s.S.sep) { s.sep = true; this.fire('sep', s); }
    if (!s.ok && now >= s.tx) { s.state = 'miss'; s.off = true; this.say('Оборона «' + s.site.name + '» збила «' + s.S.name + '»', 'warn'); this.fire('selfd', s); return; }
    if (now >= s.tm) { s.state = 'hit'; const q = s.site; if (q.hp > 0) { q.hp--; q.t = now; if (q.hp > 0) { this.score += 300; let c = 0; for (const w of this.queue) if (w.from === q.k) { w.t += 30; c++; } if (c) this.queue.sort((x, y) => x.t - y.t); this.say('Влучання в платформу «' + q.name + '»' + (c ? '. Пуски затримано на пів хвилини' : ''), 'good'); } else { const n = this.pending(q); this.queue = this.queue.filter(w => w.from !== q.k); this.stats.total -= n; this.stats.sunk++; this.score += 700 + n * 60; this.say('Платформу «' + q.name + '» потоплено' + (n ? ', зірвано пусків: ' + n : ''), 'good'); } } this.fire('strike', s, q); }
  }
  posShot(s, time, o) {
    if (s.strike) { const m = s._m || (s._m = {}); s.path.at(time - s.t0, m); return mapToWorld(m.e, m.n, m.h, o); }
    const t = time - s.t0; if (t < 1) { const k = 1 - Math.pow(1 - t, 2.2); o.x = s.P.x; o.y = s.P.y + s.up * k; o.z = s.P.z; return o; } const full = flown(s.type, s.tm - s.t0 - 1), f = flown(s.type, t - 1) / full * s.len; let i = 0, j = 96; while (j - i > 1) { const m = (i + j) >> 1; if (s.tab[m] <= f) i = m; else j = m; } const u = (i + clamp((f - s.tab[i]) / Math.max(1e-6, s.tab[i + 1] - s.tab[i]), 0, 1.6)) / 96, w = s.at(Math.min(u, 1.03)); o.x = w.x; o.y = w.y; o.z = w.z; if (s.dev) { const k = smooth(s.tm - 2.2, s.tm, time) * s.dev; o.x += s.miss[0] * k; o.y += s.miss[1] * k; o.z += s.miss[2] * k; } return o;
  }
  /* ---- one step of the rules */
  step(dt) {
    if (dt <= 0) return; this.t += dt; const now = this.t; while (this.queue.length && this.queue[0].t <= now) this.spawn(this.queue.shift());
    const s0 = this.sweep, s1 = this.sweep = (s0 + dt * 125) % 360, jam = this.m.jam || [];
    for (const T of this.threats) {
      if (T.state !== 'fly') continue; const t = now - T.t0; if (t >= T.path.T) { this.impact(T); continue; } this.place(T, t);
      if (T.drop && t > T.drop.at) { for (let i = 0; i < T.drop.n; i++) this.blip(T); T.drop = null; this.fire('drop', T); }
      if (T.k === 'blip' && T.p.h < 19000 && T.u > .5) { T.state = 'gone'; this.fire('burn', T); continue; }
      const c = this.polar(T), hor = 4120 * (Math.sqrt(12) + Math.sqrt(Math.max(0, T.p.h))), J = this.jammed(c.az), vis = c.r < T.K.seen * (1 - .75 * J) && c.r < hor, pass = s1 >= s0 ? c.az > s0 && c.az <= s1 : c.az > s0 || c.az <= s1;
      if (pass) { if (vis) { T.sweeps++; T.blip = { e: T.p.e, n: T.p.n, h: T.p.h, t: now, r: c.r, az: c.az }; T.hist.push([T.p.e, T.p.n]); if (T.hist.length > 14) T.hist.shift(); if (!T.seen) { T.seen = true; this.fire('seen', T); } if (T.sweeps > 5) T.id2 = T.k === 'blip' ? 'Маневрова' : T.K.cls; } else if (T.blip && now - T.blip.t > 9 && !T.eo) { T.seen = false; if (T.lock && T.q < .05) T.lock = false; } }
      const eo = T.eo > 0, rate = 1 / (T.K.lockT * this.D.lock); T.q = clamp(T.q + (T.lock ? (eo ? rate * 1.7 : vis ? rate * (1 - J) : -.12) : -.25) * dt, 0, eo ? 1 : 1 - .55 * J - .10); if (T.eo > 0) { T.eoT = (T.eoT || 0) + dt; T.seen = true; if (T.eoT > 1.6 && !T.known) { T.known = true; T.id2 = T.K.cls; this.say('ОЕС: ціль ' + T.id + ' — ' + (T.k === 'blip' ? 'хибна мітка' : '«' + T.K.name + '»'), T.k === 'blip' ? 'info' : 'own'); this.fire('known', T); } } T.eo = Math.max(0, T.eo - dt);
    }
    for (const s of this.shots) {
      if (s.state !== 'fly') continue; if (s.strike) { this.stepStrike(s, now); continue; } const t = now - s.t0, T = s.T, a = s._a || (s._a = {}); if (s.odds === undefined && now > s.tm - 2.2) { s.odds = this.odds(T, s.type); s.ok = s.roll < s.odds && T.state === 'fly'; if (!s.ok) { const m = Math.hypot(...s.miss) || 1; s.dev = (90 + 160 * Math.abs(s.miss[0])) / m; } }
      this.posShot(s, now, s.w); this.posShot(s, now + .04, a); s.v.x = (a.x - s.w.x) / .04; s.v.y = (a.y - s.w.y) / .04; s.v.z = (a.z - s.w.z) / .04; s.burn = t > 1 && t < 1 + s.S.burn; if (!s.lit && t > 1) { s.lit = true; this.fire('ignite', s); }
      if (now >= s.tm) { if (s.ok && T.state === 'fly') { s.state = 'hit'; this.kill(T, s); } else { s.state = 'miss'; T.shots--; this.fire('selfd', s); if (T.state === 'fly') this.say('Промах по цілі ' + T.id, 'warn'); } } else if (T.state !== 'fly' && now < s.tm - .3 && !s.off) { s.off = now + 1.2; } if (s.off && now > s.off && s.state === 'fly') { s.state = 'miss'; this.fire('selfd', s); }
    }
    for (const l of this.launchers) if (l.load > 0) { l.load -= dt; if (l.load <= 0) { this.fill(l); this.say(l.name + ' заряджено', 'own'); this.fire('reload', l); } }
    if (this.auto) this.robot(); const dead = this.places.center.hp <= 0 || this.places.battery.hp <= 0; if (!this.over && !this.lesson && (dead || (!this.queue.length && !this.live.some(t => t.k !== 'blip') && !this.shots.some(s => s.state === 'fly') && !this.unfinished(dt)))) { this.end += dt; if (this.end > 4) this.finish(dead); } else this.end = 0;
  }
  blip(T) { const R = this.R, P = T.path, t0 = this.t - T.t0, e0 = {}, dx = (R() - .5) * 5200, dy = (R() - .5) * 5200, base = { e: 0, n: 0, h: 0 }; P.at(t0, e0); const a = { ...e0 }, end = {}; P.at(P.T, end); const Tq = P.T - t0, vh = (() => { const b = {}; P.at(t0 + .5, b); return (b.h - e0.h) / .5; })(), slow = 1 + R() * .05; const b = this.add('blip', { T: Tq * slow, at(t, o) { const u = clamp(t / (Tq * slow), 0, 1); o.e = lerp(a.e, end.e, u) + dx * smooth(0, .5, u); o.n = lerp(a.n, end.n, u) + dy * smooth(0, .5, u); o.h = a.h + vh * t * (1 - u) + (end.h - a.h) * u * u; return o; } }, T.to); b.known = false; b.seen = T.seen; b.parent = T.id; b.sweeps = T.sweeps; b.id2 = T.id2; return b; }
  kill(T, s) { T.state = 'dead'; T.lock = false; const left = 1 - T.u; if (T.k === 'blip') { this.stats.wasted++; this.say('Збито хибну мітку ' + T.id, 'warn'); } else { this.stats.killed++; this.score += Math.round(T.K.points * (1 + left)); this.say('Ціль ' + T.id + ' знищено', 'good'); } this.fire('kill', T, s); }
  impact(T) { T.state = 'hit'; T.lock = false; this.place(T, T.path.T); if (T.k === 'blip') { T.state = 'gone'; return; } this.stats.leaked++; const p = this.places[T.to]; p.hp = Math.max(0, p.hp - T.K.damage * (T.to === 'battery' ? 1.2 : 1)); this.score -= Math.round(T.K.points * .6); this.say('Влучання: ' + p.name + ', цілість ' + Math.round(p.hp) + ' %', 'bad'); this.fire('impact', T, p); }
  /** After the last wave there is still time to sink the platforms, as long as strike missiles are left */
  unfinished(dt) {
    if (this.m.goal !== 'sites' || !this.sites.some(s => s.hp > 0)) return false; if (!this.launchers.some(l => l.strike && (l.tubes[0] || l.load > 0) && !(l.veh && !l.veh.alive))) return false;
    if (!this.quiet) this.say('Нальоти вичерпано. Потопіть решту платформ', 'warn'); this.quiet = (this.quiet || 0) + dt; return this.quiet < 260;
  }
  get integrity() { let a = 0, b = 0; for (const k in this.places) { a += this.places[k].hp; b += this.places[k].max; } return a / b; }
  finish(dead) { const q = this.integrity, k = this.stats.total ? this.stats.killed / this.stats.total : 1, left = this.m.goal === 'sites' ? this.sites.filter(s => s.hp > 0).length : 0; this.over = { win: !dead && q > .55 && !left, q, k, left, score: Math.max(0, this.score + Math.round(q * 400)), grade: dead ? 'Г' : left ? (left < this.sites.length && q > .55 ? 'В' : 'Г') : q > .985 && k > .98 ? 'А+' : q > .92 && k > .79 ? 'А' : q > .8 && k > .49 ? 'Б' : q > .55 ? 'В' : 'Г' }; this.fire('over', this.over); }
  /** Automatic crew: used for the demo and by players who prefer to watch */
  robot() {
    if (this.t < (this._r || 0)) return; this._r = this.t + .4;
    // strike the platform that still has the most launches left, one missile after another
    if (this.sites.length && this.t > (this._s || 4)) { const l = this.launchers.find(l => l.strike && l.up !== 0 && l.tubes[0]), fly = q => this.shots.filter(s => s.strike && s.site === q && s.state === 'fly').length, q = l && this.sites.filter(x => x.hp > fly(x) && (this.pending(x) || this.m.goal)).sort((x, y) => this.pending(y) - this.pending(x))[0]; if (q) { this.strike(q, l.key); this._s = this.t + 14; } }
    const L = this.live.filter(T => T.seen && !(T.known && T.k === 'blip')).sort((a, b) => (a.path.T - (this.t - a.t0)) - (b.path.T - (this.t - b.t0)));
    for (const T of L) { if (!T.lock) { if (L.filter(x => x.lock).length < this.max) this.setLock(T, true); continue; } const need = T.k === 'blysk' && T.u > .5 ? 2 : 1; if (T.q > .72 && this.shots.filter(s => s.T === T && s.state === 'fly').length < need) { const heavy = T.k === 'kometa' || T.k === 'gadyuka' || T.k === 'blysk' || T.k === 'blip', o = heavy ? ['berkut', 'sokil'] : ['sokil', 'berkut']; for (const ty of o) { const l = this.launchers.find(l => l.type === ty && l.up !== 0 && l.tubes.some(x => x) && this.t >= l.next); if (l && this.plan(T, ty, l).w) { this.launch(T, ty); return; } } } }
  }
}
