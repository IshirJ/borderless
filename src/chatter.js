// CHATTER - what people in the street say, in a small label above their head. One at a time, and not too often.
import * as THREE from 'three';
import { STREET_LINES } from './story.js';
const GAP = { calm: 16, annoyed: 3, scared: 3.5 }, REACH = { calm: 6, annoyed: 14, scared: 22 };

export function createChatter(life, camera, root = document.body) {
  const el = document.createElement('div'); el.id = 'chat'; el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:fixed;left:0;top:0;max-width:230px;padding:6px 12px;border-radius:12px;background:rgba(20,23,27,.72);color:#f3ece0;font-size:14px;font-weight:500;line-height:1.3;text-align:center;opacity:0;transition:opacity .2s ease-out;pointer-events:none;z-index:2';
  root.append(el);
  const v = new THREE.Vector3(), bag = { calm: [], annoyed: [], scared: [] }, before = new WeakMap(); let who = null, left = 0, wait = 6;
  const line = (mood) => { const B = bag[mood]; if (!B.length) { B.push(...STREET_LINES[mood]); for (let i = B.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [B[i], B[j]] = [B[j], B[i]]; } } return B.pop(); };   // no repeats until all are used
  function speak(k, mood) { who = k; el.textContent = (mood === 'calm' && api.news()) || line(mood); left = 2.8; wait = GAP[mood]; }
  /** the same label for anything at x, z with words of its own */
  function tell(k, text, seconds = 2.8) { who = k; el.textContent = text; left = seconds; wait = GAP.calm; }
  function hide() { who = null; left = 0; el.style.opacity = 0; }
  /** danger: shots, blasts or the police are close, so people are frightened and not merely cross */
  function update(dt, me, danger) {
    wait -= dt;
    for (const k of life.walkers) {
      const was = before.get(k); before.set(k, k.mode); if (k.dead || k.down > 0) { if (who === k) hide(); continue; }
      if (who && left > 1.6) continue;
      const d = (k.x - me.x) ** 2 + (k.z - me.z) ** 2, ran = k.mode === 'flee' && was && was !== 'flee', mood = ran ? (danger ? 'scared' : 'annoyed') : 'calm';
      if (d > REACH[mood] ** 2 || wait > (ran ? GAP.calm - 3 : 0) || (mood === 'calm' && ((k.mode !== 'walk' && k.mode !== 'act') || danger || me.mode === 'car'))) continue;
      speak(k, mood);
    }
    if (!who) return;
    left -= dt; v.set(who.x, 2.05, who.z).project(camera);
    if (left <= 0 || v.z > 1 || Math.abs(v.x) > .95 || Math.abs(v.y) > .9) { el.style.opacity = 0; if (left <= 0) who = null; return; }
    el.style.opacity = 1; el.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
  }
  const api = { /** what people say about the last thing you did, or null */ news: () => null, update, hide, speak, tell, get text() { return who ? el.textContent : ''; } };
  return api;
}
