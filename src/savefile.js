// SAVE FILE - your progress as a file you can keep or move to another device. A file is checked from end to end before it touches the save on this one.
const T = { name: 'borderless-save', max: 400000, v: 1, say: 'low-tide-loaded' };
const MAIN = 'low-tide-save', OTHER = ['lowtide-hour', 'lowtide-sky', 'lt-finish'], BACKUP = 'low-tide-save-before';
// a short sum over the text: one changed letter gives another number
function sum(s) { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0'); }

/** the text of a save file, or null when there is nothing to save */
export function pack(disk, when = new Date()) {
  const data = {}; for (const k of [MAIN, ...OTHER]) { const v = disk.getItem(k); if (v !== null) data[k] = v; } if (!data[MAIN]) return null;
  return JSON.stringify({ game: 'Borderless', v: T.v, saved: when.toISOString(), sum: sum(JSON.stringify(data)), data }, null, 1);
}
/** checks a file. Gives { data } or { why }, and never throws */
export function unpack(text) {
  const no = (why) => ({ why }); if (typeof text !== 'string' || !text.trim()) return no('That file is empty.'); if (text.length > T.max) return no('That file is too big to be a Borderless save.');
  let o; try { o = JSON.parse(text); } catch { return no('That file is damaged or not a Borderless save.'); }
  if (!o || (o.game !== 'Borderless' && o.game !== 'Low Tide') || !o.data || typeof o.data !== 'object' || Array.isArray(o.data)) return no('That is not a Borderless save.'); if (!(o.v <= T.v)) return no('That save is from a newer version of the game.');
  const data = {}; for (const k of [MAIN, ...OTHER]) if (k in o.data) { if (typeof o.data[k] !== 'string') return no('That file is damaged.'); data[k] = o.data[k]; }
  if (o.sum !== sum(JSON.stringify(data))) return no('That file is damaged: part of it has changed.');
  let s; try { s = JSON.parse(data[MAIN]); } catch { return no('That file is damaged.'); } if (!s || typeof s !== 'object' || !Number.isFinite(s.money) || s.money < 0 || (s.x !== undefined && (!s.x || typeof s.x !== 'object'))) return no('That file is damaged.');
  return { data, money: s.money, saved: o.saved };
}

export function createSaveFile({ jobs, say, disk = globalThis.localStorage, reload = () => location.reload() }) {
  const session = globalThis.sessionStorage; let input = null;
  try { const m = session.getItem(T.say); if (m) { session.removeItem(T.say); setTimeout(() => say(m, 'good'), 1500); } } catch { /* storage may be blocked */ }
  async function save() {
    let text = null; try { jobs.store(); text = pack(disk); } catch { /* blocked */ } if (!text) { say('This browser will not let the game save.', 'bad'); return false; }
    const name = `${T.name}-${new Date().toISOString().slice(0, 10)}.json`, file = new File([text], name, { type: 'application/json' }), touch = matchMedia('(pointer:coarse)').matches;
    if (touch && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Borderless save' }); return true; } catch (e) { if (e?.name === 'AbortError') return false; } }
    const a = document.createElement('a'), url = URL.createObjectURL(file); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 20000); say('Save file made. Keep it somewhere safe.', 'good'); return true;
  }
  /** puts a checked file in place. Anything wrong and the save you had stays exactly as it was */
  function load(text) {
    const r = unpack(text); if (r.why) { say(`${r.why} Your own save is unchanged.`, 'bad'); return false; }
    jobs.store(); const keep = {}; try { for (const k of [MAIN, ...OTHER]) keep[k] = disk.getItem(k); } catch { say('This browser will not let the game save.', 'bad'); return false; }
    const put = (d) => { for (const k of [MAIN, ...OTHER]) if (d[k] != null) disk.setItem(k, d[k]); else disk.removeItem(k); };
    try { if (keep[MAIN]) disk.setItem(BACKUP, keep[MAIN]); put(r.data); if (disk.getItem(MAIN) !== r.data[MAIN]) throw new Error('not written'); }
    catch { try { put(keep); } catch { /* the old one was never removed first, so it is still there */ } say('No room to load that file. Your own save is unchanged.', 'bad'); return false; }
    jobs.freeze(); try { session.setItem(T.say, `Save loaded. You have $${Math.floor(r.money).toLocaleString('en-US')}.`); } catch { /* no message then */ } say('Save loaded. Starting again.', 'good'); setTimeout(reload, 700); return true;
  }
  function pick() {
    input?.remove(); input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json'; input.id = 'saveInput'; input.style.cssText = 'position:fixed;left:-99px;width:1px;opacity:0'; document.body.append(input);
    input.onchange = async () => { const f = input.files[0]; input.remove(); if (!f) return; if (f.size > T.max) { say('That file is too big to be a Borderless save. Your own save is unchanged.', 'bad'); return; } let text = ''; try { text = await f.text(); } catch { /* empty: refused below */ } load(text); }; input.click();
  }
  return { save, load, pick, items: () => (jobs.sandbox ? [] : [{ title: 'Keep a copy of your save', note: 'Makes a file you can store or move to another device.', value: 'Save file', run: save }, { title: 'Load a save file', note: 'Replaces the game on this device. A damaged file is refused.', value: 'Choose', run: pick }]) };
}
