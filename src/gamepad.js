// GAMEPAD - play with a controller (standard layout; Bluetooth pads on iPhone too). It presses the same keys and moves the same sticks as everything else,
// so whatever a key or a thumb can do works here as well. The hints on screen change with whatever you last touched.
const T = { dead: .16, turn: 2.9, tilt: 1.9, slow: .42, aimSlow: .5, first: .36, again: .11, hold: .42, hints: 11 };
const SETS = { xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', '↑', '↓', '←', '→'], play: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', '↑', '↓', '←', '→'] };
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, BACK = 8, START = 9, LS = 10, RS = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
// button: key it presses. aim, fire, gas, brake, fast, wheel and greet are not plain keys: see press()
const MAPS = {
  foot: { [A]: 'Space', [B]: 'KeyC', [X]: 'KeyR', [Y]: 'KeyF', [LB]: 'wheel', [RB]: 'KeyX', [LT]: 'aim', [RT]: 'fire', [LS]: 'KeyZ', [UP]: 'greet', [DOWN]: 'KeyB', [LEFT]: 'KeyG', [RIGHT]: 'KeyT' },
  suit: { [A]: 'Space', [B]: 'KeyX', [X]: 'Digit2', [Y]: 'KeyG', [LB]: 'KeyE', [RB]: 'fast', [LT]: 'aim', [RT]: 'fire', [LS]: 'Digit7', [UP]: 'Digit3', [DOWN]: 'Digit5', [LEFT]: 'Digit4', [RIGHT]: 'KeyT' },
  car: { [A]: 'Space', [B]: 'fast', [X]: 'KeyH', [Y]: 'KeyF', [LB]: 'KeyX', [RB]: 'fire', [LT]: 'brake', [RT]: 'gas', [UP]: 'KeyG', [DOWN]: 'KeyB', [LEFT]: 'KeyN', [RIGHT]: 'KeyO' },
  craft: { [Y]: 'KeyF', [RB]: 'fire', [LT]: 'brake', [RT]: 'gas', [A]: 'gas', [B]: 'brake' },
};
const HINTS = {
  foot: [[LT, 'Aim or block'], [RT, 'Hit or fire'], [A, 'Jump'], [B, 'Crouch'], [X, 'Reload'], [LB, 'Weapons'], [RB, 'Cover'], [LS, 'Dodge'], [DOWN, 'Crew'], [RIGHT, 'Suit'], [START, 'Map'], [BACK, 'Photo']],
  suit: [[A, 'Up'], [B, 'Down'], [RB, 'Boost'], [RT, 'Fire'], [LT, 'Shield'], [LB, 'Missiles'], [X, 'Beam'], [Y, 'Lift'], [UP, 'Scan'], [LEFT, 'Flares'], [DOWN, 'Drone'], [RIGHT, 'Suit off']],
  car: [[RT, 'Gas'], [LT, 'Brake'], [A, 'Handbrake'], [B, 'Boost'], [X, 'Horn'], [Y, 'Get out'], [LB, 'Look back'], [RB, 'Fire'], [UP, 'Siren'], [LEFT, 'Radio'], [START, 'Map']],
  boat: [[RT, 'Gas'], [LT, 'Brake'], [Y, 'Get off'], [RB, 'Fire'], [START, 'Map']],
  plane: [[RT, 'More power'], [LT, 'Less power'], [RB, 'Fire'], [Y, 'Get out'], [RS, 'Camera'], [START, 'Map']],
  heli: [[RT, 'Climb'], [LT, 'Descend'], [RB, 'Fire'], [Y, 'Get out'], [START, 'Map']],
  photo: [[LS, 'Move'], [RS, 'Look'], [LT, ''], [RT, 'Down, up'], [LB, ''], [RB, 'Zoom'], [LEFT, ''], [RIGHT, 'Hour'], [X, 'Filter'], [Y, 'Hide'], [A, 'Take it'], [B, 'Done']],
  menu: [[A, 'Choose'], [B, 'Back'], [LB, ''], [RB, 'Next page']], map: [[RS, 'Move the map'], [LT, ''], [RT, 'Zoom'], [X, 'Go to the middle'], [B, 'Back'], [LB, ''], [RB, 'Next page']], wheel: [[LS, 'Point at one'], [LB, 'Let go to take it']],
};
const KEY_BUTTON = { C: B, X: RB, Z: LT, G: LEFT, Y: UP, U: UP, Space: A, Click: RT };

export function createGamepad({ $, touch, look, pull, aim, game, suit, craft, menu, audio, say, sheetOpen, wheelOpen, turned = () => {} }) {
  const nav = globalThis.navigator, was = new Array(16).fill(0), held = new Array(16).fill(null), S = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, on: null, hit: null };
  let on = false, names = SETS.xbox, mode = '', hintT = 0, nextT = 0, nextDir = '', greetT = -1, pad = null, drove = false, asked = false, quiet = 0;
  const css = document.createElement('style'); css.textContent = `#padHints{position:fixed;left:50%;translate:-50% 0;bottom:var(--sb);z-index:26;display:none;flex-wrap:wrap;justify-content:center;gap:6px 14px;max-width:min(760px,calc(100vw - var(--sl) - var(--sr) - 24px));padding:8px 16px;border-radius:18px;font-size:13px;font-weight:600;pointer-events:none;transition:opacity .5s;background:rgba(20,22,24,.74)}#padHints span{display:inline-flex;gap:6px;align-items:center;white-space:nowrap}
    #padHints kbd,[data-pad] #moves kbd,[data-pad] #act::before{font:700 12px/20px var(--mono);min-width:22px;height:20px;text-align:center;border-radius:999px;background:rgba(243,236,224,.24);padding:0 5px}[data-pad] #padHints{display:flex}[data-pad] #padHints.dim{opacity:0}[data-pad] #act::before{content:attr(data-pad-key);background:rgba(20,23,27,.16)}
    [data-pad] #stick,[data-pad] #pads,[data-pad] #keys,[data-pad] #suitPad,[data-pad] #powerPad{display:none!important}[data-pad] #moves{left:auto!important;right:var(--sr);bottom:calc(var(--sb) + var(--ph,40px) + 12px);max-width:46vw;justify-content:flex-end}[data-pad] #moves button{height:32px;min-width:0;grid-auto-flow:column;gap:8px;padding:0 12px 0 6px}[data-pad] #moves button.plain{display:none}[data-pad] #moves kbd{display:block}
    [data-pad] #mid{bottom:calc(var(--sb) + var(--ph,40px) + 56px)!important;justify-content:center!important;padding:0!important}[data-pad] #menuBody{margin-bottom:var(--ph,40px)}[data-pad] #menu button:focus,[data-pad] .item:focus,[data-pad] #card button:focus,[data-pad] #wheel button:focus,[data-pad] #start:focus{outline:3px solid var(--accent);outline-offset:-3px}[data-pad] #start:focus{outline-color:var(--text)}`; document.head.append(css);
  const bar = document.createElement('div'); bar.id = 'padHints'; bar.setAttribute('aria-hidden', 'true'); document.body.append(bar);

  function use(v) {      // the last thing you touched decides what the screen shows
    if (v === on) return; on = v; document.body.toggleAttribute('data-pad', on); if (on) { $('act').dataset.padKey = names[Y]; mode = ''; } else { letGo(); touch.stickX = touch.stickY = 0; }
    for (const k of document.querySelectorAll('#moves kbd')) { k.dataset.k ??= k.textContent; const b = KEY_BUTTON[k.dataset.k]; k.textContent = on && b !== undefined ? names[b] : k.dataset.k; } turned(on);
  }
  function hints(m) { if (m === mode) return; mode = m; hintT = T.hints; bar.replaceChildren(...(HINTS[m] || []).map(([b, t]) => { const s = document.createElement('span'), k = document.createElement('kbd'); k.textContent = names[b]; s.append(k, t); return s; })); bar.classList.remove('dim'); document.body.style.setProperty('--ph', bar.offsetHeight + 'px'); }
  const send = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  function press(i, what) {
    held[i] = what; if (what === 'fire') pull(true); else if (what === 'aim') aim(true); else if (what === 'gas' || what === 'brake' || what === 'fast') touch[what] = true; else if (what === 'wheel') send('keydown', 'KeyQ'); else if (what === 'greet') greetT = 0; else send('keydown', what);
  }
  function release(i) {
    const what = held[i]; if (!what) return; held[i] = null;
    if (what === 'fire') pull(false); else if (what === 'aim') aim(false); else if (what === 'gas' || what === 'brake' || what === 'fast') touch[what] = held.includes(what); else if (what === 'wheel') { send('keyup', 'KeyQ'); if (wheelOpen()) { const b = document.activeElement; if (b?.parentElement?.id === 'wheel' && !b.disabled) b.click(); else send('keydown', 'KeyQ'), send('keyup', 'KeyQ'); } } else if (what === 'greet') { if (greetT >= 0) { send('keydown', 'KeyY'); send('keyup', 'KeyY'); } greetT = -1; } else send('keyup', what);
  }
  function letGo() { for (let i = 0; i < 16; i++) release(i); }
  const curve = (x, y) => { const l = Math.hypot(x, y); if (l < T.dead) return [0, 0]; const k = Math.min(1, (l - T.dead) / (.96 - T.dead)) / l; return [x * k, y * k]; };

  /* ---------- menus: the ring moves to the nearest button in the direction you push */
  const seen = (e) => { const r = e.getBoundingClientRect(); return !e.disabled && r.width > 1 && getComputedStyle(e).visibility !== 'hidden'; };
  const root = () => (menu.open ? $('menu') : $('sheet').classList.contains('on') ? $('card') : !game.started ? $('intro') : null);
  function step(R, dir) {
    const L = [...R.querySelectorAll('button')].filter(seen), now = document.activeElement; if (!L.length) return; if (!L.includes(now)) { (R.querySelector('#menuBody button, .main') || L[0]).focus({ preventScroll: true }); return; }
    const a = now.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir]; let best = null, bs = 1e9;
    for (const e of L) { if (e === now) continue; const r = e.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay, go = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx), over = dx ? Math.max(0, Math.abs(y) - (r.height + a.height) / 2) : Math.max(0, Math.abs(x) - (r.width + a.width) / 2); if (go < 6) continue; const s = go + off * .35 + over * 4; if (s < bs) { bs = s; best = e; } }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  function inMenu(R, dt) {
    const hit = S.hit, map = menu.open && menu.tab === 'map'; hints(map ? 'map' : 'menu');
    let dir = S.on(UP) ? 'up' : S.on(DOWN) ? 'down' : S.on(LEFT) ? 'left' : S.on(RIGHT) ? 'right' : Math.hypot(S.lx, S.ly) > .55 ? (Math.abs(S.lx) > Math.abs(S.ly) ? (S.lx > 0 ? 'right' : 'left') : S.ly > 0 ? 'down' : 'up') : '';
    if (dir !== nextDir) { nextDir = dir; nextT = T.first; if (dir) step(R, dir); } else if (dir && (nextT -= dt) <= 0) { nextT = T.again; step(R, dir); }
    if (map) { if (S.rx || S.ry || S.lt || S.rt) menu.pan(S.rx * 620 * dt, S.ry * 620 * dt, Math.exp((S.rt - S.lt) * 1.8 * dt)); if (hit(X)) menu.middle(); } else if (menu.open && S.ry) $('menuBody').scrollTop += S.ry * 900 * dt;
    if (menu.open && (hit(LB) || hit(RB))) { const L = [...R.querySelectorAll('[data-tab]')], i = L.findIndex((b) => b.dataset.tab === menu.tab); L[(i + (hit(RB) ? 1 : -1) + L.length) % L.length].click(); L[(i + (hit(RB) ? 1 : -1) + L.length) % L.length].scrollIntoView({ inline: 'center', block: 'nearest' }); }
    if (hit(A)) { const b = document.activeElement; if (R.contains(b) && b.tagName === 'BUTTON') b.click(); else if (!game.started) $('start').click(); else step(R, 'down'); if (audio.ctx?.state === 'suspended') { audio.resume?.(); if (!asked) { asked = true; setTimeout(() => { if (audio.ctx?.state === 'suspended') say('Tap the screen once for sound.'); }, 900); } } }
    if (hit(B) || (menu.open && hit(START))) { if (menu.open) send('keydown', 'KeyM'), send('keyup', 'KeyM'); else if (game.started) { const c = [...$('choices').children]; c.at(-1)?.click(); } } else if (!game.started && hit(START)) $('start').click();
  }

  function read() { let q = null; try { for (const p of nav.getGamepads?.() || []) if (p?.connected !== false && p?.buttons?.length >= 10 && (!q || p.timestamp > q.timestamp)) q = p; } catch { /* not allowed here */ } return q; }
  const api = {
    /** set by photo mode: takes the sticks and buttons while it is up. (state, seconds) */ taker: null, MAPS, get on() { return on; }, get names() { return names; }, get mode() { return mode; },
    /** once a frame, before the input is read */
    update(dt) {
      const q = pad = read(); if (!q) { if (on) use(false); return; } const N = q.buttons.length, down = (i) => (i < N ? q.buttons[i].value || (q.buttons[i].pressed ? 1 : 0) : 0), ax = q.axes, l = curve(ax[0] || 0, ax[1] || 0), r = curve(ax[2] || 0, ax[3] || 0);
      S.lx = l[0]; S.ly = l[1]; S.rx = r[0]; S.ry = r[1]; S.lt = Math.max(0, (down(LT) - .06) / .94); S.rt = Math.max(0, (down(RT) - .06) / .94); let any = l[0] || l[1] || r[0] || r[1]; const nowB = []; for (let i = 0; i < 16; i++) { nowB[i] = down(i) > (i === LT || i === RT ? .12 : .5) ? 1 : 0; if (nowB[i] && !was[i]) any = 1; }
      if (any && !on) { names = /054c|dual|playstation|^wireless controller/i.test(q.id) ? SETS.play : SETS.xbox; use(true); } if (!on) { for (let i = 0; i < 16; i++) was[i] = nowB[i]; return; }
      S.on = (i) => nowB[i]; S.hit = (i) => nowB[i] && !was[i]; const drive = () => { touch.stickX = S.lx; touch.stickY = S.ly; drove = true; };
      hintT -= dt; if (hintT <= 0 && !bar.classList.contains('dim') && !root()) bar.classList.add('dim'); for (let i = 0; i < 16; i++) if (!nowB[i] && was[i]) release(i);
      const R = root(); if (api.taker) { letGo(); if (drove) { touch.stickX = touch.stickY = 0; drove = false; } bar.classList.remove('dim'); hints('photo'); api.taker(S, dt, names); }
      else if (R) { letGo(); if (drove) { touch.stickX = touch.stickY = 0; drove = false; } bar.classList.remove('dim'); inMenu(R, dt); }
      else if (wheelOpen()) { hints('wheel'); const x = S.lx || S.rx, y = S.ly || S.ry; if (Math.hypot(x, y) > .5) { let best = null, bd = -2; const cx = innerWidth / 2, cy = innerHeight / 2; for (const b of $('wheel').children) { if (b.disabled) continue; const r = b.getBoundingClientRect(), u = r.left + r.width / 2 - cx, v = r.top + r.height / 2 - cy, d = (u * x + v * y) / Math.hypot(u, v); if (d > bd) { bd = d; best = b; } } best?.focus({ preventScroll: true }); } touch.stickX = touch.stickY = 0; }
      else {
        const m = game.mode === 'craft' ? 'craft' : game.mode === 'car' ? 'car' : suit.on ? 'suit' : 'foot'; hints(m === 'craft' ? craft.active?.S.kind || 'heli' : m);
        for (let i = 0; i < 16; i++) if (S.hit(i)) { if (i === START) send('keydown', 'KeyM'), send('keyup', 'KeyM'); else if (i === BACK) api.onBack?.(); else if (i === RS) send('keydown', 'KeyV'), send('keyup', 'KeyV'); else if (MAPS[m][i]) press(i, MAPS[m][i]); }
        if (greetT >= 0 && (greetT += dt) > T.hold) { greetT = -1; send('keydown', 'KeyU'); send('keyup', 'KeyU'); }
        drive(); if (m === 'car') touch.stickY = 0; if (S.rx || S.ry) { const k = held[LT] === 'aim' ? T.aimSlow : 1, e = (v) => v * (T.slow + (1 - T.slow) * Math.abs(v)); look(e(S.rx) * T.turn * k * dt / .0052, e(S.ry) * T.tilt * k * dt / .0052, .0052); }
      }
      for (let i = 0; i < 16; i++) was[i] = nowB[i]; quiet -= dt;
    },
    /** after the input is read: triggers are pedals, not switches */
    apply(input) { if (!on || api.taker || root() || (game.mode !== 'car' && game.mode !== 'craft')) return; const v = S.rt - S.lt; if (v && Math.abs(input.throttle) > 0) input.throttle = Math.sign(input.throttle) === Math.sign(v) ? Math.sign(v) * Math.min(1, Math.abs(v) * 1.05) : input.throttle; if (game.mode === 'craft' && v && input.up) input.up = v; },
    /** a short shake, where the browser has it. k: 0..1 */
    shake(ms, k = .5) { if (!on || !pad || quiet > 0) return; const a = pad.vibrationActuator; if (!a?.playEffect) return; quiet = .03; try { a.playEffect('dual-rumble', { startDelay: 0, duration: Math.min(400, ms * 4), weakMagnitude: Math.min(1, k * 1.2), strongMagnitude: Math.min(1, k) })?.catch?.(() => {}); } catch { /* this one cannot */ } },
  };
  // hands back on the glass, the mouse or the keys: their own hints return
  addEventListener('pointerdown', (e) => { if (on && e.isTrusted) use(false); }, true); addEventListener('keydown', (e) => { if (on && e.isTrusted) use(false); }, true); addEventListener('mousemove', (e) => { if (on && e.isTrusted && Math.abs(e.movementX) + Math.abs(e.movementY) > 12) use(false); });
  addEventListener('gamepadconnected', () => say('Controller found. Press any button on it.', 'good')); addEventListener('gamepaddisconnected', () => { if (on) { use(false); say('Controller gone.'); } });
  return api;
}
