// WILDCOATS - the colours each kind comes in: [first colour, second colour, pattern on?]. Bytes as the meshes want them: square roots of linear light.
import * as THREE from 'three';
const C = new THREE.Color(), dye = (h) => { C.set(h); return [C.r, C.g, C.b].map((v) => Math.round(Math.sqrt(v) * 255)); }, coat = ([a, b, p = 1]) => Uint8Array.from([...dye(a), p ? 255 : 0, ...dye(b), 90]);
export const COATS = Object.fromEntries(Object.entries({
  dog: [['#c08a4c', '#e6cfa4'], ['#1d1a19', '#2c2624'], ['#4a3528', '#5f4636'], ['#e3d8c4', '#f0e9dc'], ['#8a5a34', '#eee6da']],
  shepherd: [['#a8763f', '#1e1a18'], ['#8f8a82', '#2a2a2c'], ['#b9895a', '#3a2a20']],
  cat: [['#8a7a66', '#d8cdbc'], ['#c07a3a', '#efe2cf'], ['#211f20', '#242223', 0], ['#77787a', '#dcdcd8'], ['#e9e4da', '#f4f1ea', 0]],
  fox: [['#8f5534', '#e9e0d2'], ['#7f4c30', '#e3d9c8']], rabbit: [['#8d7658', '#e2d8c6'], ['#6f6252', '#d6cdbd']], squirrel: [['#7d7468', '#e6e0d4'], ['#8a4a26', '#eadfcd']],
  deer: [['#8f6c4a', '#eadfca'], ['#7f5c40', '#e6dac4'], ['#9a7650', '#efe4d0']], horse: [['#523524', '#171110'], ['#5c3d2b', '#2a1b14'], ['#2a1d17', '#120e0d'], ['#a79f95', '#5b5650'], ['#b98d55', '#e6d8bb']],
  cow: [['#efeae0', '#1d1a19'], ['#74492f', '#ece4d6'], ['#f0e9dc', '#6b4630']], zebu: [['#d8d2c6', '#efebe2'], ['#8f8a84', '#c9c4ba'], ['#9a6a44', '#c9a684']],
  camel: [['#b98d5e', '#6f4c2e'], ['#cda876', '#8a6440'], ['#94683f', '#4f3420']], monkey: [['#8f8c86', '#d2cdc2'], ['#a39d92', '#ddd8cd']],
  pelican: [['#8a8680', '#efe9da'], ['#96908a', '#e9dfc6']], duck: [['#9c958a', '#0f4a30'], ['#8a7458', '#8a7458']],
  dolphin: [['#46545f', '#c3ccd0'], ['#3d4a55', '#b5c0c5']], shark: [['#4b565c', '#d9dcda'], ['#6b6a60', '#e0ddd2']], whale: [['#2b333b', '#aab4b8']], turtle: [['#4a4226', '#5d5a3a'], ['#5a4a2c', '#4f5238']], ray: [['#26343f', '#dfe4e4'], ['#4a4234', '#e0dbcf']],
  jelly: [['#dfe8f2', '#e8a8b8'], ['#e9d9f0', '#9a78c8'], ['#e6efe8', '#e8c890']], kelp: [['#3c3a12', '#8a7a2a']], coral: [['#c8654a', '#f2c4a6'], ['#9a62a0', '#e6c0e0'], ['#c89a40', '#f6e6a8']], fan: [['#c0803a', '#f0c880'], ['#a04a80', '#e09ac8'], ['#b84a3a', '#f0a080']], line: [['#8a2a20', '#8a2a20'], ['#22303c', '#22303c'], ['#3a2a1c', '#3a2a1c']],
  sardine: [['#6c8796', '#e6ecee'], ['#577585', '#dfe7e9']], snapper: [['#c9c2b8', '#f2ece4']], tang: [['#1f58b8', '#2f74d8'], ['#e8c11e', '#f2d650']], sergeant: [['#a9b7ae', '#e9eee9']],
}).map(([k, L]) => [k, L.map(coat)]));
