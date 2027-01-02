// Runs inside link.html. Checks every message before anything leaves the phone.
import { openSync } from "../../js/sync.js";
import { idOf, keyOf, clean, LABELS } from "./tvcode.js";
const ok = new Set(LABELS), FEN = /^[1-8pnbrqkPNBRQK/]{15,80} [wb]$/, MV = /^[a-h][1-8][a-h][1-8]$/;
const add = v => { if (typeof v === "string") ok.add(v); else if (v && typeof v === "object") Object.values(v).forEach(add); };
const words = fetch("data/lessons.json").then(r => r.json()).then(add);
const text = s => typeof s === "string" && ok.has(s) ? s : "";
export function check(d) {
  if (d && d.k === "board" && FEN.test(d.fen)) return { k: "board", fen: d.fen, last: MV.test(d.last) ? d.last : "", ar: (Array.isArray(d.ar) ? d.ar : []).filter(x => MV.test(x)).slice(0, 12), title: text(d.title), cap: text(d.cap), mv: /^(Start|\d{1,3}(\.|\.\.\.) [\w+#=-]{2,8})?$/.test(d.mv || "") ? d.mv || "" : "" };
  if (d && d.k === "list" && Array.isArray(d.items)) return { k: "list", title: text(d.title), items: d.items.map(text).filter(Boolean).slice(0, 8) };
  return { k: "blank" };
}
let s = null, n = 0; const tell = m => parent.postMessage(m, location.origin);
addEventListener("message", async e => {
  if (e.origin !== location.origin || e.source !== parent) return; const m = e.data || {};
  try {
    if (m.type === "join") { const c = clean(m.code); if (c.length !== 5) throw new Error("The code on the TV has 5 letters or numbers"); const x = await openSync(idOf(c), keyOf(c)); let how; try { how = await x.join(); } catch (er) { throw new Error("No TV is showing that code. Check it and try again."); } if (how === "offline") throw new Error("Your phone isn't online, so it can't reach the TV."); s = x; tell({ type: "joined" }); }
    if (m.type === "show" && s) { await words; await s.set("results/1/1", { r: "", at: Date.now(), by: "phone", n: ++n, d: JSON.stringify(check(m.d)) }); }
  } catch (er) { tell({ type: "error", msg: er.message }); }
});
tell({ type: "ready" });
