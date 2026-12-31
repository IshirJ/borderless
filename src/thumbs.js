// THUMBS - two thumbs, many controls. A finger that holds a button can still do something else:
//  - drag from any held button and the view turns (not from Gas and Brake, where sliding means something else)
//  - slide from Gas onto Boost and both are on; Boost by itself also gives gas. Slide from Gas to Brake while turning and the car drifts
//  - tap Gas twice (Boost in the air) and it stays on until you tap it again or brake
//  - the left stick drives too: up is gas, down is brake, and pushed past its edge it is boost
export function createThumbs({ $, touch, look, state, onFire, stick, onStick }) {
  const KEYS = { gas: 'gas', brake: 'brake', jump: 'jump', hand: 'hand', fast: 'fast', down: 'down', fire: 'fire' }, PEDALS = new Set(['gas', 'brake', 'hand', 'fast']);
  const fingers = new Map(), locks = new Set(), lastTap = {}, el = {}; for (const id in KEYS) el[id] = $(id);
  let firing = false;
  const shown = (b) => b && b.offsetParent !== null, driving = () => { const s = state(); return s === 'car'; };
  /** the button under a finger, with some slack round it so a thumb need not be exact */
  function under(x, y) { let best = null, bd = 1e9; for (const id in el) { const b = el[id]; if (!shown(b)) continue; const r = b.getBoundingClientRect(), d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) - r.width / 2; if (d < 12 && d < bd) { bd = d; best = id; } } return best; }
  function sync() {
    const on = new Set(locks), car = driving();
    for (const f of fingers.values()) { if (!f.from) continue; if (car && PEDALS.has(f.from)) { const o = f.over; if (f.from === 'gas' && o !== 'brake') on.add('gas'); if (o) on.add(o); else on.add(f.from); } else on.add(f.from); }
    if (car && on.has('fast')) on.add('gas'); if (on.has('brake')) { on.delete('gas'); if (car) on.delete('fast'); }
    for (const id in KEYS) { if (id !== 'fire') touch[KEYS[id]] = on.has(id); el[id]?.classList.toggle('down', on.has(id)); el[id]?.classList.toggle('locked', locks.has(id)); }
    if (on.has('fire') !== firing) { firing = on.has('fire'); onFire(firing); }
  }
  const lockable = (id) => id === 'gas' || id === 'fast' && state() === 'fly';
  for (const id in el) el[id]?.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const now = performance.now(), twice = now - (lastTap[id] || -1e9) < 330; lastTap[id] = now;
    if (id === 'brake' || id === 'down') locks.clear(); else if (locks.has(id)) { locks.delete(id); lastTap[id] = -1e9; } else if (twice && lockable(id)) { locks.add(id); navigator.vibrate?.(12); }
    fingers.set(e.pointerId, { from: id, over: id, x: e.clientX, y: e.clientY, far: 0 }); sync();
  });
  // power buttons keep their own press; here they only learn to turn the view
  addEventListener('pointerdown', (e) => { if (e.target.closest?.('#suitPad,[data-look]')) fingers.set(e.pointerId, { from: null, over: null, x: e.clientX, y: e.clientY, far: 0 }); }, true);
  addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.far += Math.hypot(dx, dy);
    if (driving() && PEDALS.has(f.from)) { const o = under(f.x, f.y); if (o !== f.over && (o === null || PEDALS.has(o))) { f.over = o; sync(); } }
    else if (f.far > 7 && e.pointerType !== 'mouse') look(dx, dy, .0052); });
  const lift = (e) => { if (fingers.delete(e.pointerId)) sync(); }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift);

  // the stick floats: it answers where the thumb lands and follows a thumb that runs away from it
  let id = null, cx = 0, cy = 0; const R = 48;
  const move = (e) => { let x = (e.clientX - cx) / R, y = (e.clientY - cy) / R; const l = Math.hypot(x, y); touch.over = l > 1.45; stick.classList.toggle('over', touch.over); if (l > 2.4) { cx += (x - x / l * 2.4) * R; cy += (y - y / l * 2.4) * R; } if (l > 1) { x /= l; y /= l; } touch.stickX = x; touch.stickY = y; onStick(x, y); };
  stick.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; try { stick.setPointerCapture(id); } catch { /* finger already gone */ } move(e); });
  addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; touch.stickX = touch.stickY = 0; touch.over = false; stick.classList.remove('over'); onStick(0, 0); }; addEventListener('pointerup', end); addEventListener('pointercancel', end);

  return { locks, fingers, clear() { fingers.clear(); locks.clear(); id = null; touch.over = false; stick.classList.remove('over'); onStick(0, 0); sync(); },
    /** leaving a car or landing lets go of whatever was locked */
    unlock() { if (locks.size) { locks.clear(); sync(); } } };
}
