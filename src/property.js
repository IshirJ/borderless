// PROPERTY - what the money is for: a buyer for stolen cars, a board of bounties, three businesses that pay while you play, two better homes.
import { sleep } from './weather.js';
import { FLEET } from './fleet.js';

const SELL = { rate: .06, perDay: 4, reach: 4.6 };
const BUSINESS = [
  { id: 'ices', name: 'Cold Comfort Ices', at: [-178, 114], color: '#3f8f96', price: 8000, day: 500 }, { id: 'wash', name: 'Gullwing Laundrette', at: [-300, -250], color: '#6a4a86', price: 15000, day: 900 }, { id: 'paint', name: 'Ferrier Marine Paint', at: [300, 60], color: '#a8472c', price: 45000, day: 3000 } ];
const HOMES = [ { id: 'flat', name: 'Meridian Flat', at: [60, -130], color: '#2f4f6b', price: 30000 }, { id: 'house', name: 'Orchard House', at: [-290, -390], color: '#4a6b3a', price: 120000 } ];
const NAMES = ['Wick Harlan', 'Tansy Broad', 'Mott Kessler', 'Ivo Drane', 'Peg Sallow', 'Coll Rusk'], DEEDS = ['sold the harbour lights for scrap', 'burned three market stalls', 'robbed the lifeboat fund', 'swapped the clinic pills for mints', 'stole a hearse, twice', 'poisoned the swan'];
const SPOTS = [[-200, -110], [60, 110], [200, -210], [-300, 100], [310, -110], [-40, -300]];
const usd = (n) => '$' + Math.round(n).toLocaleString('en-US');

export function createProperty(K) {
  const { g, jobs, places, missions, rooms, crime, say, site, me, DAY } = K, { car, city } = g;
  const st = { t: 0, sold: 0, biz: [], homes: [], slots: {}, bounty: 0 };
  // the clock, what you own and what stands in each garage are part of the normal save
  jobs.extra('crime', () => ({ ...st, biz: [...st.biz], homes: [...st.homes], slots: { ...st.slots }, cool: { ...crime.cool } }), (s) => { if (!s) return; for (const k of ['t', 'sold', 'bounty']) if (Number.isFinite(s[k])) st[k] = Math.max(0, s[k]); st.biz = (s.biz || []).filter((i) => BUSINESS.some((b) => b.id === i)); st.homes = (s.homes || []).filter((i) => HOMES.some((b) => b.id === i)); for (const h of HOMES) if (FLEET[s.slots?.[h.id]]) st.slots[h.id] = s.slots[h.id]; for (const k in s.cool || {}) if (Number.isFinite(s.cool[k])) crime.cool[k] = Math.min(DAY, Math.max(0, s.cool[k])); });

  /* ---------- stolen or yours: a car taken from the street is stolen until you leave it or sell it */
  let stolen = null, fresh = null, own = { type: car.type, color: car.color };
  const take = g.life.take, setType = car.setType;
  g.life.take = (i, old) => { if (!stolen && old) own = { type: old.type, color: old.color }; const got = take(i, old); if (got) fresh = got.type; return got; };
  car.setType = (id) => { stolen = fresh === id ? id : null; fresh = null; return setType(id); };

  /* ---------- the buyer: a mark by the quay in Ropeyard */
  const buyer = [...jobs.stops].sort((a, b) => Math.hypot(a.x - 346, a.z - 110) - Math.hypot(b.x - 346, b.z - 110)).find((p) => ![jobs.depot, jobs.shop].some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 12)); let been = false;
  const offer = (type = car.type) => Math.round((FLEET[type]?.value || 12000) * SELL.rate * (1 - .5 * (g.damage || 0) / 100) / 10) * 10;
  function sell() {
    if (!stolen || st.sold >= SELL.perDay || me.mode !== 'car') return false; const n = offer(), name = FLEET[car.type].name, h = car.state.h, p = city.resolveCircle(car.state.x + Math.cos(h) * 2.6, car.state.z - Math.sin(h) * 2.6, .5), x = p.x, z = p.z, q = city.spawn.car;
    st.sold++; stolen = null; setType(own.type || 'coupe'); car.setPose(q.x, q.z, q.h); g.mended?.(); if (own.color) car.paint(own.color); g.player.setPose(x, z, h); g.place({ x, z, h, inCar: false });      // the buyer keeps the car; yours waits at home
    jobs.earn(n); g.audio?.cash?.(); say(`${name} sold. ${usd(n)}. Your own car is at the Net Loft.`, 'good'); rooms.menu = null; return true;
  }
  function openBuyer() {
    const left = SELL.perDay - st.sold, F = FLEET[car.type];
    rooms.menu = { title: `Car buyer. ${left} more today`, items: [stolen ? { id: 'sell', label: `Sell this ${F.name}`, price: offer(), disabled: left < 1, run: sell } : { id: 'none', label: 'I only buy cars that are not yours.', price: 0, disabled: true, run() {} }, ...['coupe', 'suv', 'pickup', 'van'].map((id) => ({ id: 'l' + id, label: `Going rate: ${FLEET[id].name}`, price: Math.round(FLEET[id].value * SELL.rate / 10) * 10, disabled: true, run() {} }))] };
  }

  /* ---------- businesses */
  const buy = (o, list, line) => { if (list.includes(o.id) || !jobs.spend(o.price)) return false; list.push(o.id); jobs.store(); g.audio?.cash?.(); say(line, 'good'); rooms.menu = null; return true; };
  for (const b of BUSINESS) site({ ...b, kind: 'business', label: () => (st.biz.includes(b.id) ? `${b.name}: yours` : `Buy ${b.name}`), use() { const mine = st.biz.includes(b.id), all = BUSINESS.reduce((n, q) => n + (st.biz.includes(q.id) ? q.day : 0), 0);
    rooms.menu = { title: b.name, items: mine ? [{ id: 'own', label: `Yours. Pays ${usd(b.day)} a day, all together ${usd(all)}`, price: 0, disabled: true, run() {} }] : [{ id: 'buy', label: `Buy it. Pays ${usd(b.day)} a day`, price: b.price, disabled: jobs.save.money < b.price, run: () => buy(b, st.biz, `${b.name} is yours. ${usd(b.day)} a day.`) }] }; } });

  /* ---------- homes: a room of your own with a bed and one more garage slot */
  function road(d) { for (let k = 3; k < 26; k += .5) { const x = d.x + Math.sin(d.h) * k, z = d.z + Math.cos(d.h) * k; if (city.surfaceAt(x, z) === 'asphalt') return { x: x + Math.sin(d.h) * 2, z: z + Math.cos(d.h) * 2, h: d.h + Math.PI / 2 }; } return { x: d.x + Math.sin(d.h) * 6, z: d.z + Math.cos(d.h) * 6, h: d.h + Math.PI / 2 }; }
  function garage(h) {
    const d = rooms.inside?.door; if (!d) return; const by = Math.hypot(car.state.x - d.x, car.state.z - d.z) < 40, held = st.slots[h.id];
    rooms.menu = { title: 'Garage', items: [{ id: 'park', label: by ? `Store your ${FLEET[car.type].name}` : 'Park a car by the door to store it', price: 0, disabled: !by || held === car.type, run() { st.slots[h.id] = car.type; if (stolen) stolen = null; jobs.store(); say(`The ${FLEET[car.type].name} is stored.`, 'good'); garage(h); } },
      { id: 'fetch', label: held ? `Bring out the ${FLEET[held].name}` : 'The garage is empty', price: 0, disabled: !held, run() { const p = road(d); car.setType(held); car.setPose(p.x, p.z, p.h); g.mended?.(); say(`Your ${FLEET[held].name} is waiting outside.`, 'good'); rooms.menu = null; } }] };
  }
  for (const h of HOMES) {
    rooms.add('home-' + h.id, { name: h.name, ...crime.heists.homeRoom(h.id), prompt: (s) => (s.id === 'bed' ? 'Sleep and save' : 'Garage'), use(s) { if (s.id === 'garage') return garage(h); places.onFade(() => { g.combat?.heal?.(100); sleep(); jobs.store(); say(jobs.sandbox ? 'Slept well. Sandbox: nothing saved.' : 'Slept well. Game saved.', 'good'); }); } });
    site({ ...h, kind: 'house', label: () => (st.homes.includes(h.id) ? `Enter ${h.name}` : `Buy ${h.name}`), use() { if (st.homes.includes(h.id)) { if (g.police?.level) return say('Not with the police on your heels.', 'bad'); return rooms.enter('home-' + h.id, this); }
      rooms.menu = { title: h.name, items: [{ id: 'buy', label: 'Buy it. A bed and a garage slot', price: h.price, disabled: jobs.save.money < h.price, run: () => buy(h, st.homes, `${h.name} is yours. Walk in.`) }] }; } });
  }

  /* ---------- bounties: one name at a time, a new one after each */
  const at = {}; SPOTS.forEach(([x, z], i) => { let b = null, bd = 1e9; for (let a = -24; a <= 24; a += 3) for (let c = -24; c <= 24; c += 3) { const px = x + a, pz = z + c, d = Math.hypot(a, c); if (d < bd && city.roofAt(px, pz) < 2 && !city.resolveCircle(px, pz, 1.2).hit && !city.isWater(px, pz)) { bd = d; b = [px, pz, 1]; } } at['bounty' + i] = b || [x, z]; });
  const bounty = () => { const n = st.bounty, i = n % 6, guards = 1 + Math.min(3, n % 5 + (n > 5 ? 1 : 0)), pay = 1200 + guards * 500 + Math.min(1500, n * 100); return { id: 'bounty', again: true, title: `Bounty: ${NAMES[i]}`, pay, brief: `${NAMES[i]} ${DEEDS[i]}. The town would like that to be the last thing. ${guards === 1 ? 'One friend' : guards + ' friends'} with them.`, outro: 'The board is one name shorter. There will be another.', fails: { lost: `${NAMES[i]} got away.` }, onPass() { st.bounty++; jobs.store(); }, steps: [{ k: 'hit', at: 'bounty' + i, guards, arms: ['pistol', 'bat', 'smg'], hp: 90, name: NAMES[i], text: `Find ${NAMES[i]}` }] }; };
  site({ id: 'board', kind: 'bounty', name: 'Bounty Office', at: [90, 94], color: '#7a5a24', label: () => 'Look at the bounty board', use() { const b = bounty(); rooms.menu = { title: 'Bounty Office', items: [{ id: 'take', label: `${b.title}, ${usd(b.pay)}`, price: 0, disabled: !!missions.active || g.police?.level > 0, run() { rooms.menu = null; missions.start(b); } }] }; } });

  return { st, buyer, at, sell, offer, openBuyer, bounty, BUSINESS, HOMES, get stolen() { return stolen; }, get income() { return BUSINESS.reduce((n, q) => n + (st.biz.includes(q.id) ? q.day : 0), 0); },
    update(dt) {
      const q = Math.floor(st.t / (DAY / 4)), day = Math.floor(st.t / DAY); st.t += dt; if (Math.floor(st.t / DAY) !== day) st.sold = 0;
      if (Math.floor(st.t / (DAY / 4)) !== q && st.biz.length) { const n = this.income / 4; jobs.earn(n); say(`Your businesses paid ${usd(n)}.`, 'good'); }
      const on = me.mode === 'car' && Math.hypot(buyer.x - me.x, buyer.z - me.z) < SELL.reach; if (!on) been = false; else if (!been && me.speed < 3 && !missions.active && !missions.card && !places.inside) { been = true; if (g.police?.level) say('The buyer waves you off. Lose the police first.', 'bad'); else openBuyer(); }
    } };
}
