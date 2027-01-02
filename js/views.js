// Arbiter results page (from an arbiter link).
import E from "./engine.js";
import { $, $$, esc, half, toast, ask, resText } from "./ui.js";
import { overlay, standings, pointsBefore, fixDoc } from "./model.js";
import * as F from "./failsafe.js";

// ================= ARBITER =================
export function startArbiter({ sync, div, tid, onName = () => {}, askName = false }) {
  // the last copy this phone saw, so an arbiter can keep working after losing the internet
  const SEEN = "ct_seen_" + tid; let raw = null, res = {}, view = "results", fq = "", fdiv = div ?? -1, resUnsub = null, round = 0;
  const pend = {}; try { raw = fixDoc(JSON.parse(localStorage.getItem(SEEN))); round = raw && raw.T ? raw.T.round : 0; } catch (e) { raw = null; }
  Object.entries(sync.waiting()).forEach(([p, v]) => { const m = p.split("/"); if (+m[1] === round) pend[m[2]] = v; });
  // check-in, until the director closes it: taps go out as results/0/<player>, the director's device applies them
  let ci = {}, cq = "", cf = "all", add = null, ciUn = null; const watchCi = () => { if (raw && raw.T) { if (ciUn) ciUn(); ciUn = null; return; } if (!ciUn) { ciUn = sync.on("results/0", r => { ci = r || {}; for (const k in pend) if (ci[k] && ci[k].at >= pend[k].at) delete pend[k]; render(); }); } };
  const first = round; if (raw) onName(raw.setup.name);
  let name = askName ? "" : localStorage.getItem("ct_name") || "";
  const D = () => overlay(raw, Object.assign({}, res, pend));
  $("#nav").innerHTML = `<button data-v="results"><b>✎</b>Results</button><button data-v="pairings"><b>♟</b>Pairings</button><button data-v="stand"><b>🏆</b>Standings</button><button data-v="help"><b>🆘</b>Help</button>`;
  $("#nav").style.gridTemplateColumns = "repeat(4,minmax(0,1fr))";
  $("#nav").onclick = e => { const b = e.target.closest("button"); if (b) { view = b.dataset.v; window.scrollTo(0, 0); render(); } };
  if (first) resUnsub = sync.on("results/" + first, r => { res = r || {}; for (const b in pend) if (res[b] && res[b].at >= pend[b].at) delete pend[b]; render(); });
  sync.on("state", s => { if (!s) return render(); raw = fixDoc(s); onName(raw.setup.name); try { localStorage.setItem(SEEN, JSON.stringify(s)); } catch (e) {} if (s && s.T && s.T.round !== round) { view = round ? view : "results"; round = s.T.round; Object.keys(pend).forEach(b => delete pend[b]); if (resUnsub) resUnsub(); resUnsub = sync.on("results/" + round, r => { res = r || {}; render(); }); } else if (s && !s.T && round) { round = 0; Object.keys(pend).forEach(b => delete pend[b]); res = {}; if (resUnsub) resUnsub(); resUnsub = null; } watchCi(); render(); },
    e => { $("#app").innerHTML = `<div class="card"><h2>This link doesn't work anymore</h2><p class="mute">It may have been turned off. Ask the tournament director for a new arbiter link.</p></div>`; F.recordError("arbiter state", e); });
  sync.onStatus(() => status());
  function status() {
    const p = $("#sync"); if (!p) return;
    const off = sync.mode === "cloud" && !sync.online && !sync.starting;
    p.className = "pill" + (off ? " bad" : "");
    p.innerHTML = `<i></i>${off ? "No internet: results are saved, will send" : sync.starting ? "Connecting…" : sync.pending ? sync.pending + " sending" : "Live"}`;
  }
  function render() {
    status();
    if (!name) { $("#app").innerHTML = `<div class="card"><h2>Hi! What's your name?</h2><p class="mute">So the director knows who entered each result.</p><input id="nm" placeholder="Coach Lee"><button class="main" id="nmok" style="margin-top:8px">Start</button></div>`; $("#nmok").onclick = () => { name = $("#nm").value.trim() || "Arbiter"; localStorage.setItem("ct_name", name); render(); }; return; }
    $("#nav").style.display = raw && raw.T ? "" : "none";
    if (!raw || !raw.T) { $("#ttl").textContent = raw ? raw.setup.name : "Tournament"; if (!raw || !raw.setup.players.length) { $("#status").textContent = "Waiting for the roster"; $("#app").innerHTML = `<div class="card"><h2>Not ready yet</h2><p class="mute">Check-in opens here as soon as the director adds the players. Keep this page open.</p></div>`; return; } return checkin(); }
    const doc = D(), T = doc.T;
    $("#ttl").textContent = doc.setup.name; $("#status").textContent = `Round ${T.round} of ${T.rounds} · ${name}`;
    $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === view));
    try { $("#app").innerHTML = view === "results" ? vResults(doc) : view === "pairings" ? vPairs(doc) : view === "stand" ? vStand(doc) : vHelp(doc); bind(doc); filter(); } catch (e) { F.recordError("arbiter screen", e); }
  }
  // ---------- check-in ----------
  const sent = () => ({ ...ci, ...pend }), isHere = p => { const c = sent()[p.id]; return c && c.c != null ? !!c.c : !!p.here; };
  function checkin() {
    const S = raw.setup, X = sent(), by = S.sortBy === "last", nw = Object.entries(X).filter(([k, v]) => v.first && !S.players.some(p => p.id === k)).map(([id, v]) => ({ id, first: v.first, last: v.last || "", grade: v.grade || "", school: v.school || "", here: true })), L = [...S.players, ...nw].sort((a, b) => (by ? a.last + a.first : a.first + a.last).localeCompare(by ? b.last + b.first : b.first + b.last)), n = L.filter(isHere).length, old = $("#cq"), foc = old && document.activeElement === old;
    $("#status").textContent = `Check-in: ${n} of ${L.length} here · ${name}`;
    if (add) { $("#app").innerHTML = `<div class="card"><h2>Add a player</h2><div class="grid2" style="margin-top:10px"><div><label for="wf">First name</label><input id="wf" value="${esc(add.first)}" autocomplete="off"></div><div><label for="wl">Last name</label><input id="wl" autocomplete="off"></div><div><label for="wg">Grade</label><input id="wg" autocomplete="off" placeholder="K to 12"></div><div><label for="ws">School</label><input id="ws" autocomplete="off" list="wsl"><datalist id="wsl">${[...new Set(S.players.map(p => p.school).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join("")}</datalist></div></div><div class="row" style="margin-top:12px"><button class="main bigbtn" id="wok">Add and check in</button><button class="bigbtn" id="wno">Cancel</button></div></div>`;
      $("#wno").onclick = () => { add = null; render(); }; $("#wok").onclick = () => { const f = $("#wf").value.trim(), g = $("#wg").value.trim().toUpperCase(); if (!f) return toast("Add a first name"); const id = "w" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), v = { first: f, last: $("#wl").value.trim(), grade: g === "K" ? 0 : /^\d+$/.test(g) ? +g : "", school: $("#ws").value.trim() }; add = null; cq = ""; mark(id, true, v); toast(f + " added and checked in"); }; $("#wf").focus(); return; }
    $("#app").innerHTML = `<div class="sticky"><input id="cq" type="search" placeholder="Type a name or school" value="${esc(cq)}" autocomplete="off" aria-label="Find a player"><div class="pills" style="margin-top:8px">${[["all", "Everyone"], ["out", `Not here yet (${L.length - n})`], ["in", `Here (${n})`]].map(([k, t]) => `<button data-cf="${k}" class="${cf === k ? "on" : ""}">${t}</button>`).join("")}</div></div><p class="mute" style="margin:10px 0 0">Tap a name when they arrive. Tap again to undo.</p><div class="kci">${L.map(p => { const h = isHere(p); return `<button data-ci="${esc(p.id)}" data-x="${esc((p.first + " " + p.last + " " + p.school).toLowerCase())}" data-h="${h ? 1 : 0}" class="${h ? "in" : ""}">${h ? "✓ " : ""}${esc(by && p.last ? p.last + ", " + p.first : p.first + " " + p.last)}<small>${esc([p.grade !== "" && p.grade != null ? "Grade " + (+p.grade === 0 ? "K" : p.grade) : "", p.school].filter(Boolean).join(" · ")) || "&nbsp;"}${pend[p.id] && !sync.online ? " · waiting to send" : ""}</small></button>`; }).join("")}</div><p id="cnone" class="mute" hidden>Nobody by that name.</p><button id="cadd" style="margin:14px 0">+ Not on the list? Add a player</button>`;
    const flt = () => { const q = cq.trim().toLowerCase(); let k = 0; $$("[data-ci]").forEach(b => { b.hidden = !((!q || b.dataset.x.includes(q)) && (cf === "all" || (cf === "in") === (b.dataset.h === "1"))); if (!b.hidden) k++; }); $("#cnone").hidden = k > 0; }; flt();
    const i = $("#cq"); i.oninput = () => { cq = i.value; flt(); }; if (foc) { i.focus(); i.setSelectionRange(cq.length, cq.length); } $$("[data-cf]").forEach(b => b.onclick = () => { cf = b.dataset.cf; render(); }); $("#cadd").onclick = () => { add = { first: cq.trim().replace(/\b\w/g, x => x.toUpperCase()) }; render(); };
    $$("[data-ci]").forEach(b => b.onclick = () => { const p = L.find(x => x.id === b.dataset.ci), h = !isHere(p); if (cq) cq = ""; mark(p.id, h); toast(`${p.first} ${p.last} ${h ? "checked in" : "not here"}`, () => mark(p.id, !h)); });
  }
  function mark(id, here, who) { const v = { r: "", at: Date.now(), by: name.slice(0, 39), c: here ? 1 : 0, ...(who || {}) }; if (!who && ci[id] && ci[id].first) Object.assign(v, { first: ci[id].first, last: ci[id].last, grade: ci[id].grade, school: ci[id].school }); pend[id] = v; render(); F.log("arbiter check-in", id + (here ? " here" : " not here")); sync.set("results/0/" + id, v).then(() => { ci = { ...ci, [id]: v }; delete pend[id]; render(); }).catch(e => { delete pend[id]; F.recordError("sending check-in", e); toast("Couldn't send that. Check the internet and try again."); render(); }); }
  const mine = di => fdiv < 0 || fdiv === di;
  function vResults(doc) {
    const T = doc.T, miss = T.divs.flatMap((d, di) => mine(di) ? d.rounds[T.round - 1].boards.filter(x => !x.r).map(x => x.b) : []);
    return `<div class="sticky"><input id="fq" placeholder="Find a name or board number" value="${esc(fq)}" autocomplete="off">
      <div class="keypad"><input id="kb" type="number" inputmode="numeric" placeholder="Board" aria-label="Board number"><button data-kr="W">White won</button><button data-kr="D">Draw</button><button data-kr="B">Black won</button></div></div>
      ${div == null ? `<div class="pills"><button data-fd="-1" class="${fdiv < 0 ? "on" : ""}">All divisions</button>${T.divs.map((d, i) => `<button data-fd="${i}" class="${fdiv === i ? "on" : ""}">${esc(d.name)}</button>`).join("")}</div>` : `<p class="mute">Your division: <b>${esc(T.divs[div] ? T.divs[div].name : "?")}</b></p>`}
      ${miss.length ? `<div class="missbar"><span class="mute">Missing:</span>${miss.map(b => `<button data-jump="${b}">${b}</button>`).join("")}</div>` : `<div class="okbox">All results in for ${fdiv < 0 ? "every division" : "your division"}. Thank you!</div>`}
      ${T.final ? `<div class="okbox">The tournament is final.</div>` : ""}
      ${T.divs.map((d, di) => mine(di) ? boardsCard(T, d, di) : "").join("")}`;
  }
  function boardsCard(T, d, di) {
    const R = d.rounds[T.round - 1], P = pointsBefore(T, d), nm = id => esc(E.name(d, id));
    return `<div class="card" data-divcard="${di}"><h2>${esc(d.name)}</h2>${R.boards.map(x => `<div class="board ${x.r ? "" : "need"}" id="B_${x.b}" data-b="${x.b}" data-txt="${esc((E.name(d, x.w) + " " + E.name(d, x.k)).toLowerCase())}"><div class="bn">${x.b}</div>
      <div class="names"><div class="chip w ${x.r === "W" ? "win" : x.r === "D" ? "draw" : ""}">${nm(x.w)} <small>(${half(P[x.w].pts)})</small></div><div class="chip b ${x.r === "B" ? "win" : x.r === "D" ? "draw" : ""}">${nm(x.k)} <small>(${half(P[x.k].pts)})</small></div></div>
      <div class="res">${[["W", "White won"], ["D", "Draw"], ["B", "Black won"]].map(([r, l]) => `<button class="${x.r === r ? "on" : ""}" data-b2="${x.b}" data-r="${r}" ${T.final ? "disabled" : ""}>${x.r === r ? "✓ " : ""}${l}</button>`).join("")}</div>
      ${pend[x.b] && !sync.online ? `<div class="flag" style="color:#b26a00">waiting to send</div>` : ""}</div>`).join("")}
      ${R.bye ? `<p><b>Bye:</b> ${nm(R.bye)}</p>` : ""}</div>`;
  }
  function vPairs(doc) { const T = doc.T; return T.divs.map(d => { const R = d.rounds[T.round - 1]; return `<div class="card"><h2>${esc(d.name)}</h2><table><tr><th class="n">Bd</th><th>White</th><th>Black</th><th>Result</th></tr>${R.boards.map(x => `<tr><td class="n">${x.b}</td><td>${esc(E.name(d, x.w))}</td><td>${esc(E.name(d, x.k))}</td><td>${x.r ? (x.r === "W" ? "1-0" : x.r === "B" ? "0-1" : "½-½") : ""}</td></tr>`).join("")}</table>${R.bye ? `<p class="mute">Bye: ${esc(E.name(d, R.bye))}</p>` : ""}</div>`; }).join(""); }
  function vStand(doc) { const T = doc.T; return T.divs.map(d => { const { St, ord, tie } = standings(T, d, false); return `<div class="card"><h2>${esc(d.name)}</h2><table><tr><th class="n">#</th><th>Player</th><th class="n">Pts</th><th class="n">Buchholz</th></tr>${ord.map((id, j) => `<tr class="${j < doc.setup.trophies ? "tro" : ""}"><td class="n">${tie[j] ? "T" : ""}${j + 1}</td><td>${esc(E.name(d, id))}</td><td class="n"><b>${half(St[id].pts)}</b></td><td class="n">${half(St[id].bch)}</td></tr>`).join("")}</table></div>`; }).join(""); }
  function vHelp(doc) { return `<div class="card"><h2>Something's wrong?</h2><p class="mute">Copies what you see and what you did last. Text or show it to the director, or paste it to Claude.</p><input id="prob" placeholder="What happened?"><button class="main" id="report" style="margin-top:8px">Copy report</button><textarea id="repout" hidden readonly></textarea></div>
    <div class="card"><h2>Your name</h2><p class="mute">Results are entered as <b>${esc(name)}</b>.</p><button id="rename">Change name</button></div>`; }
  function filter() {
    const q = fq.trim().toLowerCase(), num = /^\d+$/.test(q) ? +q : null;
    $$(".board").forEach(b => { b.hidden = !!q && (num !== null ? +b.dataset.b !== num : !b.dataset.txt.includes(q)); });
  }
  async function tap(b, r) {
    const doc = D(), T = doc.T; let x = null; T.divs.forEach(d => d.rounds[T.round - 1].boards.forEach(y => { if (y.b === b) x = y; }));
    if (!x || T.final) return;
    if (x.r && x.r !== r && await ask(`Board ${b} already says ${resText(x.r)}. Change it?`, ["Change it", "Keep it"]) !== 0) return;
    const old = x.r, nr = x.r === r ? "" : r, val = { r: nr, at: Date.now(), by: name, w: x.w };
    pend[b] = val; render();
    F.log("arbiter result", `board ${b}: ${resText(nr)}`);
    sync.set(`results/${T.round}/${b}`, val).then(() => { delete pend[b]; render(); }).catch(e => { delete pend[b]; F.recordError("sending result", e); toast("Couldn't send board " + b + ". Check your connection and try again."); render(); });
    toast(`Board ${b}: ${nr ? resText(nr) : "cleared"}`, () => tapRaw(b, old, x.w));
  }
  function tapRaw(b, r, w) { const v = { r: r || "", at: Date.now(), by: name, w }; pend[b] = v; render(); sync.set(`results/${round}/${b}`, v).then(() => { delete pend[b]; render(); }).catch(e => F.recordError("undo result", e)); }
  function bind(doc) {
    const on = (id, f, ev = "click") => { const el = $("#" + id); if (el) el.addEventListener(ev, f); };
    on("fq", e => { fq = e.target.value; filter(); }, "input");
    $$("[data-fd]").forEach(b => b.onclick = () => { fdiv = +b.dataset.fd; render(); });
    $$("[data-b2]").forEach(b => b.onclick = () => tap(+b.dataset.b2, b.dataset.r));
    $$("[data-kr]").forEach(b => b.onclick = async () => { const n = +$("#kb").value; const ok = doc.T.divs.some((d, di) => mine(di) && d.rounds[doc.T.round - 1].boards.some(y => y.b === n)); if (!ok) return toast(n ? "Board " + n + " isn't in your list" : "Type a board number first"); await tap(n, b.dataset.kr); const k = $("#kb"); if (k) { k.value = ""; k.focus(); } });
    $$("[data-jump]").forEach(b => b.onclick = () => { fq = ""; filter(); const el = document.getElementById("B_" + b.dataset.jump); if (el) { el.scrollIntoView({ block: "start", behavior: "smooth" }); el.classList.add("hit"); } });
    on("report", () => { const txt = F.report(doc, { role: "arbiter (" + name + ")", sync: sync.mode + (sync.online ? "" : " offline"), problem: $("#prob").value.trim() }); navigator.clipboard.writeText(txt).then(() => toast("Copied"), () => { const o = $("#repout"); o.hidden = false; o.value = txt; o.select(); }); });
    on("rename", () => { name = ""; localStorage.removeItem("ct_name"); render(); });
  }
  watchCi(); render();
}
