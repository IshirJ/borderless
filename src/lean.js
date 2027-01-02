import * as THREE from 'three';
// LEAN - keeps a phone within its memory. iOS closes a page without a word when it holds too much, so what the graphics chip has is not kept twice.
const Empty = new Map(), none = (a) => { const T = a.constructor; if (!Empty.has(T)) Empty.set(T, new T(0)); return Empty.get(T); };
function drop() { this.array = none(this.array); }

/** still geometry: forget our own copy once it has been uploaded */
export function letGo(geo) { if (!geo.boundingSphere) geo.computeBoundingSphere(); for (const k in geo.attributes) { const a = geo.attributes[k]; if (a.isBufferAttribute && !a.isInstancedBufferAttribute) a.onUpload(drop); } geo.index?.onUpload(drop); return geo; }

/** a data texture that never changes: the same */
export function letGoTexture(t) { const was = t.onUpdate; t.onUpdate = (x) => { was?.(x); t.image.data = null; }; return t; }

/** draw a picture smaller before it goes to the graphics chip */
export function shrink(t, max) {
  const im = t.image, k = max / Math.max(im.width, im.height); if (k >= 1) return t;
  const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; im.close?.(); return t;
}

/** three.js draws every shadow with one shared material, and looks its program up again each time an instanced, batched, jointed or plain object follows another
    kind: dozens of times a frame. One material for each kind asks only once. */
const depths = {};
function ownDepth(o) {
  const m = o.material; if (!o.isMesh || !o.castShadow || o.customDepthMaterial || !m || Array.isArray(m) || m.alphaTest > 0 || m.alphaToCoverage || m.displacementMap) return;
  const k = o.isBatchedMesh ? (o._colorsTexture ? 'batchC' : 'batch') : o.isInstancedMesh ? (o.instanceColor ? 'instC' : 'inst') : o.isSkinnedMesh ? 'skin' + (o.geometry.morphAttributes.position?.length || 0) : ''; if (k) o.customDepthMaterial = depths[k] ||= new THREE.MeshDepthMaterial();
}

/** Pictures drawn or loaded here are copied to the graphics chip and then never read again, yet Safari keeps each canvas in graphics memory as well: let those go.
    A picture that is redrawn while you play says so with texture.userData.live. */
export function settle(renderer, root) {
  const by = new Map(), seen = new Set(), look = (t) => {
    if (!t?.isTexture || seen.has(t)) return; seen.add(t); const d = t.source?.data; if (!d || t.isRenderTargetTexture || t.isDataTexture || t.isCompressedTexture || Array.isArray(d) || !(d instanceof HTMLCanvasElement || d instanceof HTMLImageElement || (globalThis.ImageBitmap && d instanceof ImageBitmap))) return;
    let e = by.get(d); if (!e) by.set(d, e = { ok: true, src: new Set() }); e.src.add(t.source); if (t.userData.live || d.isConnected || renderer.properties.get(t).__version !== t.version) e.ok = false;
  };
  root.traverse((o) => { ownDepth(o); for (const m of [].concat(o.material || [])) { for (const k in m) look(m[k]); for (const k in m.uniforms) look(m.uniforms[k]?.value); } });
  for (const [d, e] of by) if (e.ok) { for (const s of e.src) s.data = null; if (d instanceof HTMLCanvasElement) d.width = d.height = 0; else d.close?.(); }
}

/** the sun's shadow map is a depth picture; three.js hangs a full colour picture on it that nobody reads. The smallest kind does. */
export function smallShadow(renderer, light) {
  const s = light.shadow, f = s.getFrameExtents(), w = s.mapSize.x * f.x, h = s.mapSize.y * f.y, d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; d.name = light.name + '.shadowMap';
  s.map = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d }); renderer.initRenderTarget(s.map);      // made at once: pictures are drawn before the first shadow is
}

/* Was the page closed while it was running? Then the next start is a lighter one. The count goes back to nothing after half a minute of play, or when the page is left in the normal way. */
const KEY = 'lowtide.boot'; let falls = 0;
try { falls = +localStorage.getItem(KEY) || 0; localStorage.setItem(KEY, falls + 1); } catch { /* private window: no memory of last time */ }
const calm = () => { try { localStorage.removeItem(KEY); } catch { /* same */ } };
/* what the game was doing when the phone closed it: kept every second, shown on the title at the next start, gone after a normal end */
const LAST = 'lowtide.last'; const AT = LAST + '.at'; let last = '', back = null, kept = false; try { last = localStorage.getItem(LAST) || ''; back = last && JSON.parse(localStorage.getItem(AT) || 'null'); } catch { /* same */ }
const left = () => { if (kept) return; try { localStorage.removeItem(LAST); localStorage.removeItem(AT); } catch { /* same */ } }; globalThis.addEventListener?.('pagehide', left); globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden) left(); });
export const boot = { falls, calm, last, /** where that was: { id, x, z } */ back, now: '', at: null, /** a few words on what is going on now, and the place */ note(t, at = null) { this.now = t; this.at = at; try { localStorage.setItem(LAST, t); if (at) localStorage.setItem(AT, JSON.stringify(at)); else localStorage.removeItem(AT); } catch { /* same */ } }, /** this end is not a normal one: keep the note */ keep() { kept = true; } };
globalThis.addEventListener?.('pagehide', calm);
