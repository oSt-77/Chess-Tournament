// Connect a TV without a laptop: the TV shows a code, the director's phone sends it the tournament's TV link.
// The TV makes a tiny temporary record under its code; the phone drops the link in; the TV picks it up and deletes the record.
import { openSync, randomKey } from "./sync.js";
const ABC = "ACDEFGHJKLMNPQRTUVWXY3479", idOf = c => "pair-" + c, keyOf = c => "pair-code-key-" + c;
export const clean = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, "");
export const newCode = () => { const a = new Uint32Array(5); crypto.getRandomValues(a); return [...a].map(x => ABC[x % ABC.length]).join(""); };
// TV side. onLink({ t, k }) runs once, when a phone connects.
export async function waitForPhone(code, onLink) {
  const s = await openSync(idOf(code), null), r = () => randomKey(24);
  if (await s.create({ owner: r(), arb: keyOf(code), tv: r() }) === "offline") s.slow = true;
  let done = false;
  s.on("results", v => { const m = v && v[1] && v[1][1]; if (done || !m || !m.t || !m.k) return; done = true; onLink({ t: String(m.t), k: String(m.k) }); setTimeout(async () => { for (const p of ["results", "created", "secret"]) await s.remove(p).catch(() => {}); }, 1500); });
  return s;
}
// phone side
export async function sendToTv(code, t, k) {
  code = clean(code); if (code.length !== 5) throw new Error("The code on the TV has 5 letters or numbers");
  const s = await openSync(idOf(code), keyOf(code)); let how;
  try { how = await s.join(); } catch (e) { throw new Error("No TV is showing that code. Check it and try again."); }
  if (how === "offline") throw new Error("Your phone isn't online right now, so it can't reach the TV.");
  await s.set("results/1/1", { r: "", at: Date.now(), by: "phone", t, k });
}

// ---------- one-time arbiter codes ----------
// The director makes a 6-character code for one tournament. Whoever types it first gets the arbiter link, and the code stops working.
const inv = c => "pair-i" + c, invKey = c => "invite-code-key-" + c, DAY = 864e5;
export async function makeInvite({ t, k, d }) {
  const a = new Uint32Array(6); crypto.getRandomValues(a); const code = [...a].map(x => ABC[x % ABC.length]).join("");
  const s = await openSync(inv(code), null); if (await s.create({ owner: randomKey(24), arb: invKey(code), tv: randomKey(24) }) === "offline") throw new Error("Making a code needs internet. Send the link instead, or try again when you're connected.");
  await s.set("results/1/1", { r: "", at: Date.now(), by: "invite", t, k, ...(d == null ? {} : { d: String(d) }) });
  return { code, async cancel() { for (const p of ["results", "created", "secret"]) await s.remove(p).catch(() => {}); } };
}
export async function useInvite(code) {
  const s = await openSync(inv(code), invKey(code)), bad = new Error("That code doesn't work. It may have been used already. Ask the director for a new one."); let how;
  try { how = await s.join(); } catch (e) { throw bad; }
  if (how === "offline") throw new Error("You need internet to use a code.");
  const m = await new Promise(ok => { const un = s.on("results/1/1", v => { setTimeout(() => un(), 0); ok(v); }, () => ok(null)); setTimeout(() => ok(null), 8000); });
  if (!m || !m.t || !m.k || Date.now() - m.at > DAY) throw bad;
  await s.remove("results/1/1"); return { t: String(m.t), k: String(m.k), ...(m.d == null ? {} : { d: String(m.d) }) };
}
