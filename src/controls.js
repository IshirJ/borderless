// CONTROLS - on a computer: the keys for what you are doing right now, always on the screen in one line. The ? key (or a click) opens all of them, pressed again hides them.
// Nothing here on a phone: its buttons are its controls.
const SETS = {
  foot: { name: 'On foot', main: [['WASD', 'move'], ['Shift', 'run'], ['Space', 'jump'], ['F', 'get in, open'], ['Click', 'hit, fire'], ['Q', 'weapons'], ['T', 'flight suit'], ['J', 'heroes']],
    more: [['Right click', 'aim'], ['R', 'reload'], ['C', 'crouch, slide'], ['X', 'take cover'], ['Z', 'block, dodge'], ['G', 'pick up'], ['Y', 'greet'], ['U', 'provoke']] },
  car: { name: 'Driving', main: [['W S', 'gas, brake'], ['A D', 'steer'], ['S + A D', 'drift'], ['Space', 'handbrake'], ['Shift', 'boost'], ['F', 'get out']], more: [['Click', 'fire'], ['Q', 'weapon'], ['H', 'horn'], ['X', 'look back'], ['G', 'siren'], ['N', 'radio']] },
  suit: { name: 'Flight suit', main: [['Space', 'take off'], ['Shift', 'run'], ['Click', 'hand blast, hold for more'], ['E', 'missiles'], ['2', 'beam'], ['Right click', 'shield'], ['T', 'suit off']], more: [['3', 'scan'], ['4', 'flares'], ['5', 'drone'], ['6', 'heavy armour'], ['7', 'reserve power'], ['G', 'lift a car'], ['X', 'dive, slam']] },
  fly: { name: 'Flying the suit', main: [['W', 'fly where you look'], ['Shift', 'full speed'], ['Space', 'up'], ['X', 'down, land'], ['Click', 'hand blast'], ['E', 'missiles'], ['2', 'beam'], ['Right click', 'shield']], more: [['3', 'scan'], ['4', 'flares'], ['5', 'drone'], ['6', 'heavy armour'], ['7', 'reserve power'], ['G', 'lift a car'], ['T', 'suit off']] },
  hero: { name: 'Hero', main: [['WASD', 'move'], ['Space', 'jump, fly up'], ['Shift', 'fast'], ['X', 'down'], ['Click', 'attack'], ['E', ''], ['1', ''], ['2', ''], ['3', ''], ['J', 'change hero']], more: [['Right click', 'aim, guard']] },
  heli: { name: 'Helicopter', main: [['Space', 'up'], ['Shift', 'down'], ['W S', 'forward, back'], ['A D', 'turn'], ['Click', 'fire'], ['F', 'get out']], more: [] },
  plane: { name: 'Plane', main: [['W', 'power'], ['S', 'brake'], ['Down arrow', 'pull up'], ['A D', 'roll'], ['Click', 'fire'], ['F', 'jump out']], more: [['Mouse', 'pull up, push down']] },
  boat: { name: 'Boat', main: [['W S', 'power, back'], ['A D', 'steer'], ['Click', 'fire'], ['F', 'get off']], more: [] },
  float: { name: 'Balloon', main: [['Space', 'burn, rise'], ['Shift', 'let heat out'], ['WASD', 'lean'], ['F', 'get out']], more: [] },
  remote: { name: 'Drone', main: [['Space', 'up'], ['Shift', 'down'], ['WASD', 'fly'], ['F', 'put it down']], more: [] },
};
const ALWAYS = [['M', 'map, missions'], ['V', 'camera'], ['B', 'crew'], ['K', 'heal'], ['L', 'lose the stars'], ['I', 'photo'], ['P', 'pause']];
const CSS = `#keys{opacity:1;pointer-events:auto;cursor:pointer;max-width:min(1100px,94vw);padding:6px 12px;font-size:13px;line-height:1.3;border:1px solid rgba(255,255,255,.14);background:rgba(20,18,16,.62)!important;border-radius:12px;color:#f3ece0;text-align:left}
#keys .row{display:flex;flex-wrap:wrap;gap:5px 14px;justify-content:center}#keys .row span{white-space:nowrap}#keys b{display:inline-block;min-width:20px;text-align:center;padding:1px 6px;margin-right:5px;border-radius:5px;background:rgba(255,255,255,.18);font-size:12px}
#keys .all{display:none;margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.16)}#keys.open .all{display:block}#keys.open .all .row+.row{margin-top:6px}#keys.off .row{display:none}#keys.off::after{content:'? keys';opacity:.8}#keys.off{padding:4px 10px}
body:not(.playing) #keys{opacity:0;pointer-events:none}@media (pointer:fine){body.playing #mid{bottom:calc(var(--sb,0px) + 12px)}}`;
export function createControls({ game, suit, heroes, craft, mobile }) {
  const box = document.getElementById('keys'); if (mobile || !box) return { update() {}, key: () => false, get set() { return ''; } };
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS })); let shown = '', view = 0; try { view = +localStorage.getItem('borderless-keys') || 0; } catch { /* private window */ }
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])), line = (L) => `<div class="row">${L.map(([k, t]) => `<span><b>${esc(k)}</b>${esc(t)}</span>`).join('')}</div>`;
  const look = () => { box.classList.remove('gone'); box.classList.toggle('open', view === 1); box.classList.toggle('off', view === 2); };
  const now = () => { if (game.mode === 'craft') { const S = craft.active?.S; return !S ? 'foot' : S.float ? 'float' : S.remote ? 'remote' : SETS[S.kind] ? S.kind : 'heli'; } if (game.mode === 'car') return 'car'; if (suit.on) return suit.flying ? 'fly' : 'suit'; return heroes.on ? 'hero' : 'foot'; };
  function next() { view = (view + 1) % 3; try { localStorage.setItem('borderless-keys', view); } catch { /* private window */ } look(); }
  box.addEventListener('click', next); look();
  return {
    get set() { return shown; }, key(code) { if (code !== 'Slash') return false; next(); return true; },
    update() {
      const id = now(), tag = id === 'hero' ? `hero ${heroes.id}` : id; if (tag === shown) return; let main = SETS[id].main;
      if (id === 'hero') { const P = heroes.actions?.(); if (!P) return; const at = { E: 0, 1: 1, 2: 2, 3: 3 }; main = main.map(([k, t]) => (k in at ? [k, P[at[k]]?.label || ''] : [k, t])).filter(([, t]) => t); }
      shown = tag; box.innerHTML = line([...main, ['?', 'all keys']]) + `<div class="all">${SETS[id].more.length ? line(SETS[id].more) : ''}${line(ALWAYS)}</div>`; box.setAttribute('aria-label', `Keys: ${SETS[id].name}`);
    },
  };
}
