// PACK - detail you are not near is kept squeezed. A part of a city (its walls, its paint, its street furniture) is stored as one small compressed
// block, opened when you come close and let go again when you leave. Nothing is lost: it is the same geometry every time.
import * as THREE from 'three';

/** a list that grows in place: half the memory of a plain array while a city is being built, and none after */
export class List {
  constructor(T = Float32Array, by = 1) { this.T = T; this.by = by; this.a = new T(96); this.n = 0; }
/** room for n more; returns where they start. Small boxes and walls are written straight in: millions of little lists per city were a third of the work */
  more(n) { const at = this.n, to = at + n; if (to > this.a.length) { const b = new this.T(Math.max(this.a.length * 2, to)); b.set(this.a.subarray(0, at)); this.a = b; } this.n = to; return at; }
  push() { const m = arguments.length, by = this.by; let o = this.more(m); const a = this.a; if (by === 1) for (let i = 0; i < m; i++) a[o++] = arguments[i]; else for (let i = 0; i < m; i++) a[o++] = Math.max(-by, Math.min(by, Math.round(arguments[i] * by))); return this.n; }
  get length() { return this.n; }
  set length(n) { this.n = n; if (!n) this.a = new this.T(0); }
  view() { return this.a.subarray(0, this.n); }
}
export const store = () => ({ p: new List(), n: new List(Int8Array, 127), c: new List(Uint8Array, 255), f: new List(), s: new List(), i: new List(Uint32Array), k: new List(Uint8Array) });      // k: which building a corner belongs to

const can = typeof CompressionStream === 'function';
const pipe = async (data, S) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(S)).arrayBuffer());

/** store -> { bytes, verts, idx, far (has window data), centre, radius }. Empties the store at once */
export function flatten(g) {
  const nv = g.p.length / 3, ni = g.i.length, wide = nv > 65535, far = g.f.length > 0, size = nv * (12 + 4 + 4 + (far ? 24 : 0)) + ni * (wide ? 4 : 2), buf = new ArrayBuffer((size + 7) & ~7); let o = 0;
  const P = g.p.view(), N = g.n.view(), C = g.c.view(); new Float32Array(buf, o, nv * 3).set(P); o += nv * 12;
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
  const n8 = new Int8Array(buf, o, nv * 4); o += nv * 4; const c8 = new Uint8Array(buf, o, nv * 4); o += nv * 4;
  const K = g.k.view(); for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) { n8[i * 4 + k] = N[i * 3 + k]; c8[i * 4 + k] = C[i * 3 + k]; } c8[i * 4 + 3] = K[i] || 0; }
  if (far) { new Float32Array(buf, o, nv * 4).set(g.f.view()); o += nv * 16; const h = new Uint16Array(buf, o, nv * 4), S = g.s.view(); o += nv * 8; for (let i = 0; i < S.length; i++) h[i] = THREE.DataUtils.toHalfFloat(S[i]); }
  (wide ? new Uint32Array(buf, o, ni) : new Uint16Array(buf, o, ni)).set(g.i.view()); for (const k in g) g[k].length = 0;
  return { raw: new Uint8Array(buf), nv, ni, wide, far, c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 };
}
// The browser squeezes and opens on the page's own thread, in one go: up to 14 ms while a city is being built. So two helpers do it beside the page,
// one to squeeze and one to open; the squeezed and opened bytes are handed back without being copied. Where a helper cannot be started, the page does it itself.
const HELP = `onmessage=async(e)=>{const{k,d,zip}=e.data;try{const out=await new Response(new Blob([d]).stream().pipeThrough(new(zip?CompressionStream:DecompressionStream)('deflate-raw'))).arrayBuffer();postMessage({k,out},[out])}catch(x){postMessage({k,bad:String(x)})}}`;
function helper(zip) {
  let w = null, dead = typeof Worker !== 'function', calls = 0; const waits = new Map();
  const fail = () => { dead = true; for (const p of waits.values()) p.no(new Error('packing helper')); waits.clear(); w?.terminate(); w = null; };
  /** -> the bytes, or null if the page has to do it */
  return (d) => {
    if (dead) return Promise.resolve(null);
    if (!w) { try { w = new Worker(URL.createObjectURL(new Blob([HELP], { type: 'text/javascript' }))); } catch { dead = true; return Promise.resolve(null); } w.onerror = fail; w.onmessage = ({ data }) => { const p = waits.get(data.k); waits.delete(data.k); if (data.bad) p?.no(new Error(data.bad)); else p?.ok(new Uint8Array(data.out)); }; }
    const k = ++calls; return new Promise((ok, no) => { waits.set(k, { ok, no }); w.postMessage({ k, d, zip }); }).catch((e) => { console.warn('pack', e.message); return null; });
  };
}
const squeezer = helper(true), opener = helper(false);
export async function squeeze(q) { if (can) { q.zip = await squeezer(q.raw) || await pipe(q.raw, new CompressionStream('deflate-raw')); q.raw = null; } return q; }

/** { ... } -> geometry; the squeezed block stays for next time */
export async function open(q) {
  if (q.raw) return build(q, q.raw);
  const job = opener.works ? opener.ask(q.zip) : null; if (job) { try { return build(q, await job); } catch (e) { console.warn('pack', e.message); } }
  return build(q, await pipe(q.zip, new DecompressionStream('deflate-raw')));
}
export function build(q, raw = q.raw) {
  const b = raw.buffer, g = new THREE.BufferGeometry(), { nv, ni } = q; let o = 0; const at = (T, n, size, norm) => { const a = new THREE.BufferAttribute(new T(b, o, nv * n), size, norm); o += nv * n * T.BYTES_PER_ELEMENT; return a; };
  g.setAttribute('position', at(Float32Array, 3, 3)); g.setAttribute('normal', at(Int8Array, 4, 4, true)); g.setAttribute('color', at(Uint8Array, 4, 4, true)); if (q.far) { g.setAttribute('aF', at(Float32Array, 4, 4)); const h = new Uint16Array(b, o, nv * 4); o += nv * 8; g.setAttribute('aS', new THREE.BufferAttribute(typeof Float16Array === 'function' ? new Float16Array(h.buffer, h.byteOffset, h.length) : Float32Array.from(h, THREE.DataUtils.fromHalfFloat), 4)); }
  g.setIndex(new THREE.BufferAttribute(q.wide ? new Uint32Array(b, o, ni) : new Uint16Array(b, o, ni), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...q.c), q.r); return g;
}
