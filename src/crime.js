// CRIME - the glue: finds walls for the new doors, paints their signs, shows the marks near you, and joins the helicopter,
// rooms, property, robberies and contracts to the game that already exists. main.js only calls createCrime, update and pins.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beacon } from './jobs.js';
import { PIN } from './menu.js';
import { createAirPolice } from './airpolice.js';
import { createRooms } from './rooms.js';
import { createProperty } from './property.js';
import { createHeists } from './heists.js';
import { CONTRACTS, PLACES, contractSteps } from './contracts.js';

Object.assign(PIN, {
  contract: ['Contract', '#b48cff', 'M6 3h9l4 4v14H6zM9 11h7M9 15h7'], buyer: ['Car buyer', '#9ad46a', 'M4 15l2-6h12l2 6v4H4zM7 15h2M15 15h2'], business: ['Business', '#ffd84a', 'M4 20V9l5 3V9l5 3V9l6 3v8z'],
  house: ['Property', '#8fce8a', 'M4 11l8-7 8 7v9H4z'], heist: ['Robbery', '#ff7a5c', 'M8 9l-3-4h14l-3 4M8 9c-6 6-4 11 4 11s10-5 4-11z'], bounty: ['Bounties', '#ffb547', 'M12 3v18M3 12h18M12 6a6 6 0 1 0 .1 0'],
});
export const DAY = 1320;      // one day of play, in seconds
const SHOW = 105, SIGNS = 12;

export function createCrime(g, { jobs, places, missions }) {
  const { scene, city } = g, say = (...a) => g.say?.(...a);

  /* ---------- loot: every bag, parcel and bale, one draw call */
  const bagGeo = new THREE.SphereGeometry(.36, 12, 8); { const p = bagGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y > .2 ? .55 : 1; p.setXYZ(i, p.getX(i) * k * 1.15, (y > .2 ? y * 1.35 : Math.max(y, -.24)) + .24, p.getZ(i) * k * .85); } bagGeo.computeVertexNormals(); }
  const LOOT = 28, bag = new THREE.InstancedMesh(bagGeo, new THREE.MeshStandardMaterial({ roughness: .8 }), LOOT), used = new Uint8Array(LOOT), size = new Float32Array(LOOT), m4 = new THREE.Matrix4(), col = new THREE.Color(); bag.frustumCulled = false; bag.castShadow = true; bag.visible = false; scene.add(bag);
  m4.makeScale(0, 0, 0); for (let i = 0; i < LOOT; i++) bag.setMatrixAt(i, m4);
  const loot = { mesh: bag, get count() { let n = 0; for (const u of used) n += u; return n; },
    put(x, y, z, color, k = 1) { const i = used.indexOf(0); if (i < 0) return -1; used[i] = 1; size[i] = k; bag.setColorAt(i, col.set(color)); if (bag.instanceColor) bag.instanceColor.needsUpdate = true; this.move(i, x, y, z); bag.visible = true; return i; },
    move(i, x, y, z) { if (i < 0) return; bag.setMatrixAt(i, m4.makeScale(size[i], size[i], size[i]).setPosition(x, y, z)); bag.instanceMatrix.needsUpdate = true; },
    free(i) { if (i < 0 || !used[i]) return; used[i] = 0; bag.setMatrixAt(i, m4.makeScale(0, 0, 0)); bag.instanceMatrix.needsUpdate = true; bag.visible = used.includes(1); } };

  /* ---------- a wall for each new door: flat, by the pavement, away from the doors that already exist */
  const sites = [], hit = (x, z, r = .3) => city.resolveCircle(x, z, r).hit;
  const near = []; for (let a = -44; a <= 44; a += 2) for (let b = -44; b <= 44; b += 2) near.push([a, b, Math.hypot(a, b)]); near.sort((a, b) => a[2] - b[2]);
  function facade(wx, wz) {
    for (const [dx, dz] of near) {
      const px = wx + dx, pz = wz + dz; if (hit(px, pz, .45) || city.isWater(px, pz) || city.roofAt(px, pz) > 2.5) continue;
      for (let k = 0; k < 4; k++) {
        const h = k * Math.PI / 2, s = Math.round(Math.sin(h)), c = Math.round(Math.cos(h)); let t = 0; while (t < 2.6 && !hit(px - s * t, pz - c * t)) t += .1; if (t >= 2.6) continue;      // walk back until the wall
        const x = px - s * t, z = pz - c * t; let ok = city.roofAt(x - s * 1.6, z - c * 1.6) > 3.4; for (const o of [-1.7, 1.7]) ok &&= hit(x + c * o, z - s * o) && !hit(x + c * o + s * .3, z - s * o + c * .3) && city.roofAt(x + c * o - s * 1.6, z - s * o - c * 1.6) > 3.4;
        if (!ok || hit(x + s * 1.5, z + c * 1.5, .45) || hit(x + s * 2.6, z + c * 2.6, .45)) continue; let road = false; for (let d = 2; d < 12 && !road; d++) road = city.surfaceAt(x + s * d, z + c * d) === 'asphalt'; if (!road) continue;
        if ((city.doors || []).some((d) => Math.hypot(d.x - x, d.z - z) < 7) || sites.some((d) => Math.hypot(d.x - x, d.z - z) < 12)) continue;
        return { x: x + s * .55, z: z + c * .55, h, wx: x - s * .28, wz: z - c * .28 };
      }
    }
    return null;
  }
  // site: { id, name, kind, at: [x, z], color, label(), use(), pin() }
  function site(S) { const f = facade(...S.at); if (!f) { console.warn('no wall for', S.id); return null; } const o = Object.assign(S, f); sites.push(o); return o; }
  // all doors and signs are one mesh: paint from the vertex colours, words from one shared picture
  function buildDoors() {
    const cv = document.createElement('canvas'); const fine = matchMedia('(pointer: coarse)').matches ? .75 : 1; cv.width = 1024 * fine; cv.height = 128 * SIGNS * fine; const x = cv.getContext('2d'), rows = SIGNS; x.scale(fine, fine); x.fillStyle = '#fff'; x.fillRect(0, 0, 1024, 128 * SIGNS); const L = [];
    sites.forEach((s, i) => {
      const y = i * 128; x.fillStyle = s.color; x.fillRect(16, y, 1008, 128); x.strokeStyle = '#f3ead2'; x.lineWidth = 5; x.strokeRect(28, y + 11, 984, 106); x.fillStyle = '#f7f0dc'; x.font = '700 76px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s.name.toUpperCase(), 520, y + 67, 920);
      const part = (geo, c, words) => { const n = geo.attributes.position.count, C = col.set(c), a = new Float32Array(n * 3), uv = geo.attributes.uv; for (let j = 0; j < n; j++) { a[j * 3] = C.r; a[j * 3 + 1] = C.g; a[j * 3 + 2] = C.b; if (words) uv.setXY(j, (16 + uv.getX(j) * 1008) / 1024, 1 - (i + 1 - uv.getY(j)) / rows); else uv.setXY(j, .004, 1 - (i + .5) / rows); } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); L.push(geo.rotateY(s.h).translate(s.wx, city.heightAt(s.x, s.z), s.wz)); };
      const box = (w, h, d, X, Y, Z, c) => part(new THREE.BoxGeometry(w, h, d).translate(X, Y, Z), c);
      box(3.3, 3.35, .12, 0, 1.675, .06, '#2b2622'); box(1.14, 2.32, .1, 0, 1.2, .1, s.color); box(.8, 1.15, .04, 0, 1.55, .165, '#1b2a30'); box(.05, .34, .07, .42, 1.1, .18, '#d8b878'); box(1.5, .14, .5, 0, .07, .3, '#8f887b');
      for (const q of [-1.08, 1.08]) { box(.86, 1.7, .05, q, 1.45, .13, '#24363c'); box(.96, .5, .1, q, .32, .12, s.color); box(.96, .06, .12, q, .6, .13, '#d9cdb4'); }
      part(new THREE.PlaneGeometry(3.3, .7).translate(0, 3.0, .135), new THREE.Color(1.5, 1.5, 1.5), true); box(3.5, .08, .62, 0, 2.6, .36, s.color);
    });
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const mesh = new THREE.Mesh(mergeGeometries(L), new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: .55 })); mesh.name = 'crime-doors'; mesh.receiveShadow = true; scene.add(mesh); return mesh;
  }

  const me = { x: 0, z: 0, mode: 'foot', speed: 0, alt: 0 };
  const api = { loot, sites, site, me, DAY, near: null, rooms: null, get owns() { const s = api.property.st; return s.biz.length + s.homes.length > 0; }, get spread() { return g.weapons?.rifle.spread; } }; g.crime = api;
  if (g.police && g.craft) { g.police.air = createAirPolice({ scene, city, craft: g.craft, combat: g.combat, camera: g.camera, say, audio: g.audio, night: () => g.night }); g.police.dress = g.police.air.dress; api.air = g.police.air; }
  const rooms = api.rooms = createRooms(g, places), K = { g, jobs, places, missions, rooms, crime: api, say, site, loot, me, DAY };
  api.heists = createHeists(K); api.property = createProperty(K);
  missions.extend({ missions: [...CONTRACTS, ...api.heists.missions], at: { ...PLACES, ...api.heists.at, ...api.property.at }, steps: (k) => ({ ...contractSteps(k), ...api.heists.steps(k) }) });
  const doors = buildDoors(); api.doors = doors;
  rooms.street = () => (api.near && !missions.card ? api.near : null);

  /* ---------- two rings, lent to whichever marks are nearest */
  const rings = [beacon('#b48cff'), beacon('#9ad46a')]; for (const r of rings) { r.visible = false; scene.add(r); }
  let t = 0; const pins = [];
  function relist() {
    pins.length = 0; if (!missions.active) for (const m of missions.offers) pins.push({ kind: m.id.startsWith('bank') ? 'heist' : 'contract', x: m.x, z: m.z, name: m.title });
    for (const s of sites) pins.push({ kind: s.kind, x: s.x, z: s.z, name: s.name }); const b = api.property.buyer; pins.push({ kind: 'buyer', x: b.x, z: b.z, name: 'Car buyer' }); const T = api.heists.truck; if (T.active) pins.push({ kind: 'heist', x: T.x, z: T.z, name: 'Armoured truck' });
  }
  function nearest(kind, ring) { let best = null, bd = SHOW; for (const p of pins) if (p.kind === kind || (kind === 'contract' && p.kind === 'heist' && !sites.some((s) => s.x === p.x && s.z === p.z) && p.name !== 'Armoured truck')) { const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < bd) { bd = d; best = p; } } ring.visible = !!best; if (best) ring.position.set(best.x, 0, best.z); }
  function update(dt, c) {
    me.x = c.x; me.z = c.z; me.mode = c.mode; me.speed = Math.abs(c.speed || 0); me.alt = c.alt || 0; me.aiming = !!c.aiming; rooms.update(dt, c); if (g.police) g.police.busy = !!missions.active;
    api.near = null; if (me.mode === 'foot' && !places.inside) { let bd = 1.9; for (const s of sites) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < bd) { bd = d; api.near = s; } } }
    api.property.update(dt); api.heists.update(dt); if ((t -= dt) > 0) return; t = .5; relist();
    let close = false; for (const s of sites) if (Math.abs(s.x - me.x) + Math.abs(s.z - me.z) < 190) { close = true; break; } doors.visible = close && !places.inside; if (missions.active || places.inside) rings[0].visible = rings[1].visible = false; else { nearest('contract', rings[0]); nearest('buyer', rings[1]); }
  }
  relist();
  return Object.assign(api, { update, pins: () => (relist(), pins) });
}
