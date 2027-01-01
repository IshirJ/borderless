// TYRES ON THE GROUND - the one place where the car you drive touches the ground effects (touch.js, through debris.touch) and where its tyres get their sound.
// What flies up, what marks stay and how it fades is all decided there; without it the car keeps its own small puff of smoke.
const LIKE = { dirt: 'soil', road: 'asphalt', water: 'shallow' };

export function createTyres({ car, debris, world, input, snd }) {
  const how = { axle: null, bike: false, tank: false, gas: 0, brake: 0 }, scrape = { x: 0, y: 0, z: 0, kind: 'slide', power: 1, size: 1.6, dir: { x: 0, z: 0 }, on: null, id: 'body' }; let px = 0, pz = 0;
  return {
    /** driving: somebody is at the wheel. over: the car is on its side or roof, so bodywork meets the ground and not rubber */
    update(dt, driving, over) {
      const S = car.state, T = debris?.touch, dx = S.x - px, dz = S.z - pz, went = Math.hypot(dx, dz); px = S.x; pz = S.z; car.puffs = !T; snd.scrape = 0;
      if (!driving) { snd.ground = ''; return; }
      const on = T?.feel ? T.feel(S.x, S.z, S.y || 0) : world.isWater?.(S.x, S.z) ? 'shallow' : world.surfaceAt?.(S.x, S.z) || 'asphalt'; snd.ground = S.air ? 'air' : LIKE[on] || on;
      if (over) { const v = dt > 0 && went < 4 ? went / dt : 0; snd.scrape = Math.min(1, v / 9); if (v > .8 && T?.touch) { scrape.x = S.x; scrape.y = S.y || 0; scrape.z = S.z; scrape.power = Math.min(2, v / 5); scrape.dir.x = dx / went; scrape.dir.z = dz / went; T.touch(scrape); } return; }
      if (!T?.wheels) return; const fwd = S.speed >= -.3; how.axle = car.kit.axle; how.bike = !!car.kit.bike; how.tank = car.type === 'tank'; how.gas = Math.abs(fwd ? Math.max(0, input.throttle) : Math.min(0, input.throttle)); how.brake = input.handbrake ? 1 : fwd ? Math.max(0, -input.throttle) : Math.max(0, input.throttle);
      T.wheels(S, how);
    },
  };
}
