// DECOR - how the Net Loft looks inside: the colour of its walls, one of four sets of furniture, and a shelf where every finished task leaves a thing of its own.
// places.js builds the room; this lays the loose furniture on top as a second mesh, so a new set is a new small mesh and not a new house.
import * as THREE from 'three';

export const WALLS = { cream: ['#dccfb4', 'Sailcloth'], sage: ['#a9b795', 'Dune grass'], sea: ['#8fb3bb', 'Shallow water'], coral: ['#d99a7c', 'Coral'], sun: ['#e3bd6a', 'Late sun'], rose: ['#cfa3a0', 'Shell pink'], slate: ['#6f7c86', 'Slate'], night: ['#3f5064', 'Night watch'] };
export const SETS = {
  harbour: { name: 'Harbour', price: 0, sofa: '#5f6f58', pad: '#687a60', chair: '#9c5a3a', seat: '#ab6845', wood: '#9a6b40', leg: '#5a3a26', rug: ['#8c4a38', '#d5bf95', '#2f6468', '#3f7a7a'], cushion: ['#c98a3a', '#a8452c'], bed: ['#3a6b70', '#d9c08a', '#a8604a', '#6f8f86'], cloth: '#6f8f86', kitchen: '#a8604a', lamp: '#7d3a28' },
  deck: { name: 'Captain', price: 1500, sofa: '#5b2f22', pad: '#6d3a29', chair: '#24384a', seat: '#2d465b', wood: '#5b3a26', leg: '#2a1c14', rug: ['#24384a', '#c9a35c', '#5b2322', '#6e302c'], cushion: ['#c9a35c', '#24384a'], bed: ['#24384a', '#c9a35c', '#7d2f22', '#c9b48a'], cloth: '#7d2f22', kitchen: '#24384a', lamp: '#b08a3e' },
  sun: { name: 'Beach house', price: 2500, sofa: '#c9a878', pad: '#f0e6d2', chair: '#c9a878', seat: '#7fb0b3', wood: '#d3b286', leg: '#b8925f', rug: ['#e6dcc4', '#7fb0b3', '#f0e6d2', '#e0a088'], cushion: ['#e0886a', '#7fb0b3'], bed: ['#f0e6d2', '#7fb0b3', '#e0886a', '#e0a088'], cloth: '#e9dcc0', kitchen: '#7fb0b3', lamp: '#d3b286' },
  yard: { name: 'Boatyard', price: 800, sofa: '#b98d58', pad: '#c4622d', chair: '#4a5458', seat: '#d9a02c', wood: '#b98d58', leg: '#2b2f33', rug: ['#2b2f33', '#8d9296', '#3a4148', '#d9a02c'], cushion: ['#2b2f33', '#e8e2d2'], bed: ['#3a4148', '#d9a02c', '#c4622d', '#8d9296'], cloth: '#4a5458', kitchen: '#c4622d', lamp: '#2b2f33' },
};
const BRASS = '#d0a548', DARK = '#3b2a1e', SHELF = { x: -4.4, z0: 0.95, z1: 3.35, y: [0.92, 1.36, 1.8], per: 5 };
// one small thing for each task: built round the point (x, y, z), about 20 cm high, seen from +x
const THINGS = {
  parcels: (k, x, y, z) => { k.box(x, y, z, .16, .13, .2, '#a98455', { kind: 0 }); k.box(x, y + .001, z, .165, .132, .025, '#c23418', { kind: 0 }); k.box(x, y + .001, z, .025, .132, .205, '#c23418', { kind: 0 }); },
  fares: (k, x, y, z) => { k.box(x, y, z, .1, .03, .24, '#22262a', { kind: 0 }); k.soft(x, y + .03, z, .09, .09, .22, '#f0c040', .02, { glow: 1.1 }); for (let i = 0; i < 6; i++) k.box(x + .047, y + .035 + (i % 2) * .018, z - .085 + i * .034, .004, .018, .034, '#22262a', { kind: 0 }); },
  cars: (k, x, y, z) => { k.soft(x, y + .03, z, .1, .055, .25, '#c23418', .02); k.soft(x, y + .075, z - .01, .085, .05, .13, '#2a3640', .02); for (const a of [-.045, .045]) for (const b of [-.08, .08]) k.geom(new THREE.CylinderGeometry(.028, .028, .02, 14).rotateZ(Math.PI / 2).translate(x + a, y + .028, z + b), '#17191c'); },
  escapes: (k, x, y, z) => { for (const s of [-1, 1]) k.geom(new THREE.TorusGeometry(.05, .009, 8, 22).rotateY(Math.PI / 2 + s * .35).translate(x, y + .06, z + s * .062), '#c3c8cb'); k.box(x, y + .055, z, .012, .014, .035, '#c3c8cb', { kind: 0 }); },
  bigEscape: (k, x, y, z) => { k.cyl(x, y, z, .07, .03, '#22262a'); k.cyl(x, y + .03, z, .055, .07, '#3f7ad0', { glow: 1.1 }); k.geom(new THREE.SphereGeometry(.055, 16, 8, 0, 6.283, 0, 1.571).translate(x, y + .1, z), '#5a92e0', { glow: 1.1 }); },
  robberies: (k, x, y, z) => { for (let i = 0; i < 5; i++) k.box(x + (i % 2) * .006, y + i * .019, z + (i % 3) * .008, .085, .017, .18, i % 2 ? '#7f9a72' : '#8fab80', { kind: 0 }); k.box(x, y + .001, z, .09, .1, .03, '#e8dcc0', { kind: 0 }); },
  respray: (k, x, y, z) => { k.cyl(x, y, z, .036, .16, '#2f7a78'); k.cyl(x, y + .16, z, .034, .018, '#c3c8cb', { r2: .02 }); k.cyl(x, y + .178, z, .013, .025, '#e8e2d2'); },
  guns: (k, x, y, z) => { for (const [d, h] of [[-.07, .1], [0, .14], [.07, .1]]) { k.cyl(x, y, z + d, .021, h, BRASS); k.cyl(x, y + h, z + d, .019, .05, '#a8623a', { r2: .004 }); } },
  races: (k, x, y, z) => { k.cyl(x, y, z, .05, .025, DARK); k.cyl(x, y + .025, z, .012, .06, BRASS); k.cyl(x, y + .085, z, .028, .11, BRASS, { r2: .065 }); for (const s of [-1, 1]) k.geom(new THREE.TorusGeometry(.034, .007, 8, 16).rotateY(Math.PI / 2).translate(x, y + .145, z + s * .062), BRASS); },
  finds: (k, x, y, z) => { k.box(x, y, z, .05, .012, .12, DARK, { kind: 1 }); for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.geom(new THREE.ConeGeometry(.03, .1, 8).translate(0, .045, 0).rotateX(a).translate(x, y + .1, z), '#e0886a'); } k.geom(new THREE.SphereGeometry(.03, 12, 8).translate(x, y + .1, z), '#e0886a'); },
  districts: (k, x, y, z) => { k.cyl(x, y, z, .05, .015, DARK); k.cyl(x, y + .015, z, .008, .03, BRASS); k.geom(new THREE.SphereGeometry(.065, 20, 14).translate(x, y + .11, z), '#3f7f94'); k.geom(new THREE.SphereGeometry(.0665, 10, 8, .4, 1.5, .8, 1).translate(x, y + .11, z), '#a9b46a'); k.geom(new THREE.TorusGeometry(.076, .004, 6, 26).rotateX(.4).translate(x, y + .11, z), BRASS); },
  speed: (k, x, y, z) => { k.box(x, y, z, .06, .02, .12, DARK, { kind: 1 }); const g = (r, d, o, c) => k.geom(new THREE.CylinderGeometry(r, r, d, 26).rotateZ(Math.PI / 2).translate(x + o, y + .1, z), c); g(.08, .03, 0, BRASS); g(.07, .032, .002, '#f0e8d6'); for (let i = 0; i < 7; i++) { const a = -2.1 + i * .7; k.geom(new THREE.BoxGeometry(.003, .014, .005).translate(0, .057, 0).rotateX(a).translate(x + .019, y + .1, z), '#22262a'); } k.geom(new THREE.BoxGeometry(.003, .055, .006).translate(0, .025, 0).rotateX(-1.5).translate(x + .0205, y + .1, z), '#c23418'); },
  story: (k, x, y, z) => { k.cyl(x, y, z, .06, .02, '#7a7468'); k.cyl(x, y + .02, z, .042, .15, '#f0e8d6', { r2: .03 }); for (const h of [.05, .11]) k.cyl(x, y + h, z, .0415 - (h - .02) * .07, .025, '#c23418', { r2: .0395 - (h - .02) * .07 }); k.cyl(x, y + .17, z, .02, .03, '#ffd98a', { glow: 1.6 }); k.cyl(x, y + .2, z, .03, .025, '#c23418', { r2: .003 }); },
  owner: (k, x, y, z) => { k.box(x, y, z, .11, .09, .14, '#e6dccb', { kind: 0 }); k.geom(new THREE.CylinderGeometry(.012, .105, .06, 4, 1).rotateY(Math.PI / 4).translate(x, y + .12, z), '#a8452c'); k.box(x + .053, y, z, .008, .055, .03, '#2f6f74', { kind: 0 }); for (const d of [-.042, .042]) k.box(x + .053, y + .035, z + d, .008, .026, .026, '#ffcf8f', { glow: .9 }); },
};

/** the loose furniture and the shelf. k: the room builder's helpers. done: ids of finished tasks, all: every id in order */
export function furnish(k, id, all, done) {
  const S = SETS[id] || SETS.harbour, { box, soft, cyl, legs, geom, curtain } = k, F = SETS[id] ? id : 'harbour';
  // rug
  const [r0, r1, r2, r3] = S.rug; box(2.05, 0, -2.75, 2.7, .014, 2.5, r0, { step: .35, kind: 0 }); box(2.05, .014, -2.75, 2.5, .005, 2.3, r1, { step: .35, kind: 0 }); box(2.05, .019, -2.75, 2.3, .004, 2.1, r2, { step: .35, kind: 0 });
  if (F === 'deck') { box(2.05, .023, -2.75, 1.7, .003, 1.5, r1, { kind: 0 }); box(2.05, .026, -2.75, 1.62, .003, 1.42, r3, { kind: 0 }); } else if (F === 'sun') for (let i = 0; i < 4; i++) box(2.05, .023, -3.5 + i * .5, 2.3, .003, .16, i % 2 ? r3 : r1, { kind: 0 }); else for (let i = 0; i < (F === 'yard' ? 2 : 5); i++) box(F === 'yard' ? 1.2 + i * 1.7 : 1.13 + i * .46, .023, -2.75, F === 'yard' ? .1 : .2, .003, F === 'yard' ? 2.1 : 1.9, r3, { step: .5, kind: 0 });
  // sofa: the seat is always at the same height, somebody may be sitting on it
  const X3 = [1.33, 2.05, 2.77];
  if (F === 'deck') { soft(2.05, .1, -4.5, 2.3, .28, .92, S.sofa, .06); for (const x of X3) soft(x, .35, -4.4, .71, .14, .74, S.pad, .05); soft(2.05, .1, -4.9, 2.3, .66, .18, S.sofa, .07); geom(new THREE.CylinderGeometry(.1, .1, 2.3, 16).rotateZ(Math.PI / 2).translate(2.05, .77, -4.9), S.sofa); for (const x of [.9, 3.2]) { soft(x, .1, -4.48, .16, .5, .9, S.sofa, .05); geom(new THREE.CylinderGeometry(.1, .1, .9, 16).rotateX(Math.PI / 2).translate(x, .62, -4.48), S.sofa); } for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) geom(new THREE.SphereGeometry(.013, 8, 6).translate(1.13 + i * .23 + (j ? .11 : 0) * (i < 8 ? 1 : 0), .57 + j * .11, -4.805), BRASS); }
  else if (F === 'sun') { for (const x of [.92, 3.18]) { for (const z of [-4.12, -4.9]) box(x, 0, z, .06, z < -4.5 ? .86 : .6, .06, S.sofa); box(x, .56, -4.5, .08, .045, .9, S.sofa); for (let i = 0; i < 6; i++) box(x, .3, -4.8 + i * .12, .025, .27, .03, S.sofa); } box(2.05, .22, -4.5, 2.26, .09, .84, S.sofa); box(2.05, .8, -4.9, 2.3, .05, .05, S.sofa); for (let i = 0; i < 14; i++) box(1.0 + i * .162, .3, -4.9, .03, .5, .03, S.sofa); for (const x of [1.5, 2.6]) { soft(x, .31, -4.46, 1.07, .18, .78, S.pad, .07); soft(x, .47, -4.78, 1.05, .36, .18, S.pad, .08); } }
  else if (F === 'yard') { for (const x of [1.28, 2.05, 2.82]) { for (const y of [0, .13]) { box(x, y, -4.5, .75, .03, .92, S.sofa); for (const d of [-.42, 0, .42]) box(x, y + .03, -4.5 + d, .75, .1, .08, S.sofa); } box(x, .26, -4.5, .75, .03, .92, S.sofa); soft(x, .29, -4.42, .73, .2, .76, S.pad, .05); soft(x, .46, -4.83, .73, .38, .17, S.pad, .06); } box(2.05, .29, -4.94, 2.3, .5, .04, S.sofa); }
  else { soft(2.05, .1, -4.5, 2.3, .24, .92, S.sofa, .05); for (const x of X3) { soft(x, .32, -4.42, .7, .17, .72, S.pad, .07); soft(x, .45, -4.83, .7, .42, .2, S.pad, .08); } soft(2.05, .1, -4.93, 2.3, .72, .16, S.sofa, .06); for (const x of [.87, 3.23]) soft(x, .1, -4.5, .2, .55, .92, S.sofa, .08); for (const x of [1.0, 3.1]) for (const z of [-4.12, -4.88]) box(x, 0, z, .06, .1, .06, S.leg); }
  soft(1.2, .5, -4.66, .4, .36, .14, S.cushion[0], .06); soft(2.95, .5, -4.66, .38, .34, .14, S.cushion[1], .06);
  // low table
  if (F === 'deck') { soft(2.05, .1, -2.85, 1.2, .33, .62, S.wood, .03, { kind: 1 }); for (const x of [1.6, 2.5]) box(x, .1, -2.85, .05, .335, .63, BRASS, { kind: 0 }); box(2.05, .33, -2.53, .12, .07, .02, BRASS, { kind: 0 }); box(2.05, 0, -2.85, 1.1, .1, .52, S.leg); }
  else if (F === 'sun') { cyl(2.05, .38, -2.85, .42, .05, S.wood, { seg: 28 }); for (let i = 0; i < 3; i++) { const a = i * 2.094; box(2.05 + Math.cos(a) * .27, 0, -2.85 + Math.sin(a) * .27, .05, .38, .05, S.leg); } }
  else if (F === 'yard') { cyl(2.05, 0, -2.85, .1, .38, S.leg); cyl(2.05, .38, -2.85, .46, .05, S.wood, { seg: 28 }); cyl(2.05, .32, -2.85, .36, .06, S.wood, { seg: 24 }); cyl(2.05, 0, -2.85, .36, .05, S.wood, { seg: 24 }); }
  else { soft(2.05, .38, -2.85, 1.2, .05, .62, S.wood, .02, { kind: 1 }); legs(2.05, -2.85, 1.1, .54, .38, S.leg); box(2.05, .14, -2.85, 1.02, .025, .46, S.leg); }
  box(1.82, .43, -2.8, .3, .018, .22, '#24475a', { kind: 0 }); box(1.84, .448, -2.8, .27, .016, .2, '#c9a35c', { kind: 0 }); cyl(2.32, .43, -2.95, .042, .09, '#e8e2d2'); cyl(2.32, .505, -2.95, .034, .012, '#3a2417'); box(2.12, .43, -2.66, .05, .018, .17, '#1d1f22', { kind: 0 });
  // armchair by the hall
  if (F === 'sun' || F === 'yard') { const c = F === 'yard' ? S.leg : S.chair; for (const z of [-1.88, -1.12]) { box(-.9, .5, z, .78, .04, .07, c); for (const x of [-1.24, -.56]) box(x, 0, z, .05, .5, .05, c); } box(-1.24, .3, -1.5, .05, .55, .74, c); box(-.9, .22, -1.5, .74, .05, .74, c); soft(-.87, .27, -1.5, .66, .15, .66, S.seat, .06); soft(-1.16, .4, -1.5, .15, .46, .66, S.seat, .07); }
  else { soft(-.9, .12, -1.5, .82, .22, .8, S.chair, .06); soft(-.86, .33, -1.5, .56, .14, .6, S.seat, .06); soft(-1.24, .2, -1.5, .17, F === 'deck' ? .88 : .72, .8, S.chair, .07); for (const z of [-1.87, -1.13]) soft(-.9, .2, z, .8, .4, .14, S.chair, .06); for (const x of [-1.2, -.6]) for (const z of [-1.8, -1.2]) box(x, 0, z, .05, .12, .05, S.leg); }
  k.pendant(2.1, -2.6, 2.35, S.lamp); curtain('z', -5.87, -4.82, .4, 2.55, S.kitchen); curtain('z', -5.87, -2.5, .38, 2.55, S.kitchen);
  // the bed and its curtains
  const [b0, b1, b2, b3] = S.bed; soft(-2.6, .42, 4.5, 1.9, .15, 1.42, b0, .07); soft(-2.6, .5, 5.12, 1.9, .085, .3, b1, .04); soft(-2.6, .46, 3.98, 1.92, .13, .42, b2, .05); for (const x of [-3.06, -2.14]) { soft(x, .49, 5.58, .76, .17, .42, '#f3eddf', .08); soft(x, .56, 5.4, .5, .3, .13, b3, .06); }
  if (F === 'sun') { for (let i = 0; i < 11; i++) box(-3.55 + i * .19, .1, 5.93, .05, 1.15, .05, S.wood); box(-2.6, 1.2, 5.93, 2.04, .07, .07, S.wood); } else if (F === 'deck') { soft(-2.6, .1, 5.92, 2.04, 1.25, .12, S.sofa, .05); for (let i = 0; i < 8; i++) for (const y of [.8, 1.08]) geom(new THREE.SphereGeometry(.014, 8, 6).translate(-3.4 + i * .23, y, 5.86), BRASS); } else if (F === 'yard') for (let i = 0; i < 5; i++) box(-2.6, .15 + i * .21, 5.94, 2.04, .18, .05, S.wood); else soft(-2.6, .1, 5.93, 2.04, 1.1, .08, '#7a4f33', .03, { kind: 1 });
  curtain('z', 5.86, -.8, .42, 2.6, S.cloth); curtain('z', 5.86, 1.6, .42, 2.6, S.cloth);
  // the trophy shelf: three boards on the bedroom wall. An empty place keeps its brass plate
  const m = (SHELF.z0 + SHELF.z1) / 2, L = SHELF.z1 - SHELF.z0, x = SHELF.x; box(x - .11, SHELF.y[0] - .1, m, .02, 1.36, L + .1, '#8a6a4a', { kind: 1 }); box(x, SHELF.y[2] + .4, m, .24, .035, L + .1, S.wood); for (const z of [SHELF.z0 - .05, SHELF.z1 + .05]) box(x, SHELF.y[0] - .1, z, .24, 1.36, .035, S.wood);
  for (const y of SHELF.y) box(x, y - .035, m, .24, .035, L + .08, S.wood); box(x + .08, SHELF.y[2] + .375, m, .03, .02, L - .1, '#ffdca4', { glow: 1.3 });
  all.forEach((t, i) => { const row = 2 - (i / SHELF.per | 0), y = SHELF.y[row], z = SHELF.z1 - (i % SHELF.per + .5) * L / SHELF.per; if (row < 0) return; box(x + .122, y - .03, z, .004, .024, .14, done.has(t) ? BRASS : '#6b5a3c', { kind: 0 }); if (done.has(t)) THINGS[t]?.(k, x + .01, y, z); });
}

export function createDecor({ jobs, say = () => {}, audio = null, trophies = () => [] }) {
  const S = { wall: 'cream', set: 'harbour', own: ['harbour'] }; let house = null, key = '';
  jobs.extra('decor', () => ({ ...S, own: [...S.own] }), (o) => { if (!o) return; if (WALLS[o.wall]) S.wall = o.wall; S.own = ['harbour', ...(Array.isArray(o.own) ? o.own : []).filter((k) => SETS[k] && k !== 'harbour')]; if (S.own.includes(o.set)) S.set = o.set; });
  const count = () => { const L = trophies(); return [L.filter((t) => t.done).length, L.length]; };
  /** paint and furniture as chosen, on the room that places.js built. Does nothing when nothing changed */
  function dress(R) {
    house = R; const L = trophies(), done = new Set(L.filter((t) => t.done).map((t) => t.id)), k = S.set + [...done]; R.B.repaint?.(WALLS[S.wall][0]); if (k === key && R.loose) return; key = k;
    if (R.loose) { R.group.remove(R.loose); R.loose.geometry.dispose(); } R.B.fresh(); furnish(R.B.kit, S.set, L.map((t) => t.id), done); R.loose = R.B.mesh(); R.loose.name = 'loose furniture'; R.B.fresh(); R.group.add(R.loose); R.loose.updateWorldMatrix(true, false);
  }
  const ids = ['decor', 'decor-wall', 'decor-set', 'shelf'];
  function items(menu) {
    if (menu === 'decor-wall') return { title: 'Wall colour', items: [...Object.entries(WALLS).map(([id, [, name]]) => ({ id: 'wall:' + id, label: name + (S.wall === id ? ' (now)' : ''), price: 0, disabled: S.wall === id })), { id: 'back', label: 'Back', price: 0, disabled: false }] };
    if (menu === 'decor-set') return { title: 'Furniture', items: [...Object.entries(SETS).map(([id, q]) => ({ id: 'set:' + id, label: q.name + (S.set === id ? ' (now)' : S.own.includes(id) ? ' (yours)' : ''), price: S.own.includes(id) ? 0 : q.price, disabled: S.set === id || (!S.own.includes(id) && jobs.save.money < q.price) })), { id: 'back', label: 'Back', price: 0, disabled: false }] };
    if (menu === 'shelf') { const [n, all] = count(); return { title: `Trophies: ${n} of ${all}`, items: trophies().map((t) => ({ id: t.id, label: t.done ? `${t.title}: done` : `${t.title}. ${t.note}`, price: 0, disabled: true })) }; }
    return { title: 'Decorate', items: [{ id: 'walls', label: `Wall colour: ${WALLS[S.wall][1]}`, price: 0, disabled: false }, { id: 'sets', label: `Furniture: ${SETS[S.set].name}`, price: 0, disabled: false }] };
  }
  /** returns the menu to show next, or false */
  function choose(menu, id) {
    if (id === 'walls') return 'decor-wall'; if (id === 'sets') return 'decor-set'; if (id === 'back') return 'decor'; const [kind, k] = id.split(':');
    if (kind === 'wall' && WALLS[k]) { S.wall = k; audio?.spray?.(); } else if (kind === 'set' && SETS[k]) { if (!S.own.includes(k)) { if (!jobs.spend(SETS[k].price)) return false; S.own.push(k); audio?.cash?.(); say(`${SETS[k].name} furniture. $${SETS[k].price}`, 'good'); } S.set = k; } else return false;
    if (house) dress(house); return menu;
  }
  return { S, dress, items, choose, count, has: (m) => ids.includes(m) };
}
