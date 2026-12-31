// Earning and spending: courier runs, taxi fares, a respray shop, and saving. Every number shown to the player comes from here.
import * as THREE from 'three';
import { createPedestrian } from './people.js';
const KEY = 'low-tide-save', OLD_KEY = 'low-tide-save-1', VERSION = 2;
const COAT = ['#c23418', '#1f4f7a', '#d9d4c7', '#15181b', '#2f6b4f', '#c98a1e', '#5a2a5e'], RESPRAY = 150;
const TAXI = { wait: 3, pickMin: 30, pickMax: 150, reach: 8, slow: 2, dropMin: 170, payMin: 50, payMax: 300, away: 30, late: 30 };
const AUTOSAVE = 15;

// a ring painted on the ground with a low glow rising off it: easy to find, never a wall of colour in front of the view
export function beacon(color) {
  const g = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .2, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, blending: THREE.AdditiveBlending });
  glow.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vH;void main(){vH=position.y;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vH;void main(){').replace('#include <dithering_fragment>', 'gl_FragColor.a*=pow(1.-clamp(vH/1.1,0.,1.),2.2);'); };
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 1.1, 48, 1, true).translate(0, .55, 0), glow));
  const paint = (opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.36, 2.5, 64).rotateX(-Math.PI / 2), paint(.95)), fill = new THREE.Mesh(new THREE.CircleGeometry(2.36, 48).rotateX(-Math.PI / 2), paint(.1)); ring.position.y = .06; fill.position.y = .05;
  g.add(ring, fill); g.renderOrder = 7; return g;
}

// step off the road, so a passenger is not standing in traffic
export function kerbside(city, p) {
  for (let d = 1; d <= 14; d += 1) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = p.x + dx * d, z = p.z + dz * d;
    if (city.surfaceAt(x, z) !== 'asphalt' && !city.resolveCircle(x, z, 0.5).hit) return { x, z, h: Math.atan2(-dx, -dz) };
  }
  return { x: p.x, z: p.z, h: 0 };
}

export function createJobs(scene, city, { say = () => {}, paint = () => {}, sandbox = false, storage = null, car = null,
  people = null, makePedestrian = people ? createPedestrian : null, random = Math.random } = {}) {
  let disk = storage;
  try { disk ??= globalThis.localStorage; } catch (e) { disk = null; /* storage may be blocked */ }
  const read = (k) => { try { return disk?.getItem(k) ?? null; } catch (e) { return null; } };
  const whole = (n) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);
  // a save is only trusted if it parses and holds a real money figure
  const parse = (raw) => { try { const o = JSON.parse(raw); return o && typeof o === 'object' && Number.isFinite(o.money) ? o : null; } catch (e) { return null; } };
  const raw = read(KEY), now = parse(raw);
  if (raw !== null && !now) { try { disk.setItem(KEY + '-bad', raw); } catch (e) { /* keep going */ } }
  const old = now || parse(read(OLD_KEY)) || {};                       // version 1 had money, runs and paint only
  const save = { money: whole(old.money), runs: whole(old.runs), coat: whole(old.coat) % COAT.length };
  const parts = now && now.x && typeof now.x === 'object' ? { ...now.x } : {};
  const extras = new Map();
  if (sandbox) save.money = Infinity;

  let frozen = false;      // a save file was just loaded: nothing may write over it before the game starts again
  function store() {
    if (sandbox || frozen) return false;                                         // sandbox never writes over real progress
    for (const [k, e] of extras) { try { parts[k] = e.serialize(); } catch (err) { /* keep the last good copy */ } }
    try { disk.setItem(KEY, JSON.stringify({ v: VERSION, money: save.money, runs: save.runs, coat: save.coat, x: parts })); return true; } catch (e) { return false; /* play on without saving */ }
  }
  function extra(key, serialize, restore) {
    extras.set(key, { serialize, restore });
    if (parts[key] !== undefined) { try { restore(parts[key]); } catch (e) { /* a bad part must not stop the game */ } }
  }
  function earn(n) { if (!(n > 0) || !Number.isFinite(n)) return; save.money += Math.floor(n); store(); }
  function spend(n) { if (!(n >= 0) || save.money < n) return false; save.money -= n; store(); return true; }

  paint(COAT[save.coat]);
  const clear = (x, z) => city.surfaceAt(x, z) === 'asphalt' && !city.resolveCircle(x, z, 2.6).hit;
  const stops = city.nodes.map((n) => ({ x: n.x + 3.4, z: n.z + 20 })).concat(city.nodes.map((n) => ({ x: n.x + 24, z: n.z + 4 }))).filter((p) => clear(p.x, p.z));
  let field = stops;      // where work can take you: the city you are in
  const near = (x, z) => stops.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a), stops[0] || { x, z });
  const depot = { x: -96, z: 155.6 }, shop = { ...near(98, 60) }, homeDepot = { ...depot }, homeShop = { ...shop }, pick = beacon('#ffb547'), drop = beacon('#ff5a3c'), spray = beacon('#5fc7c0'), hail = beacon('#ffd84a');
  pick.position.set(depot.x, 0, depot.z); spray.position.set(shop.x, 0, shop.z); drop.visible = hail.visible = false; scene.add(pick, drop, spray, hail);
  let job = null, wasIn = false, last = null, held = false, saveT = 0;
  const inside = (p, x, z, r = 3.24) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r;
  const pickFar = (x, z, min, max = 1e9) => { const far = field.filter((p) => p !== last && Math.hypot(p.x - x, p.z - z) > min && Math.hypot(p.x - x, p.z - z) < max); return far.length ? far[Math.floor(random() * far.length)] : null; };

  /* ---------------- taxi: someone waits on the kerb while you drive a cab */
  const fare = { to: null, at: null, ped: null, wait: 0 };
  let person = null;
  function hideFare() { fare.at = null; hail.visible = false; if (person) person.object3D.visible = false; }
  function offerFare(x, z) {
    const p = pickFar(x, z, TAXI.pickMin, TAXI.pickMax) || pickFar(x, z, TAXI.pickMin); if (!p) return;
    fare.at = kerbside(city, p); hail.position.set(fare.at.x, 0, fare.at.z); hail.visible = true;
    if (makePedestrian) {
      if (!person) { person = makePedestrian(people, 3); scene.add(person.object3D); }
      person.object3D.visible = true; person.setPose(fare.at.x, fare.at.z, fare.at.h);
    }
    say(`Fare waiting in ${city.districtAt(fare.at.x, fare.at.z)}.`);
  }
  function endJob() { job = null; drop.visible = false; pick.visible = !held; }

  function taxiUpdate(dt, x, z, speed, driving, cab) {
    if (job?.kind === 'taxi') {
      job.left -= dt;
      job.away = driving && cab ? 0 : job.away + dt;
      if (driving && cab && Math.abs(speed) < TAXI.slow * 2 && inside(job.to, x, z, 5)) {
        const tip = job.left > 0 ? Math.round(job.pay * .25 * job.left / job.limit) : 0, got = Math.min(TAXI.payMax, Math.max(TAXI.payMin, Math.round((job.pay + tip) * (.5 + .5 * job.care / 100) * (job.left > 0 ? 1 : .5))));
        save.runs++; earn(got); api.onRun('taxi'); say(`Fare paid. $${got}`, 'good'); last = job.to; endJob();
      } else if (job.away > TAXI.away) { say('Your fare gave up and walked.', 'bad'); endJob(); }
      else if (job.left < -TAXI.late) { say('Your fare got out in a temper.', 'bad'); endJob(); }
      return true;
    }
    if (job || !driving || !cab) { if (fare.at && (job || driving)) hideFare(); fare.wait = 0; if (!fare.at) return false; }
    if (!fare.at) { fare.wait += dt; if (fare.wait >= TAXI.wait) { fare.wait = 0; offerFare(x, z); } return false; }
    if (person) person.update(dt, 0);
    if (driving && cab && Math.abs(speed) < TAXI.slow && inside(fare.at, x, z, TAXI.reach)) {
      const to = pickFar(x, z, TAXI.dropMin); if (!to) return false;
      const road = Math.abs(to.x - x) + Math.abs(to.z - z);
      job = { kind: 'taxi', to, place: city.districtAt(to.x, to.z), limit: road / 12 + 10, left: road / 12 + 10, pay: Math.min(TAXI.payMax, Math.max(TAXI.payMin, Math.round((40 + road * .45) / 5) * 5)), care: 100, away: 0 };
      drop.position.set(to.x, 0, to.z); drop.visible = true; pick.visible = false; hideFare(); say(`"${job.place}, please." $${job.pay} on the meter.`);
      return true;
    }
    return false;
  }

  const api = {
    // another city has its own depot, respray shop and addresses; null is home
    move(set) { field = set?.stops || stops; const D = set?.depot || homeDepot, S = set?.shop || homeShop; depot.x = D.x; depot.z = D.z; shop.x = S.x; shop.z = S.z; pick.position.set(D.x, 0, D.z); spray.position.set(S.x, 0, S.z); last = null; },
    onRun: () => {}, save, stops, store, freeze() { frozen = true; }, extra, earn, spend, shop, depot,
    get sandbox() { return sandbox; },
    get job() { return job; },
    get target() { return job ? job.to : fare.at || depot; },
    // a story mission owns the road while it runs: side jobs step aside
    get held() { return held; },
    set held(v) { held = !!v; if (held) { job = null; drop.visible = false; hideFare(); } pick.visible = !held && !job; },
    damage(force) { if (job) job.care = Math.max(0, job.care - force * 26); },
    objective(x, z, driving) {
      if (job) return { text: job.kind === 'taxi' ? `Take your fare to ${job.place}` : `Deliver to ${job.place}`, cargo: job.kind === 'taxi' ? 'fare' : 'parcel', dist: Math.hypot(job.to.x - x, job.to.z - z), time: Math.max(0, job.left), care: job.care };
      if (fare.at) return { text: 'Pick up your fare', dist: Math.hypot(fare.at.x - x, fare.at.z - z) };
      return { text: driving ? 'Courier depot' : 'Get in a car to work', dist: Math.hypot(depot.x - x, depot.z - z) };
    },
    update(dt, x, z, speed, driving, type = car?.type) {
      const t = performance.now() / 1000; for (const b of [pick, drop, spray, hail]) b.children[0].scale.y = .92 + Math.sin(t * 2.2) * .08;
      saveT += dt; if (saveT >= AUTOSAVE && extras.size) { saveT = 0; store(); }
      if (!held) {
        if (taxiUpdate(dt, x, z, speed, driving, type === 'taxi')) return;
        if (job) {
          job.left -= dt;
          if (driving && Math.abs(speed) < 7 && inside(job.to, x, z)) {
            const quick = job.left > 0 ? Math.round(job.pay * .4 * job.left / job.limit) : 0, base = job.left > 0 ? job.pay : job.pay * .4, got = Math.round(base * (.4 + .6 * job.care / 100)) + quick;
            save.runs++; earn(got); api.onRun('courier'); say(`Delivered. $${got}${quick ? `, $${quick} of it for speed` : ''}`, 'good'); last = job.to; endJob();
          } else if (job.left < -45) { say('Too late. The customer cancelled.', 'bad'); endJob(); }
          return;
        }
      }
      if (!driving || Math.abs(speed) > 7) { wasIn = false; return; }
      if (!held && inside(depot, x, z)) {
        const to = pickFar(x, z, 170); if (!to) return; const road = Math.abs(to.x - x) + Math.abs(to.z - z);
        job = { kind: 'parcel', to, place: city.districtAt(to.x, to.z), limit: road / 13 + 12, left: road / 13 + 12, pay: Math.round((120 + road * .75) / 10) * 10, care: 100 };
        drop.position.set(to.x, 0, to.z); drop.visible = true; pick.visible = false; hideFare(); say(`Parcel for ${job.place}. $${job.pay} if it arrives in one piece.`);
      } else if (inside(shop, x, z)) {
        if (!wasIn) { wasIn = true; if (!spend(RESPRAY)) say(`Respray costs $${RESPRAY}. You have $${save.money}.`, 'bad'); else { save.coat = (save.coat + 1) % COAT.length; paint(COAT[save.coat]); store(); say(`Fresh paint and dents out. $${RESPRAY}`, 'good'); return 'repaired'; } }
      } else wasIn = false;
    },
  };
  return api;
}
