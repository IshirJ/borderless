// CITYPLAY - what there is to do in New York, Miami and Los Angeles: courier and taxi work, a respray shop, street races,
// things to find, and a helicopter and boats waiting. Positions are searched on the real street map, so nothing is typed in by hand.
import { CITIES } from './cities.js';
const FINDS = ['health', 'smg', 'armour', 'rifle', 'grenade', 'health', 'shotgun', 'pistol', 'molotov', 'sniper', 'armour', 'launcher'];

export function createCityPlay({ metro, city, craft, jobs, races, pickups }) {
  const sets = {}; let here = null;
  const rest = () => new Promise((ok) => setTimeout(ok, 0));      // the race and the open ground are sought a piece at a time
  metro.onCity = async (C) => {
    if (sets[C.id]) return;      // built again after you were away: its jobs, races and boats are still there
    const { x: cx, z: cz } = C.at, wet = (x, z) => city.isWater(x, z), free = (x, z, r) => !city.resolveCircle(x, z, r).hit && !wet(x, z);
    // places to stop at: the kerb lane of real streets, spread about a block apart
    const stops = []; for (const R of C.roads) { if (R.w < 7.5 || /motor|trunk|link|pedestrian|service/.test(R.kind)) continue; for (let k = 1; k < R.P.length; k++) { const [ax, az] = R.P[k - 1], [bx, bz] = R.P[k], L = Math.hypot(bx - ax, bz - az); if (L < 24) continue; const o = R.w / 2 - 1.7, x = (ax + bx) / 2 + (bz - az) / L * o, z = (az + bz) / 2 - (bx - ax) / L * o; if (Math.abs(x - cx) > 850 || Math.abs(z - cz) > 950 || !free(x, z, 1.6) || stops.some((s) => Math.hypot(s.x - x, s.z - z) < 85)) continue; stops.push({ x, z, h: Math.atan2(bx - ax, bz - az) }); } }
    if (stops.length < 6) return; const by = (x, z, d = 0) => stops.reduce((a, b) => (Math.abs(Math.hypot(b.x - x, b.z - z) - d) < Math.abs(Math.hypot(a.x - x, a.z - z) - d) ? b : a));
    const depot = by(cx, cz, 60), shop = by(depot.x, depot.z, 150); sets[C.id] = { stops, depot, shop };
    await rest(); FINDS.forEach((kind, i) => { const s = stops[Math.floor((i + .5) * stops.length / FINDS.length)], o = 5.2; pickups.put(kind, s.x + Math.cos(s.h) * o, s.z - Math.sin(s.h) * o); });
    // a race round the middle of town along streets that really connect
    const [name, pay] = CITIES[C.id].race, ring = [[-260, -240], [260, -240], [280, 260], [-240, 280]].map(([a, b]) => by(cx + a, cz + b)), gates = []; ring.push(ring[0]);
    for (let i = 1; i < ring.length; i++, await rest()) for (const p of metro.route(ring[i - 1].x, ring[i - 1].z, ring[i].x, ring[i].z)) { const f = city.resolveCircle(p.x, p.z, 2.2); if (f.hit) continue; const q = gates.at(-1); if (!q || Math.hypot(q.x - p.x, q.z - p.z) > 62) gates.push(p); } if (gates.length > 5) races.add({ name, pay, gates: gates.slice(1), x: ring[0].x, z: ring[0].z });
    // open ground for a helicopter, open water for boats: look outwards from the middle until something fits
    const seek = (ok, from = 30, x0 = cx, z0 = cz) => { for (let r = from; r < 1100; r += 12) for (let a = 0, n = Math.ceil(r / 5); a < n; a++) { const t = a / n * Math.PI * 2 + r, x = x0 + Math.sin(t) * r, z = z0 + Math.cos(t) * r; if (metro.siteAt(x, z) === C && ok(x, z)) return { x, z }; } return null; };
    const around = (x, z, r, f) => { for (let i = 0; i < 12; i++) if (!f(x + Math.sin(i * .5236) * r, z + Math.cos(i * .5236) * r)) return false; return f(x, z); };
    await rest(); const pad = seek((x, z) => city.surfaceAt(x, z) !== 'asphalt' && free(x, z, 8) && around(x, z, 7, (a, b) => !wet(a, b) && city.surfaceAt(a, b) !== 'asphalt')); if (pad) craft.add('heli', pad.x, pad.z, 0);
    // a boat needs room: a pond in a park does not count
    await rest(); const open = (x, z) => { let n = 0; for (let i = 0; i < 12; i++) for (const r of [60, 120]) n += wet(x + Math.sin(i * .5236) * r, z + Math.cos(i * .5236) * r); return n > 7; }, dock = seek((x, z) => around(x, z, 7, wet) && !around(x, z, 16, wet) && open(x, z)); if (dock) { craft.add('speedboat', dock.x, dock.z, 0); const two = seek((x, z) => Math.hypot(x - dock.x, z - dock.z) > 14 && around(x, z, 5, wet) && !around(x, z, 14, wet), 14, dock.x, dock.z); if (two) craft.add('jetski', two.x, two.z, 0); }
  };
  return { sets, update(x, z) { const C = metro.siteAt(x, z), id = C && sets[C.id] ? C.id : null; if (id !== here && !jobs.job) { here = id; jobs.move(id ? sets[id] : null); } } };
}
