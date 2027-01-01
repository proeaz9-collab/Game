// Tiny DOM helpers and number formatting in Ukrainian style.
export const $ = (s, r = document) => r.querySelector(s);
export function h(tag, attrs = {}, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const k in attrs) { const v = attrs[k]; if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c); return e;
}
export const setText = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } };
export const setClass = (e, c, on) => { const k = '_c' + c; if (e[k] !== !!on) { e[k] = !!on; e.classList.toggle(c, !!on); } };
export const num = (v, d = 0) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d).replace('.', ',');
export const km = m => m >= 100000 ? num(m / 1000) : num(m / 1000, 1);
export const clock = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const store = { get(k, d) { try { const v = localStorage.getItem('shchyt.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('shchyt.' + k, JSON.stringify(v)); } catch (e) { /* storage may be blocked */ } } };
export const MONO = '"IBM Plex Mono", ui-monospace, monospace', SANS = '"Fira Sans Condensed", "Arial Narrow", Arial, sans-serif';
export const C = { text: '#dde4e6', dim: '#8d9ba1', own: '#7db4d3', foe: '#e8745a', good: '#8cbf8f', warn: '#d8b566', line: 'rgba(200,220,228,.16)' };
/** Remembers where labels already are, so that new ones do not cover them */
export class Tidy {
  constructor() { this.r = []; }
  take(x, y, w, h) { this.r.push([x, y, x + w, y + h]); }
  free(x, y, w, h) { return !this.r.some(q => x < q[2] && x + w > q[0] && y < q[3] && y + h > q[1]); }
  /** First free place around a mark: right, left, below, above. Returns { x, y, al } for the text, or null */
  spot(px, py, gap, w, h, W = 1e9) {
    for (const [s, dy] of [[1, 0], [-1, 0], [1, h * .95], [-1, h * .95], [1, -h * .95], [-1, -h * .95], [1, h * 1.9], [-1, h * 1.9], [1, -h * 1.9]]) { const x = s > 0 ? px + gap : px - gap - w, y = py - h / 2 + dy; if (x < 0 || x + w > W || !this.free(x, y, w, h)) continue; this.take(x, y, w, h); return { x: s > 0 ? x : x + w, y: py + dy, al: s > 0 ? 'left' : 'right' }; }
    return null;
  }
}
/** Fit a 2D canvas to its CSS box; returns the context scaled to CSS pixels */
export function fit(cv) { const r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * d)), h2 = Math.max(1, Math.round(r.height * d)); if (cv.width !== w || cv.height !== h2) { cv.width = w; cv.height = h2; } const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); return { x, w: r.width, h: r.height }; }
