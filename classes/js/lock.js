// The lock on Classes. Lessons are stored encrypted (data/lessons.bin), so without the code there is nothing to read, even in the files on GitHub.
// The code is random and long, so it can't be guessed. It's kept only on devices that were unlocked.
const K = "cove_key", te = new TextEncoder();
export const clean = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const saved = () => { try { return localStorage.getItem(K) || ""; } catch (e) { return ""; } };
export const remember = c => localStorage.setItem(K, clean(c)), forget = () => localStorage.removeItem(K);
const key = async (c, use) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", te.encode("chess-cove-classes:" + clean(c))), "AES-GCM", false, [use]);
const pipe = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
export async function seal(text, c) { const iv = crypto.getRandomValues(new Uint8Array(12)), x = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(c, "encrypt"), await pipe(te.encode(text), new CompressionStream("gzip")))), o = new Uint8Array(12 + x.length); o.set(iv); o.set(x, 12); return o; }
export async function unseal(buf, c) { const b = new Uint8Array(buf); let p; try { p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, await key(c, "decrypt"), b.slice(12)); } catch (e) { throw new Error("That code isn't right"); } return new TextDecoder().decode(await pipe(p, new DecompressionStream("gzip"))); }
export async function lessons(c = saved()) { if (!c) return null; const r = await fetch(new URL("../data/lessons.bin", import.meta.url)); if (!r.ok) throw new Error("Couldn't load the lessons"); return JSON.parse(await unseal(await r.arrayBuffer(), c)); }
