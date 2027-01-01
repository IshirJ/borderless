// DOUBLES - the handful of crowd people nearest to you are played by the real, fully modelled ones. One of each body, built one at a time on arrival;
// they take the place, the clothes and the movement of a light person, and hand it back when you move on.
import * as THREE from 'three';
import { createPedestrian, loaded } from './people.js';

const TAU = Math.PI * 2, smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const mirror = (a) => a.map((v, i) => (i % 3 === 0 ? -v : v)), UP = [-.12, .5, .12, -1, 0, .1, 0, 1, .12, 1, 0, .1], UP_L = mirror(UP), FILM = [.13, .06, .4, -.7, -1, 0, 0, 1, .1, -1, 0, 0], FILM_L = mirror(FILM), KNEE = [.03, -.41, .27, -.7, -.3, -.5, .1, -.35, 1, 1, .1, 0], KNEE_L = mirror(KNEE), CLAP = [.16, -.14, .33, -.8, -.9, 0, .25, .85, .45, .2, .2, -1], CLAP_L = mirror(CLAP), SIDE = [-.5, .2, .12, -.4, -1, 0, -.4, 1, .1, .6, .5, .5], WORK = [.06, -.38, .42, -.9, -.5, 0, .1, -.3, 1, .6, .6, 0], WORK_L = mirror(WORK);
const BODIES = ['ped1', 'ped0', 'ped5', 'ped4', 'ped10', 'ped8'], IN = 7.5, OUT = 9.5;

export function createDoubles({ group, crowd, mobile }) {
  const list = [], found = [], tmp = new Float32Array(12), v1 = new THREE.Vector3(), up = (p, dy, dx = 0, dz = 0) => { for (let i = 0; i < 12; i++) tmp[i] = p[i]; tmp[0] += dx; tmp[1] += dy; tmp[2] += dz; return tmp; }; let made = 0, due = 0, alive = true;
  /** one more body: called until it says there are enough */
  function more() {
    if (made >= (mobile ? 4 : BODIES.length) || !loaded.people || !alive) return false; const body = BODIES[made++], w = createPedestrian(loaded.people, made, { who: { body, size: [1, 1], top: '#888888', legs: '#333333' } }); w.object3D.visible = false; w.object3D.name = 'race double'; group.add(w.object3D); w.busy = true;
    let look = null; w.object3D.traverse((o) => { if (o.isSkinnedMesh && o.material.userData.dye) look = o.material.userData.dye; }); const d = { w, body, look, i: -1, p: null, e: 0, t: 0, seat: 0, clip: '', wild: '' }; w.poser = (dt, o) => pose(d, o); list.push(d); return true;
  }
  function pose(d, o) {
    const act = d.p?.act, e = d.e, b = d.t; d.seat = act === 'sit' || act === 'sitclap' ? 1 - e : 0; const s = d.seat;
    if (s > .003) { o.drop(0, -.385 * s, 0); o.bend('Pelvis', 1, 0, 0, -.12 * s); o.bend('Neck', 0, 1, 0, Math.sin(b * 1.1) * .3 * s); o.foot(0, o.at(.12, .09, .42, v1), 0, s, .2); o.foot(1, o.at(-.12, .09, .37, v1), 0, s, .2); if (act === 'sit') { o.armTo(0, KNEE_L, s); o.armTo(1, KNEE, s); } }
    if (act === 'work') { o.drop(0, -.1, -.1); o.bend('Spine1', 1, 0, 0, .5); const q = Math.sin(b * 2.4); o.armTo(1, up(WORK, q * .05, q * .05), 1); o.armTo(0, up(WORK_L, -q * .04, q * .03), 1); }
    const go = (a, k) => { if (k < .003) return; if (a === 'cheer') { const q = Math.sin(b * 10), r = Math.sin(b * 10 + 1.1); o.armTo(1, up(UP, q * .07), k); o.armTo(0, up(UP_L, r * .07), k); o.bend('Spine1', 0, 0, 1, Math.sin(b * 5) * .09 * k); } else if (a === 'wave') { o.armTo(1, up(UP, -.03, Math.sin(b * 5.7) * .1), k); o.bend('R_Forearm', 0, 0, 1, Math.sin(b * 5.7) * .35 * k); } else if (a === 'clap' || a === 'sitclap') { const q = (1 - Math.cos(b * 12.5)) * .07; o.armTo(1, up(CLAP, a === 'clap' ? .06 : 0, -q), k); o.armTo(0, up(CLAP_L, a === 'clap' ? .06 : 0, q), k); } else if (a === 'film') { o.armTo(1, up(FILM, Math.sin(b * 1.8) * .012), k); o.armTo(0, up(FILM_L, Math.sin(b * 1.8) * .012), k); } else if (a === 'flag') { o.armTo(1, up(SIDE, Math.cos(b * 3.9) * .16 + .12, Math.sin(b * 3.9) * .24 + .2, .16), k); } };
    go(act, 1 - e); go(d.wild, e);
  }
  function let_(d) { if (d.i < 0) return; crowd.hide(d.i, false); d.i = -1; d.p = null; d.w.object3D.visible = false; }
  function take(d, i) { const p = crowd.person(i), l = crowd.colours(i); d.i = i; d.p = p; d.wild = p.wild; d.e = crowd.excite(i); d.h = null; if (d.look) { d.look.pTop.value.copy(l.top); d.look.pLegs.value.copy(l.legs); } const talk = p.act === 'talk' || p.act === 'listen' || p.act === 'phone' || p.act === 'idle'; d.w.busy = !talk; crowd.hide(i, true); d.w.object3D.visible = true; d.w.object3D.scale.setScalar(crowd.tall(i)); d.fresh = true; }
  function update(dt, camera) {
    const c = camera.position; if ((due -= dt) < 0) { due = .2; crowd.around(c.x, c.z, OUT, found); found.sort((a, b) => a[0] - b[0]); for (const d of list) if (d.i >= 0 && !found.some((f) => f[1] === d.i)) let_(d); for (const [r, i] of found) { if (r > IN) break; const id = crowd.person(i).body, d = list.find((q) => q.body === id); if (!d || d.i === i) continue; if (d.i >= 0) { const was = found.find((f) => f[1] === d.i); if (was && was[0] < r + 1.5) continue; let_(d); } if (!list.some((q) => q.i === i)) take(d, i); } }
    for (const d of list) { if (d.i < 0) continue; const p = d.p, o = d.w.object3D, q = crowd.where(d.i); d.t += dt; d.e = p.wild ? crowd.excite(d.i) : 0; let h = crowd.heading(d.i, d.e), x = q.x, z = q.z; if (p.act === 'sit' || p.act === 'sitclap') { x += Math.sin(p.h) * .26 * d.e; z += Math.cos(p.h) * .26 * d.e; } o.position.y = p.y; d.w.under = p.y; d.w.setPose(x, z, h); d.w.update(dt, p.walks ? crowd.pace(d.i) : 0, false); }
  }
  return { more, update, list, clear() { for (const d of list) let_(d); }, dispose() { alive = false; for (const d of list) { let_(d); d.w.object3D.removeFromParent(); d.w.object3D.traverse((o) => { if (o.isSkinnedMesh) { o.skeleton.dispose(); o.material.dispose?.(); } }); } list.length = 0; } };
}
