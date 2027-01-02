// STYLEKIT - what a kind of building (styles.js) has in front of it: iron railings along the pavement, a stoop or a porch at the door, balconies.
// Boxes in the same squeezed near blocks as the awnings: no draw of their own, gone when you are far away.
const IRON = [.018, .02, .022], PALE = [.60, .57, .50], STEP = [.24, .17, .13];

/** one street wall of a house that has a kind. box(along, up, out, width, height, depth (below zero: a thin bar, boxes.js), colour, front edge drop); doors: metres from the middle of the wall
 *  col: the wall's colour; low: the house is one sheet from the ground to the roof; top: its height; fh: floor height; r(k): a number of its own */
export function frontage(box, { kind, L, doors, col, trim, low, shops, top, fh, r }) {
  const half = L / 2;
  if (kind.rail && !shops) {      // area railings, open at the door
    let from = -half + .15; const gaps = [...doors].sort((a, b) => a - b);
    for (const d of [...gaps, null]) { const to = d === null ? half - .15 : d - .95, w = to - from;
      if (w > .5) { const u = from + w / 2, n = Math.min(24, Math.max(1, Math.round(w / .8))); for (const y of [.14, .98]) box(u, y, .92, w, .045, -.045, IRON); for (let k = 0; k <= n; k++) box(from + w * k / n, 0, .92, .04, 1.14, -.04, IRON); }
      if (d !== null) from = d + .95; }
  }
  for (const d of doors) {
    if (kind.stoop) { box(d, 0, .48, 1.7, .11, .96, STEP); box(d, .11, .26, 1.5, .11, .52, STEP); for (const s of [-1, 1]) { box(d + s * .86, 0, .56, .16, .95, 1.12, col, .42); box(d + s * .86, .95, .56, .07, .05, 1.14, IRON, .42); } }
    if (kind.porch) { for (const s of [-1, 1]) { box(d + s * .88, 0, .78, .22, 2.86, .22, PALE); box(d + s * .88, 0, .78, .32, .22, .32, PALE); } box(d, 2.86, .48, 2.2, .3, .98, PALE); box(d, 3.16, .52, 2.36, .08, 1.08, trim); }
  }
  if (!kind.balcony || L < 3.6 || (low && shops)) return;
  const solid = kind.balconyKind === 'solid', base = low ? fh : 4.6;
  for (let f = 0; f < 5; f++) {
    const y = base + f * fh; if (y + 1.6 > top) break; if (r(f) > kind.balcony || (kind.porch && f)) continue;
    const w = solid ? Math.min(L - .5, 2.2 + r(f + 9) * 2.6) : L - .5, u = solid ? (r(f + 17) - .5) * (L - w - .4) : 0, d = solid ? 1.05 : .72;
    box(u, y - .14, d / 2, w, .14, d, trim);
    if (solid) { const paint = r(31) < .5 ? col : trim; box(u, y, d - .06, w, .92, .11, paint); for (const s of [-1, 1]) box(u + s * (w / 2 - .055), y, (d - .11) / 2, .11, .92, d - .11, paint); box(u, y + .92, d - .06, w + .04, .05, .15, IRON); }
    else { box(u, y + .9, d - .03, w, .05, -.05, IRON); box(u, y + .08, d - .03, w, .035, -.035, IRON); const n = Math.min(30, Math.round(w / .42)); for (let k = 0; k <= n; k++) box(u - w / 2 + w * k / n, y, d - .03, .028, .92, -.028, IRON); }
  }
}
