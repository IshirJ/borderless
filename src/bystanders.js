// BYSTANDERS - the street notices: people film a blast from a safe distance, cheer the suit or run from it, talk about what you just did,
// get out of the rain, sit down, eat, and queue at a snack cart. They are the same walkers life.js owns; this lends them something to do and hands them back.
import * as THREE from 'three';
import { createCityPeople } from './citypeople.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T = {
  tick: .3, boom: { near: 22, far: 80, film: .62, look: .2, late: 15 }, suit: { air: 62, foot: 13, again: 40, cheer: .45, film: .4 },
  rain: { on: .3, off: .16, reach: 30, hurry: 1.7 }, seats: { reach: 15, max: [6, 3], stay: [22, 60], see: 75 }, queue: { max: [4, 3], reach: 45, serve: 7, gap: .82 }, news: 240,
};
const NEWS = {
  boom: ['Did you hear that bang?', 'My windows are still shaking.', 'I filmed the whole thing. Mostly my thumb.', 'Somebody blew up a car. On a weekday.', 'That smoke is not a barbecue.'],
  suit: ['Did you see the flying one?', 'Suit of armour, straight over the roof!', 'My kid wants one of those suits now.', 'They waved at me. From up there!', 'What does a suit like that even run on?'],
  escapes: ['Somebody just gave the police the slip.', 'Three patrol cars and they still got away.', 'I saw nothing, officer. Ask the gull.'], robberies: ['The Penny Tide got robbed. Again.', 'They took the till and left the parrots sign.', 'Count your change, there\'s a robber about.'],
  races: ['Did you see that race? Two wheels round the corner!', 'I had ten dollars on the other one.', 'They drive like the tide is chasing them.'], parcels: ['Courier around here is quick, isn\'t it?', 'My parcel came. It was only a little bent.'], fares: ['Best cab ride of my life. I screamed twice.', 'Marr Cabs has a new driver. Hold on tight.'],
  tank: ['There is a tank. On the sea road.', 'Is a tank allowed in the bus lane?', 'I moved my car. All the way home.'], police: ['Police everywhere. What did they do?', 'Sirens all afternoon.', 'I heard shots. I heard running. That was me.'], plane: ['Something flew very low over the pier.', 'I could read the pilot\'s watch.'], crash: ['Did you see that driving? I did not breathe.', 'That car hit everything but the sea.'],
};
const SAY = { cheer: ['Go on! Higher!', 'That is brilliant!', 'Over here! Wave!', 'You show them!'], film: ['Are you seeing this?', 'Keep still, I\'m filming!', 'Nobody is going to believe this.'], run: ['It\'s coming this way!', 'No, no, no.'], rain: ['Every time. Every single time.', 'In here, quick!', 'My hair took an hour.'], queue: ['Is this the end of the line?', 'What are you having?', 'Two scoops. No, three.'], eat: ['Worth the wait.', 'Mind the gull. It has a plan.'] };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, pick = (L) => L[Math.random() * L.length | 0];
/* arm poses: hand from its shoulder, elbow direction, fingers, thumb; x = left, y = up, z = forward */
const mirror = (a) => a.map((v, i) => (i % 3 === 0 ? -v : v));
const FILM = [.13, .06, .4, -.7, -1, 0, 0, 1, .1, -1, 0, 0], FILM_L = [-.1, -.03, .38, .7, -1, 0, -.2, 1, .1, 1, 0, .2], UP = [-.12, .5, .12, -1, 0, .1, 0, 1, .12, 1, 0, .1], UP_L = mirror(UP), POINT = [-.05, .12, .56, -.6, -1, 0, .02, .3, 1, .4, .9, 0];
const CHEST = [.1, -.16, .3, -.7, -1, -.1, .9, .05, .4, 0, 1, .15], MOUTH = [.15, .1, .235, -.9, -.8, .1, .85, .2, .1, 0, 1, .25], HEAD = [.12, .33, .1, -.9, .1, .3, 1, .15, .1, 0, .1, -1], KNEE = [.03, -.41, .27, -.7, -.3, -.5, .1, -.35, 1, 1, .1, 0], KNEE_L = mirror(KNEE), GIVE = [.02, -.12, .44, -.6, -1, 0, .1, .1, 1, .7, .7, 0];

export function createBystanders(g) {
  const { scene, life, city, street, hold, chatter, suit, weather, player, blast, combat, police, camera, mobile } = g, kit = life.kit, P = player.state, m = mobile ? 1 : 0; let clock = 0, tick = 0, boom = null, booms = 0, spoke = 0;
  const v1 = new THREE.Vector3(), tmp = new Float32Array(12);
  /* ---------- what happened lately */
  const news = []; let told = '';
  function note(kind) { if (!NEWS[kind]) return; const old = news.find((n) => n.kind === kind); if (old) old.t = clock; else news.push({ kind, t: clock }); }
  chatter.news = () => { for (let i = news.length - 1; i >= 0; i--) if (clock - news[i].t > T.news) news.splice(i, 1); if (!news.length || Math.random() < .25) return null; news.sort((a, b) => b.t - a.t); const n = news[Math.random() < .65 ? 0 : Math.random() * news.length | 0]; let s = pick(NEWS[n.kind]); if (s === told) s = pick(NEWS[n.kind]); return (told = s); };
  const onBoom = blast.onBoom; blast.onBoom = (x, y, z) => { onBoom(x, y, z); boom = { x, y: y + 2, z, t: clock, id: ++booms }; life.scare(x, z, T.boom.near); note('boom'); };
  const add = g.tasks.add; g.tasks.add = (id, n) => { add(id, n); note(id); };

  /* ---------- a snack cart or two, with a striped roof: one mesh, one material */
  const paint = (geo, hex) => { const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo.index ? geo.toNonIndexed() : geo; };
  const box = (x, y, z, w, h, d, c) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), c), rod = (x, y, z, r, h, c, r2 = r) => paint(new THREE.CylinderGeometry(r2, r, h, 14).translate(x, y + h / 2, z), c);
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 }), carts = [];
  function cartGeometry() {
    const L = [box(0, .32, 0, 1.6, .62, .78, '#2f7a78'), box(0, .52, .395, 1.5, .1, .012, '#f0e6d2'), box(0, .94, 0, 1.72, .05, .9, '#e9dcc0'), box(-.42, .99, -.12, .6, .16, .42, '#c9ced0'), box(.4, .99, .1, .5, .02, .3, '#8a5e3a')];
    for (const x of [-.55, .55]) { L.push(paint(new THREE.CylinderGeometry(.27, .27, .05, 20).rotateX(Math.PI / 2).translate(x, .27, .43), '#22262a'), paint(new THREE.CylinderGeometry(.19, .19, .055, 20).rotateX(Math.PI / 2).translate(x, .27, .43), '#e0a03a')); }
    for (const x of [-.78, .78]) for (const z of [-.36, .36]) L.push(rod(x, .99, z, .018, 1.12, '#e9e1d0')); for (let i = 0; i < 8; i++) { const x = -.77 + i * .22, c = i % 2 ? '#f3ecdc' : '#c8452c'; L.push(box(x, 2.12, 0, .22, .035, 1.1, c), box(x, 1.98, .54, .22, .15, .02, c), box(x, 1.98, -.54, .22, .15, .02, c)); }
    for (let i = 0; i < 3; i++) L.push(rod(-.6 + i * .19, 1.15, -.12, .07, .04, ['#f3e2c0', '#e79aa0', '#8fc0a0'][i])); for (let i = 0; i < 4; i++) L.push(paint(new THREE.ConeGeometry(.032, .11, 10).rotateX(Math.PI).translate(.26 + i * .09, 1.06, .1), '#c99a5a'));
    return mergeGeometries(L);
  }
  const free = (x, z, r) => !city.resolveCircle(x, z, r).hit && !city.isWater(x, z) && city.surfaceAt(x, z) !== 'asphalt';
  function site(cx, cz) {      // the nearest patch with room for the cart, the one who sells and a line of four
    let best = null, bd = 34; for (let r = 0; r < 32; r += 1.5) for (let a = 0; a < 6.28; a += 1.6 / Math.max(1.5, r)) { if (r >= bd) return best; const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (!free(x, z, 1.25)) continue; for (let i = 0; i < 4; i++) { const h = i * Math.PI / 2, s = Math.sin(h), c = Math.cos(h); let ok = free(x - s * .95, z - c * .95, .35); for (let q = 0; q < 5 && ok; q++) ok = free(x + s * (1.05 + q * T.queue.gap), z + c * (1.05 + q * T.queue.gap), .4); if (ok) { best = { x, z, h, d: r }; bd = r; break; } } }
    return best;
  }
  { const geo = cartGeometry(); for (const [x, z] of [[-24, 167], [-150, 166], [118, 166], [-60, -60]]) { const s = site(x, z); if (!s) continue; const o = new THREE.Mesh(geo, coat), y = city.heightAt(s.x, s.z); o.name = 'snack cart'; o.position.set(s.x, y, s.z); o.rotation.y = s.h; o.castShadow = o.receiveShadow = true; scene.add(o); street.solid(s.x, s.z, 1.7, .9, s.h, 1.1); carts.push({ ...s, y, o, line: [], seller: null, t: 0, give: 0, far: true }); } }
  const snackGeo = mergeGeometries([paint(new THREE.ConeGeometry(.027, .11, 10).rotateX(Math.PI).translate(0, .005, 0), '#c99a5a'), paint(new THREE.SphereGeometry(.034, 12, 9).translate(0, .075, 0), '#f1c9c0')]), snacks = []; for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(snackGeo, coat); o.visible = false; o.name = 'snack'; scene.add(o); snacks.push(o); }
  function snack(k, on) { if (on && !k.snack) { const o = snacks.pop(); if (!o) return; k.snack = o; k.w.give(o); o.visible = true; } else if (!on && k.snack) { k.w.give(null); k.snack.visible = false; scene.add(k.snack); snacks.push(k.snack); k.snack = null; } }

  /* ---------- places to sit and places to stay dry */
  const seats = [], roofs = [];
  for (const b of hold.benches) for (const s of [-.42, .42]) { const c = Math.cos(b.h), n = Math.sin(b.h), x = b.x + c * s * b.s, z = b.z - n * s * b.s; seats.push({ x: x - n * .1, z: z - c * .1, h: b.h, y: .445 * b.s, fx: x + n * .56, fz: z + c * .56, b, who: null, eat: false }); }
  for (const o of street.items) if (o.t === 'cafe') { for (const e of [-1, 1]) { const c = Math.cos(o.h), n = Math.sin(o.h), x = o.x + c * .62 * e, z = o.z - n * .62 * e; for (const q of [1, -1]) if (free(x + n * .72 * q, z + c * .72 * q, .25)) { seats.push({ x, z, h: Math.atan2(-c * e, n * e), y: .45, fx: x + n * .72 * q, fz: z + c * .72 * q, b: { box: o.box, o }, who: null, eat: true }); break; } } }
  for (const o of [...(city.shades || []), ...street.items.filter((q) => q.t === 'awning')]) for (const e of [-.24, .24].map((q) => q * (o.w || 3.5))) { const c = Math.cos(o.h), n = Math.sin(o.h); for (const d of [.6, .85, 1.1]) { const x = o.x + c * e + n * d, z = o.z - n * e + c * d; if (free(x, z, .28)) { roofs.push({ x, z, h: o.h, who: null }); break; } } }
  const unsafe = (o) => !!boom && clock - boom.t < 30 && Math.hypot(o.x - boom.x, o.z - boom.z) < 60;      // nobody sits down or queues next to a fresh blast
  const broken = (s) => s.b.box?.dead || s.b.o?.gone;

  /* ---------- lending and handing back */
  const poser = new WeakMap();
  function lend(k, type, stay = 8) {
    const a = k.act ||= { type: '', t: 0, u: 0, stay: 0, stuck: 0, spot: null, x: 0, y: 0, z: 0, me: false, pitch: 0, beat: 0, seen: 0, suitT: -99, w: { film: 0, cheer: 0, point: 0, eat: 0, head: 0, sit: 0, give: 0 } };
    if (a.type) drop(k); if (k.mode === 'walk') { k.trail.length = 0; kit.crumb(k); } k.mode = 'act'; k.stand = 0; k.waiting = 0; a.type = type; a.t = a.u = a.stuck = 0; a.stay = stay; a.me = false; a.beat = Math.random() * 6; k.w.busy = true; if (!poser.has(k)) poser.set(k, (dt, o) => pose(k, dt, o)); k.w.poser = poser.get(k); return a;
  }
  function drop(k) { const a = k.act; if (a.spot) { if (a.spot.who === k) a.spot.who = null; a.spot = null; } for (const c of carts) { const i = c.line.indexOf(k); if (i >= 0) c.line.splice(i, 1); if (c.seller === k) c.seller = null; } a.type = ''; if (a.with) { if (a.with.act?.pal === k) { a.with.act.pal = null; a.with.w.pal = null; } a.with = null; k.w.pal = null; } k.w.film = false; k.w.busy = a.w.head > .01; }
  const end = (k) => { drop(k); if (k.mode === 'act') kit.goHome(k); };
  const say = (k, L, gap = 5) => { if (clock - spoke > gap && (k.x - P.x) ** 2 + (k.z - P.z) ** 2 < 500 && !chatter.text) { spoke = clock; chatter.tell(k, pick(L)); } };
  const turn = (k, h, dt, r = 6) => { k.h = wrap(k.h + wrap(h - k.h) * (1 - Math.exp(-r * dt))); };
  let there = false; function go(k, x, z, v, dt) {
    const a = k.act, dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz); there = d < .1; if (there) return 0; turn(k, Math.atan2(dx, dz), dt, 9); const n = Math.min(d, v * dt), x0 = k.x, z0 = k.z; kit.step(k, k.x + dx / d * n, k.z + dz / d * n); kit.crumb(k); if (Math.hypot(k.x - x0, k.z - z0) < n * .4) { a.stuck += dt; if (a.stuck > 1.3) { if (d < .5) there = true; else end(k); } } return v;
  }

  // place i in a line: straight out from the cart, or along the kerb where the pavement is narrow
  const line = { x: 0, z: 0, h: 0 }; function inLine(c, i) { const s = Math.sin(c.h), n = Math.cos(c.h), r = c.along ? c.r : 1 + i * T.queue.gap, e = c.along ? c.along * i * T.queue.gap : 0; line.x = c.x + s * r + n * e; line.z = c.z + n * r - s * e; line.h = !c.along || !i ? c.h + Math.PI : Math.atan2(-n * c.along, s * c.along); return line; }

  /** life.js asks this for everyone in mode 'act'. Gives the walking speed */
  function act(k, dt) {
    const a = k.act; if (!a?.type) { kit.goHome(k); return 0; } a.t += dt;
    if (a.type === 'film' || a.type === 'cheer' || a.type === 'point') {
      if (a.me) { a.x = P.x; a.y = (P.y || 0) + 1.2; a.z = P.z; } const dx = a.x - k.x, dz = a.z - k.z, d = Math.hypot(dx, dz) || 1; turn(k, Math.atan2(dx, dz), dt); a.pitch += (clamp(Math.atan2(a.y - 1.5, d), -.2, .95) - a.pitch) * (1 - Math.exp(-4 * dt)); k.w.film = a.type === 'film' && a.w.film > .35;
      if (a.t > a.stay || d > 120) end(k); return 0;
    }
    if (a.type === 'shelter') { const s = a.spot; if (!s) { end(k); return 0; } if (!a.u) { if (weather.state.rain < T.rain.off) { end(k); return 0; } const v = go(k, s.x, s.z, 2.7, dt); if (there) { a.u = 1; say(k, SAY.rain, 9); } return v; } turn(k, s.h + Math.sin(a.beat) * .5, dt, 4); if (weather.state.rain < T.rain.off && (a.stay -= dt) < 0) end(k); return 0; }
    if (a.type === 'sit') {
      const s = a.spot; if (!s) { end(k); return 0; } if (a.stuck < 9) { const v = go(k, s.fx, s.fz, 1.25, dt); if (there && a.type) { a.stuck = 9; a.t = 0; } return v; }      // at the front edge: turn round and sit back
      const up = a.t > a.stay || broken(s) || (weather.state.rain > T.rain.on && !s.eat); a.u = clamp(a.u + (up ? -dt : dt) / .9, 0, 1); turn(k, s.h, dt, 9); const e = smooth(.35, 1, a.u); k.x = s.fx + (s.x - s.fx) * e; k.z = s.fz + (s.z - s.fz) * e; a.w.sit = e; if (up && a.u <= 0) { a.w.sit = 0; end(k); } else if (s.eat && a.t > 3 && a.u >= 1) snack(k, !up); return 0;
    }
    if (a.type === 'serve') { const c = a.spot, s = Math.sin(c.h), n = Math.cos(c.h); k.x = c.x - s * .8; k.z = c.z - n * .8; turn(k, c.h, dt); return 0; }
    if (a.type === 'queue') { const c = a.spot, i = c.line.indexOf(k), q = inLine(c, i), v = go(k, q.x + Math.cos(c.h) * ((k.no % 3) - 1) * .06, q.z, i && a.u ? .9 : 1.3, dt); if (there) { a.u = 1; a.stuck = 0; turn(k, q.h, dt, 5); if (i > 0) say(k, SAY.queue, 14); } return v; }
    if (a.type === 'snack') { if (!a.u) { const v = go(k, a.x, a.z, 1.2, dt); if (there) a.u = 1; return v; } turn(k, a.y, dt, 3); if (a.t > 4) say(k, SAY.eat, 20); if (a.t > a.stay) end(k); return 0; }
    const own = cities?.acts[a.type]; if (own) return own(k, a, dt); end(k); return 0;
  }

  /* ---------- what the bodies do */
  const toward = (w, key, to, dt, r = 6) => { w[key] += (to - w[key]) * (1 - Math.exp(-r * dt)); if (w[key] < .004 && !to) w[key] = 0; return w[key]; };
  function lifted(p, dy, dz = 0) { for (let i = 0; i < 12; i++) tmp[i] = p[i]; tmp[1] += dy; tmp[2] += dz; return tmp; }
  function pose(k, dt, o) {
    const a = k.act, w = a.w, y = a.type; a.beat += dt; const b = a.beat;
    const film = toward(w, 'film', y === 'film' ? 1 : 0, dt), cheer = toward(w, 'cheer', y === 'cheer' ? 1 : 0, dt), point = toward(w, 'point', y === 'point' ? smooth(0, .6, a.t) * smooth(4, 3, a.t % 5) : 0, dt), eat = toward(w, 'eat', k.snack ? 1 : 0, dt), head = toward(w, 'head', y !== 'sit' && y !== 'queue' && k.hurry > 1 && (k.mode === 'walk' || (y === 'shelter' && !a.u)) && k.no % 3 ? 1 : 0, dt), give = toward(w, 'give', y === 'serve' && a.spot?.give > 0 ? 1 : 0, dt); if (y !== 'sit' && w.sit) w.sit = Math.max(0, w.sit - dt * 4);
    if (!y && k.snack && k.mode !== 'act') snack(k, false); if (!y && !film && !cheer && !point && !eat && !head && !give && !w.sit) { k.w.poser = null; k.w.busy = false; return; }
    if (w.sit > .003) { const e = w.sit, s = a.spot?.y ?? .445; o.drop(0, -(.83 - s) * e, 0); o.bend('Pelvis', 1, 0, 0, -.12 * e); o.bend('Spine', 1, 0, 0, (-.04 + Math.sin(Math.PI * e) * .5) * e); o.bend('Neck', 1, 0, 0, .1 * e); o.bend('Neck', 0, 1, 0, Math.sin(b * .31 + k.no) * .35 * e); o.foot(0, o.at(.12, .09, .42 - (1 - e) * .36, v1), 0, smooth(0, .35, e), .2); o.foot(1, o.at(-.12, .09, .37 - (1 - e) * .36, v1), 0, smooth(0, .35, e), .2); o.armTo(0, KNEE_L, e); if (!k.snack) o.armTo(1, KNEE, e); }
    if (film > .003) { const u = Math.sin(a.pitch); o.bend('Neck', 1, 0, 0, -a.pitch * .4 * film); o.bend('Head', 1, 0, 0, -a.pitch * .35 * film); const s = Math.sin(b * 1.7) * .008; o.armTo(1, lifted(FILM, u * .3 + s, -u * .1), film); if (k.no % 2) o.armTo(0, lifted(FILM_L, u * .3 + s, -u * .1), film); }
    if (cheer > .003) { const q = Math.sin(b * 9), r = Math.sin(b * 9 + 1.1); o.bend('Neck', 1, 0, 0, -a.pitch * .5 * cheer); o.bend('Spine1', 0, 0, 1, Math.sin(b * 4.5) * .07 * cheer); o.armTo(1, lifted(UP, q * .06), cheer); o.bend('R_Forearm', 0, 0, 1, q * .22 * cheer); if (k.no % 3) { o.armTo(0, lifted(UP_L, r * .06), cheer); o.bend('L_Forearm', 0, 0, 1, r * .22 * cheer); } }
    if (point > .003) { o.armTo(1, lifted(POINT, Math.sin(a.pitch) * .4), point); o.bend('Neck', 1, 0, 0, -a.pitch * .5 * point); }
    if (eat > .003) { const c = (b * .28 + k.no * .37) % 1, u = smooth(.55, .66, c) * smooth(.92, .8, c); for (let i = 0; i < 12; i++) tmp[i] = CHEST[i] + (MOUTH[i] - CHEST[i]) * u; o.armTo(1, tmp, eat); o.bend('Head', 1, 0, 0, .14 * u * eat); }
    if (head > .003) { o.armTo(1, HEAD, head); o.bend('Neck', 1, 0, 0, .18 * head); o.bend('Spine1', 1, 0, 0, .1 * head); }
    if (give > .003) o.armTo(1, GIVE, give);
  }

  /* ---------- who does what */
  const idle = (k) => !k.dead && !(k.down > 0) && !k.idle && (k.mode === 'walk' || k.mode === 'return'), lent = (t) => { let n = 0; for (const k of life.walkers) if (k.mode === 'act' && k.act.type === t) n++; return n; };
  const hidden = (x, z) => !kit.inView(x, z) && Math.hypot(x - P.x, z - P.z) > 9;
  function nearest(x, z, reach) { let b = null, bd = reach * reach; for (const k of life.walkers) { if (!idle(k) || k.stand > 0 && k.waiting || k.act?.pal) continue; const d = (k.x - x) ** 2 + (k.z - z) ** 2; if (d < bd && kit.clearLine(k.x, k.z, x, z, .28, kit.paved(k.x, k.z))) { bd = d; b = k; } } return b; }
  function unseen() { let n = 0, b = null; for (const k of life.walkers) { if (k.mode === 'act') n += k.act.type !== 'pair'; else if (idle(k) && k.mode === 'walk' && !k.act?.pal && hidden(k.x, k.z)) b = k; } return n < life.walkers.length * .55 ? b : null; }      // enough of them keep walking
  function place(k, x, z) { k.x = x; k.z = z; k.trail.length = 0; kit.crumb(k); k.w.setPose(x, z, k.h); }

  function watch(calm) {
    const S = T.suit, air = suit.flying, on = suit.on && P.y !== undefined;
    for (const k of life.walkers) {
      if (k.dead || k.down > 0 || k.idle || k.mode === 'fight') continue; const a = k.act, y = a?.type; if (y === 'serve') continue;
      if (boom && clock - boom.t < T.boom.late && a?.seen !== boom.id) { const d = Math.hypot(k.x - boom.x, k.z - boom.z); if (d < T.boom.far && d > T.boom.near && (k.mode !== 'flee' || clock - boom.t > .5 + k.no % 4 * .45) && y !== 'sit') { const r = Math.random(), late = clock - boom.t;      // they run first, then stop and look back
        if (r < T.boom.film) { const q = lend(k, 'film', 7 + Math.random() * 5); q.x = boom.x; q.y = boom.y; q.z = boom.z; q.seen = boom.id; if (late > .8) say(k, SAY.film); } else if (r < T.boom.film + T.boom.look) { const q = lend(k, 'point', 5 + Math.random() * 3); q.x = boom.x; q.y = boom.y; q.z = boom.z; q.seen = boom.id; } else { lend(k, '', 0).seen = boom.id; kit.flee(k, 4, Math.atan2(k.x - boom.x, k.z - boom.z)); } continue; } }
      if (!calm && a?.me && k.mode === 'act' && (y === 'cheer' || y === 'film')) { end(k); a.suitT = -99; }      // shots: the cheering stops
      if (!on || !idle(k) || (a && clock - a.suitT < S.again)) continue; const d = Math.hypot(k.x - P.x, k.z - P.z); if (d > (air ? S.air : S.foot) || (air && (P.y || 0) - 1 > d * 2.5 + 25)) continue; const r = Math.random(), q = lend(k, '', 0); q.suitT = clock; if (!calm || r > S.cheer + S.film) { if (!calm || d < 25) { kit.flee(k, 4 + Math.random() * 2, Math.atan2(k.x - P.x, k.z - P.z)); say(k, SAY.run, 4); } else kit.goHome(k); } else { const film = r > S.cheer; Object.assign(lend(k, film ? 'film' : 'cheer', 5 + Math.random() * 5), { me: true, suitT: clock }); say(k, film ? SAY.film : SAY.cheer, 4); note('suit'); }
    }
  }
  const full = () => { let n = 0, all = 0; for (const k of life.walkers) if (!k.dead && !k.idle) { all++; if (k.mode === 'act' && k.act.type !== 'pair') n++; } return n >= all * .55; };      // the rest keep walking, near a cart or not
  function sitDown(dry) {
    if (!dry || full() || lent('sit') >= T.seats.max[m] || Math.random() < .4) return; let b = null, k = null, way = false; const i0 = Math.random() * seats.length | 0;
    for (let i = 0; i < seats.length && !k; i++) { const s = seats[(i + i0) % seats.length], d = Math.hypot(s.x - P.x, s.z - P.z); if (s.who || d > T.seats.see || d < 2 || broken(s) || unsafe(s)) continue; b = s; if (hidden(s.x, s.z)) { k = unseen(); way = false; if (k) break; } k = nearest(s.fx, s.fz, T.seats.reach); way = !!k; }
    if (!k) return; const a = lend(k, 'sit', T.seats.stay[0] + Math.random() * (T.seats.stay[1] - T.seats.stay[0])); a.spot = b; b.who = k; if (!way) { k.h = b.h; place(k, b.fx, b.fz); a.stuck = 9; a.u = 1; }
  }
  function shelter(rain) {
    if (rain < T.rain.on) return; for (const k of life.walkers) { if (!idle(k) || k.no % 4 === 1 || (k.x - P.x) ** 2 + (k.z - P.z) ** 2 > 6400) continue; let b = null, bd = T.rain.reach; for (const s of roofs) { if (s.who) continue; const d = Math.hypot(s.x - k.x, s.z - k.z); if (d < bd && kit.clearLine(k.x, k.z, s.x, s.z, .25, true)) { bd = d; b = s; } } if (b) { const a = lend(k, 'shelter', .5 + Math.random() * 4); a.spot = b; b.who = k; } }
  }
  function queues(dry) {
    for (const c of carts) {
      const d = Math.hypot(c.x - P.x, c.z - P.z); c.o.visible = d < 170; if (d > 80) { if (c.seller || c.line.length) { for (const k of [...c.line]) end(k); if (c.seller) end(c.seller); } continue; }
      if (!c.seller && unsafe(c)) continue; if (!c.seller) { const x = c.x - Math.sin(c.h) * .8, z = c.z - Math.cos(c.h) * .8, k = hidden(x, z) || d > 45 ? unseen() : null; if (k) { const a = lend(k, 'serve', 1e9); a.spot = c; c.seller = k; k.h = c.h; place(k, x, z); } continue; }
      if (!dry || unsafe(c)) { for (const k of [...c.line]) end(k); continue; } const i = c.line.length, { x, z, h: face } = inLine(c, i); if (i >= (c.city ? 3 : T.queue.max[m]) || Math.random() < .5 || full()) continue; const out = hidden(x, z) ? unseen() : null, k = out || nearest(x, z, T.queue.reach); if (!k) continue; const a = lend(k, 'queue', 1e9); a.spot = c; c.line.push(k); if (out) { k.h = face; place(k, x, z); a.u = 1; }
    }
  }
  function serve(dt) {
    for (const c of carts) { c.give = Math.max(0, c.give - dt); const k = c.line[0]; if (!k || !c.seller || !k.act.u || Math.hypot(k.x - c.x, k.z - c.z) > 1.25) { c.t = 0; continue; } c.t += dt; if (c.t > T.queue.serve - 1.1 && c.give <= 0 && c.t < T.queue.serve - 1) c.give = 1.3; if (c.t < T.queue.serve) continue;
      c.t = 0; const a = lend(k, 'snack', 13 + Math.random() * 9), e = k.no % 2 ? 1 : -1, s = Math.sin(c.h), n = Math.cos(c.h); a.x = c.x + s * 1.7 + n * e * (1.7 + k.no % 3 * .5); a.z = c.z + n * 1.7 - s * e * (1.7 + k.no % 3 * .5); if (!free(a.x, a.z, .3)) { a.x = c.x + s * 1.2 + n * e * 1.5; a.z = c.z + n * 1.2 - s * e * 1.5; } a.y = Math.atan2(s - n * e * .4, n + s * e * .4); snack(k, true); }
  }

  let wasHit = 0, calmT = 0;
  function update(dt, ctx) {
    clock += dt; cities?.update(dt, (weather?.state.rain || 0) < T.rain.off); serve(dt); for (const k of life.walkers) { const a = k.act; if (a?.type && k.mode !== 'act') drop(k); if (k.snack && (k.dead || k.down > 0 || k.mode === 'flee' || !a.type)) snack(k, false); }
    if ((tick -= dt) > 0) return; tick = T.tick; const rain = weather?.state.rain || 0, dry = rain < T.rain.off, S = ctx.mode;
    if (police.level > 1) note('police'); if (police.level || performance.now() - life.alarm < 6000) calmT = clock; if (S === 'car' && ctx.car?.type === 'tank' && ctx.speed > 2) note('tank'); if (S === 'craft' && g.craft.active?.S.kind === 'plane' && ctx.alt > 3 && ctx.alt < 60) note('plane'); if (S === 'car' && g.hurt() > wasHit + 12) note('crash'); wasHit = g.hurt();
    const wet = rain > T.rain.on; for (const k of life.walkers) { k.hurry = wet ? T.rain.hurry : 1; if (wet && idle(k) && k.no % 3 && !k.act?.w.head) { lend(k, '', 0); k.mode = 'walk'; } }
    watch(clock - calmT > 5 || !calmT); shelter(rain); sitDown(dry); queues(dry);
  }
  life.act = act; const cities = life.metro && life.walkers.length ? createCityPeople({ life, P, mobile, kit, seats, carts, free, lend, end, go, arrived: () => there, turn, idle, hidden, place, unsafe, unseen, nearest }) : null;
  return { T, cities, NEWS, carts, seats, roofs, news, note, update, lent, lend, get boom() { return boom; } };
}
