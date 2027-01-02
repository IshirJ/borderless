// USES - what you can do in the places behind the doors: eat, drink, buy, change, bank, train and sleep.
// A use spot is a place in the room; the normal key (F, or the button on a phone) opens its short list. Only the room you are in is looked at.
import * as THREE from 'three';
import { WARDROBE } from './people.js';
import { sleep } from './weather.js';

const FOOD = {
  eat: [['soup', 'Soup', 5, 25], ['noodles', 'Bowl of noodles', 9, 50], ['plate', 'Grill plate', 15, 100]],
  cafe: [['coffee', 'Coffee', 3, 12], ['roll', 'Filled roll', 5, 30], ['cake', 'Slice of cake', 6, 35]],
  bakery: [['bun', 'Sweet bun', 2, 15], ['roll', 'Filled roll', 5, 30], ['loaf', 'Warm loaf', 7, 50]],
  bar: [['soft', 'Soft drink', 3, 10], ['beer', 'Beer', 5, 12], ['chips', 'Plate of chips', 7, 40]],
};
// [id, label, price, health, seconds of extra speed]
const GOODS = {
  shop: [['apple', 'Apple', 1, 10], ['sandwich', 'Sandwich', 5, 40], ['energy', 'Energy drink: faster for 2 min', 4, 5, 120]],
  pharmacy: [['plasters', 'Plasters', 6, 35], ['vitamins', 'Vitamins: faster for 3 min', 12, 10, 180], ['medicine', 'Medicine: full health', 20, 100]],
  tech: [['watch', 'Sports watch: boosts last twice as long', 60], ['paycard', 'Pay phone: shops can charge your bank', 35]],
};
const HAIR = [['own', 'Your own colour', 0, [1, 1, 1]], ['black', 'Black', 25, [.16, .14, .13]], ['brown', 'Dark brown', 25, [.4, .28, .2]], ['auburn', 'Auburn', 30, [.95, .48, .28]], ['blond', 'Blond', 35, [2.1, 1.65, .95]], ['silver', 'Silver', 35, [1.5, 1.55, 1.7]], ['blue', 'Blue', 45, [.35, .6, 1.9]], ['pink', 'Pink', 45, [1.9, .6, 1.15]]];
const SHIRTS = [[null, 'Shirt: as it came', 0], ['#e9e4d6', 'Shirt: white', 12], ['#1c1d21', 'Shirt: black', 12], ['#b5322a', 'Shirt: red', 12], ['#2a5a8a', 'Shirt: blue', 12], ['#3f6b4a', 'Shirt: green', 12]];
const ART = ['You stand in front of it for a while. It gets better.', 'The card says it took four years. It looks it.', 'Someone has painted the sea without using blue.', 'You are not sure which way up it goes. You like it.'];
const ROOM_PRICE = 40;

export function createUses(g, { live, now }) {
  const say = (...a) => g.say?.(...a), J = () => g.places?.jobs, st = { bank: 0, hair: 'own', watch: false, paycard: false };
  const hair = (id) => { const h = HAIR.find((q) => q[0] === id) || HAIR[0]; st.hair = h[0]; g.player?.hair?.(h[3]); };
  let wired = false;
  const wire = () => { if (wired || !J()) return; wired = true; J().extra('uses', () => ({ ...st }), (o) => { st.bank = Number.isFinite(o?.bank) ? Math.max(0, Math.floor(o.bank)) : 0; st.watch = !!o?.watch; st.paycard = !!o?.paycard; hair(o?.hair); }); };
  const cash = () => J()?.save.money ?? 0, funds = () => cash() + (st.paycard ? st.bank : 0);
  function pay(n) {
    const j = J(); if (!n) return true; if (j?.spend(n)) return true;
    if (st.paycard && st.bank >= n) { st.bank -= n; j?.store(); return true; }
    say(`That costs $${n}. You do not have it.`, 'bad'); return false;
  }
  const boost = (s) => { const p = g.player?.state; if (p && s) p.boost = Math.max(p.boost || 0, s * (st.watch ? 2 : 1)); };

  /* ---------- the thing handed over the counter: one small mesh, moved to where it is needed */
  let item = null, gone = 0;
  function hand(x, y, z, bag) {
    const L = live(); if (!L) return;
    if (!item) { item = new THREE.Group(); const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, emissive: c, emissiveIntensity: .25 }), box = (w, h, d, c, Y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.y = Y; return m; }; item.add(box(.34, .02, .26, '#f0ece2', .01), box(.16, .11, .14, '#c9843c', .075)); item.userData.food = item.children[1]; }
    item.userData.food.scale.y = bag ? 2.4 : 1; item.userData.food.position.y = bag ? .15 : .075; item.position.set(x, y, z); L.group.add(item); gone = 25;
  }
  function voice(line) { const o = live()?.here.find((q) => q.staff); say(o ? `${o.p.name}: "${line}"` : line); }

  /* ---------- where in the room each thing is done */
  const near = (x, z, px, pz, r) => Math.hypot(x - px, z - pz) < r;
  const seatNear = (x, z, dos, r) => { let b = null, bd = r; for (const s of live().R.spots) { if (s.who || !dos.includes(s.do)) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s; } } return b; };
  const at = (what, label, extra) => ({ id: 'do:' + what, label, ...extra });
  function spot(x, z) {
    const L = live(); if (!L || g.player?.seated) return null; const k = L.d.kind, front = L.d.front || k;
    if (k === 'eat' || k === 'cafe' || k === 'bar') { const s = seatNear(x, z, ['eat', 'drink'], .9), word = k === 'bar' ? 'Order a drink' : 'Order food'; if (s) return at('food', 'Sit down and ' + word.toLowerCase(), { seat: s }); return Math.abs(z - 1.75) < .7 && x > -4 && x < 3.4 ? at('food', word) : null; }
    if (k === 'shop' || k === 'wear') {
      if (front === 'wear') return near(x, z, 1.6, 1.9, 1.1) || near(x, z, -4.2, 2.2, 1) ? at('wear', 'Try clothes on') : null;
      return near(x, z, 1.6, 1.9, 1.15) ? at('goods', front === 'pharmacy' ? 'Ask at the pharmacy' : front === 'tech' ? 'Look at the gadgets' : 'Buy something') : null;
    }
    if (k === 'hair') { const s = seatNear(x, z, ['cut'], .95); return s || near(x, z, 2.5, 1.4, 1) ? at('hair', 'Get your hair done', { seat: s }) : null; }
    if (k === 'gym') { const s = seatNear(x, z, ['run', 'lift', 'stretch'], 1); return s ? at('gym', s.do === 'run' ? 'Run on the machine' : s.do === 'lift' ? 'Lift weights' : 'Train on the mat', { seat: s }) : null; }
    if (k === 'bank') return near(x, z, 1.4, 1.5, .9) || near(x, z, 3.4, 1.5, .9) || near(x, z, -3, 1.6, .9) ? at('bank', 'Use your account') : null;
    if (k === 'hotel') return near(x, z, -3.1, 1.6, 1.1) ? at('hotel', 'Ask for a room') : null;
    if (k === 'gallery') return near(x, z, -3.8, -3, 1.1) || near(x, z, -3.8, -.6, 1.1) || near(x, z, -3.8, 1.8, 1.1) || near(x, z, 3.8, -3, 1.1) || near(x, z, 3.8, -.6, 1.1) || near(x, z, 3.8, 1.8, 1.1) || near(x, z, -2.4, 4, 1) ? at('art', 'Look at the picture') : null;
    if (k === 'office') return near(x, z, -3, 3.95, .8) ? at('coffee', 'Pour a coffee') : null;
    return null;
  }

  /* ---------- the lists */
  let open = null;
  const row = (id, label, price = 0, disabled = price > funds()) => ({ id: 'b:' + id, label, price, disabled });
  function menu() {
    const L = live(); if (!L || !open) return null; const name = L.d.name, what = open.id.slice(3), front = L.d.front || L.d.kind;
    if (what === 'food') return { title: name, items: (FOOD[front] || FOOD[L.d.kind]).map(([id, label, price]) => row(id, label, price)) };
    if (what === 'goods') return { title: name, items: (GOODS[front] || GOODS.shop).map(([id, label, price]) => (st[id] ? row(id, label + ' (yours)', 0, true) : row(id, label, price))) };
    if (what === 'hair') return { title: name, items: HAIR.map(([id, label, price]) => (st.hair === id ? row(id, label + ' (now)', 0, true) : row(id, label, price))) };
    if (what === 'wear') { const P = g.places, own = P?.owned || [];
      return { title: name, items: [...Object.values(WARDROBE).filter((w) => w.shop).map((w) => (P?.fit === w.key ? row('fit:' + w.key, w.label + ' (on)', 0, true) : row('fit:' + w.key, own.includes(w.key) ? w.label + ': put it on' : w.label, own.includes(w.key) ? 0 : w.shop))),
        row('fit:', 'Your old clothes', 0, !P?.fit), ...SHIRTS.map(([c, label, price]) => row('shirt:' + (c || ''), label, price, (P?.coat || null) === c || price > funds()))] }; }
    if (what === 'bank') { const j = J(), c = cash(), free = !j?.sandbox;
      return { title: free ? `Account: $${st.bank.toLocaleString('en-US')}` : 'Sandbox: no account needed', items: [...[100, 500].map((n) => row('in:' + n, `Pay in $${n}`, 0, !free || c < n)), row('in:all', 'Pay in everything', 0, !free || c <= 0), ...[100, 500].map((n) => row('out:' + n, `Take out $${n}`, 0, !free || st.bank < n)), row('out:all', 'Take out everything', 0, !free || st.bank <= 0)] }; }
    if (what === 'hotel') return { title: name, items: [row('room', 'A room until morning', ROOM_PRICE)] };
    return null;
  }

  function sit(seat, opts = {}) {
    const L = live(), p = g.player?.state; if (!L || !seat || !g.player?.stay) return false;
    seat.who = 'me'; g.player.stay({ x: L.d.x + seat.x, z: L.d.z + seat.z, h: seat.h || 0, y: p.y + (seat.y || 0), sit: seat.sit ? 1 : 0, done: () => { if (seat.who === 'me') seat.who = null; }, ...opts }); g.look?.(seat.h || 0); return true;
  }
  function choose(id) {
    const L = live(); if (!L || !open) return null; const what = open.id.slice(3), front = L.d.front || L.d.kind, [, a, b = ''] = id.split(':'), me = g.player?.state;
    if (what === 'food') {
      const q = (FOOD[front] || FOOD[L.d.kind]).find((f) => f[0] === a); if (!q || !pay(q[2])) return 'stay';
      const seat = open.seat || (me && seatNear(me.x - L.d.x, me.z - L.d.z, ['eat', 'drink'], 9)); g.combat?.heal?.(q[3]);
      if (sit(seat)) { const s = seat.do === 'drink' ? [0, .55] : [Math.sin(seat.h) * .45, Math.cos(seat.h) * .45]; hand(seat.x + s[0], seat.do === 'drink' ? 1.05 : .79, seat.z + s[1]); } else hand(Math.max(-4, Math.min(3, me.x - L.d.x)), 1.05, 2.45);
      voice(L.d.kind === 'bar' ? 'There you go. Take your time.' : 'Here you are. Enjoy.'); return null;
    }
    if (what === 'goods') {
      const q = (GOODS[front] || GOODS.shop).find((f) => f[0] === a); if (!q || st[a] || !pay(q[2])) return 'stay';
      if (a === 'watch' || a === 'paycard') { st[a] = true; J()?.store(); } if (q[3]) g.combat?.heal?.(q[3]); boost(q[4]);
      hand(1.6, 1.05, 2.5, true); voice(front === 'pharmacy' ? 'Take it easy now.' : front === 'tech' ? 'It is all set up for you.' : 'There you go. Bye.'); return null;
    }
    if (what === 'wear') {
      const P = g.places;
      if (a === 'fit') { const w = WARDROBE[b]; if (w && !(P.owned || []).includes(b)) { if (!pay(w.shop)) return 'stay'; P.give(b); hand(1.6, 1.05, 2.5, true); voice('It suits you.'); } P.putOn(b); }
      else { const c = SHIRTS.find((q) => (q[0] || '') === b); if (!c || !pay(c[2])) return 'stay'; P.shirt(c[0]); }
      J()?.store(); return 'stay';
    }
    if (what === 'hair') {
      const h = HAIR.find((q) => q[0] === a); if (!h || !pay(h[2])) return 'stay';
      if (open.seat) sit(open.seat); hair(a); J()?.store(); voice(a === 'own' ? 'Back to how you were.' : 'Have a look. Good, no?'); return null;
    }
    if (what === 'bank') {
      const j = J(); if (!j || j.sandbox) return 'stay'; const n = b === 'all' ? (a === 'in' ? cash() : st.bank) : +b;
      if (a === 'in' && n > 0 && j.spend(n)) { st.bank += n; j.store(); voice(`$${n} paid in.`); } else if (a === 'out' && n > 0 && st.bank >= n) { st.bank -= n; j.earn(n); voice(`Here is your $${n}.`); }
      return 'stay';
    }
    if (what === 'hotel') {
      if (!pay(ROOM_PRICE)) return 'stay';
      const rest = () => { g.combat?.heal?.(100); const t = sleep(); J()?.store(); say(t ? `You slept until ${t}. Game saved.` : 'You slept well. Game saved.', 'good'); };
      voice('Room two. Sleep well.'); if (g.places?.onFade) g.places.onFade(rest); else rest(); return null;
    }
    return null;
  }

  function use(s) {
    wire(); open = s; const what = s.id.slice(3);
    if (what === 'art') { say(ART[Math.floor((s.n = (s.n || 0) + Math.random() * ART.length) % ART.length)]); return null; }
    if (what === 'coffee') { g.combat?.heal?.(8); say('Office coffee. Hot, at least.'); return null; }
    if (what === 'gym') {
      const seat = s.seat, run = seat.do === 'run';
      sit(seat, { run: run ? 3.2 : 0, squat: run ? 0 : 1, secs: 7, finish: () => { boost(240); say(`Good session. You run faster and jump higher for ${st.watch ? 8 : 4} minutes.`, 'good'); } });
      say('Keep going. Move to stop early.'); return null;
    }
    return 'menu';
  }

  return { spot, use, menu, choose, wire, st, hours: now,
    update(dt) { if (item?.parent && (gone -= dt) <= 0) item.removeFromParent(); },
    leave() { item?.removeFromParent(); open = null; } };
}
