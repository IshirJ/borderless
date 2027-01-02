// PACK WORKER - opens packs away from the thread that draws, for a module that has no worker of its own. (The streamer's worker imports packs.js directly.)
// in: { k, city, base, x, y }   out: { k, r: houses as in forStreamer(), or null where the pack has no such square } or { k, e: why not }
import { openPack, fromServer, forStreamer } from './packs.js';
const open = new Map();
self.onmessage = async ({ data: { k, city, base, x, y } }) => {
  try { if (!/^[a-z]+$/.test(city)) throw new Error('pack: city'); const id = base + city; if (!open.has(id)) { const p = openPack(city, fromServer(base)); open.set(id, p); p.catch(() => open.delete(id)); } const L = await (await open.get(id)).houses(x, y); self.postMessage({ k, r: L && forStreamer(L) }); } catch (e) { self.postMessage({ k, e: e.message }); }
};
