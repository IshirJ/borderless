// PICS - on a phone the photographed surfaces come from assets/pics/ as ASTC: the graphics chip reads them as they are, at a sixth to a ninth of the memory,
// and nothing is unpacked on the way in. A laptop, or a phone whose chip cannot read them, uses the ordinary pictures instead. Made by tools/build-pics.mjs.
import * as THREE from 'three';

const BASE = './assets/pics/'; let loader = null;
/** once, before anything is loaded */
export async function startPics(renderer, phone) {
  if (!phone || !renderer.extensions.has('WEBGL_compressed_texture_astc')) return;
  if (!navigator.onLine && !(await globalThis.caches?.match(new URL(BASE + 'sky.ktx2', location.href).href).catch(() => null))) return;      // no internet, and this device kept the ordinary pictures (an iPad says it is a Mac)
  try { const { KTX2Loader } = await import('three/addons/loaders/KTX2Loader.js'); loader = new KTX2Loader().detectSupport(renderer); } catch (e) { console.warn('compressed pictures unavailable', e?.message || e); }
}
export const hasPics = () => !!loader;
/** our own copy of a picture goes once the graphics chip has it */
function drop() { for (const m of this.mipmaps) m.data = null; }
/** layers: how many pictures are stacked in the file */
export async function pic(name, { srgb = false, layers = 0, repeat = true, aniso = 8 } = {}) {
  let t = await loader.loadAsync(BASE + name + '.ktx2');
  if (layers) t = new THREE.CompressedArrayTexture(t.mipmaps, t.image.width, t.image.height, layers, t.format, t.type);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = t.mipmaps.length > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.name = name; t.onUpdate = drop; t.needsUpdate = true; return t;
}
/** a stack of surfaces for the city's shader: colour, relief, and the average colour of each */
export async function stack(name, layers) {
  const [d, n, mean] = await Promise.all([pic(name + '_d', { srgb: true, layers }), pic(name + '_n', { layers }), fetch(BASE + name + '.json').then((r) => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); })]);
  return { d, n, mean: mean.map((m) => new THREE.Vector3(...m)) };
}
