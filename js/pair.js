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
