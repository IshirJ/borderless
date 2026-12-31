// BYTES - fetches a data file. The packed game (tools/pack.mjs) stores the big ones squeezed under the same name; here they are opened again.
export async function bytes(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, Math.min(2, b.byteLength));
  return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b;
}
/** for a three.js loader that wants an address */
export async function viaBytes(loader, url) { const u = URL.createObjectURL(new Blob([await bytes(url)])); try { return await loader.loadAsync(u); } finally { URL.revokeObjectURL(u); } }
