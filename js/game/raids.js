// Raid generator for the endless watch, the editor and the scene behind the menu.
import { WEATHER } from './data.js';
export const REACH = { shershen: 12, stryzh: 55, kometa: 250, gadyuka: 250, blysk: 255 };
export const FLIGHT = { kometa: 160, gadyuka: 160, blysk: 135 };
const COST = { shershen: .8, stryzh: 1.4, kometa: 2.2, gadyuka: 3.2, blysk: 3.8 }, TO = ['center', 'port', 'power', 'oil', 'field'], pick = a => a[Math.random() * a.length | 0];
/** A group of waves worth about `power` points, starting at time t */
export function raid(power, t, sites) {
  const out = []; let left = power, at = t; const pool = power < 3 ? ['shershen', 'stryzh'] : power < 5 ? ['shershen', 'stryzh', 'kometa'] : ['shershen', 'stryzh', 'kometa', 'gadyuka', 'blysk'];
  while (left > .7 && out.length < 9) { const k = pick(pool.filter(x => COST[x] <= left + .4)) || 'shershen', n = k === 'shershen' ? Math.min(6, 2 + (Math.random() * left | 0)) : k === 'stryzh' ? Math.min(4, 1 + (Math.random() * left / 2 | 0)) : 1 + (Math.random() < left / 14 ? 1 : 0); left -= COST[k] * (k === 'shershen' ? n * .5 : n); out.push({ t: at, k, n, gap: 5, sea: Math.random() < .7, az: Math.round(262 + Math.random() * 118) % 360, r: REACH[k] + Math.random() * 6, to: pick(TO), T: FLIGHT[k] && FLIGHT[k] + Math.random() * 14, blips: 3, sp: k === 'shershen' ? 800 : 260 }); at += 14 + Math.random() * 22; }
  // part of the heavy missiles comes from the platforms that are still afloat
  if (sites && sites.length) for (const w of out) if (w.sea && FLIGHT[w.k]) { const s = pick(sites); w.from = s.k; w.az = s.az; w.r = s.r; }
  return out;
}
export const endless = () => ({ id: 'endless', name: 'Нескінченна вахта', sub: 'Без кінця', endless: true, env: WEATHER[pick(['morning', 'sunset', 'night', 'dawn', 'clear'])], brief: 'Нальоти йдуть один за одним, і кожен наступний сильніший. Між хвилями підвозять ракети. Протримайтеся якомога довше.', waves: raid(2, 6), sites: [{ k: 'a', name: 'Риф', az: 300 + Math.random() * 18, r: 130 + Math.random() * 60 }, { k: 'b', name: 'Гряда', az: 270 + Math.random() * 20, r: 140 + Math.random() * 60 }], ammo: { berkut: 12, sokil: 28, stozhar: 2, perel: 1 } });
export const attract = env => ({ id: 'attract', name: '', env, goal: 'sites', sites: [{ k: 'a', name: 'Риф', az: 306, r: 170 }, { k: 'b', name: 'Гряда', az: 286, r: 150 }], waves: [{ t: 0, k: 'blysk', az: 306, r: 255, to: 'port', T: 135 }, { t: 0, k: 'kometa', az: 338, r: 250, to: 'center', T: 150 }, { t: 24, k: 'stryzh', az: 284, r: 50, to: 'oil', n: 2, gap: 9 }, { t: 70, k: 'gadyuka', az: 326, r: 250, to: 'power', T: 155, blips: 3 }, { t: 95, k: 'blysk', az: 318, r: 255, to: 'port', T: 130 }, { t: 150, k: 'kometa', az: 345, r: 250, to: 'oil', T: 150, n: 2, gap: 6 }, { t: 200, k: 'stryzh', az: 290, r: 52, to: 'center', n: 2, gap: 8 }, { t: 240, k: 'blysk', az: 300, r: 255, to: 'power', T: 132 }], ammo: { berkut: 60, sokil: 60, stozhar: 4, perel: 4 } });
