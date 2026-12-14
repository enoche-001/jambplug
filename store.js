/* Big saved copies (tutorial notes + flashcards, exam questions) kept on the phone in Cache Storage.
   Roomier than localStorage, works offline, and survives app updates (sw.js leaves the "jpdata" cache alone).
   dget(key) -> saved value or null.  dset(key, value) saves it.  dset(key, null) removes it. */
const N = "jpdata", url = (k) => location.origin + "/__d/" + encodeURIComponent(k);
export async function dget(k) {
  try { if (!self.caches) return null; const r = await (await caches.open(N)).match(url(k)); return r ? await r.json() : null; } catch (e) { return null; }
}
export async function dset(k, v) {
  try {
    if (!self.caches) return false; const c = await caches.open(N);
    if (v === null || v === undefined) { await c.delete(url(k)); return true; }
    await c.put(url(k), new Response(JSON.stringify(v), { headers: { "content-type": "application/json" } })); return true;
  } catch (e) { return false; }
}
