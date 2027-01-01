// Asset loading with progress, plus a small 16-bit PNG reader for elevation grids.
import { THREE } from './common.js';
export const progress = { total: 0, done: 0, label: '', cb: null };
const SIZES = {};
export function expect(sizes) { for (const k in sizes) { SIZES[k] = sizes[k]; progress.total += sizes[k]; } }
function bump(n) { progress.done += n; progress.cb && progress.cb(Math.min(1, progress.done / Math.max(1, progress.total)), progress.label); }
export async function bytes(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('Не вдалося завантажити ' + url + ' (' + r.status + ')');
  const known = SIZES[url] || 0; if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); bump(known); return b; }
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); if (n < known) bump(Math.min(value.length, known - n)); n += value.length; }
  if (n < known) bump(known - n);
  const o = new Uint8Array(n); let p = 0; for (const c of parts) { o.set(c, p); p += c.length; } return o;
}
export async function json(url) { return JSON.parse(new TextDecoder().decode(await bytes(url))); }
export async function image(url, max = 0) {
  const b = new Blob([await bytes(url)], { type: url.endsWith('.png') ? 'image/png' : url.endsWith('.jpg') ? 'image/jpeg' : 'image/webp' });
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' };
  try {
    if (max) { const t = await createImageBitmap(b, o); if (t.width <= max) return t; const h = Math.round(t.height * max / t.width); const s = await createImageBitmap(t, { ...o, resizeWidth: max, resizeHeight: h, resizeQuality: 'high' }); t.close(); return s; }
    return await createImageBitmap(b, o);
  } catch (e) { const im = new Image(); im.src = URL.createObjectURL(b); await im.decode(); return im; }
}
export async function texture(url, o = {}) {
  const im = await image(url, o.max || 0), t = new THREE.Texture(im);
  t.flipY = false; t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = o.mip !== false; t.anisotropy = o.aniso || 1; t.needsUpdate = true; return t;
}
async function inflate(u8) { const ds = new DecompressionStream('deflate'); const w = ds.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(ds.readable).arrayBuffer()); }
/** 16-bit greyscale PNG -> { w, h, data: Uint16Array } without going through a canvas */
export async function png16(url) {
  const b = await bytes(url), dv = new DataView(b.buffer); let p = 8, w = 0, h = 0; const idat = [];
  while (p < b.length) { const n = dv.getUint32(p), t = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]); if (t === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); } else if (t === 'IDAT') idat.push(b.subarray(p + 8, p + 8 + n)); p += 12 + n; }
  let n = 0; for (const c of idat) n += c.length; const z = new Uint8Array(n); n = 0; for (const c of idat) { z.set(c, n); n += c.length; }
  const raw = await inflate(z), bw = w * 2, out = new Uint16Array(w * h); let prev = new Uint8Array(bw), cur = new Uint8Array(bw);
  for (let y = 0; y < h; y++) {
    const o = y * (bw + 1), f = raw[o];
    for (let i = 0; i < bw; i++) {
      const a = i > 1 ? cur[i - 2] : 0, u = prev[i], c = i > 1 ? prev[i - 2] : 0; let v = raw[o + 1 + i];
      if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      cur[i] = v;
    }
    const r = y * w; for (let x = 0; x < w; x++) out[r + x] = cur[2 * x] << 8 | cur[2 * x + 1];
    const t = prev; prev = cur; cur = t;
  }
  return { w, h, data: out };
}
/** Binary data stored as an 8-bit greyscale PNG: first four bytes hold the length */
export async function pngBytes(url) {
  const b = await bytes(url), dv = new DataView(b.buffer); let p = 8, w = 0, h = 0; const idat = [];
  while (p < b.length) { const n = dv.getUint32(p), t = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]); if (t === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); } else if (t === 'IDAT') idat.push(b.subarray(p + 8, p + 8 + n)); p += 12 + n; }
  let n = 0; for (const c of idat) n += c.length; const z = new Uint8Array(n); n = 0; for (const c of idat) { z.set(c, n); n += c.length; }
  const raw = await inflate(z), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const o = y * (w + 1), f = raw[o], r = y * w;
    for (let i = 0; i < w; i++) { const a = i ? out[r + i - 1] : 0, u = y ? out[r - w + i] : 0, c = i && y ? out[r - w + i - 1] : 0; let v = raw[o + 1 + i]; if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; } out[r + i] = v; }
  }
  const len = out[0] | out[1] << 8 | out[2] << 16 | out[3] << 24; return out.slice(4, 4 + len);
}
