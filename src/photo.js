// PHOTO - the world stands still and the camera is yours: move, turn, zoom, change the hour, pick a filter, hide the buttons, keep the picture.
import * as THREE from 'three';
const T = { speed: 5, fast: 3, reach: 45, fov: [18, 95], look: .0042, touch: .0052, turn: 1.7, near: .3, stick: 56 };
const FILTERS = ['Plain', 'Warm film', 'Black and white', 'Cold water'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** k: canvas, camera, game, player, city, places, fxLook, weather, audio, say, may() (allowed now?), subject() ({x,y,z}), changed(on), pad */
export function createPhoto(k) {
  const { canvas, camera, game, player, city, places, fxLook, audio, say, pad } = k, F = fxLook.state;
  const S = { on: false, yaw: 0, pitch: 0, fov: 60, filter: 0, hidden: false, up: 0, mx: 0, mz: 0 }, p = new THREE.Vector3(), c0 = new THREE.Vector3(), keep = {}, keys = new Set(), e = new THREE.Euler(0, 0, 0, 'YXZ'); let want = false, busy = false, waiting = null;
  const css = document.createElement('style'); css.textContent = `#photo{position:fixed;inset:0;z-index:40;display:none;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab}[data-photo] #photo{display:block}[data-photo]>*:not(#photo):not(canvas):not(#padHints):not(#toast):not(script):not(style):not(#lost){visibility:hidden!important}[data-photo] #photo *{visibility:visible}
    #photoBar{position:absolute;left:50%;translate:-50% 0;bottom:var(--sb);width:min(760px,calc(100vw - var(--sl) - var(--sr)));display:grid;grid-template-columns:1fr 1fr;gap:4px 16px;padding:8px 16px 12px;border-radius:20px;background:rgba(20,22,24,.78);color:var(--text);cursor:default}#photo.hide #photoBar,#photo.hide #photoRise{display:none}
    #photoBar label{display:flex;align-items:center;gap:12px;font-size:14px;font-weight:600;height:44px}#photoBar label output{min-width:46px;text-align:right;font-family:var(--mono);font-weight:500}#photoBar input{flex:1;min-width:0;height:44px;margin:0;accent-color:var(--accent);background:none}
    #photoBar .row{display:flex;gap:8px;min-width:0}#photoBar .row.end{justify-content:flex-end}#photoBar button{height:44px;padding:0 14px;border-radius:999px;font-size:14px;font-weight:600;white-space:nowrap;background:rgba(243,236,224,.12);color:var(--text)}#photoBar button[aria-pressed=true]{background:var(--text);color:#14171b}#photoBar button.main{background:var(--accent);color:#14171b}#photoBar button:focus-visible{outline:3px solid var(--text);outline-offset:-3px}
    #photoRise{position:absolute;right:var(--sr);top:calc(50% - 100px);display:none;gap:8px;flex-direction:column}#photoRise button{width:56px;height:56px;border-radius:50%;font-size:20px;background:rgba(20,22,24,.6);color:var(--text)}@media (pointer:coarse){#photoRise{display:flex}}#photoTip{position:absolute;left:50%;translate:-50% 0;top:var(--st);padding:8px 16px;border-radius:999px;font-size:14px;font-weight:600;background:rgba(20,22,24,.7);color:var(--text);white-space:nowrap;transition:opacity .5s;pointer-events:none}
    #photoStick{position:absolute;width:112px;height:112px;margin:-56px;border-radius:50%;background:rgba(243,236,224,.14);display:none;pointer-events:none}#photoStick i{position:absolute;left:32px;top:32px;width:48px;height:48px;border-radius:50%;background:rgba(243,236,224,.7)}[data-photo] #padHints{bottom:auto;top:calc(var(--st) + 0px);z-index:41}[data-photo] #padHints *{visibility:visible}[data-photo].photo-bare #padHints{display:none!important}[data-photo][data-pad] #photoTip,[data-photo][data-pad] #photoRise{display:none}@media (max-width:760px){#photoBar{grid-template-columns:1fr}#photoBar .row{overflow-x:auto}}`; document.head.append(css);
  const root = document.createElement('div'); root.id = 'photo'; root.innerHTML = `<div id="photoStick"><i></i></div><div id="photoTip"></div><div id="photoRise"><button data-rise="1" aria-label="Camera up">↑</button><button data-rise="-1" aria-label="Camera down">↓</button></div><div id="photoBar"><label>Zoom<input type="range" id="photoZoom" min="${T.fov[0]}" max="${T.fov[1]}" step="1"><output></output></label><label>Hour<input type="range" id="photoHour" min="0" max="23.75" step="0.25"><output></output></label><div class="row" role="group" aria-label="Filter">${FILTERS.map((f, i) => `<button data-f="${i}">${['Plain', 'Warm', 'Mono', 'Cold'][i]}</button>`).join('')}</div><div class="row end"><button id="photoHide">Hide</button><button id="photoTake" class="main">Take picture</button><button id="photoDone">Done</button></div></div>`; document.body.append(root);
  const q = (s) => root.querySelector(s), zoom = q('#photoZoom'), hour = q('#photoHour'), tip = q('#photoTip'), stick = q('#photoStick'), coarse = () => matchMedia('(pointer:coarse)').matches;
  let tipT = 0; const hint = (t, s = 5) => { tip.textContent = t; tip.style.opacity = 1; tipT = s; };
  const clock = (h) => `${String(h | 0).padStart(2, '0')}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`;
  function show() { zoom.value = T.fov[0] + T.fov[1] - S.fov; zoom.nextSibling.textContent = `${Math.round(21.6 / Math.tan(S.fov * Math.PI / 360) / 1.8)} mm`; hour.value = k.weather.hour; hour.nextSibling.textContent = clock(k.weather.hour); for (const b of root.querySelectorAll('[data-f]')) b.setAttribute('aria-pressed', +b.dataset.f === S.filter); q('#photoTake').textContent = waiting ? 'Share it' : 'Take picture'; q('#photoTake').disabled = busy; }
  function filter(i) { S.filter = F.grade = (i + FILTERS.length) % FILTERS.length; show(); hint(FILTERS[S.filter], 1.5); }
  function setHour(h) { k.weather.pin((h + 24) % 24); show(); }
  function hide(on) { S.hidden = on; root.classList.toggle('hide', on); document.body.classList.toggle('photo-bare', on); if (on) hint(coarse() ? 'Tap to bring the buttons back' : 'Click or H to bring the buttons back', 2); else tip.style.opacity = 0; }

  function open() {
    if (S.on || !k.may()) return false; S.on = true; const inside = places()?.inside; document.exitPointerLock?.(); document.body.setAttribute('data-photo', ''); keys.clear(); S.up = S.mx = S.mz = 0; waiting = null;
    camera.updateMatrixWorld(); p.copy(camera.position); keep.p = p.clone(); keep.q = camera.quaternion.clone(); keep.fov = camera.fov; keep.seen = player.object3D.visible; keep.grade = F.grade || 0; keep.hour = k.weather.hour; const s = k.subject(); c0.set(s.x, s.y + 1, s.z); keep.in = inside ? { lo: inside.floor + T.near, hi: inside.floor + inside.ceiling - .15 } : null;
    e.setFromQuaternion(camera.quaternion); S.yaw = e.y; S.pitch = e.x; S.fov = camera.fov; if (game.mode === 'foot' && game.view === 'first') { player.setVisible(true); const h = player.state.h; p.x += Math.sin(h) * 1.6; p.z += Math.cos(h) * 1.6; S.yaw = h; S.pitch = 0; }      // you were looking out of your own eyes: step round to the front
    hour.disabled = !!inside; hide(false); show(); hint(coarse() ? 'Left thumb moves, right thumb looks, two fingers zoom' : 'WASD and Q, E move, drag looks, wheel zooms, H hides'); audio?.click?.(); k.changed(true); if (pad()) pad().taker = byPad; return true;
  }
  function close() {
    if (!S.on) return; S.on = false; document.body.removeAttribute('data-photo'); document.body.classList.remove('photo-bare'); k.weather.pin(null, keep.hour); F.grade = keep.grade; S.filter = 0; player.setVisible(keep.seen); camera.position.copy(keep.p); camera.quaternion.copy(keep.q); camera.fov = keep.fov; camera.updateProjectionMatrix(); want = false; waiting = null; fingers.clear(); stick.style.display = 'none'; if (pad()) pad().taker = null; k.changed(false);
  }

  /* ---------- the camera */
  function drive(dt, x, z, y, fast = 1) {
    const v = T.speed * fast * dt * clamp(S.fov / 60, .35, 1.2), s = Math.sin(S.yaw), c = Math.cos(S.yaw), cp = Math.cos(S.pitch), nx = p.x + (c * x - s * z * cp) * v, nz = p.z + (-s * x - c * z * cp) * v; let ny = p.y + (y + Math.sin(S.pitch) * z) * v; if (nx === p.x && nz === p.z && ny === p.y) return;
    const w = keep.in ? places().solid : city, r = keep.in || ny < 3.2 ? w.resolveCircle(nx, nz, .22) : null, ax = r ? r.x : nx, az = r ? r.z : nz; if (keep.in) ny = clamp(ny, keep.in.lo, keep.in.hi); else { ny = Math.max(ny, (city.isWater(ax, az) ? .1 : city.heightAt(ax, az)) + T.near); const roof = city.roofAt?.(ax, az) || 0; if (roof > ny) { if (roof - ny < .8) ny = roof + .05; else return; } }      // never inside a building
    if ((ax - c0.x) ** 2 + (az - c0.z) ** 2 + (ny - c0.y) ** 2 > T.reach ** 2 && (ax - c0.x) ** 2 + (az - c0.z) ** 2 + (ny - c0.y) ** 2 > p.distanceToSquared(c0)) { hint('That is as far as it goes', 1); return; } p.set(ax, ny, az);
  }
  const turn = (dx, dy, n) => { const z = n * clamp(S.fov / 60, .3, 1.2); S.yaw -= dx * z; S.pitch = clamp(S.pitch - dy * z, -1.5, 1.5); };
  const lens = (f) => { S.fov = clamp(f, ...T.fov); show(); };
  function update(dt) {
    if (!S.on) return; tipT -= dt; if (tipT <= 0) tip.style.opacity = 0; const h = (c) => (keys.has(c) ? 1 : 0); drive(dt, S.mx + h('KeyD') - h('KeyA'), -S.mz + h('KeyW') - h('KeyS'), S.up + h('KeyE') + h('Space') - h('KeyQ') - h('KeyC'), h('ShiftLeft') || h('ShiftRight') ? T.fast : 1);
    camera.position.copy(p); camera.quaternion.setFromEuler(e.set(S.pitch, S.yaw, 0)); if (camera.fov !== S.fov) { camera.fov = S.fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
  }
  function byPad(P, dt) {
    drive(dt, P.lx, -P.ly, P.rt - P.lt, 1.4); if (P.rx || P.ry) turn(P.rx * dt * T.turn, P.ry * dt * T.turn * .8, 1); if (P.on(4) || P.on(5)) lens(S.fov + (P.on(4) - P.on(5)) * dt * 34); if (P.on(14) || P.on(15)) setHour(k.weather.hour + (P.on(15) - P.on(14)) * dt * 3);
    if (P.hit(2)) filter(S.filter + 1); if (P.hit(3)) hide(!S.hidden); if (P.hit(0)) take(); if (P.hit(1) || P.hit(8) || P.hit(9)) close();
  }

  /* ---------- fingers and mouse */
  const fingers = new Map(); let gap = 0, moved = 0;
  root.addEventListener('pointerdown', (ev) => { if (ev.target.closest('#photoBar,#photoRise')) return; ev.preventDefault(); document.activeElement?.blur?.(); try { root.setPointerCapture(ev.pointerId); } catch { /* a made-up finger */ } const walk = ev.pointerType === 'touch' && ev.clientX < innerWidth * .4 && ![...fingers.values()].some((f) => f.walk); if (!fingers.size) moved = 0; fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, walk }); gap = 0; if (walk && !S.hidden) { stick.style.display = 'block'; stick.style.left = ev.clientX + 'px'; stick.style.top = ev.clientY + 'px'; stick.firstChild.style.transform = ''; } });
  root.addEventListener('pointermove', (ev) => {
    const f = fingers.get(ev.pointerId); if (!f) return; const dx = ev.clientX - f.x, dy = ev.clientY - f.y; f.x = ev.clientX; f.y = ev.clientY; moved += Math.abs(dx) + Math.abs(dy); const L = [...fingers.values()].filter((a) => !a.walk);
    if (f.walk) { const x = f.x - f.x0, y = f.y - f.y0, l = Math.hypot(x, y) || 1, m = Math.min(1, l / T.stick); S.mx = x / l * m; S.mz = y / l * m; stick.firstChild.style.transform = `translate(${S.mx * 40}px,${S.mz * 40}px)`; }
    else if (L.length > 1) { const n = Math.hypot(L[0].x - L[1].x, L[0].y - L[1].y); if (gap) lens(S.fov * gap / n); gap = n; } else turn(dx, dy, ev.pointerType === 'touch' ? T.touch : T.look);
  });
  const up = (ev) => { const f = fingers.get(ev.pointerId); if (!f) return; fingers.delete(ev.pointerId); gap = 0; if (f.walk) { S.mx = S.mz = 0; stick.style.display = 'none'; } if (ev.type === 'pointerup' && moved < 8 && !fingers.size && S.hidden) hide(false); }; root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  root.addEventListener('wheel', (ev) => { ev.preventDefault(); lens(S.fov * Math.exp(ev.deltaY * .001)); }, { passive: false });
  for (const b of root.querySelectorAll('[data-rise]')) { b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); S.up = +b.dataset.rise; try { b.setPointerCapture(ev.pointerId); } catch { /* made up */ } }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { S.up = 0; }); }
  zoom.addEventListener('input', () => lens(T.fov[0] + T.fov[1] - +zoom.value)); hour.addEventListener('input', () => setHour(+hour.value)); for (const b of root.querySelectorAll('[data-f]')) b.addEventListener('click', () => filter(+b.dataset.f)); q('#photoHide').addEventListener('click', () => hide(true)); q('#photoDone').addEventListener('click', close); q('#photoTake').addEventListener('click', take);
  // while it is open every key belongs to it
  addEventListener('keydown', (ev) => { if (!S.on) return; ev.stopImmediatePropagation(); if (ev.code === 'Space' || ev.code.startsWith('Arrow') && ev.target.tagName !== 'INPUT') ev.preventDefault(); if (ev.repeat) return; keys.add(ev.code); if (ev.code === 'Escape' || ev.code === 'KeyI') close(); else if (ev.code === 'KeyH') hide(!S.hidden); else if (ev.code === 'KeyF') filter(S.filter + 1); else if (ev.code === 'Enter' && ev.target.tagName !== 'BUTTON') take(); }, true);
  addEventListener('keyup', (ev) => { keys.delete(ev.code); if (S.on) ev.stopImmediatePropagation(); }, true); addEventListener('blur', () => { keys.clear(); S.mx = S.mz = S.up = 0; });

  /* ---------- the picture */
  function take() { if (busy) return; if (waiting) { share(waiting); return; } want = true; }
  /** right after the frame is drawn, while the canvas still holds it */
  function after() {
    if (!want) return; want = false; busy = true; show(); audio?.click?.(); root.animate?.([{ background: 'rgba(255,255,255,.7)' }, { background: 'rgba(255,255,255,0)' }], 260);
    canvas.toBlob((b) => { busy = false; if (!b) { show(); hint('The picture could not be made. Try again.'); return; } const d = new Date(); share(new File([b], `borderless-${d.toISOString().slice(0, 19).replace(/[T:]/g, '-')}.jpg`, { type: 'image/jpeg' })); }, 'image/jpeg', .94);
  }
  async function share(file) {
    api.last = file; waiting = null; if (coarse() && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); hint('Done', 2); } catch (err) { if (err?.name === 'NotAllowedError') { waiting = file; hint('Tap Share it to keep the picture'); } } if (S.on) show(); return; }
    const a = document.createElement('a'), u = URL.createObjectURL(file); a.href = u; a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); hint('Picture saved to your downloads', 3); if (S.on) show();
  }
  const api = { S, T, p, FILTERS, open, close, update, after, take, filter, hide, lens, setHour, last: null, get on() { return S.on; } };
  return api;
}
