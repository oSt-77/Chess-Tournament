// The lesson screen for a TV. It shows a code, waits for the phone, then shows whatever board, question or list the phone sends.
import { openSync, randomKey } from "../../js/sync.js"; import { keepAwake } from "../../js/awake.js"; import { newCode } from "../../js/pair.js"; import { idOf, keyOf } from "../js/tvcode.js"; import { parse, svg, setStyle } from "../js/board.js";
const $ = i => document.getElementById(i), el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; }; let n = -1, tick = 0, prev = "";
keepAwake(); $("full").onclick = () => { const e = document.documentElement, f = e.requestFullscreen || e.webkitRequestFullscreen; if (f) Promise.resolve(f.call(e)).catch(() => {}); }; $("full").focus();
// slides the piece that just moved from where it was
function slide(box, last) { const g = box.querySelector(`[data-at="${last.slice(2, 4)}"]`); if (!g || !g.animate) return; const dx = (last.charCodeAt(0) - last.charCodeAt(2)) * 45, dy = (last[3] - last[1]) * 45; g.parentNode.parentNode.insertBefore(g.parentNode, null); g.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "translate(0,0)" }], { duration: 650, easing: "ease-in-out" }); }
export async function show(d) {
  const s = $("show"); await setStyle(d.st || {}); clearInterval(tick); $("pair").hidden = true; s.hidden = false; s.textContent = ""; s.className = "";
  if (d.k === "list") { const b = el("div", null, "ls"); b.append(el("h2", d.title)); d.items.forEach((t, i) => { const r = el("div"); r.append(el("b", i + 1), el("span", t)); b.append(r); }); s.append(b); return; }
  if (d.k !== "board") { s.append(el("h1", "Eyes on the real board")); return; }
  const b = el("div", null, "bd"), t = el("div", null, "tx"), turn = / b$/.test(d.fen) ? "Black" : "White", vote = d.vote || [];
  b.innerHTML = svg(parse(d.fen), { arrows: d.ar || [], last: d.last || null, vote, hint: d.hint || "" });
  if (d.fb) { t.append(el("div", d.fb === "yes" ? "Yes!" : "Good try. What happens next?", "fb " + d.fb)); s.className = d.fb; }
  if (d.ask) { t.append(el("h2", d.q || d.title || "What's the best move?")); t.append(el("div", turn + " to move", "turn " + turn.toLowerCase())); if (vote.length) { const v = el("div", null, "vote"); vote.forEach((_, i) => { const r = el("div", null, "v" + i); r.append(el("b", "ABC"[i]), el("span", (d.vs || [])[i] || "")); v.append(r); }); t.append(v, el("p", "Hands up: A, B or C?")); } else if (d.hint) t.append(el("p", "Hint: look at the marked piece.")); }
  else { if (d.mv && d.mv !== "Start") t.append(el("div", d.mv, "mv")); if (d.cap) t.append(el("h2", d.cap)); else if (d.title) t.append(el("h2", d.title)); }
  if (d.tm) { const r = el("div", null, "tm"), i = el("i"), x = el("b", d.tm); r.append(x, i); t.append(r); const end = Date.now() + d.tm * 1000; tick = setInterval(() => { const z = Math.max(0, end - Date.now()); x.textContent = z ? Math.ceil(z / 1000) : "Time!"; i.style.width = z / d.tm / 10 + "%"; if (!z) clearInterval(tick); }, 100); i.style.width = "100%"; }
  s.append(b, t); if (d.last && prev !== d.fen) slide(b, d.last); prev = d.fen;
}
const given = new URLSearchParams(location.search).get("c");
(async function start(k) {
  const code = k === 0 && /^[A-Z0-9]{5}$/.test(given || "") ? given : newCode(); try { const s = await openSync(idOf(code), null), r = () => randomKey(24); await s.create({ owner: r(), arb: keyOf(code), tv: r() }); $("code").textContent = code; $("note").textContent = "Waiting for your phone…";
    s.on("results", v => { const m = v && v[1] && v[1][1]; if (!m || !m.d || m.n === n) return; n = m.n; try { show(JSON.parse(m.d)); } catch (e) {} });
    addEventListener("pagehide", () => { for (const p of ["results", "created", "secret"]) s.remove(p).catch(() => {}); });
  } catch (e) { if (k < 4) return start(k + 1); $("note").textContent = "Couldn't get a code. Check the internet and reload."; }
})(0);
