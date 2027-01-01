// BORDERLESS - real recordings. tools/sounds/build.mjs packs them into a few files with one table; docs/SOUNDS.md names every source.
// They load in the background once sound has started. Until a file is there, audio.js plays its synthetic stand-in.
import { bytes } from './bytes.js';
const BASE = new URL('../assets/sound/', import.meta.url).href, rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
const bufs = {}, bags = {}, pickOut = { buffer: null, at: 0, len: 0, rpm: 0, i: 0 }; let table = null, busy = null, failed = 0;

async function decode(name, rate, data, ctx) {      // at the recording's own rate, which halves the memory of the dull ones; an old phone that refuses the rate uses its own
  const OC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, go = (c) => new Promise((ok, no) => { const p = c.decodeAudioData(data.slice(0), ok, no); p?.then?.(ok, no); });
  let b; try { b = await go(new OC(1, 1, rate)); } catch { b = await go(ctx); }
  // a click at 50 ms tells where this browser starts counting (encoders put a little silence in front)
  const d = b.getChannelData(0), n = b.sampleRate * .1 | 0; let m = 0, k = 0; for (let i = 0; i < n; i++) if (Math.abs(d[i]) > m) { m = Math.abs(d[i]); k = i; }
  bufs[name] = { b, rate, shift: m > .2 ? k / b.sampleRate - .05 : 0 };
}
/** starts once; gives the same promise every time. Never throws: what cannot be fetched stays synthetic */
export function loadSamples(ctx) {
  return busy ||= (async () => {
    try { table = JSON.parse(new TextDecoder().decode(await bytes(BASE + 'samples.json'))); } catch { failed++; busy = null; return false; }
    for (const name in table.files) { try { await decode(name, table.files[name][0], await bytes(BASE + name + '.m4a'), ctx); } catch { failed++; } await rest(60); }
    return !failed;
  })();
}
export const hasSample = (name) => !!(table && table.s[name] && bufs[table.s[name].f]);
export const countOf = (name) => table?.s[name]?.v.length || 0;
/** one recording of this name: number i, or the next out of a shuffled bag, never the last one again. The answer is reused: read it at once */
export function pickSample(name, i = -1) {
  const S = table?.s[name], f = S && bufs[S.f]; if (!f) return null;
  if (i < 0) { const n = S.v.length, B = bags[name] ||= { left: [], last: -1 }; if (!B.left.length) { for (let k = 0; k < n; k++) B.left.push(k); for (let k = n - 1; k > 0; k--) { const j = Math.random() * (k + 1) | 0, t = B.left[k]; B.left[k] = B.left[j]; B.left[j] = t; } if (n > 1 && B.left[n - 1] === B.last) { B.left[n - 1] = B.left[0]; B.left[0] = B.last; } } i = B.last = B.left.pop(); }
  const v = S.v[i % S.v.length]; pickOut.buffer = f.b; pickOut.at = v[0] / f.rate + f.shift; pickOut.len = v[1] / f.rate; pickOut.rpm = v[2] || 0; pickOut.i = i; return pickOut;
}
/** for the tests: what is loaded, and how big */
export const sampleState = () => ({ files: Object.keys(bufs), all: table ? Object.keys(table.files).length : 0, names: table ? Object.keys(table.s) : [], table, bufs, failed, memory: Object.values(bufs).reduce((s, f) => s + f.b.length * 4, 0) });
