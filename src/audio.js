// BORDERLESS - all sound. Real recordings (samples.js, docs/SOUNDS.md) for the world; what is synthetic is a stand-in until they are loaded, and the music.
import { loadSamples, pickSample, hasSample, countOf, sampleState } from './samples.js';
import { CITIES } from './cities.js';
// each engine's voice: pitch, second and third note against the first, brightness, loudness, breath
const VOICE = { saloon: [.9, .5, 1.008, .62, .72, .6], hatch: [1.15, .5, 1.02, .8, .68, .55], ev: [2.2, .5, 1.004, .4, .4, .7], lux: [.58, .5, 1.012, .55, .65, .7], cab: [.66, .5, 1.045, .5, .8, .5], nycab: [.86, .5, 1.03, .64, .82, .55], hkcab: [.74, .5, 1.038, .56, .78, .5], sgcab: [.78, .5, 1.025, .52, .74, .52], dxbcab: [.92, .5, 1.015, .66, .76, .6],
  minibus: [.46, .5, 1.04, .5, 1.05, .8], school: [.38, .5, 1.05, .46, 1.2, .85], parcel: [.5, .5, 1.036, .54, 1, .75], fire: [.3, .5, 1.06, .55, 1.5, 1], lorry: [.34, .5, 1.055, .58, 1.4, .95], rick: [1.35, .5, 1.07, .95, .85, .5], decker: [.33, .5, 1.035, .48, 1.35, .9], coupe: [1.25, .5, 1.011, 1.35, 1, 1.2], sedan: [.95, .5, 1.006, .6, .7, .6], van: [.55, .5, 1.03, .5, 1.1, .7], suv: [.72, .5, 1.02, .75, .95, .8], muscle: [.62, .75, 1.26, 1.1, 1.35, .9], taxi: [.8, .5, 1.05, .5, .85, .5], police: [.85, .75, 1.01, 1, 1.1, 1.1], pickup: [.6, .5, 1.24, .7, 1.15, .7], moto: [1.7, .5, 1.02, 1.5, .85, 1.1],
  lumen: [3.1, 1.5, 1.004, .8, .45, .9], undertow: [1.75, .75, 1.34, 1.9, 1.15, 1.5], petrel: [1.35, .5, 1.02, 1.05, .9, .8], squall: [1.6, .5, 1.25, 1.5, 1.2, 1], kart: [2.7, .5, 1.08, 1.4, .8, .6],
  roadster: [1.05, .75, 1.012, 1.2, 1, .9], wedge: [1.5, .5, 1.008, 1.7, 1.05, 1.3], hyper: [1.3, .75, 1.5, 1.8, 1.15, 1.8], gt: [.9, .5, 1.5, 1.15, 1.1, 1], rally: [1.1, .5, 1.04, 1.4, 1.1, 1.7], desert: [.5, .75, 1.3, .95, 1.35, 1], classic: [.5, .5, 1.12, .55, 1, .6], rod: [.55, .75, 1.35, 1.3, 1.5, 1], medic: [.6, .5, 1.02, .6, 1.05, .8], formula: [2.3, .5, 1.5, 2, 1.1, 1.4], bubble: [1.35, .5, 1.12, .8, .55, .5], truck: [.38, .5, 1.05, .5, 1.35, 1.2], bus: [.42, .5, 1.02, .4, 1.2, 1.1], tank: [.3, .5, 1.4, .8, 1.7, 1.9], scooter: [1.9, .5, 1.06, .9, .5, .7],
  boat: [.7, .5, 1.02, .8, 1.2, 1.3], plane: [.62, .5, 1.5, .9, 1.4, 1.4], jet: [2.6, 1.5, 1.013, 1.6, .5, 3.6], heli: [.3, .5, 1.5, .7, 1.7, 1.8],
  jetski: [2.1, .5, 1.03, 1.3, .8, 1.5], raceboat: [.85, .75, 1.32, 1.5, 1.6, 1.6], patrol: [.42, .5, 1.03, .7, 1.5, 1.3], yacht: [.34, .5, 1.02, .45, 1.1, 1], ship: [.17, .5, 1.01, .4, 1.8, .9],
  prop: [.62, .5, 1.5, .9, 1.4, 1.4], bizjet: [3.4, 1.5, 1.006, 1.2, .35, 2.6], fighter: [2.2, 1.5, 1.02, 1.9, .65, 4.4], quad: [2.6, 1.5, 1.013, 2.2, .75, 1.1], drone: [7.5, 1.02, 1.49, 3.4, .28, .35], balloon: [.3, .5, 1, 2.6, 2.4, 5] };
// what sets a voice apart beyond its pitch. w: wave shapes of the three notes · chop: how deep the sound is cut and how often, in cuts per turn of the engine (hz: per second at full power)
// tone: how much of it is notes at all (0: only air, the balloon's burner)
const LOPE = { chop: [.42, .5] }, KNOCK = { chop: [.34, 1], w: ['square', 'square', 'sawtooth'] }, MARK = {
  rick: { chop: [.62, .5], w: ['square', 'triangle', 'sawtooth'] }, decker: { chop: [.28, 1.5], w: ['triangle', 'square', 'square'] },      // a one-cylinder putter; a big slow diesel
  muscle: LOPE, rod: { chop: [.6, .5] }, classic: { chop: [.3, .5], w: ['triangle', 'square', 'sawtooth'] }, desert: { chop: [.35, .5] }, pickup: { chop: [.2, .5] }, raceboat: { chop: [.5, .5] }, speedboat: { chop: [.15, .5] },
  van: { chop: [.18, 1], w: ['square', 'square', 'sawtooth'] }, truck: KNOCK, bus: { chop: [.22, 1], w: ['triangle', 'square', 'sawtooth'] }, medic: { chop: [.2, 1], w: ['square', 'square', 'sawtooth'] }, tank: { chop: [.4, 1.5], w: ['square', 'sawtooth', 'sawtooth'] }, patrol: KNOCK, yacht: { chop: [.2, 1], w: ['triangle', 'square', 'triangle'] }, ship: { chop: [.6, .5], w: ['square', 'square', 'sawtooth'] },
  lumen: { tone: .7, w: ['sine', 'triangle', 'sine'] }, undertow: { w: ['sawtooth', 'sawtooth', 'triangle'] }, petrel: { chop: [.1, .5] }, squall: { chop: [.25, .5], w: ['sawtooth', 'square', 'sawtooth'] }, kart: { chop: [.5, .5], w: ['square', 'sawtooth', 'triangle'] },
  taxi: { chop: [.12, 1], w: ['triangle', 'square', 'sawtooth'] }, bubble: { chop: [.5, 1], w: ['square', 'triangle', 'square'] }, scooter: { chop: [.45, 1], w: ['square', 'triangle', 'square'] }, moto: { chop: [.3, .5] }, jetski: { chop: [.3, 1], w: ['square', 'sawtooth', 'square'] }, formula: { w: ['sawtooth', 'sawtooth', 'sawtooth'] }, hyper: { w: ['sawtooth', 'sawtooth', 'sawtooth'] }, wedge: { w: ['sawtooth', 'triangle', 'sawtooth'] }, gt: { w: ['sawtooth', 'triangle', 'triangle'] },
  heli: { chop: [.85, 0, 13] }, prop: { chop: [.45, 0, 34] }, quad: { chop: [.3, 0, 41], w: ['triangle', 'sawtooth', 'triangle'] }, drone: { chop: [.25, 0, 63], w: ['triangle', 'triangle', 'square'] }, balloon: { tone: 0, chop: [.22, 0, 7] }, bizjet: { tone: .4, w: ['sine', 'sine', 'sine'] }, fighter: { tone: .6 }, jet: { tone: .5 },
};
const WAVES = ['sawtooth', 'square', 'sawtooth'], NOTHING = {};
const TOPS = [0, 9, 16, 25, 36, 52]; // m/s at redline, per gear
const CHORDS = [ // original progression, MIDI notes
  [41, 57, 64, 67, 72], // Fmaj9
  [38, 57, 60, 65, 67], // Dm11
  [46, 57, 62, 64, 69], // Bbmaj7#11
  [43, 55, 62, 65, 72], // G7sus
  [45, 55, 60, 64, 71], // Am9
  [46, 53, 60, 62, 69], // Bbmaj9
];
const CHORD_LEN = 9, BEAT = 0.625;
// filter type, frequency, Q, gain, decay (s), thump Hz, thump gain
const SURFACES = {
  sand: ['lowpass', 1100, 0.5, 0.22, 0.16, 70, 0.04],
  stone: ['bandpass', 2300, 1.2, 0.24, 0.07, 140, 0.09],
  asphalt: ['bandpass', 1400, 0.8, 0.22, 0.08, 100, 0.09],
  grass: ['highpass', 2600, 0.6, 0.11, 0.14, 80, 0.04],
  wood: ['bandpass', 650, 2.5, 0.3, 0.1, 170, 0.14],
  wet: ['lowpass', 620, 1.1, 0.3, 0.13, 58, 0.09], soil: ['lowpass', 800, 0.6, 0.24, 0.12, 62, 0.08], metal: ['bandpass', 1900, 7, 0.26, 0.16, 320, 0.13], gravel: ['bandpass', 3300, 0.9, 0.3, 0.12, 110, 0.05],
  shallow: ['bandpass', 950, 0.7, 0.42, 0.24, 90, 0.05], puddle: ['bandpass', 1500, 0.8, 0.34, 0.15, 105, 0.07], water: ['lowpass', 900, 0.7, 0.4, 0.3, 70, 0.05],
};

/* ---------- the mix. Every recording is stored equally loud; here stands how loud it is in the world, heard from beside it */
export const LEVELS = {
  click: .10, step: .17, sole: .05, cloth: .07, grit: .06, casing: .07, mech: .2, servo: .16, cash: .22, wings: .1, rattle: .16,        // small things: you notice them, no more
  door: .42, hurt: .42, splash: .4, punch: .6, body: .6, hit: .6, glass: .62, airbrake: .22, horn: .5, gull: .12,                        // things that happen beside you
  pistol: 1.05, smg: .9, rifle: 1.15, minigun: .9, shotgun: 1.3, sniper: 1.4, launcher: 1.3, far: .9, crash: 1.15, ruin: 1.2, thunder: 1.3, boom: 1.85,        // what makes you duck
  bed: .2, surf: .5, wind: .5, rain: .5, road: .32, engine: .62, traffic: .5, squeal: .42, siren: .5,                                      // what goes on all the time
};
// what the sole meets: [recording, level, pitch, seconds late]. The first is the contact, the others are weight and grit
const STEPS = {
  stone: [['stone', 1, 1], ['soil', .3, .8]], asphalt: [['stone', .75, .88], ['gravel', .16, 1.35], ['soil', .35, .8]], grass: [['grass', 1, 1], ['soil', .5, .9]], sand: [['sand', 1.1, .92], ['soil', .35, .75]], soil: [['soil', 1, 1], ['grass', .22, .85]],
  wood: [['wood', 1, 1], ['soil', .25, .7]], metal: [['metal', .9, 1], ['stone', .3, 1.1], ['ping', .12, .8]], gravel: [['gravel', 1, 1], ['soil', .3, .85]], wet: [['stone', .6, .9], ['wet', .75, 1]], puddle: [['puddle', 1, 1], ['stone', .35, .85]], shallow: [['puddle', 1, .85], ['wet', .6, .8]], water: [['splash', .6, 1.1], ['puddle', .7, .75]],
};
// engines: family of loops, pitch of this one against the recording, loudness, its body (Hz it rings at, dB)
const MOTOR = {
  sedan: ['i4', .96, .8, 420, 2], coupe: ['i4', 1.1, 1, 760, 4], suv: ['i4', .84, .95, 260, 3], taxi: ['van', 1.06, .8, 520, 3], rally: ['i4', 1.04, 1.15, 980, 6], bubble: ['single', .92, .5, 640, 5], police: ['v8', 1.06, 1.05, 540, 2], pickup: ['v8', .86, 1.05, 230, 4], muscle: ['v8', .98, 1.2, 310, 4], classic: ['v8', .8, .9, 190, 5], rod: ['v8', 1.12, 1.3, 880, 5], desert: ['v8', .92, 1.2, 420, 5],
  van: ['van', 1, .9, 340, 2], medic: ['van', .93, .95, 610, 2], truck: ['diesel', 1, 1.15, 240, 3], tank: ['diesel', .74, 1.4, 130, 6], bus: ['bus', 1, 1.05, 280, 2], decker: ['bus', .88, 1.1, 190, 4], rick: ['rick', 1, .85, 720, 4], scooter: ['moped', 1, .6, 1150, 4], moto: ['twin', 1, .95, 480, 3], kart: ['single', 1.3, .8, 1250, 5],
  lumen: ['electric', 1.15, .5, 1500, 3], undertow: ['exotic', .93, 1.1, 380, 4], petrel: ['six', .9, .9, 680, 3], squall: ['bike', 1.08, 1.05, 1050, 4], roadster: ['six', 1.03, .95, 450, 2], gt: ['six', .82, 1.05, 260, 4], wedge: ['exotic', 1.08, 1.05, 900, 3], hyper: ['exotic', 1, 1.15, 1300, 5], formula: ['race', 1.9, 1.1, 1700, 4],
  saloon: ['i4', .9, .78, 360, 3], hatch: ['i4', 1.16, .75, 700, 3], ev: ['electric', .95, .4, 1250, 3], lux: ['v8', .76, .7, 160, 3], cab: ['diesel', 1.34, .7, 480, 3], nycab: ['i4', .88, .85, 600, 3], hkcab: ['van', 1.14, .75, 660, 3], sgcab: ['van', 1.2, .7, 760, 3], dxbcab: ['i4', 1, .76, 320, 3],
  minibus: ['bus', 1.16, .95, 360, 3], school: ['bus', .94, 1.05, 230, 3], parcel: ['van', .87, 1, 290, 3], fire: ['diesel', .9, 1.3, 180, 4], lorry: ['diesel', 1.1, 1.2, 320, 4],
  boat: ['boat', .95, 1, 300, 3], speedboat: ['boat', 1.08, 1.05, 520, 3], jetski: ['single', 1.12, .85, 820, 5], raceboat: ['v8', 1.02, 1.3, 240, 6], patrol: ['diesel', 1.15, 1.1, 360, 4], yacht: ['ferry', 1.2, .9, 220, 2], ship: ['ferry', .8, 1.2, 120, 5],
  plane: ['prop', 1, 1.1, 330, 2], prop: ['prop', 1.08, 1.1, 450, 3], heli: ['heli', 1, 1.25, 240, 3], jet: ['jet', 1, .9, 500, 2], bizjet: ['jet', 1.18, .7, 900, 3], fighter: ['jet', .9, 1.25, 220, 5], quad: ['rotor', 1, .6, 1400, 4], drone: ['rotor', 1.5, .35, 2600, 5], balloon: ['burner', 1, .9, 260, 2], suit: ['thrust', 1, .8, 620, 3],
};
const car_ = (r) => r, slow = (r) => 700 + Math.max(0, r - 850) * .33;
// on: loops under load, off: on the overrun, all: always together; map: the game's revs to this engine's own
const FAMILY = {
  i4: { on: 'i4', off: 'i4off', map: car_ }, v8: { on: 'v8', off: 'v8off', map: (r) => r * .95 }, six: { on: 'six', off: 'sixoff', map: (r) => 500 + r * .7 }, exotic: { on: 'exotic', map: (r) => 700 + r * 1.05 }, race: { on: 'race', map: (r) => 1100 + r * .9 },
  van: { on: 'van', on2: ['diesel', 1], map: (r) => 720 + Math.max(0, r - 850) * .5 }, diesel: { on: 'diesel', map: slow }, bus: { on: 'bus', map: slow }, rick: { on: 'rick', map: (r) => 1000 + Math.max(0, r - 850) * .42 }, moped: { on: 'twostroke', map: (r) => 1000 + Math.max(0, r - 850) * .95 }, twin: { on: 'twin', on2: ['bike', 0], map: (r) => 900 + Math.max(0, r - 850) * .85 }, bike: { on: 'twin', on2: ['bike', 0], map: (r) => 1100 + Math.max(0, r - 850) * 1.15 }, single: { on: 'single', map: (r) => 1100 + Math.max(0, r - 850) * .75 },
  boat: { on: 'boat', map: (r) => 700 + r * .62 }, ferry: { on: 'ferry', map: (r) => 430 + r * .09 }, prop: { on: 'prop', map: (r) => 1050 + Math.max(0, r - 1200) * .24 }, heli: { on: 'heli', map: (r) => 2350 + Math.min(4200, Math.max(0, r - 1200)) * .2 },
  jet: { all: [['roar', 1, 0], ['whine', .55, .5]], map: (r) => .78 + clamp((r - 1200) / 4200) * .5 }, thrust: { all: [['roar', .7, .25], ['burner', .9, .1]], map: (r) => .85 + clamp((r - 1400) / 4000) * .6 }, burner: { all: [['burner', 1, 0]], map: () => 1, gate: true }, rotor: { all: [['prop', .8, 1.6], ['emotor', .5, .7]], map: (r) => .8 + clamp((r - 1200) / 4200) * .6 }, electric: { all: [['emotor', .8, 0]], map: (r) => .35 + r / 3600 },
};
// the bed of every place: [loop, which, how loud, pitch]. Each city is its own mixture
const BEDS = {
  home: [['city', 0, .35, .96], ['wash', 0, .3, .8]], nyc: [['city', 1, .8, 1], ['crowd', 0, .16, .94]], midtown: [['city', 1, .85, 1.05], ['city', 2, .18, .9], ['crowd', 0, .3, 1]], miami: [['city', 0, .7, 1.03], ['wash', 0, .16, 1]], beach: [['wash', 0, .5, .92], ['city', 0, .35, 1.06], ['crowd', 0, .22, 1.05]], la: [['city', 0, .95, .9], ['cabin', 0, .1, .7]],
  london: [['city', 0, .5, 1.1], ['city', 1, .3, .88], ['crowd', 0, .2, .97]], dubai: [['city', 0, .6, .84], ['wind', 0, .18, .7]], singapore: [['city', 4, .7, 1], ['city', 0, .3, 1]], hongkong: [['city', 4, .3, .9], ['city', 1, .7, 1.1], ['crowd', 0, .36, 1.06]], bangalore: [['city', 2, 1, 1], ['crowd', 0, .3, .92]],
  airport: [['airport', 0, .9, 1], ['wind', 0, .2, .8]], room: [['room', 0, .36, 1]], sky: [['wind', 0, .5, .75]], sea: [['wash', 0, .6, .85], ['wind', 0, .25, .8]],
};
const WARM = { miami: 1, beach: 1, la: .6, dubai: .4, singapore: 1, hongkong: .7, bangalore: .9, home: .7 }, ROAD = { asphalt: 1, stone: 1, '': 1 }, NONE = {};

const clamp = (v, a = 0, b = 1) => (v > a ? (v < b ? v : b) : a); // NaN -> a
const rand = (a, b) => a + Math.random() * (b - a);
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Nothing in the world sounds the same twice. Every one-shot draws a take (pitch, loudness, brightness, length) from a shuffled bag, never the
// one it used last, and adds a little chance on top. group: who shares a limit on voices; max: how many at once, the oldest makes room;
// at: which argument is the distance, far: beyond that many metres it is not played at all; spread: how different the takes are
const KINDS = {
  footstep: { group: 'step', max: 5, spread: 1 }, grunt: { group: 'voice', max: 4, at: 0, far: 60, spread: 1.2 }, jump: { group: 'step', max: 5, spread: .8 }, land: { group: 'step', max: 5, spread: .8 }, door: { group: 'thing', max: 6, spread: .5 },
  impact: { group: 'hit', max: 6, spread: 1.1 }, glass: { group: 'hit', max: 6, spread: 1 }, explosion: { group: 'boom', max: 4, at: 0, far: 700, spread: 1.1 }, ruin: { group: 'ruin', max: 9, at: 1, far: 500, spread: 1 },
  shot: { group: 'shot', max: 10, at: 1, far: 190, spread: 1 }, hit: { group: 'hit', max: 6, at: 1, far: 90, spread: 1 }, splash: { group: 'thing', max: 6, at: 0, far: 120, spread: 1 }, whoosh: { group: 'hit', max: 6, spread: 1 }, flap: { group: 'thing', max: 6, at: 0, far: 40, spread: 1 }, spray: { group: 'thing', max: 6, spread: .6 }, reload: { group: 'thing', max: 6, spread: .5 }, punch: { group: 'hit', max: 6, spread: 1.2 }, cash: { group: 'thing', max: 6, spread: .15 }, click: { group: 'ui', max: 3, spread: .2 },
};
// pitch, loudness, brightness, length, each against 1
const TAKES = [[1, 1, 1, 1], [.945, 1.05, .88, 1.1], [1.06, .92, 1.1, .92], [.975, .86, 1.16, .96], [1.03, 1.08, .93, 1.06], [.915, .97, 1.04, 1.14]];
// guns. crack: brightness and loudness; body: note, where it falls to, loudness; len; tail: how much of the street answers; bolt: seconds until the mechanism clicks
const GUN = {
  pistol: { crack: [5200, .44], body: [165, 48, .32], len: .13, tail: .5, bolt: .07 }, smg: { crack: [5900, .30], body: [200, 62, .18], len: .08, tail: .28, bolt: .04 }, rifle: { crack: [4700, .52], body: [135, 40, .40], len: .17, tail: .7, bolt: .06 },
  shotgun: { crack: [1900, .62], body: [105, 30, .52], len: .3, tail: .85, bolt: .42 }, sniper: { crack: [4200, .66], body: [110, 28, .56], len: .28, tail: 1.1, bolt: .5 }, minigun: { crack: [5000, .3], body: [170, 60, .22], len: .07, tail: .3, bolt: 0 },
};

const small = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export function createAudio() {
  let ctx = null, n = null, n_ = null, muted = false, seenT = -1, seenAt = 0;
  const heard = { type: '', hz: 0, beat: 0, deep: 0, tone: 1, air: 0, wave: '', bright: 1, loud: 1 };
  let lift = 0, musicOn = false, gear = 1, shift = 0, rpm = 850, time = 0, drive = 0;
  let chord = 0, nextChord = 0, nextPluck = 0, nextBeat = 0, beat = 0, nextGull = 4;

  // smooth parameter change; skips redundant automation events
  function set(p, v, tc = 0.08) {
    if (p._v !== undefined && Math.abs(v - p._v) <= Math.abs(v) * 0.004 + 1e-5) return;
    p._v = v;
    p.setTargetAtTime(v, ctx.currentTime, tc);
  }
  function gainNode(v, dest) { const g = ctx.createGain(); g.gain.value = v; g.connect(dest); return g; }
  function filter(type, f, q, dest) {
    const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dest); return b;
  }
  function noiseSrc(dest, rate = 1) {
    const s = ctx.createBufferSource(); s.buffer = n.buffer; s.loop = true; s.playbackRate.value = rate;
    s.connect(dest); s.start(ctx.currentTime, Math.random() * 1.9); return s;
  }
  function osc(type, f, dest) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(dest); o.start(); return o;
  }
  // persistent noise layer: noise -> filter -> gain(0)
  function layer(type, f, q, rate = 1, dest = n.sfx) {
    const g = gainNode(0, dest), fl = filter(type, f, q, g); noiseSrc(fl, rate); return { g: g.gain, f: fl.frequency };
  }

  function build() {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = 0.008; comp.release.value = 0.25;
    // up to a full level for a phone's small speaker, with a hard stop above it
    const wall = ctx.createDynamicsCompressor(); wall.threshold.value = -3; wall.knee.value = 0; wall.ratio.value = 20; wall.attack.value = .001; wall.release.value = .08; comp.connect(gainNode(1.45, wall)); wall.connect(ctx.destination); n_ = wall;
    const phone = small(), out = gainNode(0, phone ? filter('highpass', 105, .7, comp) : comp);      // what a phone cannot play only takes room from what it can
    n = { out, sfx: gainNode(0.8, out), music: gainNode(0.55, out) }; n.bed = gainNode(1, n.sfx);      // all that goes on underneath; big events push it down
    // a phone plays almost nothing under 200 Hz. What lies there is given overtones it can play, and the ear puts the deep note back by itself
    n.small = gainNode(1.3, out); if (phone) { const top = filter('lowpass', 1100, .5, n.small), from = filter('highpass', 230, .7, top), bend = ctx.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; c[i] = Math.tanh(3.2 * x) * .7 + Math.min(1, x * x * 2.5) * .4; } bend.curve = c; bend.connect(from); n.sfx.connect(filter('lowpass', 150, .7, filter('lowpass', 150, .7, bend))); }
    const len = ctx.sampleRate * 2;
    n.buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = n.buffer.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // engine
    const eg = gainNode(0, n.sfx), lp = filter('lowpass', 600, 1.2, eg); n.fake = eg;
    // notes -> tone -> filter -> chop (a gain another slow note pushes up and down) -> loudness
    lp.disconnect(); const cut = gainNode(1, eg), tone = gainNode(1, lp), deep = gainNode(0, cut.gain), beat = osc('sine', 10, deep); lp.connect(cut);
    n.engine = { g: eg.gain, f: lp.frequency, tone: tone.gain, cut: cut.gain, deep: deep.gain, beat: beat.frequency, type: '',
      o: [osc('sawtooth', 30, gainNode(0.5, tone)), osc('square', 15, gainNode(0.3, tone)), osc('sawtooth', 30.3, gainNode(0.35, tone))] };
    n.intake = layer('bandpass', 400, 1.5, 1, lp);
    n.tyre = layer('lowpass', 300, 0.7, 0.7);
    n.squeal = layer('bandpass', 1900, 14);
    n.wind = layer('bandpass', 500, 0.6, 0.9);
    n.surf = layer('lowpass', 500, 0.4, 0.8);
    n.foam = layer('highpass', 2500, 0.4, 1.1);
    n.city = layer('bandpass', 170, 0.8, 0.5);
    // the street answering: an echo built once out of fading noise, with two walls in it
    try { const L = ctx.sampleRate * 1.3 | 0, ir = ctx.createBuffer(2, L, ctx.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let low = 0; for (let i = 0; i < L; i++) { const u = i / ctx.sampleRate, wall = Math.exp(-(((u - .11 - c * .017) / .012) ** 2)) * 1.6 + Math.exp(-(((u - .27 + c * .03) / .02) ** 2)) * .8; low += ((Math.random() * 2 - 1) - low) * Math.max(.06, .5 - u * .5); q[i] = low * (Math.exp(-u * 5.2) * .55 + wall * .8) * Math.min(1, u / .012); } } const r = ctx.createConvolver(); r.buffer = ir; r.connect(gainNode(.9, n.sfx)); n.room = r; } catch { n.room = null; }
    n.padBus = filter('lowpass', 1100, 0.5, n.music);
    // siren: a slow wail bending one oscillator; horn: two notes a third apart. Both idle at zero gain.
    n.sirenPan = ctx.createStereoPanner?.(); n.sirenPan?.connect(n.sfx);
    const sg = gainNode(0, n.sirenPan || n.sfx), so = osc('triangle', 820, filter('lowpass', 2200, 0.7, sg)), depth = ctx.createGain();
    depth.gain.value = 260; depth.connect(so.frequency); osc('sine', 0.45, depth);
    n.siren = sg.gain;
    const hg = gainNode(0, n.sfx), hf = filter('lowpass', 1800, 0.7, hg);
    osc('square', 370, gainNode(0.5, hf)); osc('square', 466, gainNode(0.4, hf));
    n.horn = hg.gain;
  }

  /* ---------- recordings */
  let motor = null, place = '', mine = 'pistol', beds = null, near3 = null, scanT = 0, hornLoop = null, braked = 0; const held = {}, O = {};
  /** one recording, once. o: level, rate, delay, d (metres: quieter, duller, later), pan, lp, hp, wet (street echo), i (which), cut (seconds), dest. Says false when it is not loaded */
  function play(name, o = NONE) {
    if (!ready()) return false; const q = pickSample(name, o.i ?? -1); if (!q) return false; const d = o.d || 0, T = now, t = ctx.currentTime + (o.delay || 0) + d / 340, rate = (o.rate || 1) * (T ? 1 + (T.pitch - 1) * .7 : 1) * rand(.985, 1.015), long = Math.min(q.len / rate, o.cut || 99);
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = q.buffer; s.playbackRate.value = rate; g.gain.value = (o.level ?? .5) * (T ? T.loud : rand(.92, 1.06)) / (1 + d / (o.reach || 14)); let a = s;
    const shelf = T && Math.abs(T.bright - 1) > .02 ? (T.bright - 1) * 22 : 0; if (shelf) { const f = ctx.createBiquadFilter(); f.type = 'highshelf'; f.frequency.value = 2600; f.gain.value = shelf; a.connect(f); a = f; }
    const lp = Math.min(o.lp || 2e4, 19000 / (1 + d / 28)); if (lp < 15000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = .5; a.connect(f); a = f; } if (o.hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = o.hp; a.connect(f); a = f; }
    a.connect(g); let end = g; if (o.pan && ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = clamp(o.pan, -1, 1); g.connect(end); } end.connect(o.dest || n.sfx); if (o.wet && n.room) { const w = ctx.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(n.room); }
    if (o.cut && o.cut < q.len / rate) { g.gain.setValueAtTime(g.gain.value, t + long * .7); g.gain.linearRampToValueAtTime(0, t + long); } s.start(t, q.at, q.len); if (long < q.len / rate) s.stop(t + long + .01); s.onended = () => end.disconnect(); if (T) { T.g.push(g); T.end = Math.max(T.end, t + long); } return true;
  }
  /** an endless one: { g, r, f } are its gain, speed and lowpass. Null while it is not loaded */
  function hold(name, i = 0, dest = n?.sfx) {
    if (!ctx || !n || !hasSample(name)) return null; const q = pickSample(name, i), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = q.buffer; s.loop = true; s.loopStart = q.at; s.loopEnd = q.at + q.len; f.type = 'lowpass'; f.frequency.value = 19000; f.Q.value = .4; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(dest); s.start(ctx.currentTime, q.at + Math.random() * q.len * .98);
    return { g: g.gain, r: s.playbackRate, f: f.frequency, rpm: q.rpm, quiet: 0, stop(after = .1) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, after / 3); s.stop(ctx.currentTime + after * 2); s.onended = () => g.disconnect(); } };
  }
  /** keeps a loop at this level; made when first needed, let go after ten quiet seconds. True when the recording does the work */
  function steady(key, name, i, level, rate = 1, lp = 0, tc = .1, dest = n.bed) {
    let h = held[key]; if (!h) { if (level < .0005) return hasSample(name); h = held[key] = hold(name, i, dest); if (!h) { delete held[key]; return false; } } set(h.g, level, tc); set(h.r, rate, .08); if (lp) set(h.f, lp, .1);
    if (level < .0005) { if ((h.quiet += step) > 10) { h.stop(); delete held[key]; } } else h.quiet = 0; return true;
  }
  let step = 0;
  /** the bed makes room for what is big, and comes back slowly */
  function duck(k) { if (!n || k < .08) return; const t = ctx.currentTime, g = n.bed.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - .8 * clamp(k), t, .012); g.setTargetAtTime(1, t + .2 + .7 * clamp(k), .55); }

  /* an engine: two to four recorded loops at known revs. All turn at the same speed of the same engine, so nothing beats; loudness passes from one to the next */
  function engine(type, dest = n.sfx) {
    const M = MOTOR[type] || MOTOR.coupe, F = FAMILY[M[0]], L = [], bus = gainNode(0, dest), lp = filter('lowpass', 3000, .5, bus), body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = M[3]; body.Q.value = .9; body.gain.value = M[4]; body.connect(lp); const t = ctx.currentTime + .005;
    const add = (name, i, side, w, off) => { const q = pickSample(name, i); if (!q) return false; const s = ctx.createBufferSource(), g = gainNode(0, body); s.buffer = q.buffer; s.loop = true; s.loopStart = q.at; s.loopEnd = q.at + q.len; s.connect(g); s.start(t, q.at); L.push({ s, g: g.gain, rpm: q.rpm || 1, side, w, off }); return true; };
    if (F.all) { for (const [name, w, off] of F.all) if (!add(name, 0, 0, w, off)) return null; } else { if (!hasSample(F.on)) return null; for (let i = 0; i < countOf(F.on); i++) add(F.on, i, 1, 1); if (F.on2) add(F.on2[0], F.on2[1], 1, 1); if (F.off) for (let i = 0; i < countOf(F.off); i++) add(F.off, i, -1, 1); }
    L.sort((a, b) => a.side - b.side || a.rpm - b.rpm); return { type, M, F, L, bus: bus.gain, lp: lp.frequency, at: 0, load: 0, stop() { bus.gain.cancelScheduledValues(ctx.currentTime); bus.gain.setTargetAtTime(0, ctx.currentTime, .05); for (const q of L) q.s.stop(ctx.currentTime + .4); L[0].s.onended = () => bus.disconnect(); } };
  }
  /** revs in the game's count, load 0..1, loudness, lowpass. Returns the engine's own revs */
  function turn(E, revs, load, level, lp, tc = .035) {
    const F = E.F, x = F.map(revs) * E.M[1], t = ctx.currentTime; E.load = load; const moved = Math.abs(x - E.at) > x * .0004; if (moved) E.at = x;
    if (F.all) { for (const q of E.L) { if (moved) q.r_ = x + (x - .8) * q.off + (q.off > 1 ? q.off : 0); if (moved) q.s.playbackRate.setTargetAtTime(clamp(q.r_, .2, 4), t, tc); set(q.g, q.w, .06); } }
    else for (let side = -1; side < 2; side += 2) {
      let a = null, b = null; for (const q of E.L) if (q.side === side) { if (q.rpm <= x) a = q; else if (!b) b = q; } if (!a && !b) continue; const both = F.off ? (side > 0 ? Math.sin(load * Math.PI / 2) : Math.cos(load * Math.PI / 2)) : 1, u = a && b ? clamp((Math.log(x / a.rpm) / Math.log(b.rpm / a.rpm) - .15) / .7) : 0;
      for (const q of E.L) if (q.side === side) { const k = q === a ? Math.cos(u * Math.PI / 2) : q === b ? (a ? Math.sin(u * Math.PI / 2) : 1) : 0; set(q.g, k * both, .05); if (moved) q.s.playbackRate.setTargetAtTime(clamp(x / q.rpm, .25, 4), t, tc); }
    }
    set(E.bus, level * E.M[2], .07); set(E.lp, lp, .08); return x;
  }

  /* the nearest cars and craft around you, each from its own side. Three at a time */
  function around(dt, s) {
    if (!s.cars && !s.craft || !hasSample('i4')) return; near3 ||= [0, 1, 2].map(() => ({ c: null, e: null, d: 0, pd: 0, pan: null, age: 0 }));
    if ((scanT -= dt) <= 0) { scanT = .3; for (const v of near3) if (v.c && (gone(v.c, s) || far2(v.c, s) > 80 * 80)) drop(v);
      for (let round = 0; round < 3; round++) { let best = null, bd = 60 * 60; for (let L = 0; L < 2; L++) { const list = L ? s.craft : s.cars; if (list) for (const c of list) { if (gone(c, s) || near3[0].c === c || near3[1].c === c || near3[2].c === c) continue; const d = far2(c, s); if (d < bd) { bd = d; best = c; } } } if (!best) break;
        let w = near3[0]; for (const v of near3) if (!v.c) { w = v; break; } else if (far2(v.c, s) > far2(w.c, s)) w = v; if (w.c && far2(w.c, s) < bd * 1.5) break; drop(w); const p = ctx.createStereoPanner ? ctx.createStereoPanner() : gainNode(1, n.sfx); if (p.pan) p.connect(n.sfx); const e = engine(MOTOR[best.type] ? best.type : best.S?.kind && MOTOR[best.S.kind] ? best.S.kind : 'sedan', p); if (!e) break; w.c = best; w.e = e; w.pan = p; w.pd = Math.sqrt(bd); } }
    for (const v of near3) { if (!v.c) continue; const c = v.c, S = c.state || c, d = Math.sqrt(far2(c, s)), sp = Math.abs(c.state ? S.speed : c.v) || 0, close = clamp((v.pd - d) / Math.max(dt, .008), -60, 60); v.pd += (d - v.pd) * Math.min(1, dt * 12); const dx = (S.x - s.x) / (d + 1), dz = (S.z - s.z) / (d + 1), side = -(dx * Math.cos(s.yaw || 0) - dz * Math.sin(s.yaw || 0));
      const revs = (c.spool !== undefined ? 1200 + c.spool * 4200 : 900 + sp % 9 * 260 + Math.min(sp, 30) * 40) / (1 - clamp(close, -40, 40) / 343); turn(v.e, revs, clamp(sp / 12, .15, .7), LEVELS.traffic * (.35 + Math.min(.65, sp / 16)) / (1 + d / 7), 9000 / (1 + d / 16), .09); if (v.pan.pan) set(v.pan.pan, clamp(side * 1.1, -.9, .9), .08); }
  }
  const far2 = (c, s) => { const S = c.state || c; return (S.x - s.x) ** 2 + (S.z - s.z) ** 2 + ((S.y || 0) - (s.y || 0)) ** 2; }, gone = (c, s) => c === s.own || c.wreck || c.gone || c.parked || c.type === 'bicycle' || c.moving === false && !(c.spool > .05) || c.state && !(c.spool > .05) && !(Math.abs(c.state.speed) > 1);
  function drop(v) { if (v.e) { v.e.stop(); const p = v.pan; setTimeout(() => p.disconnect(), 600); } v.c = v.e = null; }

  /** the bed: where you are decides, and one place fades slowly into the next */
  function bedOf(s) { if (s.inside) return 'room'; if (s.place && BEDS[s.place]) return s.place; if ((s.y || 0) > 160) return 'sky'; if (s.city && BEDS[s.city]) return s.city; if (s.x === undefined) return 'home'; let best = 'home', bd = 1500 * 1500; for (const id in CITIES) { const C = CITIES[id], d = (C.x - s.x) ** 2 + (C.z - s.z) ** 2; if (d < bd) { bd = d; best = id; } } return best; }
  function bed(s, near, inside) {
    place = bedOf(s); const h = s.hour ?? 14, dark = clamp(h > 12 ? (h - 19) / 2 : (7 - h) / 1.5), street = (1 - near * .5) * inside * LEVELS.bed, warm = WARM[place] || 0; let real = false;
    for (const id in BEDS) { const on = id === place; if (!on && !(beds && beds[id])) continue; beds ||= {}; let left = 0; const B = BEDS[id]; for (let j = 0; j < B.length; j++) { const q = B[j], level = on ? q[2] * (id === 'room' ? LEVELS.bed : street) * (q[0] === 'city' || q[0] === 'crowd' ? 1 - dark * .55 : 1) : 0; if (steady(KEY(id, j), q[0], q[1], level, q[3], inside < 1 && id !== 'room' ? 2500 : 16000, 1.3)) real = true; if (held[KEY(id, j)]) left++; } beds[id] = on || left > 0; }
    if (place !== 'room' && place !== 'sky' && place !== 'sea') { steady('dark', 'city', 3, dark * street * .5, .97, 0, 2); steady('insects', 'night', 0, dark * warm * street * .5, 1, 0, 2); } else { steady('dark', 'city', 3, 0); steady('insects', 'night', 0, 0); } return real;
  }
  const keys = {}; function KEY(id, j) { return (keys[id] ||= [0, 1, 2].map((q) => 'bed ' + id + q))[j]; }

  /* ---------- takes and voices */
  const bags = {}, live = []; let now = null;
  function take(name, spread) {
    const B = bags[name] ||= { left: [], last: -1 }; if (!B.left.length) { B.left = TAKES.map((_, i) => i); for (let i = B.left.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [B.left[i], B.left[j]] = [B.left[j], B.left[i]]; } if (B.left[B.left.length - 1] === B.last) B.left.unshift(B.left.pop()); }
    const i = B.last = B.left.pop(), T = TAKES[i], k = (v, r) => 1 + (v - 1) * spread + (Math.random() - .5) * r * spread; return { i, pitch: k(T[0], .03), loud: k(T[1], .08), bright: k(T[2], .08), long: k(T[3], .06) };
  }
  function hush(e, t) { for (const g of e.g) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .012); } }
  /** play one sound as an event of its own: with a take, within its group's limit */
  function event(name, args, play) {
    if (!ready()) return; const K = KINDS[name], d = K.at === undefined ? 0 : +args[K.at] || 0; if (d > K.far) return; const t = ctx.currentTime; for (let i = live.length - 1; i >= 0; i--) if (live[i].end < t) live.splice(i, 1);
    // what is near you, and above all your own, is worth more than what is far away
    const peers = live.filter((e) => e.group === K.group); if (peers.length >= K.max) { let w = peers[0]; for (const e of peers) if (e.d > w.d + 15 || Math.abs(e.d - w.d) <= 15 && e.t0 < w.t0) w = e; if (w.d + 30 < d) return; hush(w, t); live.splice(live.indexOf(w), 1); }
    const e = { name, group: K.group, d, t0: t, end: t + .1, g: [], ...take(name + (name === 'shot' || name === 'footstep' || name === 'ruin' ? args[0] : ''), K.spread) }, was = now; live.push(e); now = e; try { play(...args); } finally { now = was; }
  }

  /** a gun: the recording near you; further off the crack goes, the roll over the roofs stays, and it comes late */
  function shoot(kind, d) {
    const K = hasSample(kind) && LEVELS[kind] ? kind : 'pistol'; if (!hasSample(K)) return false; const far = clamp((d - 25) / 70), L = LEVELS[K], big = K === 'shotgun' || K === 'sniper' || K === 'launcher'; if (d < 4) { mine = K; duck(big ? .75 : .45); }
    if (far < 1) play(K, { level: L * (1 - far * .8), d, reach: 16, wet: (big ? .35 : .2) + Math.min(.4, d / 80) }); if (far > 0 && !play('farshot', { level: LEVELS.far * L * far, d, reach: 60, rate: big ? .9 : 1.12, wet: .25 }) && far === 1) play(K, { level: L, d, reach: 16, wet: .6 });
    if (d < 4) { if (big) play('thud', { level: L * .3, rate: 1.2 }); if (K === 'shotgun') play('pump', { level: LEVELS.mech, delay: .42 }); else if (K === 'sniper') play('bolt', { level: LEVELS.mech * 1.2, delay: .5 }); if (K !== 'launcher') play('casing', { level: LEVELS.casing, delay: K === 'shotgun' ? .75 : K === 'sniper' ? 1.1 : rand(.34, .5), pan: .35 }); } return true;
  }
  const ready = () => ctx && ctx.state === 'running' && !muted;

  // one-shot envelope: silent -> peak -> exponential tail
  function env(dest, t, peak, attack, decay) {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0, t + attack, decay / 4);
    g.connect(dest); return g;
  }
  function burst(type, f, q, peak, decay, delay = 0, attack = 0.004, wet = 0) {
    if (now) { f *= now.bright * now.pitch; peak *= now.loud; decay *= now.long; }
    const t = ctx.currentTime + delay, g = env(n.sfx, t, peak * rand(0.8, 1.15), attack, decay); if (now) { now.g.push(g); now.end = Math.max(now.end, t + attack + decay); }
    if (wet && n.room) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(n.room); }
    const fl = filter(type, Math.min(f * rand(0.85, 1.17), 15000), q * rand(0.85, 1.2), g);
    const s = ctx.createBufferSource(); s.buffer = n.buffer; s.loop = true; s.playbackRate.value = rand(0.85, 1.18);
    s.connect(fl); s.start(t, Math.random() * 1.9); s.stop(t + attack + decay * 1.8);
    s.onended = () => g.disconnect();
  }
  function tone(type, f0, f1, peak, decay, delay = 0, attack = 0.004, dest = n.sfx) {
    if (now) { f0 *= now.pitch; f1 *= now.pitch; peak *= now.loud; decay *= now.long; }
    const t = ctx.currentTime + delay, g = env(dest, t, peak, attack, decay); if (now) { now.g.push(g); now.end = Math.max(now.end, t + attack + decay); }
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + decay);
    o.connect(g); o.start(t); o.stop(t + attack + decay * 1.8);
    o.onended = () => g.disconnect();
  }

  function gull(near) {
    let dest = n.sfx;
    if (ctx.createStereoPanner) { dest = ctx.createStereoPanner(); dest.pan.value = rand(-0.8, 0.8); dest.connect(n.sfx); }
    const bp = filter('bandpass', rand(1700, 2400), 2, dest);
    const calls = 1 + (Math.random() * 4 | 0), base = rand(850, 1250), peak = (0.015 + 0.05 * near) * rand(0.6, 1);
    for (let i = 0; i < calls; i++) {
      const at = i * rand(0.28, 0.36), len = rand(0.16, 0.3), f = base * rand(0.92, 1.08);
      tone('sawtooth', f, f * 1.45, peak * 0.6, len * 0.4, at, 0.04, bp);
      tone('sawtooth', f * 1.45, f * 0.85, peak, len, at + len * 0.4, 0.02, bp);
    }
    setTimeout(() => { bp.disconnect(); if (dest !== n.sfx) dest.disconnect(); }, 3000);
  }

  function padVoice(midi, t, level) {
    const g = ctx.createGain(); g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 3);
    g.gain.setTargetAtTime(0, t + CHORD_LEN - 0.5, 1.1);
    g.connect(n.padBus);
    for (let i = 0; i < 2; i++) {
      const o = ctx.createOscillator(); o.type = i ? 'sine' : 'triangle';
      o.frequency.value = hz(midi); o.detune.value = i ? 7 : -6;
      o.connect(g); o.start(t); o.stop(t + CHORD_LEN + 6);
      if (i) o.onended = () => g.disconnect();
    }
  }

  function music() {
    const now = ctx.currentTime;
    if (nextChord < now - 0.5) nextChord = now + 0.1;
    if (now + 0.2 >= nextChord) {
      const c = CHORDS[chord % CHORDS.length];
      for (let i = 0; i < c.length; i++) padVoice(c[i], nextChord, i ? 0.022 : 0.035);
      chord++; nextChord += CHORD_LEN;
      if (nextPluck < now) nextPluck = now + rand(2, 4);
    }
    const c = CHORDS[(chord + CHORDS.length - 1) % CHORDS.length];
    if (now >= nextPluck) {
      const f = hz(c[1 + (Math.random() * (c.length - 1) | 0)] + 12), v = rand(0.03, 0.06);
      tone('triangle', f, f, v, rand(1, 1.8), 0, 0.008, n.music);
      tone('sine', f * 2, f * 2, v * 0.25, 0.4, 0, 0.005, n.music);
      nextPluck = now + BEAT * (1 + (Math.random() * (drive > 0.5 ? 3 : 6) | 0));
    }
    if (nextBeat < now - 0.2) nextBeat = now + 0.05;
    if (now + 0.15 >= nextBeat) {
      if (drive > 0.04) {
        const d = nextBeat - now, f = hz(c[0]);
        tone('sine', f, f, 0.09 * drive * (beat % 2 ? 0.55 : 1), 0.35, d, 0.02, n.music);
        const h = hz(c[1 + beat % (c.length - 1)]);
        tone('triangle', h, h, 0.02 * drive, 0.2, d + BEAT / 2, 0.01, n.music);
      }
      beat++; nextBeat += BEAT;
    }
  }

  const api = {
    start() {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phones */ }      // like a video or a music app: heard with the ring switch on silent too
      if (!ctx) {
        try { ctx = new AC(); build(); } catch { ctx = null; n = null; return; }
        set(n.out.gain, muted ? 0 : 0.7, 0.3); motor = near3 = beds = hornLoop = null; for (const k in held) delete held[k]; setTimeout(() => ctx && loadSamples(ctx), 400);      // the title screen comes first
      }
      this.resume();
    },
    setMuted(v) { muted = !!v; if (ctx) set(n.out.gain, muted ? 0 : 0.7, 0.05); },
    get muted() { return muted; }, /** what the engine is playing now, for tests */ get heard() { return heard; },
    /** call from a touch: starts sound again if the phone stopped it, or if its clock stands still although it says it runs */
    wake() {
      if (!ctx || ctx.state === 'closed') { ctx = null; n = null; live.length = 0; this.start(); return; }
      if (ctx.state !== 'running') { this.resume(); return; } const t = performance.now(); if (ctx.currentTime !== seenT) { seenT = ctx.currentTime; seenAt = t; } else if (t - seenAt > 1500) { seenAt = t; ctx.suspend().then(() => ctx.resume()).catch(() => {}); }
    },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    resume() { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); },

    update(dt, s) {
      if (!ctx || ctx.state !== 'running' || !s) return;
      dt = clamp(dt, 0, 0.1); time += dt; step = dt;
      const car = s.mode === 'car', raw = +s.speed || 0, v = Math.min(Math.abs(raw), 80);
      const thr = clamp(+s.throttle || 0, -1, 1), slide = clamp(+s.slide || 0);
      // braking is no load; reversing is
      const load = raw > 1 ? clamp(thr) : Math.abs(thr);

      if (!car) gear = 1;
      else if (shift <= 0) {
        if (gear < 5 && v > TOPS[gear] * 0.92) { gear++; shift = 0.2; }
        else if (gear > 1 && v < TOPS[gear - 1] * 0.75) { gear--; shift = 0.14; }
      }
      shift -= dt;
      const V = VOICE[s.type] || VOICE[s.kind] || VOICE.coupe, X = MARK[s.type] || (VOICE[s.type] ? NOTHING : MARK[s.kind]) || NOTHING; let target = 850 + clamp(v / TOPS[gear]) * 5400;
      if (v < 6) target = Math.max(target, 850 + load * 2200);
      if (shift > 0) target *= 0.72;
      if (s.rpm) target = s.rpm;
      rpm += (target - rpm) * Math.min(1, dt * 12);

      const e = n.engine, f = rpm / 30 * V[0], muffle = s.firstPerson ? 0.45 : 1;
      if (e.type !== s.type) { e.type = s.type; for (let i = 0; i < 3; i++) e.o[i].type = (X.w || WAVES)[i]; }
      const deep = X.chop ? X.chop[0] * (X.chop[2] ? 1 : clamp(1.25 - rpm / 5200, .2, 1)) : 0, beat = X.chop ? (X.chop[2] ? X.chop[2] * (.35 + .65 * rpm / 5400) : f * X.chop[1]) : 10;      // an engine's lope smooths out as it spins up; blades only get faster
      set(e.deep, deep * .5, 0.08); set(e.cut, 1 - deep * .5, 0.08); set(e.beat, beat, 0.06); set(e.tone, X.tone ?? 1, 0.05);
      heard.type = s.type; heard.hz = f; heard.beat = beat; heard.deep = deep; heard.tone = X.tone ?? 1; heard.air = car ? (0.08 + load * 0.35) * V[5] : 0; heard.wave = (X.w || WAVES)[0]; heard.bright = V[3]; heard.loud = V[4];
      set(e.o[0].frequency, f, 0.04); set(e.o[1].frequency, f * V[1], 0.04); set(e.o[2].frequency, f * V[2], 0.04);
      set(e.f, (260 + rpm * 0.18 + load * 1700) * muffle * V[3], 0.08);
      // the recorded engine takes over as soon as it is there
      const kind = s.type === 'jet' && !s.kind ? 'suit' : MOTOR[s.type] ? s.type : MOTOR[s.kind] ? s.kind : 'coupe'; if (motor && (motor.type !== kind || !car && (motor.idle += dt) > 2)) { motor.stop(); motor = null; }
      if (car && !motor) { motor = engine(kind); if (motor) { motor.idle = 0; if (!n.off) { n.off = true; n.fake.disconnect(); } } } const wobble = 1 + (.006 * Math.sin(time * 5.3) + .004 * Math.sin(time * 8.9)) * clamp(1.3 - rpm / 3500);
      if (motor) { if (car) motor.idle = 0; lift += (load - lift) * Math.min(1, dt * 9); const gate = motor.F.gate ? clamp((+s.throttle || 0) * 3) : 1; heard.revs = turn(motor, rpm * wobble, lift, car ? LEVELS.engine * (.42 + lift * .34 + clamp(rpm / 7000) * .3) * (shift > 0 ? .62 : 1) * (s.firstPerson ? .8 : 1) * gate : 0, (900 + rpm * .55 + lift * 7000) * muffle * (.6 + V[3] * .45)); } heard.real = !!motor;
      const real = !!motor; if (!real && n.off) { n.off = false; n.fake.connect(n.sfx); }
      set(e.g, car && !real ? (0.07 + load * 0.07 + rpm / 130000) * (shift > 0 ? 0.6 : 1) * (s.firstPerson ? 0.8 : 1) * V[4] : 0, 0.07);
      set(n.intake.f, 250 + rpm * 0.2); set(n.intake.g, car && !real ? (0.08 + load * 0.35) * V[5] : 0);

      const wheels = car && !s.kind && kind !== 'suit', ground = s.ground || '', road = ROAD[ground], onRoad = wheels && ground !== 'air';
      let R_ = steady('tyre', 'road', 0, onRoad && road ? clamp(v / 34) * LEVELS.road * muffle : 0, .7 + v / 60, 1200 + v * 130); set(n.tyre.g, onRoad && !R_ ? clamp(v / 40) * 0.2 * muffle : 0, 0.12); set(n.tyre.f, 200 + v * 22);
      steady('loose', 'rubble', 0, onRoad && !road && ground !== 'shallow' ? clamp(v / 18) * LEVELS.road * 1.1 * muffle : 0, .8 + v / 40, 7000);
      const slip = onRoad && slide > .2 && v > 3 ? (slide - .2) * 1.25 : 0; R_ = steady('squeal', 'squeal', 0, road ? slip * LEVELS.squeal * muffle : 0, .9 + slide * .14 + Math.sin(time * 3.1) * .012, 0, .05); steady('squeal2', 'squeal', 1, road ? slip * slip * LEVELS.squeal * .6 * muffle : 0, .94 + slide * .1, 0, .05); steady('skid', 'skid', 0, slip * LEVELS.squeal * (road ? .3 : 1.1) * muffle, .9 + v / 90, 0, .06);
      set(n.squeal.g, slip && !R_ ? slip * .44 * muffle : 0, 0.06); set(n.squeal.f, 1700 + slide * 500 + Math.sin(time * 23) * 90, 0.03);
      steady('scrape', 'rubble', 0, clamp(+s.scrape || 0) * .5, 1.5, 0, .05); const boat = s.kind === 'boat'; steady('bow', 'wash', 0, boat ? clamp(v / 14) * .6 : 0, .8 + v / 50, 0, .2);
      const blow = clamp((v - 15) / 35) * muffle; R_ = steady('wind', 'wind', 0, blow * LEVELS.wind * (s.kind || kind === 'suit' ? 1.2 : .8), .75 + v / 130, 900 + v * 120, .2); set(n.wind.g, R_ ? 0 : blow * .25, 0.2); set(n.wind.f, 350 + v * 14, 0.2);
      if (onRoad && (kind === 'bus' || kind === 'truck' || kind === 'decker')) { if (v > 5) braked = 1; else if (braked && v < .6) { braked = 0; play('airbrake', { level: LEVELS.airbrake }); } }

      const near = 1 / (1 + Math.max(0, Number.isFinite(s.shoreDistance) ? s.shoreDistance : 1000) / 30);
      const inside = s.inside ? .3 : car && s.firstPerson ? 0.45 : 1, high = 1 / (1 + Math.max(0, (s.y || 0) - 20) / 60);
      const swell = clamp(0.5 + 0.32 * Math.sin(time * 0.7) + 0.18 * Math.sin(time * 0.29 + 1.3));
      const shore = near > .07 ? near * inside * high : 0; R_ = steady('surf', 'surf', 0, shore * LEVELS.surf * 1.2, 1, 2500 + near * 14000, .4); steady('surf2', 'surf', 1, shore * near * LEVELS.surf, .94, 0, .4);
      set(n.surf.g, R_ ? 0 : (0.02 + near * 0.3) * (0.25 + swell * 0.75) * inside, 0.25); set(n.surf.f, 320 + swell * 700, 0.25); set(n.foam.g, R_ ? 0 : near * near * 0.07 * swell * swell * swell * inside, 0.2);
      R_ = bed(s, near, inside); set(n.city.g, R_ ? 0 : (0.07 - near * 0.035) * inside, 0.5); around(dt, s);

      nextGull -= dt;
      if (nextGull <= 0) { nextGull = rand(7, 22) / (0.6 + near); if (!muted && near > .1 && !s.inside && !play('gull', { level: LEVELS.gull * (.3 + near) * inside, pan: rand(-.8, .8), rate: rand(.94, 1.08), lp: 4000 + near * 12000, dest: n.bed })) gull(near * inside); }

      drive += ((car && v > 15 ? 1 : 0) - drive) * Math.min(1, dt * 0.7);
      if (!muted && musicOn) music();
    },

    footstep(surface, running) {
      if (!ready()) return; const mix = STEPS[surface] || STEPS.stone; if (hasSample(mix[0][0])) { const L = LEVELS.step * (running ? 1.45 : 1); for (let i = 0; i < mix.length; i++) play(mix[i][0], { level: L * mix[i][1], rate: mix[i][2] * (running ? 1.04 : 1), lp: i ? 6000 : 0, hp: mix[i][0] === 'grass' ? 300 : mix[i][0] === 'ping' ? 1200 : 0 }); if (running) play('whoosh', { level: LEVELS.cloth * .3, rate: 1.5, lp: 3000, cut: .16 }); return; }
      const p = SURFACES[surface] || SURFACES.stone, k = running ? 1.3 : 1;
      burst(p[0], p[1], p[2], p[3] * k, p[4]);
      const f = p[5] * rand(0.85, 1.18);
      tone('sine', f, f * 0.6, p[6] * k * rand(0.7, 1.2), 0.08);
      if (surface === 'shallow' || surface === 'puddle') { burst('highpass', 2600, 0.7, p[3] * 0.4 * k, 0.12, rand(0.05, 0.09), 0.02); tone('sine', rand(420, 760), rand(900, 1300), 0.03 * k, 0.05, rand(0.06, 0.12)); }      // the drops falling back
      if (surface === 'metal') tone('triangle', rand(520, 700), rand(500, 640), 0.05 * k, 0.22);
      if (surface === 'gravel') for (let i = 0; i < 3; i++) burst('bandpass', rand(2600, 4600), 2, p[3] * 0.4, 0.03, rand(0.02, 0.1));
      if (surface === 'sand' || surface === 'grass') burst(p[0], p[1] * 1.4, p[2], p[3] * 0.5, p[4] * 0.7, rand(0.03, 0.06), 0.015);
    },
    grunt(d = 0) {      // a short hurt voice, no words
      if (!ready()) return; if (play('hurt', { level: LEVELS.hurt, d, wet: .12 })) return; const k = 0.22 / (1 + d / 14), f = rand(130, 230); tone('sawtooth', f * 1.25, f * 0.7, k, rand(0.16, 0.3), 0, 0.01); burst('bandpass', f * 5, 2.5, k * 0.9, 0.16);
    },
    jump() {
      if (!ready()) return; if (play('whoosh', { level: LEVELS.cloth, rate: .9, lp: 3500 })) { play('stone', { level: LEVELS.step * .6, rate: .85, lp: 5000 }); return; }
      burst('bandpass', 800, 0.7, 0.12, 0.18, 0, 0.04);
      tone('sine', rand(130, 165), rand(220, 260), 0.04, 0.12, 0, 0.02);
    },
    land(strength = 0.5) {
      if (!ready()) return;
      const k = clamp(strength), f = rand(85, 120); if (play('fall', { level: LEVELS.body * (.25 + k * .75), rate: 1.12 - k * .16 })) { play('stone', { level: LEVELS.step * (1 + k), rate: .84 }); if (k > .35) play('gravel', { level: LEVELS.grit * (1 + k * 2), delay: .025, rate: 1.1 }); return; }
      tone('sine', f, f * 0.45, 0.08 + k * 0.22, 0.12 + k * 0.12);
      burst('lowpass', 900 + k * 800, 0.6, 0.12 + k * 0.25, 0.1 + k * 0.15);
    },
    /** of: 'house' for a door in a wall; else a car's. Shut is the latch itself */
    door(open, of = 'car') {
      if (!ready()) return; if (play(of === 'house' ? 'hatch' : of === 'bus' ? 'busdoor' : open ? 'caropen' : 'carshut', { level: LEVELS.door * (open ? .7 : 1), rate: of === 'house' && open ? 1.15 : 1 })) { if (of !== 'house' && !open) play('clip', { level: LEVELS.mech * .3, delay: .012, rate: 1.1, cut: .1 }); return; }
      if (open) {
        burst('bandpass', 2800, 4, 0.18, 0.04);
        burst('bandpass', 700, 1.5, 0.12, 0.2, 0.06, 0.03);
      } else {
        const f = rand(95, 120);
        tone('sine', f, f * 0.5, 0.28, 0.16);
        burst('lowpass', 1200, 0.7, 0.3, 0.09);
        burst('bandpass', 3200, 5, 0.1, 0.03, 0.025);
      }
    },
    impact(strength = 0.5) {
      if (!ready()) return;
      const k = clamp(strength), f = rand(65, 100); if (hasSample('crash')) { const L = LEVELS.hit * (.35 + k * .65); play('thud', { level: L * (.5 + k * .7), rate: 1.1 - k * .2 }); play('hitmetal', { level: L * .9, rate: rand(.8, 1) }); if (k > .35) play('crash', { level: LEVELS.crash * (k - .2), rate: rand(.85, 1), wet: k * .2 }); if (k > .6) { play('glass', { level: LEVELS.glass * (k - .4), delay: .04 }); play('gravel', { level: LEVELS.grit * 2, delay: .12, rate: 1.2 }); } duck(k * .5); return; }
      tone('sine', f, f * 0.4, 0.1 + k * 0.3, 0.15 + k * 0.25);
      burst('lowpass', 700 + k * 2200, 0.7, 0.12 + k * 0.35, 0.12 + k * 0.3);
      for (let i = 0, c = k * 4 | 0; i < c; i++) burst('bandpass', rand(1200, 4500), 6, 0.12 * k, 0.06, rand(0.02, 0.25));
    },
    /** a pane going: a hard crack, then bits falling on the road */
    glass(k = 1) {
      if (!ready()) return; if (play('glass', { level: LEVELS.glass * clamp(k, .1, 1.3), wet: .1 })) { play('ping', { level: LEVELS.casing * k, delay: rand(.3, .6), rate: rand(1.3, 1.8) }); return; }
      burst('highpass', 3800, 0.8, 0.26 * k, 0.12, 0, 0.001); burst('bandpass', 6200, 3, 0.16 * k, 0.22, 0.02);
      for (let i = 0; i < 6; i++) { const f = rand(2600, 5600); tone('sine', f, f * 0.96, 0.035 * k, 0.07, rand(0.04, 0.42), 0.001); }
    },
    explosion(distance = 0) {
      if (!ready()) return;
      const near = 1 / (1 + Math.max(0, distance) / 22), late = Math.min(.5, distance / 340); distance = Math.max(0, +distance || 0);
      if (hasSample('boom')) {        // the blast, the weight under it, what comes down; from far off only the roll
        const far = clamp((distance - 60) / 120); duck(1.3 / (1 + distance / 90)); if (far < 1) { play('boom', { level: LEVELS.boom * (1 - far), d: distance, reach: 45, wet: .25 }); if (distance < 70) play('launcher', { level: LEVELS.boom * .35, d: distance, reach: 30, rate: .8 }); play('thud', { level: LEVELS.boom * .5, d: distance, reach: 40, rate: .7 }); }
        if (far > 0) play('farboom', { level: LEVELS.boom * .8 * far, d: distance, reach: 110, wet: .3 }); if (distance < 90) for (let i = 0; i < 7; i++) play(i % 3 ? 'hitstone' : 'gravel', { level: LEVELS.hit * .32, d: distance, delay: rand(.35, 1.6), rate: rand(.6, 1.1) }); return;
      }
      burst('lowpass', 500 + near * 3500, 0.6, 0.6 * near, 0.35, late, 0.001);
      burst('lowpass', 220, 0.8, 0.6 * near, 1.5, late, 0.01, .5);
      tone('sine', 90, 24, 0.55 * near, 0.9, late, 0.002);
      for (let i = 0; i < 7; i++) burst('bandpass', rand(900, 3800), 4, 0.07 * near, 0.09, late + rand(0.25, 1.3));      // bits coming down
    },
    /** a building coming apart, heard from d metres away: 'crack', 'groan', 'roar' (long: seconds), 'patter', 'glass', 'thud'. k: how loud, of: what it is made of */
    ruin(kind, d = 0, k = 1, of = 'concrete', long = 4) {
      if (!ready()) return;
      const near = k / (1 + Math.max(0, d) / 45), late = Math.min(1.6, d / 340), dull = 1 / (1 + d / 120); if (near < 0.02) return; const L = LEVELS.ruin * k, far = { d, reach: 45 }, P_ = (name, level, o) => play(name, Object.assign(O, { level: level * L, rate: 1, delay: 0, lp: 0, wet: 0, i: undefined, cut: 0 }, far, o));
      if (hasSample('woodcrack') && hasSample('hitstone') && hasSample('thud')) {
        if (kind === 'crack') { if (of === 'wood') P_('woodcrack', .8, { wet: .2 }); else { P_('hitstone', .9, { rate: rand(.5, .7), wet: .3 }); P_('woodcrack', .5, { rate: rand(.55, .75), delay: rand(.02, .09) }); P_('thud', .8, { rate: .8 }); } }
        else if (kind === 'groan') { P_('creak', of === 'steel' || of === 'glass' ? .55 : .4, { rate: of === 'wood' ? rand(.6, .75) : rand(.32, .5), i: 0, lp: of === 'concrete' ? 900 : 5000, wet: .3 }); P_('farboom', .35, { rate: .5, lp: 300 }); }
        else if (kind === 'spark') for (let i = 0; i < 4; i++) P_('click', .25, { rate: rand(1.5, 2.4), delay: rand(0, .14) });
        else if (kind === 'roar') { duck(near * 1.4); const t = ctx.currentTime + late; for (const [name, g0, rate, lp] of [['rumble', .9, .62, 1200], ['rubble', .8, .7, 5200]]) { const h = hold(name, 0); if (!h) continue; h.r.value = rate * rand(.95, 1.05); h.f.value = lp * dull + 150; h.g.setValueAtTime(0, t); h.g.linearRampToValueAtTime(g0 * LEVELS.ruin * near, t + long * .25); h.g.setValueAtTime(g0 * LEVELS.ruin * near, t + long * .7); h.g.linearRampToValueAtTime(0, t + long * 1.5); setTimeout(() => h.stop(.2), (late + long * 1.5) * 1000 + 200); } P_('farboom', .9, { rate: .6 }); for (let i = 0; i < 6; i++) P_(i % 2 ? 'hitstone' : 'thud', .5, { rate: rand(.45, .8), delay: rand(.2, long) }); }
        else if (kind === 'patter') for (let i = 0; i < 14; i++) P_(of === 'glass' ? 'ping' : of === 'wood' ? 'hitwood' : i % 3 ? 'hitstone' : 'gravel', .22 * (1 - i / 20), { rate: rand(.6, 1.3), delay: i * rand(.14, .3) });
        else if (kind === 'glass') { P_('glass', .8, { wet: .2 }); P_('glass', .5, { delay: rand(.15, .4), rate: .85 }); }
        else { P_('thud', .9, { rate: .8 }); P_(of === 'steel' ? 'crash' : of === 'wood' ? 'hitwood' : 'hitstone', .6, { rate: rand(.6, .8) }); P_('gravel', .15, { delay: .06 }); }
        return;
      }
      if (kind === 'crack') { for (let i = 0; i < 3; i++) burst('bandpass', rand(900, 2600) * (0.4 + dull), of === 'wood' ? 5 : 1.4, 0.42 * near, 0.09, late + i * rand(0.03, 0.12), 0.001); burst('lowpass', 420, 0.8, 0.5 * near, 0.35, late, 0.001); if (of === 'wood') for (let i = 0; i < 6; i++) burst('bandpass', rand(700, 1900), 9, 0.3 * near, 0.04, late + rand(0, 0.5), 0.001); }
      else if (kind === 'groan') { const f = of === 'steel' || of === 'glass' ? rand(150, 210) : rand(48, 70), lp = filter('bandpass', f * 3, 3, n.sfx); setTimeout(() => lp.disconnect(), 6000 + late * 1000); tone('sawtooth', f, f * rand(0.62, 0.8), 0.30 * near, 1.8, late, 0.5, lp); tone('sawtooth', f * 1.51, f * 1.08, 0.2 * near, 1.5, late + 0.25, 0.4, lp); burst('bandpass', f * 6, 8, 0.2 * near, 1.2, late + 0.1, 0.5); }
      else if (kind === 'spark') for (let i = 0; i < 4; i++) burst('highpass', rand(3000, 6000), 2, 0.12 * near, 0.03, late + rand(0, 0.12), 0.001);
      else if (kind === 'roar') { burst('lowpass', 160 + 260 * dull, 0.7, 0.85 * near, long * 1.5, late, long * 0.25); burst('bandpass', 420 + 900 * dull, 0.5, 0.42 * near * dull, long * 1.2, late + 0.1, long * 0.3); tone('sine', 52, 26, 0.4 * near, long, late, 0.3); }
      else if (kind === 'patter') for (let i = 0; i < 18; i++) burst('bandpass', of === 'glass' ? rand(3000, 7000) : rand(700, 3200), 4, 0.10 * near * (1 - i / 24), 0.06, late + i * rand(0.12, 0.26), 0.001);
      else if (kind === 'glass') { burst('highpass', 3600, 0.7, 0.42 * near * dull, 0.5, late, 0.002); for (let i = 0; i < 9; i++) { const f = rand(2400, 6200); tone('sine', f, f * 0.96, 0.04 * near * dull, 0.09, late + rand(0.05, 1.1), 0.001); } }
      else { burst('lowpass', of === 'steel' ? 900 : 300, of === 'steel' ? 4 : 0.8, 0.5 * near, 0.28, late, 0.001); tone('sine', 85, 32, 0.4 * near, 0.3, late, 0.002); if (of === 'steel') tone('triangle', rand(300, 520), rand(260, 420), 0.10 * near, 0.7, late, 0.002); }
    },
    click() {
      if (!ready() || play('click', { level: LEVELS.click })) return;
      const f = rand(1150, 1250);
      tone('sine', f, f * 0.8, 0.08, 0.05);
    },
    shot(kind, distance = 0) {
      if (!ready()) return;
      const G = GUN[kind] || GUN.pistol, d = Math.max(0, distance || 0), near = 1 / (1 + d / 14), late = d / 340; if (shoot(kind, d)) return; const [cf, cv] = G.crack, [b0, b1, bv] = G.body;
      // near: crack, body, mechanism, street. Far: the crack goes first, the thud and the echo stay, and it comes late
      if (near > .12) burst('highpass', cf * .5, 0.6, cv * .55 * near * near, 0.03, late, 0.0006);
      burst('lowpass', 800 + near * cf, 0.7, cv * near, G.len, late, 0.001, G.tail * (.35 + .4 * (1 - near)));
      tone('sine', b0, b1, bv * near, G.len * .95, late, 0.001); tone('triangle', b0 * 2.1, b1 * 1.6, bv * .25 * near, G.len * .4, late, 0.0008);
      if (d < 4) { if (G.bolt) { burst('bandpass', rand(2100, 2900), 6, 0.07, 0.03, G.bolt); burst('bandpass', rand(1200, 1600), 5, 0.08, 0.04, G.bolt + (kind === 'shotgun' || kind === 'sniper' ? .14 : .03)); }
        if (kind !== 'shotgun') { const f = rand(3800, 5400); tone('sine', f, f * .97, 0.012, 0.06, rand(.32, .5), 0.001); tone('sine', f * 1.1, f * 1.07, 0.007, 0.04, rand(.55, .7), 0.001); } }      // the case landing
    },
    reload() {
      if (!ready()) return; if (mine === 'shotgun' ? play('pump', { level: LEVELS.mech * 1.4, delay: .35 }) : mine === 'sniper' ? play('bolt', { level: LEVELS.mech * 1.5, delay: .3 }) : play('clip', { level: LEVELS.mech * 1.2, i: 0 })) { if (mine === 'shotgun') for (let i = 0; i < 2; i++) play('reload', { level: LEVELS.mech * .8, delay: i * .16, cut: .14, rate: 1.1 }); else if (mine !== 'sniper') { play('reload', { level: LEVELS.mech * 1.3, delay: .34 }); play('clip', { level: LEVELS.mech * 1.3, delay: .8, i: 1, cut: .22 }); } return; }
      burst('bandpass', 2600, 6, 0.16, 0.04);
      burst('bandpass', 1500, 5, 0.14, 0.05, 0.32);
      burst('bandpass', 3400, 7, 0.2, 0.04, 0.8);
    },
    punch() {
      if (!ready()) return; if (play('punch', { level: LEVELS.punch })) { play('fall', { level: LEVELS.body * .42, rate: 1.5, cut: .18 }); play('sand', { level: LEVELS.cloth, rate: 1.4, delay: .004, cut: .12 }); return; }      // knuckles on cloth, the weight behind it, the cloth
      burst('bandpass', rand(700, 1100), 0.8, 0.09, 0.08, 0, 0.02); const t = 0.06;      // the sleeve, then the blow: skin, flesh, weight
      burst('bandpass', rand(1700, 2600), 1.2, 0.2, 0.035, t, 0.001); burst('lowpass', rand(800, 1300), 0.7, 0.26, 0.08, t, 0.001); tone('sine', rand(115, 150), 48, 0.26, 0.12, t, 0.002);
    },
    /** how near the nearest siren is (0 to 1) and which side it is on; silent unless a real police car is close */
    siren(level, pan = 0) { if (ctx) { const k = clamp(+level || 0) ** 2, h = held.siren ||= k > 0 ? hold('siren', 0, n.sirenPan || n.sfx) : null; if (h) { set(h.g, k * LEVELS.siren, .12); set(h.f, 1500 + k * 12000, .2); } set(n.siren, h ? 0 : k * 0.1, 0.12); if (n.sirenPan) set(n.sirenPan.pan, clamp(pan, -1, 1), 0.1); } },
    get ctx() { return ctx; }, get out() { return n?.out; }, get last() { return n_; },
    get music() { return musicOn; }, set music(v) { musicOn = !!v; if (ctx) set(n.music.gain, musicOn ? 0.55 : 0, 0.3); },
    horn(on) {
      if (!ctx) return; if (!on) { if (hornLoop) { hornLoop.stop(.05); hornLoop = null; } set(n.horn, 0, .015); return; } if (hornLoop || muted) return; const t = heard.type, big = /truck|bus|decker|tank|ship|yacht|patrol/.test(t), h = big ? hold('shiphorn', 0) : hold('horn', /taxi|scooter|rick|bubble|moto|squall|kart/.test(t) ? 2 : /muscle|pickup|police|rod|desert|suv|van/.test(t) ? 0 : 1);
      if (h) { hornLoop = h; h.r.value = big ? (/ship|yacht/.test(t) ? .8 : 1.55) : /scooter|rick|moto|squall|kart/.test(t) ? 1.3 : 1; set(h.g, LEVELS.horn, .008); } else set(n.horn, 0.12, 0.015);
    },
    /** a bullet arriving: of 'metal', 'stone', 'wood', 'glass', 'body', 'soil', 'water'; d metres away */
    hit(of = 'stone', d = 0, pan = 0) { const o = { level: LEVELS.hit * .8, d, pan }; if (of === 'glass') { play('glass', o); return; } if (of === 'water') { play('puddle', o); return; } if (of === 'body') { play('punch', o); return; } if (of === 'soil') { play('soil', { ...o, rate: .8 }); play('gravel', { ...o, level: LEVELS.grit * 2 }); return; } play(of === 'metal' ? 'hitmetal' : of === 'wood' ? 'hitwood' : 'hitstone', { ...o, rate: rand(1, 1.2) }); if (of !== 'wood' && Math.random() < .3) play('ping', { ...o, level: LEVELS.hit * .3, rate: rand(.8, 1.2), delay: .01 }); else play('gravel', { ...o, level: LEVELS.grit, delay: .05 }); },
    splash(d = 0) { if (!play('splash', { level: LEVELS.splash, d, wet: .1 })) burst('lowpass', 2200, .6, .3, .5); else play('puddle', { level: LEVELS.splash * .4, d, delay: .12, rate: .8 }); },
    whoosh() { play('whoosh', { level: LEVELS.cloth * 2.2 }); }, flap(d = 0) { play('wings', { level: LEVELS.wings, d }); }, spray() { play('rattle', { level: LEVELS.rattle }); play('airbrake', { level: LEVELS.airbrake, delay: .45, rate: 1.9, hp: 1500 }); },
    play: (name, o) => play(name, o), hold: (name, i, dest) => hold(name, i, dest), duck: (k) => ctx && duck(k),
    /** for tests and for whoever wants to wait: the recordings */
    samples: { load: () => ctx ? loadSamples(ctx) : Promise.resolve(false), get state() { return sampleState(); }, get place() { return place; }, get near() { return near3 ? near3.filter((v) => v.c).map((v) => v.c.type) : []; }, loops: () => Object.keys(held), engine: (type, dest) => engine(type, dest), turn },
    cash() {
      if (!ready()) return;
      if (play('cash', { level: LEVELS.cash })) return;
      tone('triangle', 1318, 1318, 0.12, 0.09);
      tone('triangle', 1976, 1976, 0.12, 0.22, 0.07);
      burst('highpass', 5000, 0.7, 0.05, 0.1, 0.02);
    },
    alarm(k = 1) {
      if (!ready()) return;
      if (hasSample('horn')) { for (let i = 0; i < 6; i++) play('horn', { i: 1, level: LEVELS.horn * .45 * k, delay: i * .42, cut: .24, rate: 1.12, wet: .2 }); return; }
      for (let i = 0; i < 6; i++) tone('square', i % 2 ? 740 : 980, i % 2 ? 740 : 980, 0.07 * k, 0.3, i * 0.26, 0.01);
    },
    fail() {
      if (!ready()) return;
      [57, 53, 50].forEach((m, i) => tone('triangle', hz(m), hz(m) * 0.97, 0.16, i === 2 ? 0.8 : 0.3, i * 0.22, 0.01));
    },
    win() {
      if (!ready()) return;
      [60, 64, 67, 72].forEach((m, i) => tone('triangle', hz(m), hz(m), 0.13, i === 3 ? 0.7 : 0.22, i * 0.11, 0.01));
    },
  };
  for (const name in KINDS) { const play = api[name].bind(api); api[name] = (...a) => event(name, a, play); }
  api.voices = () => live.filter((e) => e.end >= ctx.currentTime).map((e) => ({ name: e.name, group: e.group, d: e.d, take: e.i }));
  /** a take for a sound made elsewhere (suit, heroes): { pitch, loud, bright, long } */
  api.take = (name, spread = 1) => take(name, spread);
  return api;
}
