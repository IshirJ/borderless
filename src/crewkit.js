// CREWKIT - what your crew wears: three original fighting outfits, light boost armour, and the weapon slung on the back.
// Every outfit is cut once from the wearer's own body into one packed skinned mesh on the material all gear shares: no pictures, one draw call.
import * as THREE from 'three';
import { tailor, weaponMesh } from './people.js';

const { rigid, pillow, readBody, clothes, strap, helmet, fitHead, wpos, POLISHED, SATIN } = tailor;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

/** each person's own colours: cloth, second cloth, trousers, plates, accent, lens */
export const COLOURS = {
  odile: { cloth: '#20272b', second: '#39464a', legs: '#15191c', plate: '#59656a', accent: '#2fb3a4', lens: '#0c4a48' },
  bram: { cloth: '#2b2a2b', second: '#4a4038', legs: '#1f1f21', plate: '#8a4422', accent: '#f0a63a', lens: '#2a1206' },
  teo: { cloth: '#1d2c3a', second: '#c4b28c', legs: '#2a3138', plate: '#c9bfa6', accent: '#e4573d', lens: '#4a120c' },
};
export const OUTFITS = {
  coat: { name: 'Long coat', note: 'High collar, long tails, dark lenses.' },
  plate: { name: 'Armoured jacket', note: 'Helmet with visor, shoulder and shin plates.' },
  field: { name: 'Field vest', note: 'Plate vest, pouches, scarf and goggles.' },
  street: { name: 'Street clothes', note: 'What they wear on a day off.' },
};

export function cut(kind, id) {
  const C = COLOURS[id] || COLOURS.odile;
  return (b, cloth, B, heads) => {
    const body = readBody(cloth), at = (n) => wpos(B['Bip01_' + n], new THREE.Vector3()), waist = at('Spine').y + 0.035, chest = at('Spine2'), neck = at('Neck').y, sh = Math.abs(at('L_UpperArm').x), hip = at('Pelvis');
    let front = -1e9, back = 1e9, side = 0; for (const p of body.verts) if (p.trunk > 0.6 && Math.abs(p.at.y - waist - 0.1) < 0.08) { if (Math.abs(p.at.x) < 0.08) { front = Math.max(front, p.at.z); back = Math.min(back, p.at.z); } side = Math.max(side, Math.abs(p.at.x)); }
    // a shell on a limb: long axis along the bone, face turned outwards
    const Y = new THREE.Vector3(), Z = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4();
    function limb(bone, a, c, t, geo, colour, uv, face, off) {
      const p = at(a), q = at(c); Y.copy(q).sub(p).normalize(); Z.copy(face); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z); M.makeBasis(X, Y, Z).setPosition(p.lerp(q, t).addScaledVector(Z, off)); rigid(b, cloth, B, 'Bip01_' + bone)(geo.applyMatrix4(M), colour, uv);
    }
    const out = (s) => new THREE.Vector3(s === 'L' ? 0.75 : -0.75, 0.65, 0.05), FRONT = new THREE.Vector3(0, 0, 1), BACK = new THREE.Vector3(0, 0, -1), sign = (s) => Math.sign(at(s + '_UpperArm').x);
    const shell = (w, l, d) => pillow(w, l, d, 0.27);
    function shoulders(colour, k = 1) { for (const s of ['L', 'R']) { const f = out(s); f.x = Math.abs(f.x) * sign(s); limb(s + '_UpperArm', s + '_UpperArm', s + '_Forearm', 0.12, shell(0.16 * k, 0.17 * k, 0.06), colour, SATIN, f, 0.055); limb(s + '_UpperArm', s + '_UpperArm', s + '_Forearm', 0.42, shell(0.135 * k, 0.12 * k, 0.045), shade(colour, 0.8), SATIN, f, 0.05); limb(s + '_UpperArm', s + '_UpperArm', s + '_Forearm', 0.12, shell(0.03, 0.12 * k, 0.012), C.accent, SATIN, f, 0.087); } }
    function forearms(colour) { for (const s of ['L', 'R']) { const f = out(s); f.x = Math.abs(f.x) * sign(s); limb(s + '_Forearm', s + '_Forearm', s + '_Hand', 0.5, shell(0.095, 0.2, 0.045), colour, SATIN, f, 0.036); limb(s + '_Forearm', s + '_Forearm', s + '_Hand', 0.02, shell(0.09, 0.09, 0.05), shade(colour, 0.7), SATIN, f, 0.04); } }
    function shins(colour) { for (const s of ['L', 'R']) { limb(s + '_Calf', s + '_Calf', s + '_Foot', 0.0, shell(0.125, 0.14, 0.07), shade(colour, 0.78), SATIN, FRONT, 0.085); limb(s + '_Calf', s + '_Calf', s + '_Foot', 0.5, shell(0.13, 0.27, 0.06), colour, SATIN, FRONT, 0.086); limb(s + '_Calf', s + '_Calf', s + '_Foot', 0.5, shell(0.02, 0.2, 0.012), C.accent, SATIN, FRONT, 0.117); } }
    function thigh(s, colour) {      // holster with the butt of a pistol showing, on two straps
      const p = at(s + '_Thigh'), k = Math.sign(p.x), add = rigid(b, cloth, B, `Bip01_${s}_Thigh`), y = p.y - 0.19; let r = 0; for (const v of body.verts) if (v.leg > 0.5 && v.at.x * k > 0 && Math.abs(v.at.y - y) < 0.05) r = Math.max(r, v.at.x * k); r += 0.026;
      add(pillow(0.036, 0.17, 0.085, 0.3).translate(k * r, y, p.z), colour); add(pillow(0.03, 0.05, 0.055, 0.3).rotateX(0.35).translate(k * (r + 0.004), y + 0.1, p.z - 0.022), '#101113'); for (const h of [0.04, -0.06]) b.patch(body, [(v) => v.leg - 0.5, (v) => v.at.x * k, (v) => v.at.y - y - h + 0.013, (v) => y + h + 0.013 - v.at.y], 0.021, shade(colour, 0.7));
    }
    function scarf(colour) {      // wound twice round the neck, one end hanging in front
      const c = at('Neck'), add = rigid(b, cloth, B, 'Bip01_Neck'); for (const [y, r, t, a] of [[-0.012, 0.082, 0.03, 0.22], [0.022, 0.076, 0.026, -0.12]]) add(new THREE.TorusGeometry(r, t, 8, 22).rotateX(Math.PI / 2).scale(1, 0.85, 1.08).rotateX(a * 0.6).translate(0, c.y + y, c.z + 0.016), y < 0 ? colour : shade(colour, 0.85));
      const top = rigid(b, cloth, B, 'Bip01_Spine2'); top(pillow(0.075, 0.22, 0.02, 0.5).rotateZ(-0.12).rotateX(-0.1).translate(0.05, c.y - 0.15, front + 0.045), colour);
    }
    function lenses(colour, goggles) {      // one curved piece across both eyes
      const l = at('LEye'), r = at('REye'), y = (l.y + r.y) / 2 + (goggles ? 0 : 0.001), z = (l.z + r.z) / 2, add = rigid(b, cloth, B, 'Bip01_Head'), R = 0.076, arc = goggles ? 1.0 : 1.12, h = goggles ? 0.05 : 0.036;
      const band = (rad, hh, a, dz) => new THREE.CylinderGeometry(rad, rad * 0.97, hh, 26, 1, true, -a, 2 * a).scale(1, 1, 1.05).translate((l.x + r.x) / 2, y, z - R + 0.036 + dz); add(band(R + 0.004, h, arc, 0), colour, POLISHED); add(band(R + 0.006, 0.008, arc + 0.02, 0).translate(0, h / 2, 0), '#101214', SATIN); add(band(R + 0.006, 0.006, arc + 0.02, 0).translate(0, -h / 2, 0), '#101214', SATIN);
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.004, 0.011, 0.085).rotateY(s * 0.03).translate((l.x + r.x) / 2 + s * 0.074, y + 0.006, z - 0.066), '#101214', SATIN);
    }
    if (kind === 'coat') {
      clothes(b, cloth, B, { jacket: C.cloth, long: true, closed: true, trousers: C.legs, boots: '#1a1715', gloves: '#141516' });
      // the tails: a skirt of cloth from the waist to below the knee, open in front, each half carried by its own leg
      const bones = cloth.skeleton.bones, idx = (n) => bones.indexOf(B['Bip01_' + n]), Lt = idx('L_Thigh'), Rt = idx('R_Thigh'), P = idx('Pelvis'), left = Math.sign(at('L_Thigh').x), top = waist - 0.1, low = at('L_Calf').y - 0.13, N = 34, H = 12, gap = 0.3, cz = (front + back) / 2;
      const toGeo = tailor.toGeo(cloth, B, 'Bip01_Pelvis'), pt = (i, j, o) => { const a = gap + (i / N) * (Math.PI * 2 - 2 * gap), t = j / H, fold = 1 + 0.035 * Math.sin(a * 9) * t, rx = lerp(side + 0.05, side + 0.1, t) * fold, rz = lerp((front - back) / 2 + 0.05, (front - back) / 2 + 0.1, t) * fold; return o.set(Math.sin(a) * rx, lerp(top, low + 0.03 * Math.cos(a), t), cz + Math.cos(a) * rz); };
      const grid = [], A = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(); for (let j = 0; j <= H; j++) for (let i = 0; i <= N; i++) { const p = pt(i, j, new THREE.Vector3()), n = pt(i + 0.5, j, A).clone().sub(pt(i - 0.5, j, D)).cross(pt(i, j + 0.5, A).sub(pt(i, j - 0.5, E))).normalize(); if (n.x * p.x + n.z * (p.z - cz) < 0) n.negate(); const t = j / H, leg = 0.8 * smooth(0.05, 0.75, t), s = smooth(-0.09, 0.09, p.x * left); grid.push({ g: p.applyMatrix4(toGeo), n: n.transformDirection(toGeo), w: new Map([[P, 1 - leg], [Lt, leg * s], [Rt, leg * (1 - s)]]), edge: i === 0 || i === N || j === H, t }); }
      const put = (q, k) => b.push(q.g, q.n, q.edge ? C.accent : k > 0.94 ? shade(C.cloth, 0.8) : C.cloth, null, q.w, 0.7 + 0.3 * q.t); for (let j = 0; j < H; j++) for (let i = 0; i < N; i++) { const q = [grid[j * (N + 1) + i], grid[j * (N + 1) + i + 1], grid[(j + 1) * (N + 1) + i], grid[(j + 1) * (N + 1) + i + 1]]; for (const k of [0, 2, 1, 1, 2, 3]) { const e = q[k].edge; q[k].edge = e && (q[0].edge && q[2].edge && i === 0 || q[1].edge && q[3].edge && i === N - 1 || j === H - 1); put(q[k], j / H); q[k].edge = e; } }
      // the collar stands up round the back of the neck
      const c = at('Neck'), add = rigid(b, cloth, B, 'Bip01_Spine2'); for (const [r, col, h] of [[0.106, C.cloth, 0.105], [0.099, C.accent, 0.1]]) add(new THREE.CylinderGeometry(r * 1.12, r, h, 26, 1, true, 0.62, Math.PI * 2 - 1.24).scale(1, 1, 1.02).translate(0, c.y + 0.01, c.z + 0.006), col);
      b.patch(body, [(p) => p.trunk - 0.35, (p) => p.at.y - waist + 0.012, (p) => waist + 0.038 - p.at.y], 0.052, '#17130f'); rigid(b, cloth, B, 'Bip01_Spine')(pillow(0.06, 0.05, 0.02, 0.25).translate(0, waist + 0.012, front + 0.055), '#9aa2a4', SATIN);
      for (const x of [-0.13, 0.13]) rigid(b, cloth, B, 'Bip01_Spine')(pillow(0.06, 0.085, 0.045, 0.3).rotateY(x * 2.6).translate(x, waist - 0.005, front + 0.03), '#241d17');
      for (const s of ['L', 'R']) { const f = out(s); f.x = Math.abs(f.x) * sign(s); limb(s + '_UpperArm', s + '_UpperArm', s + '_Forearm', 0.1, shell(0.13, 0.11, 0.03), C.plate, SATIN, f, 0.052); limb(s + '_Forearm', s + '_Forearm', s + '_Hand', 0.72, shell(0.1, 0.03, 0.03), C.accent, SATIN, f, 0.034); }
      strap(b, body, -sh * 0.62, neck - 0.01, side - 0.02, waist + 0.06, 0.036, '#17130f'); thigh('R', '#1b1815'); lenses(C.lens, false);
      return null;
    }
    if (kind === 'plate') {
      clothes(b, cloth, B, { jacket: C.cloth, closed: true, trousers: C.legs, boots: '#1c1a19', gloves: '#1a1a1b', vest: C.second }); shoulders(C.plate, 1.12); forearms(C.plate); shins(C.plate);
      const add = rigid(b, cloth, B, 'Bip01_Spine2'); add(shell(0.27, 0.17, 0.045).translate(0, chest.y + 0.045, front + 0.022), C.plate, SATIN); add(shell(0.034, 0.13, 0.014).translate(-0.085, chest.y + 0.045, front + 0.046), C.accent, SATIN);
      // shells for the shotgun across the chest
      strap(b, body, -sh * 0.62, neck - 0.01, side - 0.01, waist + 0.03, 0.05, '#2a1f16'); const mid = rigid(b, cloth, B, 'Bip01_Spine1'); for (let i = 0; i < 5; i++) { const t = 0.6 + i * 0.085, x = lerp(-sh * 0.62, side - 0.01, t), y = lerp(neck - 0.01, waist + 0.03, t); mid(new THREE.CylinderGeometry(0.0105, 0.0105, 0.055, 9).rotateZ(0.75).translate(x, y, front + 0.055 - Math.abs(x) * 0.25), '#a3271b', SATIN); mid(new THREE.CylinderGeometry(0.0112, 0.0112, 0.014, 9).rotateZ(0.75).translate(x + 0.017, y - 0.018, front + 0.055 - Math.abs(x) * 0.25), '#c79a4a', SATIN); }
      thigh('R', '#241f1b');
      const head = heads.find((m) => m.material.userData.skin), fit = fitHead(head, B); helmet(b, cloth, B, fit, null, C.plate); const add2 = rigid(b, cloth, B, 'Bip01_Head'), eye = (at('LEye').y + at('REye').y) / 2, r = fit.r[0] + 0.03;      // a wide visor hung from the rim, down over the eyes, and a ridge along the crown
      const a = 1.25, v = new THREE.CylinderGeometry(r * 0.98, r * 0.9, 0.105, 30, 3, true, -a, 2 * a).scale(0.95, 1, 1.06); add2(v.translate(0, eye + 0.004, fit.cz + 0.004), C.lens, POLISHED); add2(new THREE.CylinderGeometry(r * 0.905, r * 0.9, 0.012, 30, 1, true, -a, 2 * a).scale(0.96, 1, 1.07).translate(0, eye - 0.05, fit.cz + 0.004), C.accent, SATIN);
      for (const s of [-1, 1]) add2(new THREE.CylinderGeometry(0.03, 0.034, 0.02, 14).rotateZ(Math.PI / 2).translate(s * (fit.r[8] + 0.022), eye + 0.025, fit.cz), shade(C.plate, 0.6), SATIN); add2(pillow(0.022, 0.03, 0.17, 0.5).translate(0, fit.y0 + fit.height + 0.022, fit.cz - 0.02), C.accent, SATIN);
      return { fit };
    }
    if (kind === 'field') {
      clothes(b, cloth, B, { jacket: C.cloth, closed: true, trousers: C.legs, boots: '#4a3a28', gloves: '#23262a', vest: C.second, pads: '#33383c' }); shoulders(C.plate, 0.86); scarf(C.accent); thigh('R', '#3a3226'); thigh('L', '#3a3226'); lenses(C.lens, true);
      for (const s of ['L', 'R']) { const f = out(s); f.x = Math.abs(f.x) * sign(s); limb(s + '_Forearm', s + '_Forearm', s + '_Hand', 0.55, shell(0.09, 0.13, 0.04), '#2b3034', SATIN, f, 0.034); }
      const e = rigid(b, cloth, B, 'Bip01_Head'), l = at('LEye'), hz = l.z - 0.075; for (const s of [-1, 1]) e(new THREE.CylinderGeometry(0.031, 0.034, 0.026, 14).rotateZ(Math.PI / 2).translate(s * 0.084, l.y - 0.012, hz), '#23282c', SATIN); e(new THREE.TorusGeometry(0.098, 0.007, 6, 20, Math.PI).translate(0, l.y - 0.004, hz).scale(0.92, 1, 1), '#23282c', SATIN); e(new THREE.CylinderGeometry(0.003, 0.003, 0.085, 6).rotateX(Math.PI / 2 - 0.25).translate(0.08, l.y - 0.05, hz + 0.045), '#23282c', SATIN);
      return null;
    }
    if (kind === 'boost') {      // over whatever they wear: light shells, jets on the calves and the hips
      const col = C.plate; forearms(col); for (const s of ['L', 'R']) {
        const f = out(s); f.x = Math.abs(f.x) * sign(s); limb(s + '_UpperArm', s + '_UpperArm', s + '_Forearm', 0.16, shell(0.185, 0.2, 0.05), col, SATIN, f, 0.082); limb(s + '_UpperArm', s + '_UpperArm', s + '_Forearm', 0.16, shell(0.028, 0.17, 0.012), C.accent, SATIN, f, 0.111);
        limb(s + '_Calf', s + '_Calf', s + '_Foot', 0.45, shell(0.145, 0.31, 0.065), col, SATIN, FRONT, 0.1); limb(s + '_Calf', s + '_Calf', s + '_Foot', 0.45, shell(0.024, 0.24, 0.012), C.accent, SATIN, FRONT, 0.134); limb(s + '_Calf', s + '_Calf', s + '_Foot', 0.4, shell(0.1, 0.22, 0.085), shade(col, 0.5), SATIN, BACK, 0.085); for (const x of [-0.026, 0.026]) { const n = new THREE.CylinderGeometry(0.018, 0.024, 0.06, 12, 1, true).translate(x, 0.14, 0); limb(s + '_Calf', s + '_Calf', s + '_Foot', 0.4, n, '#1a1c1e', SATIN, BACK, 0.09); }
        const p = at(s + '_Thigh'), k = Math.sign(p.x), h = rigid(b, cloth, B, 'Bip01_Pelvis'); h(shell(0.05, 0.15, 0.12).rotateZ(k * 0.12).translate(k * (side + 0.075), hip.y + 0.02, hip.z - 0.05), col, SATIN); h(new THREE.CylinderGeometry(0.026, 0.034, 0.07, 14, 1, true).translate(k * (side + 0.085), hip.y - 0.085, hip.z - 0.06), '#1a1c1e', SATIN);
      }
      const add = rigid(b, cloth, B, 'Bip01_Spine2'); add(shell(0.25, 0.15, 0.05).translate(0, chest.y + 0.045, front + 0.085), col, SATIN); add(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 20).rotateX(Math.PI / 2).translate(0, chest.y + 0.045, front + 0.11), C.accent, SATIN);
      return null;
    }
    return null;
  };
}

/** a weapon hung across the back, or null. Shares the shapes and materials of the ones in the hand. */
export function sling(w, kind, thick) {
  if (w.slung) { w.slung.removeFromParent(); w.slung = null; } if (!kind || kind === 'grenade' || kind === 'molotov' || kind === 'pistol') return; const spine = w.joints.Bip01_Spine2, m = weaponMesh(kind), at = w.straight('Spine2');
  // barrel up over the left shoulder, lying flat: the gun's width points away from the back
  const z = new THREE.Vector3(0.5, 0.86, 0).normalize(), x = new THREE.Vector3(0, 0, -1), y = new THREE.Vector3().crossVectors(z, x), M = new THREE.Matrix4().makeBasis(x, y, z), tube = kind === 'launcher', c = new THREE.Vector3(0, tube ? 0.135 : 0.04, tube ? -0.08 : kind === 'smg' ? 0.03 : 0.12).applyMatrix4(M);
  M.setPosition(-c.x + 0.01, at.p.y - 0.04 - c.y, at.back - thick - (tube ? 0.055 : 0.02) - c.z); M.premultiply(at.inv); M.decompose(m.position, m.quaternion, m.scale); spine.add(m); w.slung = m; return m;
}
