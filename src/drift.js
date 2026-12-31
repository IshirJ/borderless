// DRIFT - brake and a direction at speed throws the car sideways and holds it there; brake alone still just brakes.
// Works on what the driver asks for, before the car sees it, so every car drifts with its own weight and power.
export const DRIFT = { from: 9, until: 4.5, steer: .35, power: .9 };      // m/s to start and to give up, how far you must turn, throttle while sliding
export function createDrift() {
  let on = false, straight = 0;
  return {
    get on() { return on; }, stop() { on = false; },
    /** input: { throttle, steer, handbrake }, changed in place. brake: the brake is held. v: forward speed, m/s */
    apply(input, brake, v, dt) {
      if (!brake) { on = false; return; }
      const turn = Math.abs(input.steer);
      if (!on && v > DRIFT.from && turn > DRIFT.steer) { on = true; straight = 0; }
      if (!on) return;
      straight = turn < .12 ? straight + dt : 0; if (v < DRIFT.until || straight > .35) { on = false; return; }      // wheel straight again: it is braking after all
      input.handbrake = true; input.throttle = DRIFT.power;
    },
  };
}
