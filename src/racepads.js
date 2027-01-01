// RACE PADS - places beside every road of the race island where any vehicle of the game can be had. Stand on one or drive by: one button, one list.
// What you choose is put there with you in it, facing along the track; the one you had from a pad before goes away.
import { FLEET } from './fleet.js';
import { ISLE, STRAIGHT } from './racetracks.js';
import { PAD } from './racebuild.js';

const GAP = 400, NEAR = 11, HOLD = 2.6, KM = 1000;
const GROUPS = { super: 'Supercars', sports: 'Sports cars', single: 'Open wheel and karts', road: 'Road cars', big: 'Trucks and buses', two: 'Two wheels', army: 'Army', air: 'Aircraft', boat: 'Boats' };
const OF = { tank: 'army', formula: 'single', squall: 'single', kart: 'single', truck: 'big', bus: 'big', decker: 'big', medic: 'big', van: 'big', desert: 'big', pickup: 'big' };
const groupOf = (id, F) => OF[id] || (F.bike ? 'two' : /super|hyper/.test(F.cls) ? 'super' : /sport(?!s saloon)|tour|muscle|rally|rod|convert/.test(F.cls) ? 'sports' : 'road');

/** every vehicle there is: cars from the fleet, craft from the harbour and the airfield */
export function everyVehicle(spec) {
  const L = Object.entries(FLEET).map(([id, F]) => ({ id, name: F.name, note: F.cls, group: groupOf(id, F) })); for (const [id, S] of Object.entries(spec || {})) L.push({ id, name: S.name, note: { boat: 'boat', plane: S.jet ? 'jet' : 'plane', heli: S.float ? 'balloon' : S.remote ? 'flown from the ground' : 'helicopter' }[S.kind], group: S.kind === 'boat' ? 'boat' : 'air', craft: true });
  const K = Object.keys(GROUPS); return L.sort((a, b) => K.indexOf(a.group) - K.indexOf(b.group) || a.name.localeCompare(b.name));
}

/** where the pads of the circuits stand: every 300 to 500 m, on even ground between road and barrier, clear of pits, corners and gravel */
export function layPads(plan) {
  const out = []; for (const T of plan.list) {
    const n = T.n, fit = (i) => { let best = null; for (const sd of [1, -1]) { const j = sd > 0 ? 0 : 1, rel = i * T.ds > T.L / 2 ? i * T.ds - T.L : i * T.ds; if (sd === T.pit && rel > T.rows[0] - 110 && rel < T.rows[1] + 110 || Math.abs(rel) < 24) continue; let room = 99, bad = 0; for (let k = -2; k <= 2; k++) { const q = (i + k + n) % n; room = Math.min(room, T.B[j][q] - T.half); bad = Math.max(bad, T.G[j][q] > 1 ? 1 : 0, T.R[j][q] > .4 ? .6 : 0, Math.abs(T.K[q]) * 60); } if (room < 7.4) continue; const d = sd * (T.half + 1.5 + 2.2), p = plan.spot(T, i * T.ds, d); if (plan.resolve(p.x, p.z, 2.1).hit) continue; const c = bad + (out.length % 2 === (sd > 0 ? 1 : 0) ? .1 : 0); if (!best || c < best.c) best = { c, T, s: i * T.ds, d, sd, x: p.x, z: p.z, h: p.h }; } return best; };
    const want = Math.round(T.L / GAP), step = T.L / want, mine = []; for (let k = 0; k < want; k++) { const s0 = 60 + k * step; let best = null; for (let o = 0; o <= 48; o += 3) for (const e of o ? [1, -1] : [1]) { const q = fit(((Math.round((s0 + o * e) / T.ds) % n) + n) % n); if (q) { q.c += o * .012; if (!best || q.c < best.c) best = q; } } if (best) mine.push(best); } out.push(...mine);
  }
  for (const p of out) { p.y = plan.height(p.x, p.z) + .03; water(plan, p); } return out;
}
/** the nearest deep water, if the sea is close */
function water(plan, p) { const a = Math.atan2(p.z - ISLE.z, p.x - ISLE.x), c = Math.cos(a), s = Math.sin(a); p.water = null; const inn = plan.inland(p.x, p.z); if (inn > 230) return; for (let r = Math.hypot(p.x - ISLE.x, p.z - ISLE.z); r < 1700; r += 4) { const x = ISLE.x + c * r, z = ISLE.z + s * r; if (plan.inland(x, z) < -62) { p.water = { x, z, h: Math.atan2(-s, c) + Math.PI / 2 }; return; } } }

const CSS = `
#rideAsk{position:fixed;left:50%;bottom:calc(var(--sb) + 92px);translate:-50% 0;z-index:6;display:none;min-height:56px;padding:0 28px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font-size:17px;font-weight:700;touch-action:manipulation;box-shadow:0 6px 24px rgba(0,0,0,.35)}.playing #rideAsk.on{display:block}.menu #rideAsk,body[data-garage] #rideAsk{display:none!important}
#rides{position:fixed;inset:0;z-index:23;display:none;color:var(--text);padding:var(--st) var(--sr) var(--sb) var(--sl);background:rgba(10,12,14,.5)}#rides.on{display:flex;justify-content:flex-end}
#rides .box{width:min(680px,100%);display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:20px;background:rgba(20,23,27,.95);border:1px solid var(--line);min-height:0}
#rides header{display:flex;align-items:center;gap:12px}#rides h2{margin:0;font:700 21px/1.2 var(--mono);flex:1}#rides button{min-height:48px;color:var(--text);font-size:16px;font-weight:600;touch-action:manipulation}#rides button:focus-visible,#rideAsk:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#rides header button{padding:0 20px;border-radius:999px;background:rgba(243,236,224,.14)}#rides nav{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;flex:none;touch-action:pan-x}#rides nav::-webkit-scrollbar{display:none}#rides nav button{padding:0 16px;border-radius:999px;white-space:nowrap;background:rgba(243,236,224,.09);font-size:15px}#rides nav [aria-pressed=true]{background:var(--accent);color:var(--accent-ink)}
#rides .list{width:auto;flex:1;min-height:0;overflow:auto;touch-action:pan-y;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px;align-content:start}#rides .list h3{grid-column:1/-1;margin:8px 4px 0;font-size:14px;font-weight:600;color:var(--muted)}#rides .list button{grid-column:auto;display:grid;gap:1px;align-content:center;text-align:left;padding:8px 14px;border-radius:14px;background:rgba(243,236,224,.08);min-height:58px}#rides .list button span{font-weight:400;font-size:13px;color:var(--muted)}#rides .list button:active{background:rgba(243,236,224,.24)}#rides .list [aria-current=true]{box-shadow:inset 0 0 0 2px var(--accent)}
@media (pointer:fine){#rideAsk{left:auto;right:24px;bottom:84px;translate:none}}
@media (orientation:portrait){#rides.on{align-items:flex-end}#rides .box{height:72%;width:100%}#rideAsk{bottom:calc(var(--sb) + 210px)}}`;

/** g: what the game lends (see raceisland.js). swap(id): makes your car another one. park(): puts your car out of the way */
export function createPads({ g, plan, racing, S, home, swap, park }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style); const el = (t, c = '', x = '') => { const n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; return n; }, ask = el('button', '', 'Pick a ride'), root = el('div'); ask.id = 'rideAsk'; ask.type = 'button'; root.id = 'rides'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Pick a ride'); document.body.append(ask, root);
  let list = null, open = false, at = null, left = 0, group = 'all', lent = null, due = 0, busy = false, now = ''; const wide = { x: 0, z: 0, h: 0, y: 0, T: null, d: 0, straight: true, water: null, s: 0 };
  ask.addEventListener('click', () => show()); ask.addEventListener('pointerdown', (e) => e.stopPropagation()); root.addEventListener('click', (e) => { if (e.target === root) close(); });
  addEventListener('keydown', (e) => { if (open && e.code === 'Escape') { e.stopPropagation(); close(); } else if (!open && at && left > 0 && e.code === 'KeyO' && !e.repeat) show(); }, true);
  /** the pad beside you, or null */
  function near(x, z, reach = NEAR) {
    if (S.on) { const d = x - STRAIGHT.x0, k = Math.round((d - PAD.at) / KM), px = STRAIGHT.x0 + PAD.at + k * KM; if (k < 0 || Math.abs(px - x) > reach + 4 || Math.abs(z - STRAIGHT.z) > STRAIGHT.land) return null; const back = S.look < 0; Object.assign(wide, { x: px, z: STRAIGHT.z + PAD.side, h: back ? -Math.PI / 2 : Math.PI / 2, y: .03, s: PAD.at + k * KM + S.shift, water: { x: px, z: STRAIGHT.z + 127, h: back ? -Math.PI / 2 : Math.PI / 2 } }); return wide; }
    let b = null, bd = reach * reach; for (const p of list || []) { const w = p.T ? p.T.half : 0, d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd + w * w * 2 && (!b || d < (b.x - x) ** 2 + (b.z - z) ** 2)) b = p; } return b;
  }
  function update(dt, x, z, may) {
    left -= dt; if ((due -= dt) > 0) return; due = .07; if (!list && plan()) lay(); const p = may && !racing.busy && !busy ? near(x, z) : null; if (p) { at = p; left = HOLD; } else if (!may || racing.busy || busy) left = 0; const on = left > 0 && !open; if (ask.classList.contains('on') !== on) ask.classList.toggle('on', on);
  }
  function lay() { const P = plan(); list = layPads(P); const q = (u, v, h, wet) => { const p = { x: ISLE.x + u, z: ISLE.z + v, y: .03, h, sd: 1, d: 0, T: null, s: 0, water: wet }; list.push(p); }; q(-36, 8, Math.PI / 2, null); q(-1150, 20, Math.PI / 2, { x: ISLE.x - 1318, z: ISLE.z + 40, h: -Math.PI / 2 }); return list; }
  function show(p = at) {
    if (!p || open) return; at = p; open = true; g.audio.click?.(); document.exitPointerLock?.(); const craft = g.craft, all = everyVehicle(craft?.spec).filter((v) => v.group !== 'boat' || p.water); const box = el('div', 'box'), head = el('header'), nav = el('nav'), rows = el('div', 'list'), shut = el('button', '', 'Close'); shut.type = 'button'; shut.addEventListener('click', close); head.append(el('h2', '', 'Pick a ride'), shut);
    const has = Object.keys(GROUPS).filter((k) => all.some((v) => v.group === k)); if (group !== 'all' && !has.includes(group)) group = 'all'; const fill = () => { rows.replaceChildren(); for (const k of has) { if (group !== 'all' && group !== k) continue; rows.append(el('h3', '', GROUPS[k])); for (const v of all) if (v.group === k) { const b = el('button', '', v.name); b.type = 'button'; b.dataset.id = v.id; b.append(el('span', '', v.note)); if (v.id === now) b.setAttribute('aria-current', 'true'); b.addEventListener('click', () => { g.audio.click?.(); take(v.id, p); }); rows.append(b); } } rows.scrollTop = 0; for (const b of nav.children) b.setAttribute('aria-pressed', String(b.dataset.k === group)); };
    for (const k of ['all', ...has]) { const b = el('button', '', k === 'all' ? 'All' : GROUPS[k]); b.type = 'button'; b.dataset.k = k; b.addEventListener('click', () => { group = k; fill(); }); nav.append(b); } box.append(head, nav, rows); root.replaceChildren(box); fill(); root.classList.add('on'); ask.classList.remove('on');
  }
  function close() { open = false; root.classList.remove('on'); }
  /** give the borrowed craft back to its own place */
  function giveBack() { if (!lent) return; const { c, home: h } = lent; lent = null; if (g.craft.active === c) g.craft.leave(); c.home = h; g.craft.park(c); }
  /** put it there, and you in it. Gives a promise that ends when you sit in it */
  function take(id, p = at) { close(); if (busy) return Promise.resolve(false); busy = true; const q = { ...p }; return new Promise((ok) => g.hop(() => { let done = false; try { done = put(id, q); } catch (e) { console.warn('pad', id, e); g.say('That one will not start.', 'bad'); } busy = false; left = 0; ok(done); })); }
  function put(id, p) {
    const F = FLEET[id], spec = g.craft?.spec[id]; if (!F && !spec) return false; const k = S.shift, far = S.on; g.leaveAll(); giveBack(); const face = p.h, middle = () => (p.straight ? { x: p.x, z: STRAIGHT.z + 6 } : p.T ? plan().spot(p.T, p.s, 0) : p);
    if (F) { const big = Math.max(F.size.x - 2.3, 0) + Math.max(F.size.z - 6.6, 0) > 0, o = big ? middle() : p; swap(id); g.car.setPose(o.x, o.z, face); S.shift = far ? k : 0; g.mended(); g.place({ x: o.x, z: o.z, h: face, inCar: true }); if (F.bike) { g.car.stand?.(); g.rider?.mount(g.car); g.player.setVisible(true); } g.car.state.speed = 0; racing.changed?.(); g.say(F.name, 'good'); now = id; return true; }
    let c = g.craft.list.find((q) => q.type === id && !q.gone && q !== g.craft.active) || g.craft.list.find((q) => q.type === id); if (!c) return false; park(); const o = spec.kind === 'boat' ? p.water : middle(); if (!o) return false; lent = { c, home: c.home }; c.home = { x: o.x, z: o.z, h: spec.kind === 'boat' ? o.h : face }; c.gone = 0; g.craft.park(c);
    const a = face, px = p.x, pz = p.z; g.place({ x: px, z: pz, h: a, inCar: false }); g.player.setPose(px, pz, a, p.y); S.shift = far ? k : 0; g.board(c); now = id; return true;
  }
  return { update, show, close, take, near, giveBack, GROUPS, get list() { return list || (plan() ? lay() : []); }, get open() { return open; }, get at() { return at; }, get asking() { return left > 0; }, get lent() { return lent?.c || null; }, root, ask, every: () => everyVehicle(g.craft?.spec) };
}
