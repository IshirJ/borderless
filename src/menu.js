// MENU - the phone: a map you can drag, zoom and tap to set a destination, missions, tasks, weapons and settings.
// Also the round map that is always on screen. The ground plan is sampled from the real city, so it is never wrong.
import { fillCrew } from './crewpage.js';
import { CITIES, WIDE } from './cities.js';
const WX0 = -7700, WX1 = 8400, WZ0 = -700, WZ1 = 7500;      // the whole world: Port Calder, New York, Miami and Los Angeles, the race island
const CELL = 2, X0 = -460, X1 = 460, Z0 = -450, Z1 = 600, W = (X1 - X0) / CELL, H = (Z1 - Z0) / CELL;
const INK = { asphalt: [92, 94, 98], stone: [58, 57, 54], grass: [62, 84, 56], sand: [176, 154, 112], water: [38, 78, 92], wood: [122, 98, 72], roof: [34, 34, 36] };
export const PIN = { boat: ['Boat', '#7fd0e8', 'M3 14h18l-3 5H6zM11 4v8M11 4l6 7h-6'], plane: ['Plane', '#e8e2d2', 'M12 3v18M3 13l9-4 9 4M8 20l4-2 4 2'], heli: ['Helicopter', '#b9e08a', 'M4 6h16M12 6v3M7 9h8a4 4 0 0 1 0 8H9a4 4 0 0 1-2-8M15 13h6M7 20h10'], home: ['Home', '#8fce8a', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'], store: ['Store', '#d9d4c7', 'M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0'], weapons: ['Weapons', '#e8a27a', 'M3 8h17v4h-7l-1 3H9l-1 5H4l2-8H3z'], station: ['Police', '#8fb8ff', 'M12 3l8 3v6c0 5-3.500 7.800-8 9-4.500-1.200-8-4-8-9V6z'],
  depot: ['Courier', '#ffb547', 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9'], respray: ['Respray', '#5fc7c0', 'M5 4h12v5H5zM17 6h3v5h-8v3M10 14h4v6h-4z'], story: ['Story', '#ff5a3c', 'M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200L12 16.900 6.400 20l1.300-6.200L3 9.500l6.300-.7z'], job: ['Job', '#ff5a3c', 'M12 21s7-6.500 7-11.500A7 7 0 0 0 5 9.500C5 14.500 12 21 12 21z'], race: ['Race', '#f3ece0', 'M5 21V4h14l-3 4.500L19 13H5'], car: ['Your car', '#f3ece0', 'M4 13l2-6h12l2 6v5H4z'], way: ['Destination', '#ffd24a', 'M12 21s7-6.500 7-11.500A7 7 0 0 0 5 9.500C5 14.500 12 21 12 21z'] };

export function createMenu(g) {
  const { metro, visit, city, life, jobs, missions, combat, police, tasks, me, say } = g, $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  /* ---------- ground plan, drawn a few rows at a time so the game never stalls */
  const plan = document.createElement('canvas'); plan.width = W; plan.height = H; const pg = plan.getContext('2d'), row = pg.createImageData(W, 1); let done = 0;
  pg.fillStyle = '#26282b'; pg.fillRect(0, 0, W, H);
  function survey(rows) {
    for (; rows-- > 0 && done < H; done++) {
      const z = Z0 + (done + .5) * CELL;
      for (let i = 0; i < W; i++) {
        const x = X0 + (i + .5) * CELL, s = city.isWater(x, z) ? 'water' : city.surfaceAt(x, z), roof = s !== 'asphalt' && s !== 'water' && (z < 206 || z > 440) && city.resolveCircle(x, z, .3).hit, c = roof ? INK.roof : INK[s] || INK.stone;
        row.data[i * 4] = c[0]; row.data[i * 4 + 1] = c[1]; row.data[i * 4 + 2] = c[2]; row.data[i * 4 + 3] = 255;
      }
      pg.putImageData(row, 0, done);
    }
  }
  /* ---------- places on the map */
  function pins() {
    const out = [], add = (kind, x, z, name) => out.push({ kind, x, z, name: name || PIN[kind][0] }), nice = (s) => s.toLowerCase().replace(/(^|[ &])[a-z]/g, (c) => c.toUpperCase());
    for (const d of city.doors || []) add({ safehouse: 'home', store: 'store', weapons: 'weapons', station: 'station' }[d.kind] || 'store', d.x, d.z, d.kind === 'safehouse' ? 'Home, ' + nice(d.name) : nice(d.name));
    add('depot', jobs.depot.x, jobs.depot.z, 'Courier depot'); add('respray', jobs.shop.x, jobs.shop.z, 'Respray and repair');
    for (const p of g.extraPins?.() || []) add(p.kind, p.x, p.z, p.name);
    for (const q of missions.markers) add(q.kind === 'start' ? 'story' : 'job', q.x, q.z, q.title || 'Current job');
    if (jobs.job) add('job', jobs.target.x, jobs.target.z, 'Drop-off');
    const m = me(); if (m.mode === 'foot') add('car', m.car.x, m.car.z);
    return out;
  }
  const way = { on: false, x: 0, z: 0, name: '', path: [], t: 0 };
  function setWay(x, z, name = 'Destination') {
    if (way.on && Math.hypot(way.x - x, way.z - z) < 8) { way.on = false; say('Destination cleared.'); return; }
    Object.assign(way, { on: true, x, z, name, t: 0 }); say(`Route set: ${name}.`, 'good');
  }
  // streets first: inside Port Calder its own roads, beyond the airfield the bridges and the real street plans
  function routeNow() {
    const m = me(), t = way.on ? way : null; if (!t) { way.path = []; return; } const a = m.z > 700, b = t.z > 700, gate = metro.decks[0]; let mid;
    if (!a && !b) mid = life.route(m.x, m.z, t.x, t.z) || []; else if (a && b) mid = metro.route(m.x, m.z, t.x, t.z); else { const p = a ? t : m, q = a ? m : t, home = [...(life.route(p.x, p.z, 273, 200) || []), { x: 273, z: 235 }, { x: 273, z: 470 }, { x: 390, z: 520 }], away = metro.route(gate.x0, gate.z0, q.x, q.z); mid = [...home, ...away]; if (a) mid.reverse(); }
    way.path = [{ x: m.x, z: m.z }, ...mid, { x: t.x, z: t.z }];
  }
  const shapes = {}; for (const k in PIN) shapes[k] = new Path2D(PIN[k][2]);
  function icon(c, kind, x, y, s, turn = 0) { c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = '#17191c'; c.beginPath(); c.arc(0, 0, s, 0, 7); c.fill(); c.lineWidth = s * .14; c.strokeStyle = PIN[kind][1]; c.stroke(); c.scale(s / 17, s / 17); c.translate(-12, -12); c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(shapes[kind]); c.restore(); }
  function line(c, X, Y, w) { if (way.path.length < 2) return; c.lineJoin = c.lineCap = 'round'; for (const [col, k] of [['rgba(20,18,16,.8)', 1.7], ['#ffd24a', 1]]) { c.strokeStyle = col; c.lineWidth = w * k; c.beginPath(); way.path.forEach((p, i) => (i ? c.lineTo(X(p.x), Y(p.z)) : c.moveTo(X(p.x), Y(p.z)))); c.stroke(); } }
  function arrow(c, x, y, a, s) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#fff'; c.strokeStyle = '#17191c'; c.lineWidth = s * .2; c.beginPath(); c.moveTo(0, -s); c.lineTo(s * .72, s * .8); c.lineTo(0, s * .42); c.lineTo(-s * .72, s * .8); c.closePath(); c.stroke(); c.fill(); c.restore(); }
  function units(c, X, Y, s) { if (!police.level) return; const on = performance.now() % 500 < 250; for (const o of police.units || []) { const x = o.x ?? o.state?.x, z = o.z ?? o.state?.z; if (x === undefined) continue; c.fillStyle = on ? '#ff4a3a' : '#4a86ff'; c.beginPath(); c.arc(X(x), Y(z), s, 0, 7); c.fill(); } }

  // the three real cities and the bridges, from their own street plans
  function world(c, X, Y, s, reach = 1e9, m = null) {
    g.race?.chart(c, X, Y, s, reach, m);
    for (const id in metro.cities) { const C = metro.cities[id]; if (!C.plan || (m && (m.x < C.x0 - reach || m.x > C.x1 + reach || m.z < C.z0 - reach || m.z > C.z1 + reach))) continue; c.drawImage(C.plan, X(C.x0), Y(C.z0), 2 * C.X * s, 2 * C.Z * s); }
    c.lineCap = 'butt'; for (const [col, w] of [['#17191c', 1.5], ['#8d9094', 1]]) { c.strokeStyle = col; for (const d of metro.decks) { c.lineWidth = Math.max(d.w * s, m ? 0 : 3) * w; c.beginPath(); c.moveTo(X(d.x0), Y(d.z0)); c.lineTo(X(d.x1), Y(d.z1)); c.stroke(); } }
  }
  /* ---------- the round map on the HUD */
  const mini = $('<button id="mini" aria-label="Open map"><canvas width="240" height="240"></canvas></button>'), mc = mini.firstChild.getContext('2d'); document.getElementById('top').prepend(mini);
  mini.addEventListener('click', () => g.toggle('map'));
  function drawMini() {
    const m = me(), fast = m.mode !== 'foot' || m.fly, k = m.fly || m.mode === 'craft' ? .5 : fast ? .95 : 1.7, S = 240; mc.save(); mc.fillStyle = m.z > 215 ? '#264e5c' : '#26282b'; mc.fillRect(0, 0, S, S); mc.translate(S / 2, S * (fast ? .64 : .5)); mc.rotate(m.look - Math.PI); mc.scale(k, k);
    if (m.z < 1000) mc.drawImage(plan, X0 - m.x, Z0 - m.z, X1 - X0, Z1 - Z0); world(mc, (x) => x - m.x, (z) => z - m.z, 1, 160 / k, m);
    const X = (x) => x - m.x, Y = (z) => z - m.z; line(mc, X, Y, 4 / k); units(mc, X, Y, 7 / k); mc.restore();
    const a = m.look - Math.PI, cx = S / 2, cy = S * (fast ? .64 : .5), R = 106, all = pins(); if (way.on) all.push({ kind: 'way', x: way.x, z: way.z });
    for (const p of all) {
      const dx = (p.x - m.x) * k, dz = (p.z - m.z) * k; let x = cx + dx * Math.cos(a) - dz * Math.sin(a), y = cy + dx * Math.sin(a) + dz * Math.cos(a); const ox = x - S / 2, oy = y - S / 2, d = Math.hypot(ox, oy), must = p.kind === 'story' || p.kind === 'job' || p.kind === 'way';
      if (d > R) { if (!must) continue; x = S / 2 + ox / d * R; y = S / 2 + oy / d * R; } icon(mc, p.kind, x, y, must ? 15 : 12);
    }
    arrow(mc, cx, cy, m.look - m.h, 13);
  }

  /* ---------- full screen */
  const TABS = [['map', 'Map'], ['missions', 'Missions'], ['tasks', 'Tasks'], ['rides', 'Vehicles'], ['weapons', 'Loadout'], ['crew', 'Crew'], ['heroes', 'Heroes'], ['villains', 'Villains'], ['settings', 'Settings']];
  const root = $(`<section id="menu" role="dialog" aria-modal="true" aria-label="Phone"><header><nav role="tablist">${TABS.map(([id, n]) => `<button role="tab" data-tab="${id}">${n}</button>`).join('')}</nav><button id="menuClose" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div id="menuBody"></div></section>`); document.body.append(root);
  const body = root.querySelector('#menuBody'); let tab = 'map', shown = false, big = null, bc = null; const view = { x: 0, z: 0, k: 1 };
  root.querySelector('#menuClose').addEventListener('click', () => g.toggle());
  root.querySelector('nav').addEventListener('click', (e) => { const t = e.target.dataset?.tab; if (t) show(t); });
  function item(title, note, right, { on, run, dim, bar } = {}) {
    const el = document.createElement(run ? 'button' : 'div'); el.className = 'item' + (on ? ' on' : '') + (dim ? ' dim' : ''); const l = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'), r = document.createElement('em'); b.textContent = title; s.textContent = note || ''; r.textContent = right || ''; l.append(b, s);
    if (bar !== undefined) { const p = document.createElement('i'), q = document.createElement('i'); p.className = 'prog'; q.style.width = Math.round(bar * 100) + '%'; p.append(q); l.append(p); } el.append(l, r); if (run) el.addEventListener('click', run); return el;
  }
  const far = (p) => { const m = me(), d = Math.hypot(p.x - m.x, p.z - m.z); return d < 1000 ? Math.round(d / 5) * 5 + ' m' : (d / 1000).toFixed(1) + ' km'; };
  const cash = (n) => '$' + n.toLocaleString('en-US');
  function show(t = tab) {
    tab = t; shown = true; root.classList.add('on'); document.body.classList.add('menu'); for (const b of root.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === t); body.className = t; body.replaceChildren(); big = null;
    if (t === 'map') {
      big = document.createElement('canvas'); big.setAttribute('aria-label', 'Map of the world. Tap a place to set a route.'); bc = big.getContext('2d'); const side = document.createElement('div'); side.className = 'list';
      const zoom = document.createElement('div'); zoom.className = 'zoom'; for (const [s, f, n] of [['+', 1.5, 'Zoom in'], ['−', 1 / 1.5, 'Zoom out'], ['All', 0, 'Show the whole world']]) { const b = document.createElement('button'); b.textContent = s; b.setAttribute('aria-label', n); b.addEventListener('click', () => { view.k = clampK(view.k * f); if (!f) { view.x = (WX0 + WX1) / 2; view.z = (WZ0 + WZ1) / 2; } drawBig(); }); zoom.append(b); }
      const pane = document.createElement('div'); pane.className = 'pane'; pane.append(big, zoom); body.append(pane, side); listPins(side); const m = me(); view.x = m.x; view.z = m.z; hand(big, side); requestAnimationFrame(() => { if (!big) return; fit(); view.k = clampK(Math.max(big.width / 620, big.height / 420)); drawBig(); });
    } else if (t === 'missions') {
      const o = missions.objective; if (o) body.append(item(missions.list.find((j) => j.id === missions.active)?.title || 'Current mission', o.text, far(o), { on: true, run: () => { setWay(o.x, o.z, 'Mission'); show('map'); } }));
      for (const j of missions.list) if (j.id !== missions.active) body.append(item(j.unlocked ? j.title : 'Locked', j.done ? 'Finished' : j.unlocked ? `Ready. Go to the marker to start, ${far(j)}.` : 'Finish the one before it.', j.unlocked ? (j.done ? 'Done' : cash(j.pay)) : '', { on: j.unlocked && !j.done && !o, dim: !j.unlocked, run: j.unlocked && !j.done ? () => { setWay(j.x, j.z, j.title); show('map'); } : null }));
      if (missions.active) body.append(item('Drop this mission', 'You can start it again from its marker.', '', { run: () => { g.toggle(); missions.cancel(); } }));
    } else if (t === 'tasks') for (const k of tasks.list) body.append(item(k.title, k.note, k.done ? 'Done' : cash(k.pay), { dim: k.done, bar: k.have / k.need, run: k.at && !k.done ? () => { setWay(k.at.x, k.at.z, k.title); show('map'); } : null }));
    else if (t === 'rides') for (const r of g.rides()) body.append(item(r.name, r.note, r.go, { run: () => { g.toggle(); r.run(); } }));
    else if (t === 'crew') {
      const c = g.crew(); if (c.list.some((m) => !m.on && !m.backT)) body.append(item('Call everyone', 'Key B, or the Crew button. They come running from round the corner.', 'Call', { run: () => { g.toggle(); c.call(); } }));
      const again = (sel) => { const y = body.scrollTop; show('crew'); body.scrollTop = y; if (typeof sel === 'string') body.querySelector(sel)?.focus({ preventScroll: true }); };
      fillCrew(body, c, again);
      if (c.count) for (const [id, title, note] of [['follow', 'Follow me', 'Stay close and fight whoever fights you.'], ['attack', 'Attack my target', 'Everyone on the one you look at, then the rest.'], ['hold', 'Defend here', 'Stay on this spot and guard it.'], ['ride', 'Bring a vehicle', 'One of them fetches a car, or a boat when you are in the water.']]) body.append(item(title, note, c.order === id ? 'Now' : '', { on: c.order === id, run: () => { if (id === 'ride') g.toggle(); c.setOrder(id); if (id !== 'ride') show('crew'); } }));
    } else if (t === 'heroes' || t === 'villains') { g.heroes().page(t, body, () => g.toggle());
    } else if (t === 'weapons') { g.loadout.fill(body, () => { const y = body.scrollTop; show('weapons'); body.scrollTop = y; });
    } else for (const s of g.settings()) body.append(item(s.title, s.note, s.value, { run: () => { s.run(); if (shown) show('settings'); } }));
    root.querySelector(`[data-tab=${t}]`).focus({ preventScroll: true });
  }
  function hide() { shown = false; root.classList.remove('on'); document.body.classList.remove('menu'); big = null; }
  /** type a real place and go there: streets and quarters of the city you are in, well-known places of every city */
  function finder(side) {
    const box = document.createElement('div'), q = document.createElement('input'), out = document.createElement('div'); let turn = 0, timer = 0; q.type = 'search'; q.placeholder = 'Find a real place, such as Whitefield'; q.setAttribute('aria-label', 'Find a real place'); q.autocomplete = 'off'; q.enterKeyHint = 'search'; q.style.cssText = 'width:100%;box-sizing:border-box;min-height:44px;padding:0 14px;margin:0 0 8px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(0,0,0,.28);color:inherit;font:inherit;font-size:16px;user-select:text;-webkit-user-select:text';
    const go = (p) => { g.toggle(); g.goTo(p.lat, p.lon, p.name); }, flat = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    async function look() { const t = q.value.trim(), mine = ++turn; if (t.length < 2) return out.replaceChildren(); const n = flat(t), known = [...new Set(Object.values(WIDE))].flatMap((c) => c.places.filter((p) => flat(p[0]).includes(n)).map(([name, lat, lon]) => ({ name, kind: c.name, lat, lon }))); const near = await metro.wide.find(t).catch(() => []); if (mine !== turn) return; const have = new Set(near.map((p) => flat(p.name))), L = [...near, ...known.filter((p) => !have.has(flat(p.name)))].slice(0, 12); out.replaceChildren(...(L.length ? L.map((p) => item(p.name, p.kind + '. Tap to go there now.', p.away ? (p.away > 950 ? (p.away / 1000).toFixed(1) + ' km' : p.away + ' m') : '', { run: () => go(p) })) : [item('Nothing found', 'Quarters and streets are found in the city you are in. Travel to the city first.', '')])); }
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(look, 250); }); for (const k of ['keydown', 'keyup', 'keypress']) q.addEventListener(k, (e) => { if (e.code !== 'Escape') e.stopPropagation(); if (k === 'keydown' && e.key === 'Enter') { clearTimeout(timer); look(); } }); box.append(q, out); side.append(box);
  }
  function listPins(side) { side.replaceChildren(); if (metro.wide && g.goTo) finder(side); if (way.on) side.append(item('Clear route', way.name, far(way), { on: true, run: () => { way.on = false; routeNow(); listPins(side); drawBig(); } })); const m = me(); for (const [id, n] of Object.entries(CITIES).map(([id, c]) => [id, c.name])) side.append(item(n, 'Real streets. Tap to go there now.', '', { run: () => { g.toggle(); visit(id); } })); if (g.race) { const q = g.race.ride(); side.append(item(q.name, 'Race tracks and the car house. Tap to go there now.', '', { run: () => { g.toggle(); q.run(); } })); } for (const p of pins().sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))) { const el = item(p.name, '', far(p), { run: () => { setWay(p.x, p.z, p.name); routeNow(); view.x = p.x; view.z = p.z; listPins(side); drawBig(); } }); el.style.setProperty('--dot', PIN[p.kind][1]); el.classList.add('pin'); side.append(el); } }
  const clampK = (k) => Math.min(8, Math.max(big ? Math.min(big.width / (WX1 - WX0), big.height / (WZ1 - WZ0)) : .1, k));
  function fit() { if (!big) return; const r = big.parentElement.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); big.width = Math.max(50, r.width * d); big.height = Math.max(50, r.height * d); big.dpr = d; }
  function drawBig() {
    if (!big) return; survey(9999); const c = bc, k = view.k, w = big.width, h = big.height, m = me(), d = big.dpr || 1;
    view.x = Math.min(WX1 - w / 2 / k, Math.max(WX0 + w / 2 / k, view.x)); view.z = Math.min(WZ1 - h / 2 / k, Math.max(WZ0 + h / 2 / k, view.z)); if (w / k > WX1 - WX0) view.x = (WX0 + WX1) / 2; if (h / k > WZ1 - WZ0) view.z = (WZ0 + WZ1) / 2;
    const X = (x) => (x - view.x) * k + w / 2, Y = (z) => (z - view.z) * k + h / 2; c.fillStyle = '#264e5c'; c.fillRect(0, 0, w, h); c.imageSmoothingEnabled = k < 3; c.drawImage(plan, X(X0), Y(Z0), (X1 - X0) * k, (Z1 - Z0) * k); world(c, X, Y, k);
    streets(c, X, Y, k, d, w, h);
    c.font = `600 ${13 * d}px system-ui`; c.textAlign = 'center'; c.fillStyle = 'rgba(243,236,224,.62)'; c.strokeStyle = 'rgba(20,18,16,.7)'; c.lineWidth = 3 * d; if (k / d >= .6) for (const n of areas()) { c.strokeText(n.name.toUpperCase(), X(n.x), Y(n.z)); c.fillText(n.name.toUpperCase(), X(n.x), Y(n.z)); }
    if (k / d < .6) { c.font = `700 ${15 * d}px system-ui`; c.fillStyle = '#f3ece0'; for (const [n, x, z] of [['PORT CALDER', 0, -120], ...Object.values(CITIES).map((c) => [c.name.toUpperCase(), c.x, c.z]), ['HALCYON ISLAND', 7000, 2400]]) { c.strokeText(n, X(x), Y(z)); c.fillText(n, X(x), Y(z)); } }
    line(c, X, Y, 5 * d); units(c, X, Y, 7 * d); const small = k / d < .35; for (const p of pins()) if (!small || ['story', 'job', 'car', 'home'].includes(p.kind)) icon(c, p.kind, X(p.x), Y(p.z), (small ? 9 : 13) * d); if (way.on) icon(c, 'way', X(way.x), Y(way.z), 16 * d); arrow(c, X(m.x), Y(m.z), Math.PI - m.h, 13 * d);
  }
  // street names, once you are close enough to read them
  function streets(c, X, Y, k, d, w, h) {
    if (k / d < .9) return; c.font = `500 ${11 * d}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3 * d; c.strokeStyle = 'rgba(20,18,16,.75)'; c.fillStyle = '#e9e2d3'; const put = [];
    for (const id in metro.cities) for (const R of metro.cities[id].roads) { if (!R.name || R.w < 6) continue; const n = R.P.length >> 1, a = R.P[Math.max(0, n - 1)], b = R.P[n] || a, x = X((a[0] + b[0]) / 2), y = Y((a[1] + b[1]) / 2); if (x < 0 || y < 0 || x > w || y > h || R.len * k < c.measureText(R.name).width * .8 || put.some((q) => Math.hypot(q[0] - x, q[1] - y) < (q[2] === R.name ? 420 : 46) * d)) continue; put.push([x, y, R.name]); let r = Math.atan2(b[1] - a[1], b[0] - a[0]); if (r > 1.571) r -= Math.PI; if (r < -1.571) r += Math.PI; c.save(); c.translate(x, y); c.rotate(r); c.strokeText(R.name, 0, 0); c.fillText(R.name, 0, 0); c.restore(); }
    c.textBaseline = 'alphabetic';
  }
  let named = null;
  function areas() { if (named) return named; const S = {}; for (let x = -420; x <= 420; x += 20) for (let z = -400; z <= 190; z += 20) { const n = city.districtAt(x, z); if (!n) continue; const s = S[n] ||= { x: 0, z: 0, n: 0 }; s.x += x; s.z += z; s.n++; } named = Object.entries(S).filter(([, s]) => s.n > 3).map(([name, s]) => ({ name, x: s.x / s.n, z: s.z / s.n })); return named; }
  function choose(best, x, z, side) { setWay(best ? best.x : x, best ? best.z : z, best ? best.name : city.districtAt(x, z) || 'Destination'); routeNow(); listPins(side); drawBig(); }
  // one finger drags, two fingers or the wheel zoom, a tap picks the nearest place or that exact spot
  function hand(cv, side) {
    const P = new Map(); let moved = 0, gap = 0;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = 0; gap = 0; });
    cv.addEventListener('pointermove', (e) => { const o = P.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (P.size === 1) { view.x -= dx * cv.dpr / view.k; view.z -= dy * cv.dpr / view.k; } else { const [a, b] = [...P.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) view.k = clampK(view.k * n / gap); gap = n; } drawBig(); });
    const up = (e) => { if (P.delete(e.pointerId) && !P.size && moved < 8 && e.type === 'pointerup') { const r = cv.getBoundingClientRect(), x = view.x + ((e.clientX - r.left) * cv.dpr - cv.width / 2) / view.k, z = view.z + ((e.clientY - r.top) * cv.dpr - cv.height / 2) / view.k; let best = null, bd = 22 * cv.dpr / view.k; for (const p of pins()) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } } choose(best, x, z, side); } gap = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); view.k = clampK(view.k * Math.exp(-e.deltaY * .002)); drawBig(); }, { passive: false });
  }
  addEventListener('resize', () => { if (big) { fit(); drawBig(); } });
  let t = 0;
  function tick(dt) {
    if (done < H) survey(6); t -= dt; way.t -= dt; const m = me();
    if (way.on && Math.hypot(m.x - way.x, m.z - way.z) < 11) { way.on = false; way.path = []; say('You have arrived.', 'good'); }
    if (way.t <= 0) { way.t = 1; routeNow(); } if (t <= 0) { t = .05; drawMini(); }
  }
  /** for a controller: slide and zoom the big map; take what is in the middle */
  const pan = (x, y, z = 1) => { if (!big?.dpr) return; view.x += x * big.dpr / view.k; view.z += y * big.dpr / view.k; view.k = clampK(view.k * z); drawBig(); }, middle = () => { if (!big?.dpr) return; let best = null, bd = 30 * big.dpr / view.k; for (const p of pins()) { const d = Math.hypot(p.x - view.x, p.z - view.z); if (d < bd) { bd = d; best = p; } } choose(best, view.x, view.z, body.querySelector('.list')); };
  return { pan, middle, show, hide, tick, way, setWay, pins, get open() { return shown; }, get tab() { return tab; } };
}
