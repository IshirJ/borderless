// HEROWAYS - every hero and villain has their own way through the air, their own way of standing, coming down and throwing a blow. Only numbers and light here: heromove.js turns them into motion.
// A pose: l and r are [hand from shoulder xyz, elbow direction, fingers, palm] for the left and right arm (r is the mirror of l if left out), legL and legR are [foot from hip xyz, toes down]. Metres for a person of ordinary size; x out to the left, y up, z ahead.
// spine bends forwards, twist turns the chest to the left, side leans it, head nods, pitch and roll tip the whole body, heave lifts it. A list of poses is a loop, run through smoothly once per turn of its clock.
const R = (a, b) => a + Math.random() * (b - a), TAU = 6.2832;
const flip = (a) => a.map((v, i) => (i % 3 ? v : -v)), flop = (a) => a.map((v, i) => (i ? v : -v));
/** the same pose seen in a mirror */
const other = (p) => ({ ...p, l: flip(p.r || flip(p.l)), r: flip(p.l), legL: flop(p.legR), legR: flop(p.legL), twist: -(p.twist || 0), side: -(p.side || 0), roll: -(p.roll || 0) });
/** half a loop, then the other half mirrored */
const both = (L) => [...L, ...L.map(other)];
const hang = [.27, -.47, .04, .6, 0, -.9, .1, -1, .1, -.3, .05, .95], LEG = [.07, -.78, -.02, .5];

/* ---------- running on air: one turn is two steps ---------- */
const STEP = [[.34, -.70, -.2], [.06, -.775, 0], [-.27, -.72, .5], [-.42, -.55, 1.1], [-.28, -.43, 1.1], [.04, -.43, .7], [.29, -.49, .2], [.41, -.60, -.15]];
const pump = (k) => [.17 - .10 * Math.max(0, k), -.33 + .11 * k, .07 + .29 * k, .7, .1, -1, -.15, .2 + .5 * k, .8, -.9, 0, .2];
const sprint = STEP.map((_, i) => { const a = STEP[i], b = STEP[(i + 4) % 8], k = Math.cos((i / 8 - .5) * TAU), l = pump(k), r = flip(pump(-k)); return { l, r, legL: [.055, a[1], a[0], a[2]], legR: [-.055, b[1], b[0], b[2]], grip: .7, twist: -.16 * k, heave: .05 * Math.cos(i / 4 * TAU + 2.4), spine: .06 }; });
const jog = STEP.map((_, i) => { const u = i / 8 * TAU, a = Math.max(0, Math.sin(u)), b = Math.max(0, -Math.sin(u)); return { l: [.22, -.42, .08 - .05 * Math.sin(u), .7, .1, -1, -.05, -.5, .8, -.9, 0, .2], r: [-.22, -.42, .08 + .05 * Math.sin(u), -.7, .1, -1, .05, -.5, .8, .9, 0, .2], legL: [.07, -.785 + .12 * a, .02 - .03 * a, .55 * a], legR: [-.07, -.785 + .12 * b, .02 - .03 * b, .55 * b], grip: .6, roll: .035 * Math.sin(u), heave: .018 * Math.cos(2 * u) }; });

/* ---------- from line to line: catch, hang, kick, let go; then the other hand ---------- */
const swing = both([
  { l: [.05, .46, .32, .8, .2, -.2, -.1, 1, .2, -.9, 0, .3], r: [-.34, -.26, -.24, -.6, 0, -.9, -.6, -.7, -.2, .3, .05, .95], legL: [.06, -.66, -.26, .9], legR: [-.07, -.52, -.36, 1.1], pitch: .55, grip: .9, twist: -.20, heave: .04, spine: .02 },
  { l: [.06, .535, .10, .8, .2, -.3, -.1, 1, .1, -.9, 0, .3], r: [-.34, -.34, -.08, -.6, 0, -.9, -.6, -.8, .1, .3, .05, .95], legL: [.05, -.74, .06, .6], legR: [-.06, -.66, .10, .6], pitch: .10, grip: .9, twist: -.08, heave: -.10, spine: .10 },
  { l: [.09, .50, -.08, .8, .2, -.4, 0, 1, 0, -.9, 0, .3], r: [-.30, -.10, .28, -.7, -.3, -.7, -.5, .1, .8, .3, -.2, .9], legL: [.05, -.66, .36, .2], legR: [-.06, -.60, .44, .1], pitch: -.42, grip: .7, twist: .10, heave: .02, spine: .16 },
  { l: [.32, .06, -.06, .7, -.3, -.7, .8, .3, .1, 0, -.1, 1], r: [-.14, .32, .40, -.8, -.1, -.3, 0, .7, .7, .5, -.6, .5], legL: [.08, -.64, .12, .6], legR: [-.08, -.56, .20, .7], pitch: .18, grip: .3, twist: .22, heave: .10, spine: .04 },
]);

/* ---------- a slow breast stroke through fog ---------- */
const stroke = [
  { l: [.07, .52, .06, .8, .1, -.3, 0, 1, 0, .2, .1, .97], legL: [.06, -.78, -.06, 1.2], grip: .05, heave: .02, pitch: 0 },
  { l: [.36, .30, .04, .8, .3, -.4, .7, .7, .1, .4, -.4, .8], legL: [.07, -.77, -.05, 1.2], grip: .1, heave: .03, pitch: -.10 },
  { l: [.38, -.08, .16, .8, .3, -.4, .5, .3, .8, .3, -.9, .2], legL: [.10, -.60, .10, .7], grip: .2, heave: .06, pitch: -.20, spine: -.08 },
  { l: [.05, -.10, .26, .8, -.5, -.1, -.3, .9, .3, 0, -.3, .95], legL: [.19, -.38, .20, .1], grip: .15, heave: 0, pitch: -.04, spine: .14 },
  { l: [.06, .28, .20, .8, -.2, -.3, 0, 1, .05, .2, 0, .97], legL: [.30, -.60, .02, .3], grip: .05, heave: -.05, pitch: .10, spine: .06 },
];

/* ---------- skating: push, glide; then the other leg ---------- */
const skateBack = [-.10, -.47, -.20, .9, .1, -.5, -.9, -.3, .1, 0, .3, -.95];
const glideOn = (arms) => both([
  { ...arms(1), legL: [.05, -.72, .10, .02], legR: [-.20, -.70, -.22, .35], roll: .05, side: .05, twist: -.10, heave: -.03, spine: .10 },
  { ...arms(.5), legL: [.03, -.74, .07, 0], legR: [-.31, -.60, -.42, .75], roll: .13, side: .09, twist: -.16, heave: -.01, spine: .12 },
  { ...arms(-.2), legL: [.03, -.765, .02, 0], legR: [-.16, -.52, -.34, .95], roll: .09, side: .05, twist: -.05, heave: .02, spine: .08 },
  { ...arms(-.8), legL: [.06, -.765, -.05, .1], legR: [-.07, -.60, -.04, .4], roll: -.02, side: 0, twist: .06, heave: 0, spine: .08 },
]);

/** per way: rest (still), go (on its way), fast (flat out): a pose or a loop; turns: loops per second still, going, flat out; tilt: how far the body leans in those three; arm and leg: how closely the limbs follow (1/s)
 *  on: what the arms do while the costume closes; idle and run: how the arms are carried on the ground; land: ways of coming down, gently and hard */
export const WAYS = {
  beaconreeve: {      // a lamp held out ahead: one arm leads, heat under the boots
    turns: [.32, .5, .9], tilt: [0, 1.15, 1.5], bank: 1,
    rest: [{ l: [.33, -.40, .12, .5, -.1, -1, .4, -.35, .85, -.85, 0, .4], legL: [.05, -.775, -.03, .6], legR: [-.03, -.66, .12, .5], grip: .1, heave: .05 }, { l: [.37, -.36, .14, .5, -.2, -1, .5, -.25, .85, -.85, 0, .45], legL: [.05, -.78, -.01, .7], legR: [-.03, -.69, .08, .6], grip: .1, heave: -.05, spine: .04 }],
    go: { l: [.20, -.49, -.14, .7, .1, -.6, .5, -.85, -.1, 0, .05, 1], r: [-.05, .51, .12, -.8, .1, -.3, 0, 1, .1, .2, 0, 1], legL: [.02, -.79, -.05, 1.25], legR: [-.03, -.72, .05, 1.2], grip: .6, twist: .22, roll: .06 },
    fast: { l: [.15, -.52, -.12, .7, .1, -.6, .3, -.95, -.1, 0, .05, 1], r: [-.02, .535, .07, -.8, .1, -.3, 0, 1, .05, .2, 0, 1], legL: [.012, -.79, -.05, 1.3], legR: [-.008, -.785, -.02, 1.3], grip: .9, twist: .28, roll: .05 },
    on: 'raise', run: null, land: ['crouch', 'brace', 'fist'],
    trail(C, dt, m) { for (let i = 0; i < 2; i++) { const p = C.at('boot', i), k = m.thrust; C.T.puff(p.x, p.y - .1, p.z, { life: .24, vy: -3.5, s0: .28 + k * .3, s1: .05, r: C.hue[0] * .6, g: C.hue[1] * .6, b: C.hue[2] * .6, a: .7, glow: 1 }); } if (Math.random() < dt * 14) { const p = C.at('palm', 1); C.T.puff(p.x, p.y, p.z, { life: .5, s0: .12, s1: .02, r: C.hue[0], g: C.hue[1], b: C.hue[2], a: .8, glow: 1 }); } },
  },
  tarbrim: {      // hangs under the coat as under a kite; flat out or climbing the coat beats like a wing
    turns: [.28, .45, 1.15], tilt: [.28, .95, 1.25], bank: 1.5, arm: 15,
    rest: [{ l: [.47, .15, -.06, .3, -.6, -.7, .9, .4, 0, 0, -.2, .98], legL: [.08, -.74, .04, .6], legR: [-.06, -.70, -.10, .8], grip: .5, heave: .07, roll: .07 }, { l: [.49, .07, -.02, .3, -.6, -.7, .95, .2, .1, 0, -.2, .98], legL: [.06, -.72, -.10, .8], legR: [-.08, -.75, .04, .6], grip: .5, heave: -.07, roll: -.07, spine: .06 }],
    go: [{ l: [.49, .11, -.08, .3, -.6, -.7, .95, .3, 0, 0, -.2, .98], legL: [.15, -.52, .10, .9], legR: [-.15, -.55, .04, 1], grip: .5, heave: .05, roll: .05 }, { l: [.505, .05, -.05, .3, -.6, -.7, .97, .1, .1, 0, -.2, .98], legL: [.15, -.56, .03, 1], legR: [-.15, -.51, .11, .9], grip: .5, heave: -.05, roll: -.05, spine: .05 }],
    fast: [{ l: [.42, .30, -.10, .3, -.5, -.7, .8, .6, 0, 0, -.2, .98], legL: [.07, -.76, -.06, 1.1], grip: .6, heave: -.09, spine: -.05 }, { l: [.50, .04, .06, .3, -.5, -.8, .95, 0, .3, 0, -.2, .98], legL: [.07, -.77, -.12, 1.15], grip: .6, heave: .01 }, { l: [.38, -.28, .24, .5, -.2, -.8, .6, -.6, .5, 0, .3, .95], legL: [.06, -.75, -.18, 1.2], grip: .6, heave: .10, spine: .12 }, { l: [.40, .02, -.04, .5, -.5, -.7, .8, -.2, -.3, 0, -.2, .98], legL: [.07, -.77, -.12, 1.15], grip: .6, heave: .03 }],
    on: 'hug', idle: { l: [.20, -.45, .12, .8, .1, -.8, -.3, -.8, .5, -.4, .2, .9], grip: .6 }, run: null, land: ['crouch', 'cloak', 'cloak'],
    trail(C, dt) { if (Math.random() < dt * 26) { const p = C.at('palm', Math.random() < .5 ? 0 : 1); C.T.puff(p.x, p.y, p.z, { life: R(.6, 1.1), vy: -.3, s0: .22, s1: .8, r: .05, g: .05, b: .045, a: .34 }); } if (Math.random() < dt * 9) { const p = C.at('boot', 0); C.T.puff(p.x, p.y + .2, p.z, { life: .9, s0: .06, s1: .02, r: C.hue[0], g: C.hue[1], b: C.hue[2], a: .9, glow: 1 }); } },
  },
  skerryvane: {      // upright in the wind, conducting it
    turns: [.3, .42, .6], tilt: [.04, .16, .85], bank: 1.2, arm: 12,
    rest: [{ l: [.40, .22, .16, .6, -.5, -.6, .5, .7, .5, 0, -.5, .8], r: [-.42, -.22, .12, -.5, -.3, -.9, -.8, -.2, .5, 0, -.9, .4], legL: [.05, -.78, -.04, 1], legR: [-.03, -.56, -.20, 1.2], grip: .05, roll: -.05, heave: .06, twist: .12 }, { l: [.50, -.02, .06, .4, -.5, -.8, .95, .1, .3, 0, -.4, .9], legL: [.05, -.79, -.01, 1], legR: [-.03, -.60, -.14, 1.1], grip: .05, heave: -.04 }, { l: [.42, -.22, .12, .5, -.3, -.9, .8, -.2, .5, 0, -.9, .4], r: [-.40, .22, .16, -.6, -.5, -.6, -.5, .7, .5, 0, -.5, .8], legL: [.05, -.78, .03, 1], legR: [-.03, -.58, -.18, 1.2], grip: .05, roll: .05, heave: .06, twist: -.12 }, { l: [.50, .02, .06, .4, -.5, -.8, .95, .1, .3, 0, -.4, .9], legL: [.05, -.79, -.01, 1], legR: [-.03, -.62, -.12, 1.1], grip: .05, heave: -.04 }],
    go: [{ l: [.44, .24, .10, .5, -.5, -.7, .7, .7, .2, 0, -.4, .9], r: [-.36, -.30, .24, -.6, -.3, -.8, -.5, -.3, .8, 0, -.9, .4], legL: [.05, -.78, -.06, 1.1], legR: [-.06, -.44, .22, 1.2], grip: 0, roll: -.07, heave: .05, twist: .16 }, { l: [.36, -.30, .24, .6, -.3, -.8, .5, -.3, .8, 0, -.9, .4], r: [-.44, .24, .10, -.5, -.5, -.7, -.7, .7, .2, 0, -.4, .9], legL: [.05, -.78, -.02, 1.1], legR: [-.06, -.49, .18, 1.2], grip: 0, roll: .07, heave: -.05, twist: -.16 }],      // on one toe with the other knee up, the arms giving the beat by turns
    fast: [{ l: [.40, -.20, -.28, .3, -.1, -.9, .8, -.5, -.4, 0, .2, .98], legL: [.03, -.785, -.10, 1.25], legR: [-.02, -.74, -.18, 1.3], grip: 0, roll: -.10, spine: -.10 }, { l: [.43, -.12, -.27, .3, -.1, -.9, .9, -.3, -.4, 0, .2, .98], legL: [.03, -.785, -.13, 1.25], legR: [-.02, -.75, -.15, 1.3], grip: 0, roll: .10, spine: -.10 }],
    on: 'raise', idle: null, run: null, land: ['tip', 'tip', 'brace'],
    trail(C, dt, m) { C.turn = (C.turn || 0) + dt * (5 + m.speed * .15); if (Math.random() < dt * 34) { const a = C.turn + R(-.4, .4), h = R(0, 1.9), r = .55 + h * .35; C.T.puff(C.P.x + Math.cos(a) * r, C.P.y + h, C.P.z + Math.sin(a) * r, { life: .45, vx: -Math.sin(a) * 5, vz: Math.cos(a) * 5, vy: 1.2, s0: .16, s1: .6, r: .78, g: .82, b: .96, a: .22 }); } },
  },
  dashwater: {      // runs on the air, each foot on its own skin of water
    turns: [.9, 1.5, 2.15], tilt: [0, .22, .48], bank: .8, arm: 26, leg: 34, steps: true,
    rest: jog, go: sprint, fast: sprint, on: 'wide', idle: null, run: { l: [.24, -.34, -.34, .6, .3, -.8, .3, -.7, -.6, 0, .2, .98], w: .8, from: 13, back: .26, grip: .2 }, land: ['crouch', 'skate', 'skate'],
    step(C, i) { const p = C.at('boot', i), y = p.y - .04; C.T.ring(p.x, y, p.z, 1.15, .38, null, C.hue); C.T.puff(p.x, y, p.z, { life: .35, vy: -1, s0: .22, s1: .7, r: .7, g: .95, b: .92, a: .5 }); for (let j = 0; j < C.few(3); j++) { const a = R(0, TAU); C.T.puff(p.x, y, p.z, { life: .4, vx: Math.cos(a) * 2.4, vy: R(.6, 2), vz: Math.sin(a) * 2.4, g0: -9, s0: .07, s1: .04, r: .8, g: 1, b: .96, a: .8 }); } },
  },
  brineholm: {      // stands on a column of sea that he lifts out of the ground
    turns: [.22, .5, .8], tilt: [0, .08, .22], bank: 1.1, arm: 8, leg: 9,
    rest: [{ l: [.42, -.30, .12, .5, -.1, -.9, .5, -.5, .6, -.5, 0, .8], legL: [.21, -.69, .10, 0], legR: [-.21, -.69, -.07, .1], grip: .35, heave: .05, spine: .10 }, { l: [.45, -.24, .14, .5, -.1, -.9, .6, -.3, .6, -.5, 0, .8], legL: [.22, -.64, .10, 0], legR: [-.22, -.64, -.07, .1], grip: .25, heave: -.06, spine: .17 }],
    go: [{ l: [.50, .04, .10, .4, -.5, -.8, .9, .1, .4, 0, -.9, .4], r: [-.40, .26, -.10, -.6, -.5, -.6, -.5, .8, -.1, 0, -.6, .8], legL: [.15, -.52, .36, -.1], legR: [-.17, -.56, -.38, .35], grip: .1, twist: -.95, spine: .18, side: .10, heave: .05, roll: .05 }, { l: [.49, .12, .12, .4, -.5, -.8, .9, .3, .4, 0, -.9, .4], r: [-.44, .18, -.12, -.6, -.5, -.6, -.6, .7, -.1, 0, -.6, .8], legL: [.15, -.46, .37, -.1], legR: [-.17, -.50, -.39, .35], grip: .1, twist: -1.02, spine: .26, side: .04, heave: -.06, roll: -.05 }],      // side on to the way he goes, low, one arm ahead and one up behind: a surfer
    fast: [{ l: [.34, -.20, .38, .5, -.3, -.8, .3, -.1, .9, -.3, -.8, .4], r: [-.42, -.30, -.26, -.5, -.1, -.8, -.7, -.6, -.3, 0, -.5, .8], legL: [.10, -.52, .38, -.15], legR: [-.13, -.56, -.38, .45], grip: .1, twist: -.55, spine: .36, heave: -.05, roll: .04 }, { l: [.36, -.12, .36, .5, -.3, -.8, .3, 0, .9, -.3, -.8, .4], r: [-.43, -.22, -.24, -.5, -.1, -.8, -.7, -.5, -.3, 0, -.5, .8], legL: [.10, -.55, .37, -.15], legR: [-.13, -.59, -.37, .45], grip: .1, twist: -.5, spine: .30, heave: .05, roll: -.04 }],
    on: 'low', idle: { l: [.36, -.40, .08, .6, 0, -.9, .05, -.95, .2, -.3, .1, .9], grip: .55 }, run: { l: [.34, -.36, .10, .6, 0, -.9, .1, -.8, .5, -.3, .1, .9], w: .3, from: 3, back: .1, grip: .8 }, land: ['sumo', 'sumo', 'sumo'],
    trail(C, dt, m, q) {
      const { P, T, fx } = C, a = C.at('boot', 0), b = C.at('boot', 1), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = Math.min(a.y, b.y) - .06, g = C.ground(x, z), k = q.air * (1 - q.near * .6); fx.column(x, z, g, y, .62 * C.body.object3D.scale.y, k, m.v);
      if (Math.random() < dt * 30) { const u = R(0, TAU); T.puff(x + Math.cos(u) * .6, y, z + Math.sin(u) * .6, { life: .6, vx: Math.cos(u) * 2 - m.v.x * .1, vy: R(.4, 1.8), vz: Math.sin(u) * 2 - m.v.z * .1, g0: -7, s0: .2, s1: .7, r: .86, g: .95, b: .95, a: .5 }); } if (y - g < 11 && Math.random() < dt * 20) T.kick(x, g, z, R(0, TAU), R(3, 6));
    },
  },
  nightsplice: {      // no walls needed: a line goes up, and somebody up there always has hold of it
    turns: [.26, .62, .95], tilt: [0, .16, .42], bank: 1.2, arm: 22, leg: 20, lines: true,
    rest: [{ l: [.05, .535, .06, .8, .2, -.3, -.1, 1, .1, -.9, 0, .3], r: [-.33, -.34, .10, -.5, 0, -.9, -.4, -.8, .4, .2, 0, .95], legL: [.05, -.76, .02, .6], legR: [-.02, -.52, .14, .5], grip: .9, roll: .07, heave: .05, twist: .15 }, { l: [.05, .53, .09, .8, .2, -.3, -.1, 1, .1, -.9, 0, .3], r: [-.36, -.28, .02, -.5, 0, -.9, -.6, -.7, .3, .2, 0, .95], legL: [.05, -.77, -.03, .7], legR: [-.02, -.56, .10, .6], grip: .9, roll: -.07, heave: -.05, twist: -.15 }],
    go: swing, fast: swing, on: 'hug', idle: null, run: { l: [.27, -.36, -.26, .6, .3, -.8, .3, -.7, -.5, 0, .2, .98], w: .45, from: 5, back: .16, grip: .3 }, land: ['crouch', 'skid', 'skid'],
  },
  kilnmarrow: {      // a fired pot on two jets: arms down, held up by its own heat
    turns: [.55, .7, 1.1], tilt: [-.03, -.22, .95], bank: .7, arm: 9, leg: 10,
    rest: [{ l: [.30, -.41, .06, .6, .1, -.9, .55, -.1, .8, -.8, 0, .5], legL: [.09, -.74, .05, .55], legR: [-.09, -.75, .02, .6], grip: 0, heave: .05, roll: .035, spine: .08 }, { l: [.33, -.39, .04, .6, .1, -.9, .6, 0, .8, -.8, 0, .5], legL: [.09, -.71, .06, .5], legR: [-.09, -.72, .04, .5], grip: 0, heave: -.05, roll: -.035, spine: .12 }],
    go: [{ l: [.36, -.38, -.06, .8, .1, -.5, .3, -.9, .1, -.5, 0, .85], legL: [.20, -.40, .30, .35], legR: [-.20, -.44, .24, .45], grip: 0, heave: .05, roll: .05, spine: .14 }, { l: [.38, -.36, -.02, .8, .1, -.5, .4, -.85, .1, -.5, 0, .85], legL: [.20, -.45, .24, .45], legR: [-.20, -.40, .30, .35], grip: 0, heave: -.05, roll: -.05, spine: .20 }],      // knees drawn up: sits on his own fire as on a stool, both hands pressing down
    fast: [{ l: [.27, -.41, -.24, .7, .1, -.7, .8, .1, .5, -.5, .5, .6], legL: [.10, -.70, .06, 1.1], legR: [-.10, -.72, .02, 1.1], grip: .1, roll: .05, spine: -.06 }, { l: [.27, -.42, -.22, .7, .1, -.7, .8, .1, .5, -.5, .5, .6], legL: [.10, -.72, .02, 1.1], legR: [-.10, -.70, .06, 1.1], grip: .1, roll: -.05, spine: -.06 }],
    on: 'low', idle: { l: [.36, -.38, .10, .6, 0, -.9, .1, -.9, .4, -.3, 0, .95], grip: .4 }, run: { l: [.34, -.36, .08, .6, 0, -.9, .1, -.8, .5, -.3, .1, .9], w: .3, from: 3, back: .08, grip: .7 }, land: ['sumo', 'sumo', 'fist'],
    trail(C, dt, m) { const k = .5 + m.thrust * .8; for (let i = 0; i < 2; i++) { const p = C.at('boot', i); C.T.puff(p.x, p.y - .12, p.z, { life: .3, vy: -5 * k, s0: .34 * k + .1, s1: .06, r: C.hue[0] * .7, g: C.hue[1] * .6, b: C.hue[2] * .5, a: .8, glow: 1 }); if (Math.random() < dt * 22) C.T.flame(p.x, p.y - .25, p.z, 1, .5, .6 * k); } if (Math.random() < dt * 26) { const p = C.at('palm', Math.random() < .5 ? 0 : 1); C.T.puff(p.x, p.y - .1, p.z, { life: .25, vy: -4, s0: .24, s1: .05, r: C.hue[0] * .7, g: C.hue[1] * .6, b: C.hue[2] * .5, a: .7, glow: 1 }); } if (Math.random() < dt * 12) C.T.puff(C.P.x, C.P.y - .3, C.P.z, { life: 1.4, vy: -1, s0: .5, s1: 1.9, r: .2, g: .18, b: .17, a: .22 }); },
  },
  vitrahowl: {      // floats as on a stage, one hand to the chest, one to the gallery
    turns: [.17, .24, .5], tilt: [-.06, .22, .5], bank: .9, arm: 7, leg: 8,
    rest: [{ l: [-.06, -.20, .26, .8, -.3, -.3, -.9, .2, .3, .1, .3, -.95], r: [-.42, .08, .28, -.5, -.6, -.5, -.6, .4, .7, 0, .8, -.5], legL: [.03, -.79, -.02, 1.2], legR: [-.02, -.74, -.10, 1.3], grip: .1, head: -.10, twist: -.14, heave: .06, spine: -.06 }, { l: [.24, -.22, .32, .7, -.4, -.6, .2, .2, .95, -.1, .9, -.3], legL: [.03, -.79, -.02, 1.2], legR: [-.02, -.75, -.07, 1.3], grip: .1, heave: -.03 }, { l: [.42, .08, .28, .5, -.6, -.5, .6, .4, .7, 0, .8, -.5], r: [.06, -.20, .26, -.8, -.3, -.3, .9, .2, .3, -.1, .3, -.95], legL: [.03, -.79, -.02, 1.2], legR: [-.02, -.74, -.10, 1.3], grip: .1, head: -.10, twist: .14, heave: .06, spine: -.06 }, { l: [.26, -.24, .30, .7, -.4, -.6, .2, .1, .95, -.1, .9, -.3], legL: [.03, -.79, -.02, 1.2], legR: [-.02, -.75, -.07, 1.3], grip: .1, heave: -.03 }],
    go: [{ l: [.24, .40, .24, .7, -.1, -.6, .4, .8, .4, -.2, -.4, .9], legL: [.03, -.70, -.28, 1.2], legR: [-.02, -.60, -.42, 1.4], grip: 0, head: -.14, spine: -.18, heave: .04, roll: .03 }, { l: [.31, .32, .32, .7, -.2, -.6, .6, .5, .6, -.2, -.5, .85], legL: [.03, -.62, -.40, 1.4], legR: [-.02, -.70, -.28, 1.2], grip: 0, head: -.10, spine: -.13, heave: -.04, roll: -.03 }],      // the last high note: both arms thrown open upwards, heels drifting behind
    fast: { l: [.24, -.42, -.24, .6, .1, -.8, .5, -.8, -.4, -.2, -.1, .97], legL: [.02, -.785, -.12, 1.35], legR: [-.012, -.78, -.15, 1.35], grip: 0, spine: -.16, head: -.10 },
    on: 'wide', idle: { l: [.20, -.30, .24, .8, -.1, -.7, -.5, -.2, .8, -.2, .9, .2], grip: .15 }, run: null, land: ['tip', 'tip', 'tip'],
    trail(C, dt, m) { C.turn = (C.turn || 0) + dt * 1.6; for (let i = 0; i < 3; i++) if (Math.random() < dt * 20) { const a = C.turn + i * TAU / 3, y = .5 + i * .45; C.T.puff(C.P.x + Math.cos(a) * .85, C.P.y + y, C.P.z + Math.sin(a) * .85, { life: .5, s0: .09, s1: .01, r: C.hue[0] * .8, g: C.hue[1], b: C.hue[2] * .8, a: .9, glow: 1 }); } if ((C.beat = (C.beat || 0) - dt) < 0) { C.beat = m.speed > 8 ? .35 : .9; C.T.ring(C.P.x, C.P.y - .05, C.P.z, 1.5, .8, null, [C.hue[0] * .35, C.hue[1] * .35, C.hue[2] * .35]); } },
  },
  gantrymaw: {      // hangs from a hook that no crane holds, and swings like the load it is
    turns: [.2, .3, .5], tilt: [.02, .40, .72], bank: .9, arm: 9, leg: 6, load: true,
    rest: [{ l: [.34, -.40, .03, .6, 0, -.9, .1, -1, .1, -.3, .05, .95], r: [-.03, .52, .08, -.8, .2, -.3, 0, 1, .1, .6, 0, .8], legL: [.12, -.765, .02, .5], legR: [-.11, -.74, .07, .4], grip: .8, heave: .03, side: -.06 }, { l: [.33, -.42, -.02, .6, 0, -.9, .1, -1, .1, -.3, .05, .95], r: [-.03, .525, .05, -.8, .2, -.3, 0, 1, .1, .6, 0, .8], legL: [.11, -.75, .06, .4], legR: [-.12, -.77, .00, .5], grip: .8, heave: -.03, side: -.02 }],
    go: [{ l: [.16, -.50, .16, .6, -.1, -.9, .2, -.7, .7, -.4, 0, .9], r: [-.02, .525, .05, -.8, .2, -.3, 0, 1, .1, .6, 0, .8], legL: [.10, -.74, -.16, .8], legR: [-.11, -.52, .30, .4], grip: .9, twist: .30 }, { l: [.14, -.48, .22, .6, -.1, -.9, .2, -.6, .7, -.4, 0, .9], r: [-.02, .525, .05, -.8, .2, -.3, 0, 1, .1, .6, 0, .8], legL: [.10, -.75, -.10, .7], legR: [-.11, -.57, .24, .5], grip: .9, twist: .22 }],
    fast: { l: [.32, -.20, .38, .7, -.4, -.7, .1, -.1, 1, -.3, -.9, .2], r: [-.02, .53, .0, -.8, .2, -.3, 0, 1, 0, .6, 0, .8], legL: [.10, -.66, .14, .2], legR: [-.11, -.60, .26, .1], grip: .9, twist: .14, spine: .06 },
    on: 'shrug', idle: { l: [.38, -.38, .08, .6, 0, -.9, .1, -.95, .2, -.3, .1, .9], grip: .5 }, run: { l: [.36, -.36, .10, .6, 0, -.9, .1, -.8, .5, -.3, .1, .9], w: .35, from: 3, back: .12, grip: .8 }, land: ['sumo', 'sumo', 'fist'],
  },
  miregloam: {      // swims through a bank of fog it breathes out as it goes
    turns: [.3, .55, .95], tilt: [.30, 1.05, 1.3], bank: 1.3, arm: 16, leg: 16,
    rest: [{ l: [.17, -.42, .26, .8, .2, -.6, -.1, -.8, .6, -.3, -.3, .9], legL: [.17, -.44, .22, .3], legR: [-.17, -.47, .16, .4], grip: .15, heave: .06, spine: .16, roll: .05 }, { l: [.24, -.34, .32, .8, .1, -.6, 0, -.5, .9, -.3, -.6, .7], legL: [.18, -.48, .18, .5], legR: [-.18, -.44, .22, .3], grip: .05, heave: -.06, spine: .10, roll: -.05 }],
    go: stroke, fast: stroke, on: 'hug', idle: { l: [.17, -.44, .22, .8, .2, -.6, -.1, -.95, .3, -.3, 0, .95], grip: .25 }, run: { l: [.20, -.42, .28, .8, .2, -.6, 0, -.8, .6, -.3, -.2, .9], w: .55, from: 3, back: .14, grip: .15 }, land: ['perch', 'perch', 'perch'],
    trail(C, dt, m) { if (Math.random() < dt * (C.mobile ? 16 : 26)) { const a = R(0, TAU), r = R(.2, .8); C.T.puff(C.P.x + Math.cos(a) * r, C.P.y + R(-.1, .8), C.P.z + Math.sin(a) * r, { life: R(.9, 1.7), vx: -m.v.x * .05, vy: R(-.2, .3), vz: -m.v.z * .05, s0: .8, s1: 2.1, r: .40, g: .46, b: .20, a: .26 }); } },
  },
  hoarkeel: {      // the captain skates, and the ice is there when the blade comes down
    turns: [.16, .5, .8], tilt: [0, .30, .50], bank: 1.1, arm: 14, leg: 13, ice: true,
    rest: [{ l: skateBack, legL: [.08, -.775, .04, 0], legR: [-.09, -.77, -.05, .05], grip: .5, spine: -.05, head: -.04, heave: .02, roll: .02 }, { l: skateBack, legL: [.08, -.765, .04, 0], legR: [-.09, -.78, -.05, .05], grip: .5, spine: -.02, head: .02, heave: -.02, roll: -.02 }],
    go: glideOn(() => ({ l: skateBack, grip: .5 })).map((p) => ({ ...p, spine: p.spine + .5, head: -.36, legL: [p.legL[0], p.legL[1] + .22, p.legL[2] + .12, p.legL[3]], legR: [p.legR[0], p.legR[1] + .22, p.legR[2] + .06, p.legR[3]] })),      // bent low like a racer, hands behind the back
    fast: glideOn((k) => ({ l: [.36 - .1 * k, -.26, .04 - .30 * k, .6, -.1, -.9, .5, -.4, .6 - .6 * k, -.4, 0, .9], r: [-.36 - .1 * k, -.26, .04 + .30 * k, -.6, -.1, -.9, -.5, -.4, .6 + .2 * k, .4, 0, .9], grip: .4 })),
    on: 'wide', idle: { l: skateBack, grip: .5 }, run: { l: [.34, -.30, .02, .6, -.1, -.9, .5, -.5, .4, -.4, 0, .9], w: .4, from: 3, back: .12, grip: .4 }, land: ['skate', 'skate', 'brace'],
  },
};

/** more ways of coming down, in the suit's terms: foot is the ankle [across, height, ahead, toe] left and right, drop how far the hips sink, hold how long it lasts */
export const LANDINGS = {
  sumo: { l: [.40, -.42, .22, .8, .2, -.6, 0, -.8, .6, -.4, 0, .9], r: [-.40, -.42, .22, -.8, .2, -.6, 0, -.8, .6, .4, 0, .9], foot: [.33, .085, .08, 0, -.33, .085, .02, 0], hand: [null, null], drop: .40, back: .46, side: 0, head: -.40, set: .10, hold: .42, grip: [1, 1] },
  tip: { l: [.46, -.14, .04, .4, -.3, -.9, .9, 0, .3, 0, -.5, .85], r: [-.44, -.24, .10, -.4, -.2, -.9, -.8, -.3, .5, 0, -.5, .85], foot: [.07, .085, .17, 0, -.09, .12, -.20, .6], hand: [null, null], drop: .13, back: .03, side: .04, head: -.06, set: .02, hold: .26, grip: [0, 0] },
  cloak: { l: [.49, .10, -.14, .4, -.4, -.9, .85, .4, -.2, 0, -.2, .98], r: [-.14, -.44, .30, -.8, .1, -.5, .2, -.8, .5, .5, .1, .8], foot: [.17, .085, .22, 0, -.15, .12, -.32, .7], hand: [null, null], drop: .44, back: .52, side: .12, head: -.40, set: .08, hold: .40, grip: [.5, .3] },
  perch: { l: [.10, -.52, .24, .8, .3, -.4, .05, -.85, .5, -.5, 0, .85], r: [-.10, -.52, .24, -.8, .3, -.4, -.05, -.85, .5, .5, 0, .85], foot: [.21, .10, .05, .25, -.21, .10, .01, .25], hand: [[.12, .10, .32], [-.12, .10, .32]], drop: .54, back: .74, side: 0, head: -.66, set: .10, hold: .46, grip: [.1, .1] },
  skate: { l: [.44, -.02, -.20, .3, -.2, -1, .8, .1, -.4, .2, -.8, .5], r: [-.32, -.26, .30, -.6, -.1, -.8, -.3, -.2, .9, .6, -.3, .7], foot: [.13, .085, .30, -.05, -.17, .10, -.40, .5], hand: [null, null], drop: .34, back: .34, side: .14, head: -.30, set: .04, hold: .34, grip: [.3, .2] },
};
for (const k in LANDINGS) { const p = LANDINGS[k], f = p.foot; p.name = k; LANDINGS[k] = [p, { ...p, l: flip(p.r), r: flip(p.l), foot: [-f[4], f[5], f[6], f[7], -f[0], f[1], f[2], f[3]], hand: [p.hand[1] && flip(p.hand[1]), p.hand[0] && flip(p.hand[0])], side: -p.side, grip: [p.grip[1], p.grip[0]] }]; }

/* ---------- loops as plain numbers ---------- */
export const WIDE = 40, SPINE = 32, HEAD = 33, GRIP = 34, TWIST = 35, SIDE = 36, ROLL = 37, PITCH = 38, HEAVE = 39;
export function numbers(p) { const o = new Float32Array(WIDE), r = p.r || flip(p.l), a = p.legL || LEG, b = p.legR || flop(a); o.set(p.l || hang, 0); o.set(r, 12); o.set(a, 24); o.set(b, 28); o[SPINE] = p.spine || 0; o[HEAD] = p.head || 0; o[GRIP] = p.grip || 0; o[TWIST] = p.twist || 0; o[SIDE] = p.side || 0; o[ROLL] = p.roll || 0; o[PITCH] = p.pitch || 0; o[HEAVE] = p.heave || 0; return o; }
for (const n of ['rest', 'go', 'fast']) { const w = WAYS.gantrymaw; w[n] = Array.isArray(w[n]) ? w[n].map(other) : other(w[n]); }      // the free hand is the one with the hook
for (const k in WAYS) { const w = WAYS[k]; for (const n of ['rest', 'go', 'fast']) w[n] = (Array.isArray(w[n]) ? w[n] : [w[n]]).map(numbers); for (const n of ['idle', 'run']) if (w[n]) w[n].n = numbers(w[n]); }
/** the loop at u (0..1), smooth through every pose and back to the first */
export function sample(L, u, out) {
  const n = L.length; if (n === 1) { out.set(L[0]); return out; } const x = (u - Math.floor(u)) * n, i = Math.floor(x) % n, t = x - Math.floor(x), b = L[i], c = L[(i + 1) % n];
  if (n === 2) { const k = .5 - .5 * Math.cos(Math.PI * t); for (let j = 0; j < WIDE; j++) out[j] = b[j] + (c[j] - b[j]) * k; return out; }
  const a = L[(i + n - 1) % n], d = L[(i + 2) % n], t2 = t * t, t3 = t2 * t; for (let j = 0; j < WIDE; j++) out[j] = .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3); return out;
}
