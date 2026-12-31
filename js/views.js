// Arbiter results page (from an arbiter link) and the parents' / players' view-only page.
import E from "./engine.js";
import { $, $$, esc, half, toast, ask, resText } from "./ui.js";
import { overlay, standings, pointsBefore } from "./model.js";
import { pollPub } from "./sync.js";
import * as F from "./failsafe.js";

// ================= ARBITER =================
export function startArbiter({ sync, div }) {
  let raw = null, res = {}, view = "results", fq = "", fdiv = div ?? -1, resUnsub = null, round = 0;
  const pend = {};
  let name = localStorage.getItem("ct_name") || "";
  const D = () => overlay(raw, Object.assign({}, res, pend));
  $("#nav").innerHTML = `<button data-v="results"><b>✎</b>Results</button><button data-v="pairings"><b>♟</b>Pairings</button><button data-v="stand"><b>🏆</b>Standings</button><button data-v="help"><b>🆘</b>Help</button>`;
  $("#nav").style.gridTemplateColumns = "repeat(4,minmax(0,1fr))";
  $("#nav").onclick = e => { const b = e.target.closest("button"); if (b) { view = b.dataset.v; window.scrollTo(0, 0); render(); } };
  sync.on("state", s => { raw = s; if (s && s.T && s.T.round !== round) { round = s.T.round; if (resUnsub) resUnsub(); resUnsub = sync.on("results/" + round, r => { res = r || {}; render(); }); } render(); },
    e => { $("#app").innerHTML = `<div class="card"><h2>This link doesn't work anymore</h2><p class="mute">It may have been turned off. Ask the tournament director for a new arbiter link.</p></div>`; F.recordError("arbiter state", e); });
  sync.onStatus(() => status());
  function status() {
    const p = $("#sync"); if (!p) return;
    const off = sync.mode === "cloud" && !sync.online;
    p.className = "pill" + (off ? " bad" : "");
    p.innerHTML = `<i></i>${off ? "Offline: results will send when back" : sync.pending ? sync.pending + " sending" : "Live"}`;
  }
  function render() {
    status();
    if (!name) { $("#app").innerHTML = `<div class="card"><h2>Hi! What's your name?</h2><p class="mute">So the director knows who entered each result.</p><input id="nm" placeholder="Igor"><button class="main" id="nmok" style="margin-top:8px">Start</button></div>`; $("#nmok").onclick = () => { name = $("#nm").value.trim() || "Arbiter"; localStorage.setItem("ct_name", name); render(); }; return; }
    if (!raw || !raw.T) { $("#ttl").textContent = raw ? raw.setup.name : "Tournament"; $("#status").textContent = "Waiting for round 1"; $("#app").innerHTML = `<div class="card"><h2>Not started yet</h2><p class="mute">Pairings show up here as soon as round 1 is paired. Keep this page open.</p></div>`; return; }
    const doc = D(), T = doc.T;
    $("#ttl").textContent = doc.setup.name; $("#status").textContent = `Round ${T.round} of ${T.rounds} · ${name}`;
    $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === view));
    try { $("#app").innerHTML = view === "results" ? vResults(doc) : view === "pairings" ? vPairs(doc) : view === "stand" ? vStand(doc) : vHelp(doc); bind(doc); filter(); } catch (e) { F.recordError("arbiter screen", e); }
  }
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
  render();
}

// ================= PARENTS / PLAYERS =================
export function startViewer(tid) {
  let pub = null, view = "pairings", err = false;
  const KEY = "ct_follow_" + tid;
  let follow = []; try { follow = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
  $("#nav").innerHTML = `<button data-v="pairings"><b>♟</b>Pairings</button><button data-v="stand"><b>🏆</b>Standings</button><button data-v="follow"><b>⭐</b>My child</button><button data-v="how"><b>?</b>How it works</button>`;
  $("#nav").style.gridTemplateColumns = "repeat(4,minmax(0,1fr))";
  $("#nav").onclick = e => { const b = e.target.closest("button"); if (b) { view = b.dataset.v; window.scrollTo(0, 0); render(); } };
  const fl = n => follow.includes(n);
  function followCards() {
    if (!follow.length || !pub || !pub.divs || !pub.round) return "";
    return follow.map(n => { for (const d of pub.divs) { const x = (d.boards || []).find(b => b.w === n || b.k === n), s = (d.st || []).find(r => r.n === n);
      if (x || s || d.bye === n) return `<div class="card" style="border:2px solid var(--gold)"><h2>⭐ ${esc(n)}</h2><p>${x ? `Round ${pub.round}: <b>board ${x.b}</b>, playing <b>${x.w === n ? "White ⚪" : "Black ⚫"}</b> vs ${esc(x.w === n ? x.k : x.w)}${x.r ? ` · <b>${x.r === "D" ? "Draw" : (x.r === "W") === (x.w === n) ? "Won!" : "Lost"}</b>` : ""}` : d.bye === n ? `Round ${pub.round}: bye (free point)` : ""}</p>${s ? `<p class="mute">${half(s.pts)} points · place ${s.pl}${pub.locked ? " (after round " + (pub.round - 1) + ")" : ""}</p>` : ""}</div>`; }
      return ""; }).join("");
  }
  function render() {
    $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === view));
    const p = $("#sync"); if (p) { p.className = "pill" + (err ? " bad" : ""); p.innerHTML = `<i></i>${err ? "Reconnecting…" : "Updates by itself"}`; }
    if (!pub) { $("#app").innerHTML = `<div class="card"><h2>Loading…</h2><p class="mute">If this doesn't load, check the link or your connection.</p></div>`; return; }
    $("#ttl").textContent = pub.name; $("#status").textContent = !pub.round ? "Starting soon" : pub.final ? (pub.reveal ? "Final results" : "Awards coming up!") : `Round ${pub.round} of ${pub.rounds}`;
    let h = followCards();
    if (!pub.round) h += `<div class="card"><h2>Welcome!</h2><p>${[pub.org, pub.venue, pub.date].filter(Boolean).map(esc).join(" · ")}</p>${pub.start ? `<p>Round 1 starts at <b>${esc(pub.start)}</b>.</p>` : ""}<p class="mute">${pub.here || 0} players checked in so far. Pairings appear here when round 1 starts. This page updates by itself.</p></div>`;
    else if (view === "pairings") h += (pub.locked ? `<div class="okbox">🔒 Last round! Results stay a surprise until the awards.</div>` : "") + pub.divs.map(d => `<div class="card"><h2>${esc(d.name)} · round ${pub.round}</h2><table><tr><th class="n">Bd</th><th>White</th><th>Black</th><th class="n"></th></tr>${(d.boards || []).map(x => `<tr${fl(x.w) || fl(x.k) ? ' class="tro"' : ""}><td class="n">${x.b}</td><td>${x.r === "W" ? "<b>" + esc(x.w) + "</b>" : esc(x.w)}</td><td>${x.r === "B" ? "<b>" + esc(x.k) + "</b>" : esc(x.k)}</td><td class="n">${x.r ? (x.r === "W" ? "1-0" : x.r === "B" ? "0-1" : "½-½") : ""}</td></tr>`).join("")}</table>${d.bye ? `<p class="mute">Bye: ${esc(d.bye)}</p>` : ""}${(d.hbyes || []).length ? `<p class="mute">½-point bye: ${d.hbyes.map(esc).join(", ")}</p>` : ""}</div>`).join("");
    else if (view === "stand") h += (pub.final && !pub.reveal ? `<div class="okbox">🏆 Final results are a surprise! They show up here during the awards.</div>` : (pub.locked ? `<p class="mute">Standings after round ${pub.round - 1}. The last round is a surprise.</p>` : `<p class="mute">Live standings. Gold = trophy places.</p>`) + pub.divs.map(d => `<div class="card"><h2>${esc(d.name)}</h2><table><tr><th class="n">#</th><th>Player</th><th class="n">Pts</th></tr>${(d.st || []).map(r => `<tr class="${r.pl <= (pub.trophies || 5) ? "tro" : ""}"><td class="n">${r.t ? "T" : ""}${r.pl}</td><td>${fl(r.n) ? "⭐ " : ""}${esc(r.n)}</td><td class="n"><b>${half(r.pts)}</b></td></tr>`).join("")}</table></div>`).join(""));
    else if (view === "follow") { const names = pub.divs.flatMap(d => (d.st || []).map(r => r.n)).sort();
      h += `<div class="card"><h2>Follow your child</h2><p class="mute">Pick up to 3. Their board and color show at the top of every tab. Saved on this phone only.</p>${names.map(n => `<button data-fl="${esc(n)}" style="margin:4px 4px 0 0" class="${fl(n) ? "main" : ""}">${fl(n) ? "⭐ " : ""}${esc(n)}</button>`).join("")}</div>`; }
    else h += `<div class="card"><h2>How it works</h2><p><b>Swiss system:</b> nobody is knocked out. Everyone plays every round, against someone with a similar score, and never the same opponent twice.</p><p><b>Points:</b> a win is 1, a draw is ½, a loss is 0. A bye (odd number of players) is a free point.</p><p><b>Ties:</b> broken by head to head, then Buchholz (the total points of everyone you played), then most wins.</p><p><b>Surprise last round:</b> last-round results stay hidden until the awards.</p><p><b>Reading results:</b> 1-0 means White won, 0-1 means Black won, ½-½ is a draw.</p></div>`;
    $("#app").innerHTML = h;
    $$("[data-fl]").forEach(b => b.onclick = () => { const n = b.dataset.fl; follow = fl(n) ? follow.filter(x => x !== n) : follow.concat(n).slice(-3); try { localStorage.setItem(KEY, JSON.stringify(follow)); } catch (e) {} render(); });
  }
  render();
  pollPub(tid, (p, e) => { if (e) { err = true; render(); return; } err = false; if (p !== undefined) { pub = p; render(); } });
}
