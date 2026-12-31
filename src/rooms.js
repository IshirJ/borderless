// ROOMS - the places you break into: a bank, a jeweller and a villa. Same idea as places.js: each room is one baked mesh
// far below the city, built the first time you walk in and drawn only while you are inside. createRooms joins itself to
// `places`, so the camera, the ground and the big button treat these rooms like any other.
import * as THREE from 'three';
import { createPedestrian } from './people.js';

const DEPTH = -300, REACH = 1.9;

/* ---------- builder: boxes and floors lit once, per corner, by a few lamps */
function builder(W, D, H, lamps) {
  const P = [], C = [], solids = [], n = new THREE.Vector3(), l = new THREE.Vector3(), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), tint = new THREE.Color();
  const lights = lamps.map(([x, y, z, c, power, reach]) => ({ p: new THREE.Vector3(x, y, z), c: new THREE.Color(c), power, reach }));
  function push(glow) {
    P.push(v.x, v.y, v.z); if (glow) { C.push(tint.r * glow, tint.g * glow, tint.b * glow); return; }
    let r = .2 + .1 * n.y, g = .2 + .1 * n.y, k = .22 + .1 * n.y;
    for (const q of lights) { l.subVectors(q.p, v); const d = l.length() || 1, e = q.power * (Math.max(0, n.dot(l) / d) * .8 + .2) / (1 + (d / q.reach) ** 2); r += q.c.r * e; g += q.c.g * e; k += q.c.b * e; }
    const edge = Math.min(W / 2 - Math.abs(v.x), D / 2 - Math.abs(v.z)), ao = (n.y > .5 && v.y < .05 ? 1 - .35 * Math.exp(-Math.max(0, edge) / .35) : 1 - .3 * Math.exp(-v.y / .25)) * (1 - .25 * Math.exp(-Math.max(0, H - v.y) / .3));
    C.push(tint.r * r * ao, tint.g * g * ao, tint.b * k * ao);
  }
  function quad(o, u, w, color, glow = 0, step = .7) {
    a.fromArray(u); b.fromArray(w); n.crossVectors(a, b).normalize(); tint.set(color); const nu = glow ? 1 : Math.max(1, Math.ceil(a.length() / step)), nv = glow ? 1 : Math.max(1, Math.ceil(b.length() / step));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { v.fromArray(o).addScaledVector(a, (i + s) / nu).addScaledVector(b, (j + t) / nv); push(glow); }
  }
  function box(x, y, z, w, h, d, color, glow = 0) {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    quad([x0, y1, z1], [w, 0, 0], [0, 0, -d], color, glow); quad([x0, y, z1], [w, 0, 0], [0, h, 0], color, glow); quad([x1, y, z0], [-w, 0, 0], [0, h, 0], color, glow); quad([x1, y, z1], [0, 0, -d], [0, h, 0], color, glow); quad([x0, y, z0], [0, 0, d], [0, h, 0], color, glow); if (y > .3) quad([x0, y, z0], [w, 0, 0], [0, 0, d], color, glow);
  }
  // the shell: chequered or plain floor, walls with a skirting and a dado, a ceiling
  function shell(wall, dado, floor, floor2, ceiling, tile = 1) {
    for (let x = -W / 2, i = 0; x < W / 2 - .01; x += tile, i++) for (let z = D / 2, j = 0; z > -D / 2 + .01; z -= tile, j++) quad([x, 0, z], [Math.min(tile, W / 2 - x), 0, 0], [0, 0, -Math.min(tile, z + D / 2)], (i + j) % 2 ? floor : floor2);
    const h = 1.05, side = (o, u) => { quad(o, u, [0, h, 0], dado); quad([o[0], h, o[2]], u, [0, H - h, 0], wall); };
    side([-W / 2, 0, -D / 2], [W, 0, 0]); side([W / 2, 0, D / 2], [-W, 0, 0]); side([-W / 2, 0, D / 2], [0, 0, -D]); side([W / 2, 0, -D / 2], [0, 0, D]); quad([-W / 2, H, -D / 2], [W, 0, 0], [0, 0, D], ceiling);
    for (const [x, z, w, d] of [[0, -D / 2 + .03, W, .06], [0, D / 2 - .03, W, .06], [-W / 2 + .03, 0, .06, D], [W / 2 - .03, 0, .06, D]]) { box(x, 0, z, w, .16, d, '#5a4a3a'); box(x, h - .03, z, w, .06, d, '#d9cdb4'); }
    box(0, 0, -D / 2 + .05, 1.7, 2.5, .1, '#3a2c22'); for (const s of [-.4, .4]) box(s, .05, -D / 2 + .12, .76, 2.3, .06, '#6d4a30'); box(.08, 1.05, -D / 2 + .18, .05, .3, .06, '#d8b878'); box(0, 2.56, -D / 2 + .1, 1.1, .24, .05, '#9ff0b0', 1);      // the way out, with a lit sign over it
  }
  return { W, D, H, box, quad, shell, solids,
    solid(x, z, w, d, top = 3) { solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top }); return this; },
    mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const m = new THREE.Mesh(g, paint()); m.matrixAutoUpdate = true; return m; } };
}
let mat = null; const paint = () => (mat ||= new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
// a loose piece of a room that can move or vanish: a vault door, a display case
export function piece(w, h, d, color, glow = .8) { const g = new THREE.BoxGeometry(w, h, d), N = g.attributes.normal, c = new THREE.Color(color), a = new Float32Array(N.count * 3); for (let i = 0; i < N.count; i++) { const k = glow * (.62 + .3 * N.getY(i) + .12 * N.getX(i) - .1 * N.getZ(i)); a.set([c.r * k, c.g * k, c.b * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return new THREE.Mesh(g, paint()); }

export function createRooms(g, places) {
  const specs = {}, built = {}, hit = { x: 0, z: 0, hit: false, nx: 0, nz: 0 }, me = { x: 0, z: 0, yaw: 0, mode: 'foot', aiming: false, speed: 0 };
  let room = null, door = null, inside = null, pending = false;
  const was = Object.getOwnPropertyDescriptors(places), old = (k) => was[k].get ? was[k].get.call(places) : was[k].value;
  function make(id) {
    if (built[id]) return built[id]; const S = specs[id], group = new THREE.Group(), B = builder(S.W, S.D, S.H, S.lamps); group.name = 'room-' + id; group.visible = false;
    S.build(B, group); group.add(B.mesh()); g.scene.add(group);
    const people = (S.people || []).map((q) => { const w = createPedestrian(g.people, q.look, { outfit: q.outfit }); group.add(w.object3D); w.setPose(q.x, q.z, q.h); w.update(.016, 0); return w; });
    return (built[id] = { S, group, B, people });
  }
  const solid = {
    heightAt: () => DEPTH, isWater: () => false, surfaceAt: () => 'wood', districtAt: () => room?.S.name || '', roofAt: () => 0,
    lowAt(x, z) { const lx = x - door.x, lz = z - door.z; for (const b of room.B.solids) if (b.top < 1.2 && lx > b.x0 - .3 && lx < b.x1 + .3 && lz > b.z0 - .3 && lz < b.z1 + .3) return b.top; return 0; },
    resolveCircle(x, z, r) {
      const hw = room.B.W / 2 - r, hd = room.B.D / 2 - r; let lx = x - door.x, lz = z - door.z, nx = 0, nz = 0, bump = false;
      for (const b of room.B.solids) {
        if (b.off) continue; const px = lx < b.x0 ? b.x0 : lx > b.x1 ? b.x1 : lx, pz = lz < b.z0 ? b.z0 : lz > b.z1 ? b.z1 : lz, dx = lx - px, dz = lz - pz, d = Math.hypot(dx, dz); if (d >= r) continue; bump = true;
        if (d > 1e-5) { nx = dx / d; nz = dz / d; lx = px + nx * r; lz = pz + nz * r; continue; }
        const e = [lx - b.x0, b.x1 - lx, lz - b.z0, b.z1 - lz], m = Math.min(...e), i = e.indexOf(m); nx = i === 0 ? -1 : i === 1 ? 1 : 0; nz = i === 2 ? -1 : i === 3 ? 1 : 0; if (i === 0) lx = b.x0 - r; else if (i === 1) lx = b.x1 + r; else if (i === 2) lz = b.z0 - r; else lz = b.z1 + r;
      }
      if (lx < -hw) { lx = -hw; nx = 1; nz = 0; bump = true; } else if (lx > hw) { lx = hw; nx = -1; nz = 0; bump = true; }
      if (lz < -hd) { lz = -hd; nx = 0; nz = 1; bump = true; } else if (lz > hd) { lz = hd; nx = 0; nz = -1; bump = true; }
      hit.x = lx + door.x; hit.z = lz + door.z; hit.hit = bump; hit.nx = nx; hit.nz = nz; return hit;
    },
  };
  const put = (x, z, h, y) => { g.player.setPose(x, z, h, y); g.look?.(h); me.x = x; me.z = z; };
  const fade = (swap) => { pending = true; places.onFade(() => { pending = false; swap(); }); };
  function enter(id, d) {
    fade(() => {
      const r = make(id); door = d; room = r; r.group.position.set(d.x, DEPTH, d.z); r.group.visible = true; const k = r.S.keeper;
      inside = { kind: id, name: r.S.name, door: d, floor: DEPTH, ceiling: r.S.H, cameraDist: 2.6, yaw: 0, keeper: k ? { x: d.x + k.x, z: d.z + k.z } : null };
      put(d.x, d.z - r.S.D / 2 + 1, 0, DEPTH); r.S.onEnter?.(r);
    });
  }
  // gone at once, wherever the player is put next (a respawn, a retry)
  function eject(how = 'eject') { if (!room) return; const r = room; r.group.visible = false; room = door = inside = null; pending = false; r.S.onLeave?.(r, how); }
  const outAt = (d) => put(d.x + Math.sin(d.h) * .7, d.z + Math.cos(d.h) * .7, d.h, g.city.heightAt(d.x, d.z));
  function leave(how = 'door') { const d = door; if (d && !pending) fade(() => { eject(how); outAt(d); }); }
  function drop() { const d = door; if (!d) return; eject('drop'); outAt(d); }      // no fade: a mission dropped while inside
  const spot = () => { if (!room) return null; const lx = me.x - door.x, lz = me.z - door.z; if (Math.abs(lz + room.S.D / 2 - .7) < .8 && Math.abs(lx) < 1.1) return 'exit'; let best = null, bd = 9; for (const s of room.S.spots) { const d = Math.hypot(s.x - lx, s.z - lz); if (d < s.r && d < bd && !s.off) { bd = d; best = s; } } return best; };
  // is the gun pointed at someone in the room?
  function aimedAt(p, cone = .3) { const w = g.combat.state.weapon, dx = door.x + p.x - me.x, dz = door.z + p.z - me.z, off = Math.atan2(dx, dz) - me.yaw; return me.aiming && w !== 'fists' && w !== 'bat' && w !== 'grenade' && Math.hypot(dx, dz) < 9 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < cone; }

  const api = { specs, built, enter, leave, drop, eject, spot, aimedAt, me, solid, menu: null, street: () => null,
    add(id, spec) { specs[id] = spec; }, get inside() { return inside; }, get room() { return room; }, get pending() { return pending; },
    update(dt, c) { me.x = c.x; me.z = c.z; me.yaw = c.yaw; me.mode = c.mode; me.aiming = !!c.aiming; me.speed = c.speed; if (!room) return; for (const w of room.people) if (w.object3D.visible) w.update(Math.min(dt, .1), 0); room.S.update?.(Math.min(dt, .1), room); } };
  // places keeps its own rooms; where it has nothing to say, these speak
  const get = (k, f) => Object.defineProperty(places, k, { configurable: true, get: f }), fn = (k, f) => { places[k] = f; };
  get('inside', () => inside || old('inside')); get('solid', () => (room ? solid : old('solid'))); get('menu', () => api.menu || old('menu')); get('robbery', () => (room?.S.busy?.() ? { going: true, progress: 0 } : old('robbery')));
  get('prompt', () => {
    if (pending || api.menu) return null; if (room) { const s = spot(); return s === 'exit' ? room.S.exit?.() || 'Leave' : (s && room.S.prompt(s)) || room.S.idle?.() || null; }
    return old('prompt') ?? (me.mode === 'foot' && !old('inside') ? api.street()?.label() ?? null : null);
  });
  fn('use', () => {
    if (pending) return false; if (api.menu) { api.menu = null; return true; }
    if (room) { const s = spot(); if (s === 'exit') { if (room.S.mayLeave && !room.S.mayLeave()) return false; leave(); return true; } if (!s || !room.S.prompt(s)) return false; room.S.use(s); return true; }
    if (old('prompt') !== null || old('inside') || old('menu')) return was.use.value(); const s = api.street(); if (!s) return false; s.use(); return true;
  });
  fn('choose', (id) => { if (!api.menu) return was.choose.value(id); const it = api.menu.items.find((q) => q.id === id); if (!it || it.disabled) return false; it.run(); return true; });
  fn('close', () => { api.menu = null; was.close.value(); });
  fn('eject', () => { eject(); was.eject.value(); });
  return api;
}
