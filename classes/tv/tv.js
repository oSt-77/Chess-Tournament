// The lesson screen for a TV. It shows a code, waits for the phone, then shows whatever board or list the phone sends.
import { openSync, randomKey } from "../../js/sync.js"; import { keepAwake } from "../../js/awake.js"; import { newCode } from "../../js/pair.js"; import { idOf, keyOf } from "../js/tvcode.js"; import { parse, svg } from "../js/board.js";
const $ = i => document.getElementById(i), el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.id = c; return e; }; let n = -1;
keepAwake("../../vendor/awake.mp4"); $("full").onclick = () => { const e = document.documentElement, f = e.requestFullscreen || e.webkitRequestFullscreen; if (f) Promise.resolve(f.call(e)).catch(() => {}); }; $("full").focus();
function show(d) {
  const s = $("show"); $("pair").hidden = true; s.hidden = false; s.textContent = "";
  if (d.k === "list") { const b = el("div", null, "ls"); b.append(el("h2", d.title)); d.items.forEach((t, i) => { const r = el("div"); r.append(el("b", i + 1), el("span", t)); b.append(r); }); s.append(b); return; }
  if (d.k !== "board") { s.append(el("h1", "Watch the real board")); return; }
  const b = el("div", null, "bd"), t = el("div", null, "tx"); b.innerHTML = svg(parse(d.fen), { arrows: d.ar || [], last: d.last || null }); if (d.title) t.append(el("h2", d.title)); if (d.cap) t.append(el("p", d.cap)); if (d.mv && d.mv !== "Start") t.append(el("div", d.mv, "mv")); s.append(b, t);
}
(async function start(k) {
  const code = newCode(); try { const s = await openSync(idOf(code), null), r = () => randomKey(24); await s.create({ owner: r(), arb: keyOf(code), tv: r() }); $("code").textContent = code; $("note").textContent = "Waiting for your phone…";
    s.on("results", v => { const m = v && v[1] && v[1][1]; if (!m || !m.d || m.n === n) return; n = m.n; try { show(JSON.parse(m.d)); } catch (e) {} });
    addEventListener("pagehide", () => { for (const p of ["results", "created", "secret"]) s.remove(p).catch(() => {}); });
  } catch (e) { if (k < 4) return start(k + 1); $("note").textContent = "Couldn't get a code. Check the internet and reload."; }
})(0);
