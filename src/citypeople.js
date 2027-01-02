// CITYPEOPLE - the pavements of the ten real cities: who you meet there and what they are doing. Couples walk side by side and talk, people wait at the bus stop, look into windows, stand against a wall with a phone,
// queue at the carts and stalls of that city and sit at its cafe tables. They are the walkers life.js owns; bystanders.js lends them out and calls this. What they wear: citylooks.js.
import { bodyOf } from './people.js';
import { castFor, wear, cutting, pattern, tidyRail } from './citylooks.js';

const T = { ms: 1.4, late: 7000, near: 95, pairs: [5, 2], waits: [7, 3], stay: [16, 50], beside: .66, again: 1.1 };
const pick = (L) => L[Math.random() * L.length | 0], wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createCityPeople({ life, P, mobile, kit, seats, carts, free, lend, end, go, arrived, turn, idle, hidden, place, unsafe, unseen, nearest }) {
  const W = life.walkers, m = mobile ? 1 : 0, home = { seats: seats.slice(), carts: carts.slice() }; let id = null, work = null, clock = 0, next = 1, ax = 1e9, az = 1e9, stops = [], fronts = [], made = new Map();
  const pace = new Map(W.map((k) => [k, k.v]));

  /* ---------------------------------------------------------------- clothes: one cut at a time, a moment per frame */
  function* dressAll(city) {
    const cast = castFor(city, W.map((k) => bodyOf(k.no))), till = performance.now() + T.late; for (const k of W) k.later = till; yield;
    const order = [...new Set(W.map((k) => k.w.model))]; for (const model of order) { let form = null; for (let i = 0; i < W.length; i++) { const k = W[i], L = cast[i]; if (k.w.model !== model) continue; if (L.shape && !model.rail?.has(L.shape)) { form ||= yield* pattern(model); yield* cutting(model, L.shape, form); } wear(k.w, L); k.look = L; k.v = (pace.get(k) ?? 1.3) * L.pace; k.later = 0; yield; } }
    tidyRail();
  }
  function* undress() { for (const k of W) { if (!k.look) continue; wear(k.w, null); k.look = null; k.later = 0; if (pace.has(k)) k.v = pace.get(k); yield; } tidyRail(); }
  function sew(ms = T.ms) { if (!work) return; const t = performance.now(); do if (work.next().done) { work = null; return; } while (performance.now() - t < ms); }

  /* ---------------------------------------------------------------- places near you */
  const at = (o, a, f) => { const s = Math.sin(o.h), c = Math.cos(o.h); return { x: o.x + c * a + s * f, z: o.z - s * a + c * f }; };
  function things(o) {      // what one thing on the pavement offers, kept for as long as the city stands
    let q = made.get(o); if (q) return q; q = { seats: [], cart: null, stops: [] }; made.set(o, q); const seat = (a, f, h, y, fa, ff, eat) => { const s = at(o, a, f), e = at(o, fa, ff); if (free(e.x, e.z, .25)) q.seats.push({ x: s.x, z: s.z, h, y, fx: e.x, fz: e.z, b: {}, who: null, eat, city: true }); };
    if (o.t === 'umbrella') { for (const a of [-1.1, 1.1]) for (const e of [-1, 1]) { const n = q.seats.length; seat(a + e * .62, -1.2, o.h - e * Math.PI / 2, .47, a + e * .62, -.5, true); if (q.seats.length === n) seat(a + e * .62, -1.2, o.h - e * Math.PI / 2, .47, a + e * .62, -1.9, true); } }
    else if (o.t === 'bench') for (const a of [-.45, .45]) seat(a, -.02, o.h, .49, a, .55, false);
    else if (o.t === 'shelter') { for (const a of [-1.2, -.3, .7, 1.4]) { const s = at(o, a, a < 0 ? -.35 : -.1); if (free(s.x, s.z, .22)) q.stops.push({ ...s, h: o.h + (a * .35), who: null }); } }
    else { // served from the pavement side; the line runs along the kerb
      const deep = o.t === 'taco' ? { f: -1.1, r: 1.55, back: .2 } : o.t === 'stand' ? null : { f: o.t === 'chai' ? -.8 : o.t === 'flowers' ? -.6 : -.9, r: 1.12, back: .8 }; if (!deep) return q; const c = at(o, o.t === 'taco' ? -.3 : 0, deep.f);
      const out = o.t === 'taco' ? 1 : -1, h = o.h + (out > 0 ? 0 : Math.PI), s = Math.sin(h), n = Math.cos(h); if (out > 0) return q; for (const e of [1, -1]) { let ok = true; for (let i = 0; i < 4 && ok; i++) ok = free(c.x + s * deep.r + n * e * i * .82, c.z + n * deep.r - s * e * i * .82, .3); if (ok) { q.cart = { x: c.x, z: c.z, h, along: e, r: deep.r, o: { visible: true }, line: [], seller: null, t: 0, give: 0, city: true }; break; } } }
    return q;
  }
  function gather(C) {
    ax = P.x; az = P.z; stops = []; fronts = []; const S = [], K = [], R = T.near;
    for (const o of C.stands || []) { if (Math.abs(o.x - ax) > R || Math.abs(o.z - az) > R) continue; const q = things(o); S.push(...q.seats); if (q.cart) K.push(q.cart); stops.push(...q.stops); }
    for (const w of C.faces || []) if (Math.abs(w.x - ax) < 60 && Math.abs(w.z - az) < 60 && w.L > 4 && w.rd > 2.2 && w.rd < 9 && (w.b.lo || 0) < 1) fronts.push(w);
    for (const s of seats) if (s.city && s.who && !S.includes(s)) S.push(s); for (const c of carts) if (c.city && !K.includes(c)) { if (c.seller || c.line.length) K.push(c); }
    seats.length = carts.length = 0; seats.push(...home.seats, ...S); carts.push(...home.carts, ...K);
  }
  function leave() { for (const k of W) if (k.mode === 'act' && (k.act.spot?.city || acts[k.act.type])) end(k); seats.length = carts.length = 0; seats.push(...home.seats); carts.push(...home.carts); stops = []; fronts = []; made = new Map(); ax = 1e9; }

  /* ---------------------------------------------------------------- what they do */
  const calm = (k) => { k.w.busy = false; k.w.poser = null; };
  const acts = {
    // beside somebody: a step behind where it gets narrow, close by when they stop
    pair(k, a, dt) {
      const o = a.with, d = Math.hypot(o.x - k.x, o.z - k.z); if (o.mode !== 'walk' || o.idle || o.dead || o.down > 0 || d > 9 || o.act?.pal !== k) { part(k); return 0; }
      const s = Math.sin(o.h), c = Math.cos(o.h), still = o.stand > 0 || o.waiting > .01 && Math.hypot(o.x - a.px, o.z - a.pz) < dt * .2; a.px = o.x; a.pz = o.z; let f = still ? .12 : .02, e = a.side * T.beside, x = o.x + c * e + s * f, z = o.z - s * e + c * f;
      if (!free(x, z, .26) || !kit.clearLine(o.x, o.z, x, z, .22)) { a.side = -a.side; x = o.x - s * .85; z = o.z - c * .85; }
      const dx = x - k.x, dz = z - k.z, r = Math.hypot(dx, dz); if (still && r < .25) { turn(k, Math.atan2(o.x - k.x, o.z - k.z) + a.side * .5, dt, 3); k.w.pal = o.w.object3D; return 0; }
      const ahead = dx * s + dz * c, v = Math.min(2.4, Math.max(0, o.v + ahead * 1.8 + Math.max(0, r - .5) * .8)); if (v < .15) return 0; const n = Math.min(r, v * dt); kit.step(k, k.x + dx / (r || 1) * n, k.z + dz / (r || 1) * n); turn(k, r > .7 ? Math.atan2(dx, dz) : o.h, dt, 8); return v;
    },
    // on a spot of their own: the bus stop, a shop window, a wall to lean a phone against
    wait(k, a, dt) { const s = a.spot; if (!s) { end(k); return 0; } if (!a.u) { const v = go(k, s.x, s.z, k.v, dt); if (arrived() && a.type) { a.u = 1; a.t = 0; calm(k); k.w.habit = s.does || pick(['phone', 'look', 'stand', 'phone']); } return v; } turn(k, s.h, dt, 4); if (a.t > a.stay || unsafe(k)) { k.w.habit = k.look?.habit || null; end(k); } return 0; },
  };
  function part(k) { const o = k.act.with; if (o?.act?.pal === k) { o.act.pal = null; o.w.pal = null; } k.act.with = null; k.w.pal = null; k.act.rest = clock + 20 + Math.random() * 40; end(k); }
  const count = (t) => { let n = 0; for (const k of W) if (k.mode === 'act' && k.act.type === t) n++; return n; }, out = () => { let n = 0; for (const k of W) if (!k.idle && !k.dead) n++; return n; };
  function couples() {
    if (count('pair') >= Math.min(T.pairs[m], out() * .22)) return; const ok = (k) => idle(k) && k.mode === 'walk' && !k.act?.pal && !(k.act?.rest > clock) && !k.w.habit && !k.look?.old, L = W.filter((k) => ok(k) && Math.hypot(k.x - P.x, k.z - P.z) < 70); if (L.length < 3) return; const a = pick(L);
    let b = null, bd = 64; for (const k of L) { if (k === a || k.w.who.body === a.w.who.body || Math.abs(k.v - a.v) > .45) continue; const d = (k.x - a.x) ** 2 + (k.z - a.z) ** 2; if (d < bd && kit.clearLine(k.x, k.z, a.x, a.z, .25, true)) { bd = d; b = k; } } const s = Math.sin(a.h), c = Math.cos(a.h), side = Math.random() < .5 ? 1 : -1;
    if (!b && hidden(a.x, a.z)) { b = L.find((k) => k !== a && k.w.who.body !== a.w.who.body && hidden(k.x, k.z)); if (b) { const x = a.x + c * side * T.beside, z = a.z - s * side * T.beside; if (!free(x, z, .26)) return; b.h = a.h; place(b, x, z); } } if (!b) return;
    const q = lend(b, 'pair', 1e9); q.with = a; q.side = side; q.px = a.x; q.pz = a.z; calm(b); a.act ||= blank(a); a.act.pal = b; b.w.pal = a.w.object3D; a.w.pal = b.w.object3D; a.v = Math.min(a.v, 1.25);
  }
  const blank = (k) => { lend(k, '', 0); k.mode = 'walk'; calm(k); return k.act; };
  function waits() {
    if (count('wait') >= Math.min(T.waits[m], out() * .25)) return; let s = null, L = stops.filter((q) => !q.who && Math.hypot(q.x - P.x, q.z - P.z) < 75); if (L.length && Math.random() < .55) s = pick(L);
    else if (fronts.length) { const w = pick(fronts), t = (Math.random() - .5) * (w.L - 1.6), glass = Math.random() < .5, o = glass ? .95 : .42, x = w.x + w.tx * t + w.nx * o, z = w.z + w.tz * t + w.nz * o, h = Math.atan2(w.nx, w.nz); if (Math.hypot(x - P.x, z - P.z) < 3 || !free(x, z, .25) || !kit.paved(x, z)) return; for (const k of W) if (!k.idle && (k.x - x) ** 2 + (k.z - z) ** 2 < 2.2) return; s = { x, z, h: glass ? h + Math.PI : h + (Math.random() - .5) * .5, does: glass ? 'stand' : 'phone', who: null }; }
    if (!s || unsafe(s)) return; const gone = hidden(s.x, s.z) ? unseen() : null, k = gone || nearest(s.x, s.z, 16); if (!k || k.act?.pal || (s.does === 'phone' && /carrier|brief/.test(k.look?.shape || ''))) return; const a = lend(k, 'wait', T.stay[0] + Math.random() * (T.stay[1] - T.stay[0])); a.spot = s; s.who = k; s.city = true; if (gone) { k.h = s.h; place(k, s.x, s.z); a.u = 1; calm(k); k.w.habit = s.does || pick(['phone', 'look', 'stand']); }
  }

  function update(dt, dry) {
    clock += dt; const net = life.metro?.net || null, now = net?.id || null;
    if (now !== id) { leave(); id = now; work = id ? dressAll(id) : undress(); } sew(life.metro?.fresh ? 12 : T.ms); if (!net) return;
    if (Math.hypot(P.x - ax, P.z - az) > 28) gather(net.C);
    if ((next -= dt) > 0) return; next = T.again * (clock < 20 ? .5 : 1); if (!dry) return; couples(); waits();
  }
  return { T, acts, update, sew, get busy() { return !!work; }, get id() { return id; }, get stops() { return stops; }, count };
}
