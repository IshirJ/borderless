// CREWPAGE - one card per crew member: call them, and choose what they wear and carry.
import { portrait } from './loadout.js';
import { COLOURS } from './crewkit.js';

const NAME = { rifle: 'Rifle', smg: 'SMG', shotgun: 'Shotgun', pistol: 'Pistol', sniper: 'Sniper rifle', launcher: 'Rocket launcher', grenade: 'Grenades', molotov: 'Molotovs' };
const DOES = { sniper: 'Climbs to a roof and shoots from there.', launcher: 'Rockets for cars and groups.', grenade: 'Lobs them over cover.', molotov: 'Burns them out of hiding.' };
const pics = {}, pic = (k) => { const a = pics[k] ||= portrait(k), c = a.cloneNode(); c.getContext('2d').drawImage(a, 0, 0); return c; };
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s) e.textContent = s; return e; };
let styled = false;
function style() {
  if (styled) return; styled = true; const css = document.createElement('style'); css.textContent = `#menuBody.crew{grid-template-columns:repeat(auto-fill,minmax(min(270px,100%),1fr));gap:12px}
    .mate.item{display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:12px 16px;align-items:start;align-content:start}.mate .top{grid-column:1/-1;height:4px;border-radius:9px}.mate .say{grid-column:1/-1;min-height:36px}.mate .guns{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:8px}.mate canvas{width:100%;height:auto}
    .mate .pick{grid-column:1/-1;display:grid;grid-template-columns:44px 1fr 44px;align-items:center;text-align:center}.mate .pick button,.mate .call{min-height:44px;border-radius:999px;background:rgba(243,236,224,.12);color:var(--text);font-size:15px;font-weight:600}.mate .pick span{display:block;font-size:12px;min-height:0}.mate .pick b{font-size:14px}.mate .call{padding:0 16px}.mate .call:disabled{opacity:.45}`; document.head.append(css);
}
/** crew: the crew module; refresh: draw the page again */
export function fillCrew(body, crew, refresh) {
  style();
  for (const m of crew.list) {
    const card = el('div', 'item mate' + (m.on ? ' on' : '')), bar = el('i', 'top'), C = COLOURS[m.id], who = el('div'), call = el('button', 'call', m.on ? 'Send home' : m.backT > 0 ? 'Resting' : 'Call'), guns = el('div', 'guns'); card.dataset.id = m.id;
    bar.style.background = `linear-gradient(90deg,${C.accent} 40%,${C.plate} 40% 70%,${C.second} 70%)`; who.append(el('b', '', m.name), el('span', '', m.role)); call.disabled = m.backT > 0; call.addEventListener('click', () => { if (m.on) crew.dismiss(m.id); else crew.call(m.id); refresh(); }); guns.append(pic(m.fit.main), pic(m.fit.special));
    card.append(bar, who, call, el('span', 'say', `${crew.status(m)}. ${DOES[m.fit.special]}`), guns);
    for (const [key, title, all, name] of [['outfit', 'Outfit', Object.keys(crew.outfits), (k) => crew.outfits[k].name], ['main', 'Main weapon', crew.mains, (k) => NAME[k]], ['special', 'Special', crew.specials, (k) => NAME[k]]]) {
      const row = el('div', 'pick'), mid = el('div'), at = all.indexOf(m.fit[key]), step = (d, s) => { const b = el('button', d < 0 ? 'prev' : 'next', s); b.dataset.key = key; b.setAttribute('aria-label', `${m.first}: ${d < 0 ? 'previous' : 'next'} ${title.toLowerCase()}`); b.addEventListener('click', () => { crew.equip(m.id, { [key]: all[(at + d + all.length) % all.length] }); refresh(`.mate[data-id=${m.id}] .${d < 0 ? 'prev' : 'next'}[data-key=${key}]`); }); return b; };
      mid.append(el('span', '', title), el('b', '', name(m.fit[key]))); row.append(step(-1, '‹'), mid, step(1, '›')); card.append(row);
    }
    body.append(card);
  }
}
