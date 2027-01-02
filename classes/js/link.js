// Runs inside link.html. Checks every message before anything leaves the phone.
import { openSync } from "../../js/sync.js";
import { idOf, keyOf, clean, LABELS } from "./tvcode.js"; import { COLORS, SETS } from "./board.js"; import { lessons } from "./lock.js";
const ok = new Set(LABELS), FEN = /^[1-8pnbrqkPNBRQK/]{15,80} [wb]$/, MV = /^[a-h][1-8][a-h][1-8]$/;
const add = v => { if (typeof v === "string") ok.add(v); else if (v && typeof v === "object") Object.values(v).forEach(add); };
const words = Promise.all([lessons().then(add).catch(() => {}), fetch("../play/data/games.json").then(r => r.json()).then(add).catch(() => {})]);
const SAN = /^(O-O(-O)?|[\w=]{2,7})[+#]?$/, text = s => typeof s === "string" && ok.has(s) ? s : "";
const style = s => ({ c: COLORS.some(x => x[0] === (s && s.c)) ? s.c : "cove", p: SETS.some(x => x[0] === (s && s.p)) ? s.p : "burnett" });
export function check(d) {
  if (d && d.k === "board" && FEN.test(d.fen)) return { k: "board", fen: d.fen, last: MV.test(d.last) ? d.last : "", ar: (Array.isArray(d.ar) ? d.ar : []).filter(x => MV.test(x)).slice(0, 12), title: text(d.title), cap: text(d.cap), mv: /^(Start|\d{1,3}(\.|\.\.\.) [\w+#=-]{2,8})?$/.test(d.mv || "") ? d.mv || "" : "",
    q: text(d.q), ask: !!d.ask, fb: ["yes", "try"].includes(d.fb) ? d.fb : "", hint: /^[a-h][1-8]$/.test(d.hint) ? d.hint : "", tm: d.tm > 0 && d.tm <= 60 ? Math.round(d.tm) : 0, vote: (Array.isArray(d.vote) ? d.vote : []).filter(x => MV.test(x)).slice(0, 3), vs: (Array.isArray(d.vs) ? d.vs : []).filter(x => SAN.test(x)).slice(0, 3), st: style(d.st) };
  if (d && d.k === "list" && Array.isArray(d.items)) return { k: "list", title: text(d.title), items: d.items.map(text).filter(Boolean).slice(0, 8) };
  return { k: "blank" };
}
const wait = ms => new Promise(r => setTimeout(r, ms)), off = () => new Error("Your phone isn't online, so it can't reach the TV.");
// The TV may be on the lesson screen, or on the tournament's "connect a TV" screen. Either code works: the second kind is told to switch to lessons.
async function join(c) {
  let x = await openSync(idOf(c), keyOf(c)), how; try { how = await x.join(); if (how === "offline") throw off(); return x; } catch (e) { if (how === "offline") throw e; }
  const t = await openSync("pair-" + c, "pair-code-key-" + c); try { how = await t.join(); } catch (e) { throw new Error("No TV is showing that code. Check it and try again."); } if (how === "offline") throw off();
  await t.set("results/1/1", { r: "", at: Date.now(), by: "phone", t: "lesson", k: c });
  for (let i = 0; i < 12; i++) { await wait(900); x = await openSync(idOf(c), keyOf(c)); try { how = await x.join(); if (how !== "offline") return x; } catch (e) {} } throw new Error("The TV didn't switch to lessons. Reload the page on the TV and try the new code.");
}
let s = null, n = 0; const tell = m => parent.postMessage(m, location.origin);
addEventListener("message", async e => {
  if (e.origin !== location.origin || e.source !== parent) return; const m = e.data || {};
  try {
    if (m.type === "join") { const c = clean(m.code); if (c.length !== 5) throw new Error("The code on the TV has 5 letters or numbers"); s = await join(c); tell({ type: "joined" }); }
    if (m.type === "show" && s) { await words; await s.set("results/1/1", { r: "", at: Date.now(), by: "phone", n: ++n, d: JSON.stringify(check(m.d)) }); }
  } catch (er) { tell({ type: "error", msg: er.message }); }
});
tell({ type: "ready" });
