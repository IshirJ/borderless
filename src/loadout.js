// LOADOUT - one card per weapon: what it does, what is loaded, and whether it comes with you or stays on the wall at home.
import * as THREE from 'three';
import { weaponMesh } from './people.js';

const NOTE = { fists: 'Always with you. Good for blocking and for quiet work.', bat: 'Quiet and heavy. Blocks blows.', pistol: 'Fits one hand. Good round corners.', smg: 'Fast. Also fires from a car.', shotgun: 'Stops anyone close to you.', rifle: 'Steady at a distance.', grenade: 'Bounces, then goes off after two seconds.', molotov: 'Breaks and burns where it lands.', sniper: 'Aim to look through the scope.', launcher: 'One rocket. Stand well back.' };
const BARS = { fists: [.12, .04, .5], bat: [.35, .06, .4], pistol: [.3, .35, .45], smg: [.22, .35, .95], shotgun: [.75, .2, .25], rifle: [.4, .7, .9], grenade: [.95, .3, .2], molotov: [.7, .28, .2], sniper: [1, 1, .15], launcher: [1, .85, .1] };

/** a side view of the weapon, drawn once from its own triangles: no picture files, nothing asked of the graphics card */
export function portrait(kind, w = 216, h = 72) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; let m; try { m = kind === 'grenade' ? new THREE.Mesh(new THREE.SphereGeometry(.05, 14, 10), new THREE.MeshStandardMaterial({ color: '#66734f' })) : kind === 'fists' ? null : weaponMesh(kind); } catch (e) { m = null; } if (!m) return cv;
  const T = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), up = kind === 'bat', box = [1e9, 1e9, -1e9, -1e9]; m.updateMatrixWorld(true);
  m.traverse((q) => { if (!q.isMesh) return; const P = q.geometry.attributes.position, I = q.geometry.index, N = I ? I.count : P.count, mats = [].concat(q.material), C = mats[0].color?.clone() || new THREE.Color('#888'), G = q.geometry.groups;
    for (let i = 0; i < N; i += 3) { const v = [a, b, c]; for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(q.matrixWorld); n.copy(b).sub(a).cross(tmp.copy(c).sub(a)).normalize(); const g = mats.length > 1 ? G.find((o) => i >= o.start && i < o.start + o.count) : null, col = g ? mats[g.materialIndex].color : C, L = .5 + .5 * Math.max(0, Math.abs(n.x) * .55 + n.y * .6), pt = v.map((p) => (up ? [p.y, -p.z] : [p.z, -p.y])); for (const p of pt) { box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]); } T.push([Math.max(a.x, b.x, c.x), pt, [col.r, col.g, col.b].map((x) => Math.round(255 * Math.min(1, Math.pow(x * .8 + .07, .4545) * L + .06)))]); } });
  T.sort((p, q) => p[0] - q[0]); const s = Math.min((w - 12) / (box[2] - box[0]), (h - 8) / (box[3] - box[1]), 340), ox = w / 2 - (box[0] + box[2]) / 2 * s, oy = h / 2 - (box[1] + box[3]) / 2 * s, x = cv.getContext('2d');
  for (const [, p, k] of T) { x.fillStyle = x.strokeStyle = `rgb(${k})`; x.beginPath(); p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](q[0] * s + ox, q[1] * s + oy)); x.closePath(); x.fill(); x.lineWidth = .5; x.stroke(); } return cv;
}
const tmp = new THREE.Vector3();

export function createLoadout({ combat, places, police, city, say, setWay, close }) {
  const pics = {}, css = document.createElement('style'); css.textContent = `#menuBody.weapons{grid-template-columns:repeat(auto-fill,minmax(min(248px,100%),1fr));gap:12px}#menuBody .head{grid-column:1/-1;font-size:15px;color:var(--muted);line-height:1.4;padding:0 4px}
    .gun.item{display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:12px 16px 12px;align-items:start;align-content:start}.gun canvas{grid-column:1/-1;width:100%;max-width:216px;height:auto;justify-self:center}.gun.off canvas{opacity:.4;filter:grayscale(1)}.gun em{padding-top:2px}.gun span{grid-column:1/-1;min-height:36px}
    .gun dl{grid-column:1/-1;margin:0;display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:center;font-size:12px;color:var(--muted)}.gun dd{margin:0;height:4px;border-radius:9px;background:rgba(243,236,224,.14)}.gun dd i{display:block;height:100%;border-radius:9px;background:var(--text)}
    .gun .row{grid-column:1/-1;display:flex;gap:8px;margin-top:8px}.gun .row button{flex:1;min-height:44px;border-radius:999px;background:rgba(243,236,224,.12);color:var(--text);font-size:14px;font-weight:600}.gun .row button.main{background:rgba(243,236,224,.86);color:var(--bg)}.gun .row button:disabled{opacity:.45}`; document.head.append(css);
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s) e.textContent = s; return e; };
  function fill(body, refresh) {
    const s = combat.state, W = combat.WEAPONS, P = places(), wall = P?.stash || [], n = s.owned.filter((k) => k !== 'fists').length, hot = police?.level > 0;
    body.append(el('p', 'head', `You carry ${n} ${n === 1 ? 'weapon' : 'weapons'}. ${wall.length ? `${wall.length} at home on the wall. ` : ''}${hot ? 'Nothing can be fetched from home while the police are after you.' : 'What you leave at home stays there until you want it.'}`));
    const order = Object.keys(W).sort((a, b) => rank(a) - rank(b)); function rank(k) { return s.owned.includes(k) ? 0 : wall.includes(k) ? 1 : 2; }
    for (const id of order) {
      const w = W[id], own = s.owned.includes(id), home = !own && wall.includes(id), now = s.weapon === id, card = el('div', 'item gun' + (now ? ' on' : '') + (own ? '' : ' off')), cv = pics[id] ||= portrait(id), row = el('div', 'row'), dl = el('dl');
      const total = own || home ? s.ammo[id] + (now ? s.mag : combat.mags?.[id] || 0) : 0; if (id !== 'fists') card.append(cv); card.append(el('b', '', w.name || id), el('em', '', w.melee ? '' : own || home ? `${total} ${w.thrown ? 'left' : w.rocket ? 'rockets' : 'rounds'}` : ''), el('span', '', own ? NOTE[id] : home ? 'At home on the wall.' : 'Sold at Ballast Arms, or find one in the street.'));
      ['Harm', 'Reach', 'Rate'].forEach((t, i) => { const d = el('dd'), f = el('i'); f.style.width = BARS[id][i] * 100 + '%'; d.append(f); dl.append(el('dt', '', t), d); }); card.append(dl, row);
      const b = (t, run, main, off) => { const q = el('button', main ? 'main' : '', t); q.disabled = !!off; q.addEventListener('click', () => { run(); refresh(); }); row.append(q); };
      if (own) { b(now ? 'In hand' : 'Take in hand', () => combat.select(id), false, now); if (id !== 'fists') b('Leave at home', () => { P.stow(id); say(`${w.name} left at home.`); }); }
      else if (home) b('Carry', () => { P.carry(id); say(`${w.name} is with you.`, 'good'); }, true, hot);
      else b('Show the shop', () => { const d = city.doors.find((q) => q.kind === 'weapons'); if (d) { setWay(d.x, d.z, 'Ballast Arms'); close?.(); } });
      body.append(card);
    }
  }
  return { fill };
}
