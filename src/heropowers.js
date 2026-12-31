// HEROPOWERS - who the heroes and villains are and what each can do. All invented for this game; each starts from the sea, the harbour or the weather.
// A power is written once, against a "caster" (C), and works the same for you, for a villain fighting you and for a harmless showing: the caster decides who gets hurt.
//   C.hurt(x, y, z, radius, damage, push, { up, kind, power })   people, cars, boats, aircraft, walls, ground: pushed by distance and mass
//   C.aim { o, d, p, hit, yaw, fx, fz }   C.at(name, i)  a point on the body   C.task(seconds, each(t, dt), end)   C.mover   C.fx   C.T (the suit's smoke, sparks, sound)
import * as THREE from 'three';
const V3 = THREE.Vector3, R = (a, b) => a + Math.random() * (b - a), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), TAU = 6.2832, UP = new V3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 };
const around = (n, r, fn) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + R(-.2, .2); fn(Math.cos(a) * r, Math.sin(a) * r, a); } };
const ahead = (C, m) => ({ x: C.P.x + C.aim.fx * m, z: C.P.z + C.aim.fz * m });
const glowPuff = (C, x, y, z, s0, life = .3, vy = 0) => C.T.puff(x, y, z, { life, vy, s0, s1: s0 * .3, r: C.hue[0], g: C.hue[1], b: C.hue[2], a: .9, glow: 1 });
/** come down hard: shared by everyone who can stamp on the ground */
const stamp = (C, rad, dmg, push) => {
  const { P, T } = C, y = P.y; T.ring(P.x, y + .15, P.z, rad * 1.4, .6, null, C.hue); T.ring(P.x, y + .4, P.z, rad, .4, null, [.8, .8, .8]);
  C.hurt(P.x, y + .5, P.z, rad, dmg, push, { up: 6, kind: 'slam', power: rad / 7, dir: DOWN }); C.debris('stone', P.x, y + .3, P.z, UP, rad / 6); C.debris('dust', P.x, y + .3, P.z, UP, rad / 4);
  around(C.few(20), 1, (x, z, a) => T.kick(P.x, y, P.z, a, R(5, 11))); C.bump(.7); T.tone('sine', 85, 30, .5, .45); T.noise('lowpass', 1100, 90, .6, .4);
};
const slamPower = (o) => ({ cool: 5, icon: 'pound', ...o, run(C) { const m = C.mover; C.slam = () => stamp(C, o.rad || 9, o.dmg || 110, o.push || 12); if (m.flying) m.dive(); else { m.jump(o.up || 11, 2); C.task(3, (t) => { if (m.flying && (t > .55 || m.v.y < 1)) { m.dive(); return false; } }); } } });
const lineBolt = (C, h, w, dur) => { const a = C.at('palm', C.flip()); C.mover.gesture('', .3, { d: C.aim.d, side: C.side1 }); C.fx.line(a, h.p, w, C.hue, dur); C.T.flashAt(a.x, a.y, a.z, .5, C.hue); C.T.flashAt(h.p.x, h.p.y, h.p.z, 1.2, C.hue); };

export const HEROES = ['beaconreeve', 'tarbrim', 'skerryvane', 'dashwater', 'brineholm', 'nightsplice'], VILLAINS = ['kilnmarrow', 'vitrahowl', 'gantrymaw', 'miregloam', 'hoarkeel'];
export const CAST = {
  beaconreeve: {
    name: 'Beaconreeve', hue: [3.6, 2.5, .9], light: '#ffd98a', story: 'Kept the Point Orrin light for thirty years. When the sea took the tower, the lamp chose to go on, and its keeper went with it.', move: 'Flies on the heat of the lamp',
    style: { leap: [9, 4], fly: { cruise: 20, top: 85, push: 42, pose: 'fly', rest: 'hover', lie: 34 } }, powers: [
      { id: 'bolt', name: 'Lamp bolt', about: 'A quick shot of hard light from the hand.', cool: .24, basic: true, run(C) { const h = C.shot(); lineBolt(C, h, .07, .13); C.hit(h, 46, 7, { kind: 'beam', power: .25 }); C.T.tone('square', 900, 300, .1, .07); } },
      { id: 'beam', name: 'Great light', about: 'The whole lamp in one beam. Sweep it across anything in sight.', icon: 'beam', cool: 8, run(C) {
        let tick = 0, L = null; C.T.tone('sawtooth', 70, 420, .4, .12); C.mover.gesture('wide', 2.7, { w: .8 });
        C.task(2.6, (t, dt) => {
          const a = C.at('head'), k = clamp((t - .35) * 6) * clamp((2.6 - t) * 5); C.T.light(a.x, a.y, a.z, 40, C.light); C.T.puff(a.x, a.y, a.z, { flick: 1, s0: .6 + k * 1.4, r: C.hue[0], g: C.hue[1], b: C.hue[2], a: .8, glow: 1 }); if (t < .35) return;
          const h = C.shot(); L = C.fx.rope(L, a, h.p, .42 * k, C.hue); C.T.drone('hero', .1 * k, 98); C.recoil(4 * dt); if ((tick -= dt) > 0) return; tick = .08;
          C.T.flashAt(h.p.x, h.p.y, h.p.z, 2.4, C.hue, .1); C.T.light(h.p.x, h.p.y + .5, h.p.z, 80, C.light); C.hit(h, 26, 5, { kind: 'beam', power: .4 }); C.hurt(h.p.x, h.p.y, h.p.z, 2.2, 22, 5, { quiet: true }); C.debris('ember', h.p.x, h.p.y, h.p.z, null, .3);
        }, () => C.T.drone('hero', 0)); } },
      { id: 'flash', name: 'Landfall flash', about: 'The lamp, full up, for one blink. Everyone near is thrown back and cannot see you.', icon: 'flare', cool: 12, run(C) {
        const { P, T } = C; C.mover.gesture('raise', .8); C.task(.32, null, () => { const a = C.at('head'); T.flashAt(a.x, a.y, a.z, 26, C.hue, .35); T.light(a.x, a.y, a.z, 260, C.light); T.ring(P.x, P.y + 1, P.z, 20, .7, null, C.hue); C.hurt(P.x, P.y + 1, P.z, 15, 14, 8, { up: 4, kind: 'sonic', power: .3, people: true }); C.hide(6); T.noise('highpass', 5000, 900, .7, .25); C.bump(.4); }); } },
      slamPower({ id: 'fall', name: 'Falling light', about: 'Drop like a lantern off a mast and break the ground.', rad: 9, dmg: 120 })] },
  tarbrim: {
    name: 'Tarbrim', hue: [1.7, 2.6, .5], light: '#d9ff66', story: 'A night watchman the docks forgot to stop paying. Knows every rope, every shadow and every lock in Port Calder.', move: 'Hold jump to glide on the coat',
    style: { leap: [13, 6], glide: 2.6, run: 1.5 }, powers: [
      { id: 'harpoon', name: 'Harpoon', about: 'Fires a line. People and cars are hauled in; a wall hauls you to it.', cool: .75, basic: true, run(C) {
        const a = C.at('palm', 1), h = C.shot(60), way = new V3().subVectors(h.p, a), far = way.length(), out = Math.min(.22, far / 160), from = new V3(), tip = new V3(); way.normalize(); C.mover.gesture('', .55, { d: C.aim.d, side: 1, fist: true }); C.T.noise('bandpass', 900, 2400, .16, .2, 3); let L = null, hit = false;
        C.task(out + .4, (t) => { from.copy(C.at('palm', 1)); tip.copy(way).multiplyScalar(far * Math.min(1, t / out)).add(from); L = C.fx.rope(L, from, t < out ? tip : h.p, .022, [.55, .5, .4]); if (t < out || hit) return; hit = true; C.T.spark(h.p.x, h.p.y, h.p.z, 8, 4); C.hit(h, 42, -11, { kind: 'bullet', power: .4, up: 4 }); if (h.who?.solid && far > 7 && C.side !== 'show') C.zip(h.p, 24); }); } },
      { id: 'flask', name: 'Tar flask', about: 'Bursts into a black pool. Nothing gets out of it quickly.', icon: 'cloud', cool: 5, run(C) {
        C.mover.gesture('throw', .5, { rate: 22 }); C.lob(C.at('palm', 0), 17, { size: [.13, .2, .13], color: '#15110c', hit: (p) => { C.fx.patch('tar', p.x, p.z, 5, 11, '#1a130b', C.sticky(.12, 6)); C.T.smoke(p.x, p.y + .2, p.z, 8, 3, 1.2, .1); C.debris('drop', p.x, p.y + .2, p.z, UP, .7); C.T.noise('lowpass', 700, 120, .4, .3); C.hurt(p.x, p.y, p.z, 4.5, 10, 2, { up: 2.4, people: true, kind: 'fire', power: .2 }); } }); } },
      { id: 'sonar', name: 'Watch lamp', about: 'One turn of the lamp marks everyone nearby for eight seconds.', icon: 'scan', cool: 10, run(C) { const { P, T } = C; C.mover.gesture('raise', .7, { w: .8 }); for (let i = 0; i < 3; i++) C.task(.01 + i * .22, null, () => { T.ring(P.x, P.y + .5, P.z, 46, 1.1, null, C.hue); T.tone('sine', 1250 - i * 90, 1200, .5, .08); }); C.reveal(8, 60); } },
      { id: 'dim', name: 'Lights out', about: 'Gone in smoke for seven seconds. Anyone hunting you loses you.', icon: 'veil', cool: 14, run(C) { const { P, T } = C; T.smoke(P.x, P.y + .8, P.z, C.few(26), 4, 2.6, .08); T.noise('lowpass', 900, 200, .8, .3); C.hide(7, true); C.hurt(P.x, P.y + 1, P.z, 3.2, 8, 5, { up: 2.6, people: true, quiet: true }); } }] },
  skerryvane: {
    name: 'Skerryvane', hue: [1.7, 1.6, 4.2], light: '#c4c0ff', story: 'Drew the harbour weather charts by hand until the weather began to follow the drawing.', move: 'Rides the wind, arms wide',
    style: { leap: [8, 4], fly: { cruise: 15, top: 46, push: 22, pose: 'spread', rest: 'spread', lie: 60, flat: .5 } }, powers: [
      { id: 'bolt', name: 'Called lightning', about: 'Down from the sky on to whatever you look at.', cool: .55, basic: true, run(C) { C.strike(C.shot().p, 90, 3.4); C.mover.gesture('', .35, { d: C.aim.d, side: 0 }); } },
      { id: 'gust', name: 'Squall', about: 'A wall of wind that carries off people, cars and litter.', icon: 'gust', cool: 4.5, run(C) {
        const { P, T, aim } = C, fx = aim.fx, fz = aim.fz; C.mover.gesture('push', .8, { rate: 20 }); T.noise('bandpass', 260, 900, 1.1, .5, 1.5); C.recoil(9); let last = 0;
        C.task(.7, (t) => { const m = 2 + t * 32; for (let i = 0; i < 3; i++) { const w = R(-1, 1) * (1.5 + m * .3); T.puff(P.x + fx * m - fz * w, P.y + R(.3, 2.6), P.z + fz * m + fx * w, { life: .5, vx: fx * 26, vz: fz * 26, vy: R(-1, 3), s0: .5, s1: 2.2, r: .8, g: .84, b: .95, a: .22 }); } if (m - last < 5) return; last = m; C.hurt(P.x + fx * m, P.y + 1, P.z + fz * m, 3.4 + m * .16, 12, 0, { up: 5, kind: 'sonic', power: .3, along: { x: fx * 17, z: fz * 17 } }); C.debris('dust', P.x + fx * m, P.y + .3, P.z + fz * m, aim.d, .6); }); } },
      { id: 'whirl', name: 'Waterspout', about: 'A column of wind that walks ahead and throws up all it meets.', icon: 'whirl', cool: 13, run(C) {
        const { T, aim } = C, a = ahead(C, 7); let tick = 0; C.mover.gesture('raise', 1); T.noise('lowpass', 300, 700, 5.5, .35);
        C.fx.whirl(a.x, a.z, 4.2, 15, 6, (x, z, r, dt, k) => { if ((tick -= dt) > 0) return; tick = .16; const y = C.ground(x, z), b = R(0, TAU); C.hurt(x, y + 1, z, r + 2, 16, 0, { up: 9 * k, spin: 8, kind: 'sonic', power: .35 }); C.debris('grit', x + Math.cos(b) * 2, y + .4, z + Math.sin(b) * 2, UP, .8); }, '#aab4c4', { x: aim.fx * 5, z: aim.fz * 5 }); } },
      { id: 'front', name: 'Storm front', about: 'Six seconds of lightning on everyone who means you harm.', icon: 'bolt', cool: 20, run(C) {
        const { P, T } = C; C.mover.gesture('raise', 1.4); T.noise('lowpass', 220, 60, 2.5, .5); C.tell('Storm front.'); let n = 0;
        C.task(6, (t) => { if (t < n * .5) return; n++; const L = C.foes(42), q = L[(Math.random() * Math.min(3, L.length)) | 0], a = R(0, TAU), d = R(8, 24), p = q ? new V3(q.x, q.y, q.z) : new V3(P.x + Math.cos(a) * d, 0, P.z + Math.sin(a) * d); if (!q) p.y = C.ground(p.x, p.z); C.strike(p, 80, 3.2); }); } }] },
  dashwater: {
    name: 'Dashwater', hue: [1.2, 3.6, 2.9], light: '#a8ffe6', story: 'A courier who learned from skipping stones that water only takes the slow.', move: 'Sprint to run at 160 km/h, over water and up walls',
    style: { run: 8.2, leap: [9, 6], wall: 17, surf: true }, powers: [
      { id: 'stone', name: 'Skipping stone', about: 'Skips off ground and water, and hits harder after each skip.', cool: .3, basic: true, run(C) {
        const a = C.at('palm', C.flip()); C.mover.gesture('', .25, { d: C.aim.d, side: C.side1, rate: 30 }); let n = 0; C.T.noise('bandpass', 1800, 700, .12, .18, 4);
        C.solid({ p: a, v: C.toAim(a, 62), size: [.13, .05, .11], color: '#9fdcc8', g: 13, life: 2.6, bounce: .55, r: 1.1, dmg: () => 40 + n * 25, push: 9, kind: 'bullet', trail: true, hit: (p, v, why, s) => { n++; C.T.ring(p.x, p.y + .08, p.z, 1 + n * .5, .4, null, C.hue); C.debris(C.wet(p.x, p.z) ? 'splash' : 'grit', p.x, p.y + .1, p.z, UP, .3); if (why === 'ground' && n < 4) { s.g = 13; return true; } C.hurt(p.x, p.y, p.z, 1.6, 30, 7, { kind: 'bullet', power: .3, dir: v }); return false; } }); } },
      { id: 'burst', name: 'Burst', about: 'Half a second at full stretch, straight through whatever is there.', icon: 'dash', cool: 2.4, run(C) {
        const { P, T, mover: m } = C, d = { x: C.aim.fx, y: clamp(C.aim.d.y, -.2, .6), z: C.aim.fz }; m.dash(d, 58, .42); m.pace = 45; T.ring(P.x, P.y + 1, P.z, 4, .4, new V3(d.x, d.y, d.z), C.hue); T.noise('bandpass', 400, 2600, .45, .3); let last = 0;
        C.task(.44, (t) => { glowPuff(C, P.x, P.y + 1, P.z, 1.1, .35); C.streak(); if (t - last < .05) return; last = t; C.hurt(P.x + d.x * 1.5, P.y + 1, P.z + d.z * 1.5, 2.5, 75, 17, { up: 5, kind: 'punch', power: .8 }); }); } },
      { id: 'slow', name: 'Slack water', about: 'The world slows down for five seconds. You do not.', icon: 'slow', cool: 16, run(C) { C.slow(5, .28); C.T.tone('sine', 520, 90, .9, .2); C.T.ring(C.P.x, C.P.y + 1, C.P.z, 14, .9, null, C.hue); C.tell('Slack water.'); } },
      { id: 'ring', name: 'Undertow', about: 'Run one circle so fast that everything near is pulled off its feet.', icon: 'wave', cool: 9, run(C) {
        const { P, T } = C, x0 = P.x, z0 = P.z, y0 = P.y; C.mover.gesture('hug', .9); T.noise('bandpass', 500, 1500, .9, .35, 2);
        C.task(.85, (t) => { for (let i = 0; i < 3; i++) { const a = t * 26 + i * 2.1, r = 5 - t * 1.6; glowPuff(C, x0 + Math.cos(a) * r, y0 + .4 + i * .5, z0 + Math.sin(a) * r, .8, .4); } }, () => { C.hurt(x0, y0 + 1, z0, 11, 45, -9, { up: 9, kind: 'water', power: .8 }); C.debris('splash', x0, y0 + .3, z0, UP, 1.6); T.ring(x0, y0 + .3, z0, 14, .6, null, C.hue); }); } }] },
  brineholm: {
    name: 'Brineholm', hue: [1, 3.3, 3], light: '#86f5e6', story: 'Something old stood up out of the breakwater wearing its stones, and has been gentle with the harbour ever since.', move: 'Jumps whole buildings',
    style: { leap: [24, 13], run: 2, gravity: 21 }, powers: [
      { id: 'fist', name: 'Breakwater fist', about: 'One blow that knocks a car across the street.', cool: .5, basic: true, run(C) {
        const { P, aim } = C; C.flip(); C.mover.gesture('', .36, { d: { x: aim.fx, y: aim.d.y * .5, z: aim.fz }, side: C.side1, fist: true, rate: 34 });
        C.task(.11, null, () => { const x = P.x + aim.fx * 2.1, z = P.z + aim.fz * 2.1; C.hurt(x, P.y + 1.4, z, 2.9, 120, 21, { up: 7, kind: 'punch', power: 1.2, ahead: true, dir: aim.d }); C.T.ring(x, P.y + 1.4, z, 2.4, .28, new V3(aim.fx, 0, aim.fz), [1.4, 1.6, 1.6]); C.T.tone('sine', 130, 45, .2, .35); C.bump(.25); }); } },
      slamPower({ id: 'pound', name: 'Ground pound', about: 'Up, and down again with the weight of a harbour wall.', up: 17, rad: 12, dmg: 140, push: 15 }),
      { id: 'lift', name: 'Lift and throw', about: 'Pick up the nearest car. Press again to throw it where you look.', icon: 'lift', cool: .5, run(C) { return C.lift(); } },
      { id: 'wave', name: 'Rolling sea', about: 'Calls a wave out of the ground that rolls down the whole street.', icon: 'wave', cool: 12, run(C) {
        const { T, aim } = C, a = ahead(C, 2.5); C.mover.gesture('slam', .7, { drop: .2 }); T.noise('lowpass', 500, 900, 3.4, .5); C.bump(.4); let n = 0;
        C.fx.wave(a.x, a.z, aim.yaw, 14, 4.2, 15, 3.4, (x, z, h, w, dt, k) => {
          const y0 = C.ground(x, z); if (C.solidAt(x, z, y0 + 1.5)) { C.hurt(x, y0 + 1.5, z, 5, 10, 6, { kind: 'water', power: 1.4, dir: aim.d }); C.debris('splash', x, y0 + 1, z, UP, 2); return false; } if ((n -= dt) > 0) return; n = .12;
          for (const q of [-.36, 0, .36]) { const px = x + Math.cos(h) * w * q, pz = z - Math.sin(h) * w * q, y = C.ground(px, pz); C.hurt(px, y + 1, pz, 3.4, 18, 0, { up: 3.5, kind: 'water', power: .5, along: { x: Math.sin(h) * 14, z: Math.cos(h) * 14 }, quiet: q !== 0 }); C.debris('splash', px, y + 2.4 * k, pz, aim.d, .5); }
        }, '#1f6f78'); } }] },
  nightsplice: {
    name: 'Nightsplice', hue: [3.8, .9, 2.6], light: '#ff7ac4', story: 'A rigger by day, on ropes nobody else can see by night. Says the city is only a very large ship.', move: 'Jump, then hold jump to swing on a line',
    style: { leap: [12, 7], swing: true, wall: 9, run: 1.7, gravity: 15 }, powers: [
      { id: 'knot', name: 'Splice shot', about: 'A weighted knot on a line. Trips one person at a time.', cool: .32, basic: true, run(C) { const h = C.shot(70); lineBolt(C, h, .03, .22); C.T.noise('bandpass', 2600, 900, .1, .16, 5); C.hit(h, 40, 5, { kind: 'bullet', power: .3, up: 3 }); } },
      { id: 'zip', name: 'Haul line', about: 'Pulls you to whatever you look at, roof or street.', icon: 'zip', cool: 1.2, run(C) { const h = C.shot(90); if (!h.who) { C.tell('Nothing to catch.', 2); return false; } C.mover.gesture('', .5, { d: C.aim.d, side: 1, fist: true }); C.T.noise('bandpass', 700, 2600, .3, .2, 3); let L = null; const p = h.p.clone(); C.task(.6, () => { L = C.fx.rope(L, C.at('palm', 1), p, .025, C.hue); }); C.zip(p, 36); } },
      { id: 'snare', name: 'Four-way snare', about: 'Ropes up to four people together and pulls the knot tight.', icon: 'snare', cool: 7, run(C) {
        const L = C.foes(26, true).slice(0, 4), c = new V3(); if (!L.length) { if (C.side === 'me') { C.tell('Nobody in reach.', 2); return false; } const a = ahead(C, 6); for (let i = 0; i < 4; i++) L.push({ x: a.x + Math.cos(i * 1.57) * 2, y: C.P.y + 1, z: a.z + Math.sin(i * 1.57) * 2 }); }
        for (const q of L) c.add(q); c.divideScalar(L.length); C.mover.gesture('hug', .7, { rate: 20 }); C.T.tone('triangle', 300, 1200, .3, .1); const ropes = [], a = new V3(), b = new V3();
        C.task(.9, (t) => L.forEach((q, i) => { const n = L[(i + 1) % L.length]; a.set(q.x, q.y, q.z); b.set(n.x, n.y, n.z); if (t > .35) { a.lerp(c, .4); b.lerp(c, .4); } ropes[i * 2] = C.fx.rope(ropes[i * 2], a, b, .035, C.hue); ropes[i * 2 + 1] = C.fx.rope(ropes[i * 2 + 1], C.at('palm', i & 1), a, .02, C.hue); }));
        C.task(.35, null, () => { for (const q of L) C.hurt(q.x, q.y, q.z, .9, 60, 0, { up: 4, people: true, along: { x: (c.x - q.x) * 2.2, z: (c.z - q.z) * 2.2 } }); C.T.noise('bandpass', 1200, 300, .2, .3, 3); }); } },
      { id: 'veil', name: 'Slip', about: 'Eight seconds unseen. Only the thread at the wrists still shows.', icon: 'veil', cool: 15, run(C) { const { P, T } = C; around(12, .8, (x, z) => glowPuff(C, P.x + x, P.y + R(.2, 1.8), P.z + z, .3, .5, 1)); T.tone('sine', 900, 200, .5, .1); C.hide(8, true); } }] },

  kilnmarrow: {
    name: 'Kilnmarrow', hue: [4.4, 1.6, .4], light: '#ff9a4a', story: 'The old brickworks burned for nine days. On the tenth, one of the kilns walked out of the gate.', move: 'Slow, heavy, hot', hp: 1300, pay: 2600, range: [6, 15],
    style: { leap: [10, 5], run: 1.4, gravity: 21 }, powers: [
      { id: 'lob', name: 'Clay lob', about: 'Three lumps of burning clay that burst where they land.', cool: 1.1, basic: true, run(C) {
        const a = C.at('palm', C.flip()); C.mover.gesture('throw', .5, { rate: 22 });
        for (let i = 0; i < 3; i++) C.lob(a, 19 + i * 2, { spread: (i - 1) * .13, size: [.26, .24, .27], color: i % 2 ? '#c65a24' : '#8a3d20', fire: true, hit: (p) => { C.hurt(p.x, p.y, p.z, 3, 34, 8, { up: 4, kind: 'fire', power: .6 }); C.T.flame(p.x, p.y + .2, p.z, C.few(9), 3, 1.2); C.T.light(p.x, p.y + 1, p.z, 50, C.light); C.debris('stone', p.x, p.y + .3, p.z, UP, .6); C.debris('ember', p.x, p.y + .3, p.z, UP, .8); C.T.noise('lowpass', 900, 150, .3, .3); } }); } },
      { id: 'ring', name: 'Ring of fire', about: 'Opens the furnace door. Fire runs outward along the ground.', icon: 'flare', cool: 8, run(C) {
        const { P, T } = C, x0 = P.x, z0 = P.z, y0 = P.y; C.mover.gesture('low', 1, { drop: .22 }); T.noise('lowpass', 300, 1100, 1.4, .5); let last = 0;
        C.task(1.3, (t) => { const r = 2 + t * 9; around(C.few(5), r, (x, z) => T.flame(x0 + x, C.ground(x0 + x, z0 + z) + .3, z0 + z, 1, 1, 1.3)); T.light(x0, y0 + 1, z0, 60, C.light); if (r - last < 2.2) return; last = r; C.hurt(x0, y0 + .6, z0, r + 1, 22, 9, { up: 4, inner: r - 2.5, kind: 'fire', power: .5 }); }); C.fx.patch('fire', x0, z0, 6, 5, '#ff7a22', C.burnt(9)); } },
      { id: 'glaze', name: 'Fired glaze', about: 'Hardens the shell. For seven seconds two thirds of every hit does nothing.', icon: 'hull', cool: 15, run(C) { const { P, T } = C; C.mover.gesture('wide', .9); C.guard(7, .33); T.tone('sawtooth', 90, 260, .7, .15); T.ring(P.x, P.y + 1, P.z, 4, .6, null, C.hue); C.task(7, () => { if (Math.random() < .4) glowPuff(C, P.x + R(-.5, .5), P.y + R(.4, 1.9), P.z + R(-.5, .5), .18, .5, 1.6); }); } }] },
  vitrahowl: {
    name: 'Vitrahowl', hue: [3.2, 1.6, 3.8], light: '#f4b8ff', story: 'Sang one note at the Casino Marisma until every window on the front came down. The glass stayed for the encore.', move: 'Floats, never touching the floor', hp: 1000, pay: 2400, range: [9, 22],
    style: { leap: [8, 4], fly: { cruise: 13, top: 34, push: 18, pose: 'spread', rest: 'hover', lie: 70, flat: .4 } }, powers: [
      { id: 'fan', name: 'Shard fan', about: 'Seven blades of glass in one sweep of the arm.', cool: .8, basic: true, run(C) {
        const a = C.at('palm', C.flip()); C.mover.gesture('', .4, { d: C.aim.d, side: C.side1, rate: 28 }); C.T.tone('triangle', 2400, 3600, .16, .08);
        for (let i = 0; i < 7; i++) C.solid({ p: a, v: C.toAim(a, 46, (i - 3) * .055), size: [.05, .09, .42], color: i % 2 ? '#d9c4f2' : '#8fe0d2', g: 2, life: 1.8, aim: true, r: .8, dmg: () => 18, push: 5, kind: 'bullet', hit: (p, v) => { C.debris('glass', p.x, p.y, p.z, UP, .3); C.hurt(p.x, p.y, p.z, .9, 16, 4, { kind: 'bullet', power: .2, dir: v }); } }); } },
      { id: 'scream', name: 'Shatter note', about: 'A cone of sound. Windows go, people go, cars slide.', icon: 'gust', cool: 6, run(C) {
        const { P, T, aim } = C, fx = aim.fx, fz = aim.fz, dy = aim.d.y; C.jaw(1.2); C.mover.gesture('wide', 1.2); T.tone('sawtooth', 700, 1650, 1, .13); T.tone('sine', 1400, 3300, 1, .1); let last = 0;
        C.task(.95, (t) => { const m = 2 + t * 24; C.bump(.05); if (m - last < 3.4) return; last = m; const x = P.x + fx * m, z = P.z + fz * m, y = P.y + 1.4 + dy * m; T.ring(x, y, z, 1.5 + m * .32, .45, new V3(fx, dy, fz), C.hue); C.hurt(x, y, z, 2.6 + m * .2, 20, 0, { up: 3.5, kind: 'sonic', power: .9, along: { x: fx * 12, z: fz * 12 } }); C.debris('glass', x, y, z, aim.d, .4); }); } },
      { id: 'mirror', name: 'Hall of mirrors', about: 'Three reflections step out and move as you do. Nobody knows which one to shoot.', icon: 'mate', cool: 16, run(C) { const { P, T } = C; C.mirrors(8); T.tone('sine', 1800, 2400, .5, .1); C.debris('glass', P.x, P.y + 1.2, P.z, UP, 1); C.hide(8); } }] },
  gantrymaw: {
    name: 'Gantrymaw', hue: [4, 2.2, .6], light: '#ffc060', story: 'Crane number nine was scrapped with its driver still signed in. The yard has been missing cars ever since.', move: 'Walks through things', hp: 1500, pay: 3000, range: [5, 18],
    style: { leap: [12, 6], run: 1.5, gravity: 22 }, powers: [
      { id: 'hook', name: 'Hook swing', about: 'The hook on its chain, once round, hard.', cool: .95, basic: true, run(C) {
        const { P, T, aim } = C, y0 = aim.yaw, h = new V3(); C.mover.gesture('', .5, { d: { x: aim.fx, y: .05, z: aim.fz }, side: 1, fist: true, rate: 26 }); T.noise('bandpass', 500, 1500, .3, .25, 3); let L = null, done = false;
        C.task(.42, (t) => { const u = t / .42, a = y0 + 1.6 - u * 3.2, r = 3 + Math.sin(u * 3.14) * 3.2; h.set(P.x + Math.sin(a) * r, P.y + 1.3, P.z + Math.cos(a) * r); L = C.fx.rope(L, C.at('palm', 1), h, .05, [.5, .45, .35]); T.puff(h.x, h.y, h.z, { flick: 1, s0: .8, r: C.hue[0], g: C.hue[1], b: C.hue[2], a: .7, glow: 1 }); if (u < .45 || done) return; done = true; C.hurt(P.x + aim.fx * 4.4, P.y + 1.2, P.z + aim.fz * 4.4, 3.4, 60, 15, { up: 5, kind: 'punch', power: 1, dir: aim.d }); T.spark(h.x, h.y, h.z, 14, 7, T.AMBER); }); } },
      { id: 'magnet', name: 'Yard magnet', about: 'Drags every car near off its wheels and in.', icon: 'lift', cool: 7, run(C) {
        const { P, T } = C; C.jaw(1.6); C.mover.gesture('wide', 1.7); T.drone('hero', .12, 62, 'sawtooth'); let last = -1;
        C.task(1.6, (t) => { if (Math.random() < .35) T.ring(P.x, P.y + 1.4, P.z, (24 - (t * 24) % 24) * .6, .35, null, C.hue); C.bump(.04); if (t - last < .2) return; last = t; C.pull(26, 9, 5.5); }, () => { T.drone('hero', 0); C.hurt(P.x, P.y + 1, P.z, 5, 25, 11, { up: 4, kind: 'sonic', power: .4 }); }); } },
      { id: 'hurl', name: 'Scrap hurl', about: 'Tears up the nearest car and throws it.', icon: 'stones', cool: 5, run(C) { C.mover.gesture('raise', .55); return C.throwCar(32); } }] },
  miregloam: {
    name: 'Miregloam', hue: [2.1, 2.7, .5], light: '#eaff7a', story: 'The marsh behind the airfield was drained for a car park. It has been seeping back, and it brought someone.', move: 'Never where you left it', hp: 950, pay: 2400, range: [5, 13],
    style: { leap: [9, 5], run: 2.2, stoop: .22 }, powers: [
      { id: 'gas', name: 'Marsh gas', about: 'A thrown breath of the bog. Stand in it and you will not stand long.', cool: 1.3, basic: true, run(C) {
        C.mover.gesture('throw', .5, { rate: 20 }); C.lob(C.at('palm', C.flip()), 16, { size: [.2, .2, .2], color: '#7d8a2c', hit: (p) => { const { x, y, z } = p; let tick = 0; C.T.noise('lowpass', 500, 160, .6, .25); C.task(5, (t, dt) => { if (Math.random() < (C.mobile ? .3 : .6)) C.T.puff(x + R(-2.5, 2.5), y + R(.2, 1.6), z + R(-2.5, 2.5), { life: R(1.2, 2.2), vy: R(.1, .5), s0: 1.2, s1: 3, r: .42, g: .5, b: .14, a: .34 }); if ((tick -= dt) > 0) return; tick = .5; C.hurt(x, y + 1, z, 3.8, 13, 0, { up: 0, people: true, quiet: true }); }); } }); } },
      { id: 'step', name: 'Fog step', about: 'Goes to smoke and comes back somewhere better.', icon: 'dash', cool: 3, run(C) {
        const { P, T, mover: m } = C, d = C.side === 'boss' ? C.flank() : { x: C.aim.fx, y: clamp(C.aim.d.y, 0, .5), z: C.aim.fz }; T.smoke(P.x, P.y + 1, P.z, C.few(16), 2.5, 2.2, .3); T.noise('lowpass', 1400, 200, .5, .3); m.dash(d, 48, .34); C.ghost(.4); C.hide(1.5);
        C.task(.36, () => T.smoke(P.x, P.y + .9, P.z, 2, .8, 1.6, .28), () => { T.smoke(P.x, P.y + 1, P.z, C.few(14), 3, 2, .3); C.hurt(P.x, P.y + 1, P.z, 3.4, 30, 10, { up: 4, people: true }); }); } },
      { id: 'mire', name: 'Open mire', about: 'The ground goes soft. Cars stop; people sink to the knee.', icon: 'wave', cool: 9, run(C) { const a = C.side === 'boss' ? C.aim.p : ahead(C, 7), x = a.x, z = a.z; C.mover.gesture('low', .8, { drop: .2 }); C.T.tone('sine', 90, 45, .8, .25); C.fx.patch('tar', x, z, 6.5, 9, '#3a3a18', C.sticky(.1, 7)); C.debris('soil', x, C.ground(x, z) + .3, z, UP, 1.6); C.hurt(x, C.ground(x, z), z, 6, 12, 0, { up: 3, kind: 'slam', power: .5 }); } }] },
  hoarkeel: {
    name: 'Hoarkeel', hue: [1.4, 2.8, 4], light: '#b5ecff', story: 'Captain of a ship lost in the ice in 1911. The ice let go of the ship. It kept the captain.', move: 'Slides on its own ice', hp: 1150, pay: 2700, range: [6, 17],
    style: { leap: [9, 5], run: 1.6 }, powers: [
      { id: 'spikes', name: 'Ice spikes', about: 'A row of ice that tears up out of the ground.', cool: 1.2, basic: true, run(C) {
        const { P, T, aim } = C, fx = aim.fx, fz = aim.fz, x0 = P.x, z0 = P.z; C.mover.gesture('slam', .5, { drop: .14, rate: 20 }); T.noise('highpass', 3000, 1200, .5, .2); let n = 0;
        C.task(.62, (t) => { while (n < 9 && t > n * .06) { n++; const m = 1.4 + n * 1.7, x = x0 + fx * m, z = z0 + fz * m, y = C.ground(x, z); if (C.solidAt(x, z, y + 1)) { n = 9; return false; } const h = .7 + n * .11; for (let i = 0; i < 2; i++) C.fx.solid({ p: new V3(x + R(-.4, .4), y + h * .35, z + R(-.4, .4)), v: new V3(fx * .02 + R(-.004, .004), .05, fz * .02), size: [.16, .16, h * (i ? .7 : 1)], color: i ? '#bfe6f2' : '#8fc4dc', g: 0, life: 1.7, aim: true, still: true }); C.hurt(x, y + .8, z, 1.7, 40, 5, { up: 7, kind: 'slam', power: .45 }); C.debris('glass', x, y + .3, z, UP, .25); T.puff(x, y + .3, z, { life: .8, vy: 1, s0: .8, s1: 2, r: .85, g: .93, b: 1, a: .4 }); } }); } },
      { id: 'freeze', name: 'Hard frost', about: 'Freezes the ground white. People stand fast, cars lose the road.', icon: 'scan', cool: 8, run(C) { const a = C.side === 'boss' ? C.aim.p : ahead(C, 6), x = a.x, z = a.z, y = C.ground(x, z), T = C.T; C.mover.gesture('low', .8, { drop: .24 }); T.tone('triangle', 1800, 2600, .7, .1); C.fx.patch('ice', x, z, 8, 9, '#a9d8e8', C.sticky(.03, 5, true)); T.ring(x, y + .2, z, 9, .6, null, C.hue); C.hurt(x, y + .5, z, 7.5, 24, 1, { up: 2.4, people: true }); around(C.few(16), 5, (px, pz) => T.puff(x + px, y + .4, z + pz, { life: 1.6, vy: .5, s0: 1, s1: 2.6, r: .85, g: .93, b: 1, a: .35 })); } },
      { id: 'slide', name: 'Black ice', about: 'Lays ice under its own feet and rides it, ramming whatever is ahead.', icon: 'dash', cool: 5, run(C) { const { P, T, mover: m } = C, d = { x: C.aim.fx, y: 0, z: C.aim.fz }; m.dash(d, 27, 1); m.gesture('spread', 1, { w: .8 }); T.noise('bandpass', 900, 1600, 1, .25, 2); let last = 0, laid = 0; C.task(1, (t) => { C.streak(); if (t - laid > .3) { laid = t; C.fx.patch('ice', P.x, P.z, 2.6, 4, '#a9d8e8'); } if (t - last < .1) return; last = t; C.hurt(P.x + d.x * 1.4, P.y + 1, P.z + d.z * 1.4, 2.3, 34, 15, { up: 5, kind: 'punch', power: .8 }); C.debris('glass', P.x, P.y + .1, P.z, UP, .2); }); } }] },
};
for (const id in CAST) { CAST[id].id = id; CAST[id].villain = VILLAINS.includes(id); for (const p of CAST[id].powers) p.icon ||= 'bolt'; }
