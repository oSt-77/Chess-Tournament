// The lock on Classes and Play. Lessons, puzzles, openings and positions are stored encrypted (.bin files), so without the code there is nothing to read, even in the files on GitHub.
// The code is random and long, so it can't be guessed. It's kept only on devices that were unlocked.
const K = "cove_key", te = new TextEncoder();
export const clean = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const saved = () => { try { return localStorage.getItem(K) || ""; } catch (e) { return ""; } };
export const remember = c => localStorage.setItem(K, clean(c)), forget = () => localStorage.removeItem(K);
const key = async (c, use) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", te.encode("chess-cove-classes:" + clean(c))), "AES-GCM", false, [use]);
const pipe = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
export async function seal(text, c) { const iv = crypto.getRandomValues(new Uint8Array(12)), x = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(c, "encrypt"), await pipe(te.encode(text), new CompressionStream("gzip")))), o = new Uint8Array(12 + x.length); o.set(iv); o.set(x, 12); return o; }
export async function unseal(buf, c) { const b = new Uint8Array(buf); let p; try { p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, await key(c, "decrypt"), b.slice(12)); } catch (e) { throw new Error("That code isn't right"); } return new TextDecoder().decode(await pipe(p, new DecompressionStream("gzip"))); }
// n: path from the app's root, without .bin
export async function load(n, c = saved()) { if (!c) return null; const r = await fetch(new URL(`../../${n}.bin`, import.meta.url)); if (!r.ok) throw new Error("Couldn't load this part. Check the internet and try again."); return JSON.parse(await unseal(await r.arrayBuffer(), c)); }
export const lessons = c => load("classes/data/lessons", c);
// Resolves with the sealed file once this device has the right code. Until then it shows the unlock screen in `box`.
export async function gate(n, box, { onLock = () => {}, onOpen = () => {}, say = () => {} } = {}) {
  const h = /unlock=([\w-]+)/.exec(location.hash); if (h) { history.replaceState(history.state, "", location.pathname + location.search); try { const x = await load(n, h[1]); remember(h[1]); say("Unlocked on this device"); return x; } catch (e) { say(e.message); } }
  if (saved()) try { return await load(n); } catch (e) { if (!/isn't right/.test(e.message)) throw e; forget(); }
  return new Promise(ok => { onLock(); box.innerHTML = `<div class="card"><h2>This part is private</h2><p class="mute">Classes and Play are for the coach. Type the unlock code once and this device stays unlocked.</p><label for="uc">Unlock code</label><input id="uc" autocomplete="off" autocapitalize="characters" spellcheck="false"><p id="ue" role="alert" style="min-height:1.5em;margin:6px 0"></p><button class="main bigbtn" id="ug" style="width:100%">Unlock</button></div>`; const $ = i => box.querySelector(i);
    const go = async () => { $("#ue").textContent = ""; try { const c = $("#uc").value, x = await load(n, c); if (!x) return; remember(c); onOpen(); ok(x); } catch (e) { $("#ue").textContent = e.message; } }; $("#ug").onclick = go; $("#uc").onkeydown = e => { if (e.key === "Enter") go(); }; });
}
