// TIDY - a clear picture. Everything on the screen is still there, but each thing shows only while it matters: when it changes, when you are hurt, chased or close to
// where you are going, or for a few seconds after you ask with the three dots. Looks at the page four times a second, and only touches it when something changed.
const KEEP = { place: 4.5, money: 4, goal: 6, body: 3.5, gun: 6, all: 6 };      // seconds each thing stays
const CSS = `.playing #info>*,.playing #row>*,#gun{transition:opacity .35s ease-out,visibility .35s}
#info #job{order:0}#info #body{order:1}#info #heal{order:2}#info #row{order:3}#info #health{order:4}
.playing #place.rest,.playing #money.rest,.playing #body.rest{opacity:0;visibility:hidden;pointer-events:none}.playing #gun.rest{opacity:.5}
#job{transition:padding .25s ease-out}.playing #job.rest{padding:6px 12px 6px 8px;border-radius:999px}.playing #job.rest #goal{display:none}.playing #job.rest #arrow{width:20px;height:20px}
#more{min-width:48px;justify-content:center}#more svg{fill:currentColor;stroke:none}.extra{transition:opacity .2s ease-out,transform .2s ease-out}body:not([data-more]) .extra{display:none!important}
.playing .glass{-webkit-backdrop-filter:none;backdrop-filter:none;background:rgba(20,18,16,.34);border-color:rgba(255,255,255,.16);box-shadow:none}.playing #say,.playing #sheet .glass{background:rgba(24,22,20,.74)}
.playing .hud .glass,.playing #moves .glass{text-shadow:0 1px 3px rgba(0,0,0,.75)}.playing .hud .glass svg{filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}
.playing .round,.playing #stick{background:rgba(20,18,16,.22);border-color:rgba(255,255,255,.28)}.playing #knob{background:rgba(243,236,224,.5);box-shadow:none}.playing #stick:active #knob{background:rgba(243,236,224,.85)}
.playing .round.down,.playing .round:active{background:rgba(243,236,224,.34)}
#suitPad button,#heroPad button{background:rgba(14,24,28,.3)!important;border-color:rgba(230,240,240,.2)!important}#suitPad button.lit,#heroPad button.lit,#suitPad button.down,#heroPad button.down{background:rgba(70,140,150,.62)!important}
@media (pointer:coarse){#suitPad.known button,#heroPad.known button{height:46px;width:48px}#suitPad.known button span,#heroPad.known button span{display:none}}
@media (pointer:coarse) and (orientation:landscape){#more,#right .pill{min-height:44px;min-width:44px;padding:0 12px}}`;
export function createTidy({ game, combat, police, player, done = () => false }) {
  const $ = (id) => document.getElementById(id), css = document.createElement('style'); css.textContent = CSS; document.head.append(css);
  const more = document.createElement('button'); more.id = 'more'; more.className = 'pill glass'; more.setAttribute('aria-label', 'More buttons: crew, radio, sound, camera'); more.setAttribute('aria-expanded', 'false'); more.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  for (const id of ['crew', 'tune', 'mute', 'cam']) $(id)?.classList.add('extra'); $('cam').after(more);
  const until = {}, last = {}, rest = {}; let now = 0, open = 0, wait = 0, suited = 0;
  const keep = (k, s = KEEP[k]) => { until[k] = Math.max(until[k] || 0, now + s); }, changed = (k, v) => { if (last[k] === v) return false; const first = last[k] === undefined; last[k] = v; return !first || k !== 'mag'; };
  const quiet = (id, on) => { if (rest[id] === on) return; rest[id] = on; $(id).classList.toggle('rest', on); };
  function drawer(on) { now = performance.now() / 1000; open = on ? now + KEEP.all : 0; document.body.toggleAttribute('data-more', on); more.setAttribute('aria-expanded', on); if (on) for (const k of ['place', 'money', 'goal', 'body', 'gun']) keep(k, KEEP.all); wait = 0; }
  more.addEventListener('click', () => drawer(!open)); $('right').addEventListener('pointerdown', (e) => { if (open && e.target.closest('.extra')) open = now + KEEP.all; });
  return {
    get open() { return !!open; }, show: () => drawer(true), hide: () => drawer(false),
    update() {
      const t = performance.now() / 1000; if (t < wait) return; now = t; wait = t + .25; if (open && now > open) drawer(false); const s = combat.state, trouble = police.level > 0;
      if (changed('place', $('place').textContent)) keep('place'); if (changed('money', $('money').textContent)) keep('money'); if (changed('goal', $('goal').textContent)) keep('goal'); if (changed('mag', s.weapon + s.mag)) keep('gun'); if (changed('armour', Math.round(s.armour))) keep('body');
      if (s.hp < 99.5 || (player.state.stamina ?? 1) < .97 || trouble) keep('body');
      quiet('place', now > (until.place || 0)); quiet('money', now > (until.money || 0)); quiet('job', now > (until.goal || 0) && !$('left').textContent && !trouble); quiet('body', now > (until.body || 0)); quiet('gun', now > (until.gun || 0) && !trouble);
      // the names under the powers go once you have had a minute with them
      if (document.body.dataset.suit) { suited += .25; if (suited > 60) for (const id of ['suitPad', 'heroPad']) $(id)?.classList.add('known'); }
    } };
}
