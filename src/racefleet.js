// THE RACE FLEET: what the race menu can put on the grid, one car at a time. Numbers as measured by tools/physics-test.mjs, which also checks them.
import { FLEET } from './fleet.js';

// group: supercar, sports, single (open-wheel single-seater), kart · top km/h · t100: 0-100 km/h, s · brake: 100-0 km/h, m · grip: cornering g at town speed, fast: at 180 km/h
const STATS = {
  wedge: ['supercar', 313, 3.3, 32, 1.20, 1.38, 1390, '#d8b21c'],
  hyper: ['supercar', 374, 2.3, 30, 1.31, 1.50, 1480, '#1f9aa8'],
  lumen: ['supercar', 287, 3.0, 32, 1.21, 1.27, 1890, '#dfe6e8'],
  undertow: ['supercar', 298, 3.1, 29, 1.35, 1.69, 1120, '#e06a1a'],
  coupe: ['sports', 247, 4.3, 36, 1.04, 1.17, 1420, '#c0392b'],
  gt: ['sports', 291, 3.7, 34, 1.07, 1.13, 1640, '#2b4a7a'],
  roadster: ['sports', 241, 4.3, 35, 1.06, 1.13, 1310, '#c98a55'],
  petrel: ['sports', 230, 5.1, 36, 1.03, 1.10, 1180, '#2f6fb0'],
  formula: ['single', 341, 2.5, 25, 1.94, 2.50, 760, '#e0401a'],
  squall: ['single', 262, 3.6, 31, 1.33, 1.39, 610, '#1d5a3a'],
  kart: ['kart', 113, 6.2, 46, 1.31, null, 172, '#1f8fa0'],
};
export const RACE_FLEET = Object.entries(STATS).map(([id, [group, top, t100, brake, grip, fast, mass, colour]]) => ({ id, name: FLEET[id].name, cls: FLEET[id].cls, group, stats: { top, t100, brake, grip, fast, mass }, colour }));

/** car: the player's car · life: the street · inCar: () => is the player at the wheel · fresh: () => mend the player's car */
export function createRaceFleet({ car, life, inCar = () => false, fresh = () => {} }) {
  let last = 0, now = null;
  /** take the present car away. False while you sit in it */
  function remove() {
    if (!now) return true;
    if (life.race.off(now.n) === 'yours') {
      if (inCar()) return false;
      const was = life.race.back(), type = car.type; if (was) { car.setType(was.type); car.setPose(was.x, was.z, was.h); car.paint(was.color); } else car.setType('coupe'); fresh(); life.race.tidy(type);
    }
    now = null; return true;
  }
  /** put this one there, in place of the one before. Null when the id is unknown, the last one is being driven or there is no room */
  function spawn(id, x, z, h = 0, colour) {
    const R = RACE_FLEET.find((q) => q.id === id); if (!R || !remove()) return null;
    const n = life.race.put(id, colour || R.colour, x, z, h, ++last); if (!n) return null; now = { ...R, n }; return now;
  }
  return { list: RACE_FLEET, spawn, remove, get current() { return now; } };
}
