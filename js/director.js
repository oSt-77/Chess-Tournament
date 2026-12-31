// Director (your control app): setup, check-in, rounds, standings, TV remote, share links, fixes, fail switch.
import E from "./engine.js";
import { $, $$, esc, half, gr, clone, toast, ask, copyText, qrSvg, resText } from "./ui.js";
import { PRESETS, DEFAULT_TV, divOf, groups, evenSplit, fakePlayers, randomName, PRACTICE_SCHOOLS, pointsBefore, standings, mergeResults, buildPub, lastLocked } from "./model.js";
import { parseList, pdfText } from "./parse.js";
import * as F from "./failsafe.js";
import { randomKey, selfTest } from "./sync.js";

let doc, sync, me, tv = clone(DEFAULT_TV), view = "setup", base = "";
let fq = "", fdiv = -1, fmiss = false, cq = "", cfilter = "all", editSchool = null, editP = null, imp = null, impMsg = "", resUnsub = null, stateTimer = null, pubTimer = null, lastRound = -1;
const S = () => doc.setup, T = () => doc.T;
const saveLocal = () => { try { localStorage.setItem("ct_doc_" + doc.id, JSON.stringify(doc)); } catch (e) {} };

export const current = () => ({ doc, sync, role: "director" });
export function startDirector(opts) {
  ({ doc, sync, me } = opts); base = opts.base;
  view = sessionStorage.getItem("ct_view_" + doc.id) || (doc.T ? "round" : "setup");
  // follow the cloud copy (another of your devices may have changed it)
  sync.on("state", remote => {
    if (remote && remote.rev > doc.rev) { doc = remote; saveLocal(); watchResults(); render(); }
    else if (!remote || remote.rev < doc.rev) pushState(true);
  }, e => F.recordError("state listener", e));
  sync.on("tv", v => { if (v) { tv = Object.assign(clone(DEFAULT_TV), v); if (view === "tv") render(); } });
  sync.onStatus(() => status());
  watchResults();
  $("#nav").onclick = e => { const b = e.target.closest("button"); if (!b) return; go(b.dataset.v); };
  render();
}
function go(v) { view = v; sessionStorage.setItem("ct_view_" + doc.id, v); window.scrollTo(0, 0); render(); }

// ---------- saving and syncing ----------
function commit(label, detail) {
  doc.rev++; saveLocal(); F.log(label, detail);
  pushState(); render();
}
function pushState(now) {
  clearTimeout(stateTimer);
  const send = () => sync.set("state", doc).catch(e => F.recordError("saving to cloud", e));
  now ? send() : (stateTimer = setTimeout(send, 250));
  clearTimeout(pubTimer); pubTimer = setTimeout(pushPub, 1200);
}
function pushPub() { sync.update({ pub: buildPub(doc), pubv: Date.now() }).catch(e => F.recordError("parents' page", e)); }
function setTv(patch) { tv = Object.assign({}, tv, patch, { at: Date.now() }); sync.set("tv", tv).catch(e => F.recordError("TV", e)); F.log("TV", JSON.stringify(patch)); render(); }
function watchResults() {
  const r = T() ? T().round : 0;
  if (r === lastRound) return; lastRound = r;
  if (resUnsub) resUnsub();
  if (!r) return;
  resUnsub = sync.on("results/" + r, res => {
    const ch = mergeResults(doc, res);
    if (ch.length) { ch.forEach(c => F.log("result from " + (c.by || "arbiter"), `board ${c.b}: ${resText(c.r)}`)); commit("results merged", ch.length + " board(s)"); toast(ch.length === 1 ? `Board ${ch[0].b}: ${resText(ch[0].r)}${ch[0].by ? " (" + ch[0].by + ")" : ""}` : ch.length + " results came in"); }
  });
}
const clearRoundResults = () => T() && sync.remove("results/" + T().round).catch(e => F.recordError("clearing results", e));
function status() {
  const p = $("#sync"); if (!p) return;
  const off = sync.mode === "cloud" && !sync.online;
  p.className = "pill" + (sync.mode === "local" ? " off" : off ? " bad" : "");
  p.innerHTML = `<i></i>${sync.mode === "local" ? "This device only" : off ? "Offline: saving here, will send" : sync.pending ? sync.pending + " sending" : "Live"}`;
}

// ---------- render ----------
function render() {
  $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === view || (view === "fix" || view === "share" || view === "check" || view === "help") && b.dataset.v === "more"));
  $("#ttl").textContent = S().name || "Tournament";
  const here = S().players.filter(p => p.here).length;
  $("#status").textContent = !T() ? (S().players.length ? `${here} of ${S().players.length} checked in` : "Setting up") : T().final ? "Final" : `Round ${T().round} of ${T().rounds}`;
  status();
  try { $("#app").innerHTML = ({ setup: vSetup, checkin: vCheckin, round: vRound, stand: vStand, tv: vTv, more: vMore, fix: vFix, share: vShare, check: vCheck, help: vHelp })[view](); bind(); applyFilters(); }
  catch (e) { F.recordError("drawing " + view, e); }
}
const noT = () => `<div class="card"><h2>Not started yet</h2><p class="mute">Set up players, check them in, then start round 1.</p><button class="main" data-go="checkin">Go to Check-in</button></div>`;

function vSetup() {
  const s = S(), { g, un } = groups(s, s.players), locked = !!T();
  return `${locked ? `<div class="card"><h2>Tournament running</h2><p class="mute">${T().divs.map(d => esc(d.name) + ": " + Object.keys(d.players).length).join(" · ")}. Divisions and players are locked; points, pairing priorities and tiebreaks still apply from the next pairing.</p><button class="main" data-go="round">Go to the round</button></div>` : ""}
  <div class="card"><h2>1. Tournament</h2><div class="grid2" style="margin-top:10px">
    <div><label for="tname">Name</label><input id="tname" value="${esc(s.name)}"></div>
    <div><label for="torg">Organizer line</label><input id="torg" value="${esc(s.org)}" placeholder="Twin Cities Chess Club"></div>
    <div><label for="tdate">Date</label><input id="tdate" value="${esc(s.date)}" placeholder="Sat, Jan 17"></div>
    <div><label for="tvenue">Venue</label><input id="tvenue" value="${esc(s.venue)}" placeholder="School and room"></div>
    <div><label for="tstart">Round 1 starts</label><input id="tstart" value="${esc(s.start)}" placeholder="9:30"></div>
    <div><label for="trounds">Rounds</label><select id="trounds" ${locked ? "disabled" : ""}>${[3, 4, 5, 6, 7].map(n => `<option ${n == s.rounds ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    <div><label for="ttro">Trophies per division</label><select id="ttro">${[3, 4, 5, 6, 8, 10].map(n => `<option ${n == s.trophies ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    <div><label for="thide">Surprise last round</label><select id="thide"><option value="1" ${s.hideLast ? "selected" : ""}>On: hide last-round results until awards</option><option value="0" ${s.hideLast ? "" : "selected"}>Off</option></select></div>
  </div></div>
  ${locked ? "" : `<div class="card"><h2>2. Players</h2><p class="mute">Real list (PDF, email, spreadsheet)? <button data-go="checkin" style="min-height:34px">Import it in Check-in</button> · ${s.players.length} on the list</p>
    <details><summary>Practice: add fake players</summary><div class="row">${[12, 30, 55].map(n => `<button data-quick="${n}">${n} fake players</button>`).join("")}<button id="clearfake">Remove fake players</button></div></details></div>
  <div class="card"><h2>3. Divisions</h2>
    <label>Divide by</label><div class="pills"><button data-by="grade" class="${s.by === "grade" ? "on" : ""}">Grade</button><button data-by="age" class="${s.by === "age" ? "on" : ""}">Age</button></div>
    <p class="mute" style="margin:10px 0 4px">Quick setups</p>
    <div class="pills"><button data-pre="one">One division</button><button data-pre="two">K-5 / 6-8</button><button data-pre="three">K-2 / 3-5 / 6+</button>${[2, 3, 4].map(k => `<button data-even="${k}" ${s.players.length ? "" : "disabled"}>Even split: ${k}</button>`).join("")}</div>
    ${s.divs.map(([n, lo, hi], i) => `<div class="divrow"><div><label for="dn${i}">Division ${i + 1}${s.players.length ? ` · ${g[i].list.length} players${g[i].list.length % 2 ? " (bye each round)" : ""}` : ""}</label><input id="dn${i}" data-dn="${i}" value="${esc(n)}"></div>
      <div><label for="dl${i}">From</label><input id="dl${i}" data-dl="${i}" type="number" value="${lo}"></div><div><label for="dh${i}">To</label><input id="dh${i}" data-dh="${i}" type="number" value="${hi}"></div>
      <button data-ddel="${i}" aria-label="Remove division ${i + 1}" ${s.divs.length < 2 ? "disabled" : ""}>✕</button></div>`).join("")}
    <button id="adddiv" style="margin-top:8px">+ Add division</button>
    <p class="mute">${s.by === "grade" ? "Grades: 0 = K." : "Ages."} Move single players from the lists below.</p>
    ${un.length ? `<div class="warnbox">${un.length} player(s) fit no division: ${un.map(p => esc(p.first + " " + p.last)).join(", ")}. Widen a range or move them.</div>` : ""}
    ${s.players.length ? g.map((x, i) => `<details><summary>${esc(x.name)} (${x.list.length})</summary><table><tr><th>Name</th><th>${s.by === "age" ? "Age" : "Gr"}</th><th>Move to</th></tr>${x.list.map(p => `<tr><td>${esc(p.first + " " + p.last)}${p.fam ? " 👥" : ""}<div class="mute">${esc(p.school || "No school yet")}</div></td><td>${s.by === "age" ? p.age : gr(p.grade)}</td><td><select data-move="${p.id}" aria-label="Move ${esc(p.first)}">${s.divs.map(([n], j) => `<option value="${j}" ${j === i ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></td></tr>`).join("")}</table></details>`).join("") : ""}</div>`}
  <div class="card"><details ${locked ? "open" : ""}><summary>4. Points, pairing priorities and tiebreaks</summary>
    <h3 style="margin-top:6px">Points</h3><div class="grid2" style="margin-top:6px">${[["win", "Win", [1, 2, 3]], ["draw", "Draw", [.5, 1, 0]], ["loss", "Loss", [0]], ["bye", "Bye (odd number)", [1, .5, 0]], ["hbye", "Requested ½-point bye", [.5, 1, 0]]].map(([k, l, o]) => `<div><label for="sc_${k}">${l}</label><select id="sc_${k}" data-sc="${k}">${o.map(v => `<option value="${v}" ${+cfg().scoring[k] === v ? "selected" : ""}>${half(v)}</option>`).join("")}</select></div>`).join("")}</div>
    <h3 style="margin-top:16px">Pairing priorities</h3><p class="mute" style="margin:4px 0">Same points meet first and nobody plays the same opponent twice. After that, these rules in this order; when they can't all be kept, the bottom one gives way first. Default follows US Chess practice (keeping teammates apart outranks color balancing) plus your house rules.</p>
    ${prioList("rules", E.RULES)}
    <h3 style="margin-top:16px">Tiebreaks (after points)</h3>${prioList("tiebreaks", E.TB)}
    <button id="resetprio" style="margin-top:8px">Reset to recommended</button></details></div>`;
}
const cfg = () => T() || S();
function prioList(key, names) {
  const L = cfg()[key] || (key === "rules" ? E.DEFAULT_RULES : E.DEFAULT_TB);
  return L.map(([k, on], i) => `<div class="prio ${on ? "" : "off"}"><span class="num">${i + 1}</span><span class="lbl">${esc(names[k])}</span>
    <button data-pk="${key}" data-up="${i}" aria-label="Move up" ${i ? "" : "disabled"}>↑</button><button data-pk="${key}" data-dn2="${i}" aria-label="Move down" ${i < L.length - 1 ? "" : "disabled"}>↓</button><button data-pk="${key}" data-tg="${i}">${on ? "On" : "Off"}</button></div>`).join("");
}

function impCard(open) {
  return `<div class="card"><details ${open || imp ? "open" : ""}><summary>📄 Import a list (PDF, email or spreadsheet)</summary>
    <label for="impfile">PDF, text or CSV file</label><input id="impfile" type="file" accept=".pdf,.txt,.csv,text/plain,application/pdf,image/*">
    <label for="imptxt" style="margin-top:10px">Or paste the list</label><textarea id="imptxt" placeholder="One player per line, e.g.&#10;Maya Lee, 3rd grade, Maple Grove&#10;Smith, Noah    K    Riverside"></textarea>
    <div class="row" style="margin-top:8px"><button class="main" id="impread">Read the list</button></div>
    ${impMsg ? `<div class="warnbox">${esc(impMsg)}</div>` : ""}
    ${imp ? `<p style="margin:10px 0 4px"><b>${imp.filter(r => r.on).length} of ${imp.length} players found.</b> Untick anything that isn't a player.</p>
      <div class="scroll"><table><tr><th></th><th>First</th><th>Last</th><th>Gr</th><th>Age</th><th>School</th></tr>${imp.map((r, i) => `<tr><td><input type="checkbox" data-impon="${i}" ${r.on ? "checked" : ""} style="width:auto;min-height:0" aria-label="Include ${esc(r.first)}"></td><td>${esc(r.first)}</td><td>${esc(r.last)}</td><td>${r.grade == null ? `<span class="goldtag">?</span>` : gr(r.grade)}</td><td>${r.age ?? ""}</td><td>${r.school ? esc(r.school) : `<span class="goldtag">School?</span>`}</td></tr>`).join("")}</table></div>
      <div class="row" style="margin-top:8px"><button id="impswap">Swap first and last names</button><button class="main" id="impadd">Add ${imp.filter(r => r.on).length} to the list</button><button id="imprep">Replace the list</button><button id="impcancel">Cancel</button></div>
      <p class="mute">Missing grades become K until you fix them with Edit. Same last name and school = siblings.</p>` : ""}
    <p class="mute">Photos and screenshots: send them to Claude and paste the list it gives you here.</p></details></div>`;
}

function vCheckin() {
  const s = S();
  if (T()) return `<div class="card"><h2>Check-in is closed</h2><p class="mute">${s.players.filter(p => p.here).length} players checked in. A kid who shows up late: More > Fixes > Late arrival.</p><button class="main" data-go="fix">Go to Fixes</button></div>`;
  if (!s.players.length) return impCard(true) + `<div class="card"><h2>No players yet</h2><p class="mute">Import a list above, or add practice players in Setup.</p></div>`;
  const here = s.players.filter(p => p.here).length, n = s.players.length, noSch = s.players.filter(p => !p.school).length;
  const key = p => s.sortBy === "last" ? p.last + " " + p.first : p.first + " " + p.last;
  const list = s.players.slice().sort((a, b) => key(a).localeCompare(key(b)));
  let lastL = "", body = "";
  list.forEach(p => {
    const L = (key(p)[0] || "?").toUpperCase();
    if (L !== lastL) { body += `<div class="letter" id="L_${esc(L)}">${esc(L)}</div>`; lastL = L; }
    const d = divOf(s, p), dn = d >= 0 ? s.divs[d][0] : "No division";
    body += `<div class="ci" data-ci="${esc((p.first + " " + p.last).toLowerCase())}" data-here="${p.here ? 1 : 0}" data-sch="${p.school ? 1 : 0}"><div><div class="nm">${esc(s.sortBy === "last" ? p.last + ", " + p.first : p.first + " " + p.last)}${p.fam ? " 👥" : ""}</div>
      <div class="mute">${s.by === "age" ? "Age " + esc(p.age) : "Grade " + gr(p.grade)} · ${esc(dn)} · ${p.school ? esc(p.school) : `<button class="goldtag" data-sch="${p.id}">School?</button>`}</div>
      ${editSchool === p.id ? `<div class="row" style="margin-top:6px"><input id="schin" list="schl" placeholder="School" style="flex:1"><button data-schsave="${p.id}">Save</button></div>` : ""}
      ${editP === p.id ? `<div class="grid2" style="margin-top:8px"><div><label for="ef">First name</label><input id="ef" value="${esc(p.first)}"></div><div><label for="el">Last name</label><input id="el" value="${esc(p.last)}"></div>
        <div><label for="eg">Grade (0 = K)</label><input id="eg" type="number" min="0" max="12" value="${esc(p.grade)}"></div><div><label for="ea">Age</label><input id="ea" type="number" min="3" max="20" value="${esc(p.age ?? "")}"></div>
        <div><label for="es">School</label><input id="es" list="schl" value="${esc(p.school)}"></div></div><div class="row" style="margin-top:8px"><button class="main" data-esave="${p.id}">Save</button><button data-ecancel>Cancel</button><button data-edel="${p.id}">Remove player</button></div>` : ""}</div>
      <div style="display:grid;gap:6px"><button class="${p.here ? "here" : ""}" data-in="${p.id}">${p.here ? "Here ✓" : "Check in"}</button>${editP === p.id ? "" : `<button data-edit="${p.id}" style="min-height:34px;font-size:14px">Edit</button>`}</div></div>`;
  });
  const letters = [...new Set(list.map(p => (key(p)[0] || "?").toUpperCase()))];
  return impCard() + `<div class="sticky"><div class="row" style="justify-content:space-between"><b>${here} of ${n} here</b><span class="mute">${noSch} without a school</span></div><div class="bar" style="margin:6px 0 8px"><i style="width:${n ? here / n * 100 : 0}%"></i></div>
    <input id="cq" placeholder="Search first or last name" value="${esc(cq)}" autocomplete="off">
    <div class="pills" style="margin-top:8px">${[["all", "All"], ["out", "Not here yet"], ["in", "Here"], ["nosch", "No school"]].map(([k, l]) => `<button data-cf="${k}" class="${cfilter === k ? "on" : ""}">${l}</button>`).join("")}<button id="sortby">Letters by ${s.sortBy === "last" ? "last" : "first"} name ⇄</button></div></div>
    <div class="az">${letters.map(L => `<button data-az="${esc(L)}">${esc(L)}</button>`).join("")}</div>
  <div class="card" id="cilist">${body}</div>
  <div class="card"><h2>Walk-in</h2><div class="grid2"><div><label for="wf">First name</label><input id="wf"></div><div><label for="wl">Last name</label><input id="wl"></div>
    <div><label for="wg">Grade (0 = K)</label><input id="wg" type="number" min="0" max="12" value="3"></div><div><label for="ws">School</label><input id="ws" list="schl"></div></div>
    <button id="walkin" style="margin-top:8px">Add walk-in and check in</button></div>
  ${s.players.some(p => p.fake) ? `<div class="card"><h2>Practice shortcuts</h2><div class="row"><button id="ci90">Check in a random 90%</button><button id="ciall">Check in everyone</button><button id="cireset">Reset check-in</button></div></div>` : ""}
  <div class="card"><h2>Close check-in</h2><p class="mute">Only players marked Here are paired. Round 1 is random, keeping siblings and schools apart where it can.</p>
    <button class="main bigbtn" id="start" ${here >= 2 ? "" : "disabled"}>Close check-in and pair round 1 (${here} players)</button></div>
  <datalist id="schl">${schoolList().map(x => `<option>${esc(x)}</option>`).join("")}</datalist>`;
}
const schoolList = () => [...new Set([...S().players.map(p => p.school).filter(Boolean), ...(S().players.some(p => p.fake) ? Object.keys(PRACTICE_SCHOOLS) : [])])].sort();

function vRound() {
  if (!T()) return noT();
  const t = T(), miss = E.missing(t), last = t.round >= t.rounds;
  let html = `<div class="sticky"><div class="row" style="justify-content:space-between"><div><span class="mute">Round</span> <b style="font-size:26px">${t.round}</b><span class="mute"> of ${t.rounds}</span></div>
      <div class="row">${miss.length && S().players.some(p => p.fake) ? `<button id="randres">Random results</button>` : ""}${t.final ? "" : last ? `<button class="main" id="finish" ${miss.length ? "disabled" : ""}>Final standings</button>` : `<button class="main" id="pair" ${miss.length ? "disabled" : ""}>Pair round ${t.round + 1}</button>`}</div></div>
    <input id="fq" style="margin-top:8px" placeholder="Find a name or board number" value="${esc(fq)}" autocomplete="off">
    ${t.final ? "" : `<div class="keypad"><input id="kb" type="number" inputmode="numeric" placeholder="Board" aria-label="Board number"><button data-kr="W">White won</button><button data-kr="D">Draw</button><button data-kr="B">Black won</button></div>`}</div>
    <div class="pills" style="margin-top:4px"><button data-fd="-1" class="${fdiv === -1 ? "on" : ""}">All divisions</button>${t.divs.map((d, i) => `<button data-fd="${i}" class="${fdiv === i ? "on" : ""}">${esc(d.name)}</button>`).join("")}<button id="fmiss" class="${fmiss ? "on" : ""}">Missing only</button></div>
    ${miss.length ? `<div class="missbar"><span class="mute">Missing:</span>${miss.map(m => `<button data-jump="${m.b}">${m.b}</button>`).join("")}</div>` : `<div class="okbox">All results in.${t.final ? "" : last ? " Ready for final standings." : " Ready to pair the next round."}</div>`}
    ${lastLocked(doc) ? `<p class="mute" style="margin:4px 0 0">🔒 Last round: the TV and parents' page hide these results until you reveal them (TV tab > Awards).</p>` : ""}`;
  t.divs.forEach((d, di) => {
    const R = d.rounds[t.round - 1]; if (!R) return;
    const P = pointsBefore(t, d), nm = id => esc(E.name(d, id));
    const range = R.boards.length ? `boards ${R.boards[0].b}–${R.boards[R.boards.length - 1].b}` : "no boards";
    html += `<div class="card" data-divcard="${di}"><h2>${esc(d.name)} <span class="mute" style="font-size:14px;font-weight:400">· ${range}</span></h2>
      ${R.warn ? `<div class="warnbox">${esc(R.warn)}</div>` : ""}
      ${R.boards.map((x, i) => `<div class="board ${x.r ? "" : "need"}" id="B_${x.b}" data-b="${x.b}" data-miss="${x.r ? 0 : 1}" data-txt="${esc((E.name(d, x.w) + " " + E.name(d, x.k)).toLowerCase())}"><div class="bn">${x.b}</div>
        <div class="names"><div class="chip w ${x.r === "W" ? "win" : x.r === "D" ? "draw" : ""}">${nm(x.w)} <small>(${half(P[x.w].pts)})</small></div><div class="chip b ${x.r === "B" ? "win" : x.r === "D" ? "draw" : ""}">${nm(x.k)} <small>(${half(P[x.k].pts)})</small></div></div>
        <div class="res">${[["W", "White won"], ["D", "Draw"], ["B", "Black won"]].map(([r, l]) => `<button class="${x.r === r ? "on" : ""}" data-d="${di}" data-i="${i}" data-r="${r}">${x.r === r ? "✓ " : ""}${l}</button>`).join("")}</div>
        ${x.flag ? `<div class="flag">⚠ ${esc(x.flag)}</div>` : ""}${x.by && x.by !== me ? `<div class="flag" style="color:var(--mute)">entered by ${esc(x.by)}</div>` : ""}</div>`).join("")}
      ${R.bye ? `<p><b>Bye (free ${half(E.sc(t).bye)}):</b> ${nm(R.bye)}</p>` : ""}${(R.hbyes || []).length ? `<p><b>½-point bye:</b> ${R.hbyes.map(nm).join(", ")}</p>` : ""}
      ${Object.values(d.players).some(p => p.withdrawnFrom && p.withdrawnFrom <= t.round) ? `<p class="mute">Withdrawn: ${Object.values(d.players).filter(p => p.withdrawnFrom && p.withdrawnFrom <= t.round).map(p => esc(p.first + " " + p.last)).join(", ")}</p>` : ""}</div>`;
  });
  return html + `<p class="mute" id="nohits" hidden>No boards match.</p>`;
}
function applyFilters() {
  if (view === "round" && T()) {
    const q = fq.trim().toLowerCase(), num = /^\d+$/.test(q) ? +q : null; let shown = 0;
    $$("[data-divcard]").forEach(c => {
      const di = +c.dataset.divcard; let any = 0;
      c.querySelectorAll(".board").forEach(b => { const ok = (fdiv < 0 || fdiv === di) && (!fmiss || b.dataset.miss === "1") && (!q || (num !== null ? +b.dataset.b === num : b.dataset.txt.includes(q))); b.hidden = !ok; if (ok) { any++; shown++; } });
      c.hidden = !any && (fdiv >= 0 && fdiv !== di || !!q || fmiss);
    });
    const nh = $("#nohits"); if (nh) nh.hidden = shown > 0;
  }
  if (view === "checkin" && !T()) {
    const q = cq.trim().toLowerCase();
    $$("#cilist .ci").forEach(r => { r.hidden = !((!q || r.dataset.ci.includes(q)) && (cfilter === "all" || (cfilter === "in" && r.dataset.here === "1") || (cfilter === "out" && r.dataset.here === "0") || (cfilter === "nosch" && r.dataset.sch === "0"))); });
    $$("#cilist .letter").forEach(l => { let n = l.nextElementSibling, vis = false; while (n && !n.classList.contains("letter")) { if (!n.hidden) vis = true; n = n.nextElementSibling; } l.hidden = !vis; });
  }
}

function vStand() {
  if (!T()) return noT();
  const t = T(), tb = (t.tiebreaks || E.DEFAULT_TB).filter(x => x[1]).map(x => E.TB[x[0]]), tro = S().trophies;
  return (t.final ? `<div class="okbox">Final standings. Gold rows = trophy places; "T" = exact tie to settle before awards.</div>` : `<p class="mute">Live, including results tapped this round${lastLocked(doc) ? " (only you see this; the TV and parents' page are frozen after round " + (t.round - 1) + ")" : ""}. Gold = trophy places.</p>`) +
    t.divs.map(d => {
      const { St, ord, tie } = standings(t, d, false);
      return `<div class="card"><h2>${esc(d.name)}</h2><table><tr><th class="n">#</th><th>Player</th><th class="n">Pts</th><th class="n">Buchholz</th><th class="n">Wins</th></tr>
      ${ord.map((id, j) => { const p = d.players[id], out = p.withdrawnFrom && p.withdrawnFrom <= t.round;
        return `<tr class="${j < tro && !out ? "tro" : ""}"><td class="n">${tie[j] ? "T" : ""}${j + 1}</td><td>${esc(E.name(d, id))}${out ? ' <span class="mute">(withdrew)</span>' : ""}<div class="mute">${esc(p.school || "No school")} · ${St[id].col.split("").map(c => c === "W" ? "⚪" : c === "B" ? "⚫" : "–").join("")}</div></td><td class="n"><b>${half(St[id].pts)}</b></td><td class="n">${half(St[id].bch)}</td><td class="n">${St[id].wins}</td></tr>`; }).join("")}</table>
      <p class="mute">Ties broken by: ${tb.length ? tb.map(esc).join(", then ") : "nothing (shared places)"}. Circles = colors by round; – = bye.</p></div>`;
    }).join("");
}

// ---------- TV remote ----------
function vTv() {
  const screens = [["welcome", "Welcome"], ["find", "Find your name"], ["split", "Find + Pairings"], ["pairings", "Pairings"], ["standings", "Standings"], ["awards", "Awards title"]];
  const t = T(), winners = t && t.final ? t.divs.map(d => { const { St, ord, tie } = standings(t, d, false); return { d, list: ord.filter(id => !(d.players[id].withdrawnFrom)).slice(0, S().trophies).map((id, j) => ({ id, place: j + 1, pts: St[id].pts, tie: tie[ord.indexOf(id)] })) }; }) : [];
  return `<div class="card"><h2>TV screen</h2><p class="mute">The TV shows what you pick here. Open the TV link on the laptop connected by HDMI (More > Share links).</p>
    <div class="screens" style="margin-top:8px">${screens.map(([k, l]) => `<button data-scr="${k}" class="${tv.screen === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
  <div class="card"><h2>Countdown</h2><div class="pills">${[1, 2, 3, 5, 10, 15].map(m => `<button data-cd="${m}">${m} min</button>`).join("")}<button data-cd="0">Stop</button></div>${tv.cd > Date.now() ? `<p class="mute">Running: ends at ${new Date(tv.cd).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>` : ""}</div>
  <div class="card"><h2>Message bar</h2><div class="row"><input id="tvmsg" value="${esc(tv.msg)}" placeholder="Pizza is in the cafeteria!" style="flex:1"><button id="tvmsgset">Show</button><button id="tvmsgclear">Clear</button></div></div>
  <div class="card"><h2>Look and results</h2><div class="pills"><button data-theme="dark" class="${tv.theme === "dark" ? "on" : ""}">Dark (Winter night)</button><button data-theme="light" class="${tv.theme === "light" ? "on" : ""}">Light (bright rooms)</button></div>
    <label style="margin-top:10px;display:flex;gap:8px;align-items:center"><input id="tvres" type="checkbox" ${tv.showRes ? "checked" : ""} style="width:auto;min-height:0"> Show results and live standings on the TV</label></div>
  <div class="card"><h2>Awards</h2>${!t ? `<p class="mute">After the last round.</p>` : !t.final ? `<p class="mute">After the last round, tap Final standings on the Round tab. Winners show up here.</p>` : `
    <div class="row"><button class="main" id="reveal">${doc.reveal ? "✓ Final standings revealed" : "Reveal final standings (TV + parents)"}</button>${doc.reveal ? `<button id="unreveal">Hide again</button>` : ""}</div>
    <p class="mute">Spotlight one winner at a time, last place first. Tie notes are for you to announce.</p>
    ${winners.map(w => `<h3 style="margin-top:12px">${esc(w.d.name)}</h3>${w.list.slice().reverse().map(x => `<div class="spot"><div><b>${x.place}. ${esc(E.name(w.d, x.id))}</b> <span class="mute">${half(x.pts)} pts${x.tie ? " · tied: check tiebreak" : ""}</span></div><button data-spot="${w.d.name}|${x.id}|${x.place}">Spotlight</button></div>`).join("")}`).join("")}
    <button id="spotoff" style="margin-top:8px">Turn spotlight off</button>`}</div>`;
}

// ---------- More: fixes, share, checks, help ----------
function vMore() {
  return `<div class="card"><h2>More</h2><div class="screens" style="margin-top:8px">
    <button data-go="share" class="bigbtn">🔗 Share links</button><button data-go="fix" class="bigbtn">🛠 Fixes</button><button data-go="check" class="bigbtn">✓ Checks</button><button data-go="help" class="bigbtn">🆘 Something's wrong</button></div></div>
    <div class="card"><h2>All tournaments</h2><p class="mute">Go back to your list to open another tournament or start a new one.</p><button id="home">My tournaments</button></div>`;
}
function playerOptions() {
  return T().divs.map((d, di) => `<optgroup label="${esc(d.name)}">${Object.values(d.players).sort((a, b) => (a.first + a.last).localeCompare(b.first + b.last)).map(p => `<option value="${di}|${p.id}">${esc(p.first + " " + p.last)}${p.withdrawnFrom ? " (withdrawn)" : ""}</option>`).join("")}</optgroup>`).join("");
}
const nameAny = id => { for (const d of T().divs) if (d.players[id]) return E.name(d, id); return id; };
function vFix() {
  if (!T()) return noT();
  const t = T(), nxt = t.round + 1, canNext = nxt <= t.rounds;
  return `<div class="card"><h2>A player</h2><label for="fp">Pick a player</label><select id="fp">${playerOptions()}</select>
    <div class="row" style="margin-top:10px"><button id="wd">Withdraw</button><button id="unwd">Undo withdraw</button><button id="hb" ${canNext ? "" : "disabled"}>½-point bye in round ${nxt}</button></div>
    <p class="mute">Withdraw: if nobody in that division has a result yet this round, the division is re-paired now; otherwise they're out from round ${nxt}. Half-point byes: one per player, not in the last round (you'll be asked).</p></div>
  <div class="card"><details><summary>Edit a player's name or school</summary><label for="xp">Player</label><select id="xp">${playerOptions()}</select>
    <div class="grid2" style="margin-top:8px"><div><label for="xf">First name</label><input id="xf"></div><div><label for="xl">Last name</label><input id="xl"></div><div><label for="xs">School</label><input id="xs"></div></div>
    <p class="mute">Leave a box empty to keep it.</p><button id="xsave">Save changes</button></details></div>
  <div class="card"><h2>Late arrival</h2><div class="grid2"><div><label for="lf">First name</label><input id="lf"></div><div><label for="ll">Last name</label><input id="ll"></div>
    <div><label for="ld">Division</label><select id="ld">${t.divs.map((d, i) => `<option value="${i}">${esc(d.name)}</option>`).join("")}</select></div><div><label for="ls">School</label><input id="ls"></div></div>
    <div class="row" style="margin-top:8px"><button id="late" ${canNext ? "" : "disabled"}>Add: plays from round ${nxt}, 0 points</button></div></div>
  <div class="card"><h2>Keep two players apart</h2><p class="mute">Siblings, schools and districts are already kept apart (Setup > pairing priorities). This is for anyone else, like two friends.</p>
    <div class="grid2"><div><label for="a1">Player 1</label><select id="a1">${playerOptions()}</select></div><div><label for="a2">Player 2</label><select id="a2">${playerOptions()}</select></div></div>
    <label style="margin-top:8px;display:flex;gap:8px;align-items:center"><input id="aall" type="checkbox" style="width:auto;min-height:0"> Every round (default: early rounds only, so leaders can still meet in the last 2)</label>
    <button id="avoid" style="margin-top:8px">Keep apart from the next pairing</button>
    ${(t.avoid || []).length ? `<ul>${t.avoid.map(([a, b, all], i) => `<li>${esc(nameAny(a))} and ${esc(nameAny(b))}${all ? " (every round)" : ""} <button data-unav="${i}">Remove</button></li>`).join("")}</ul>` : ""}</div>
  <div class="card"><h2>This round</h2>
    <div class="grid2"><div><label for="sb">Colors swapped at board #</label><input id="sb" type="number" min="1" inputmode="numeric"></div><div style="align-self:end"><button id="swap">Swap White and Black</button></div></div>
    <div class="grid2" style="margin-top:10px"><div><label for="rd">Re-pair a division</label><select id="rd">${t.divs.map((d, i) => `<option value="${i}">${esc(d.name)}</option>`).join("")}</select></div><div style="align-self:end"><button id="repair">Re-pair (only before results)</button></div></div>
    <div class="row" style="margin-top:10px"><button id="undo">Undo round ${t.round} pairing</button><button id="clearres">Clear this round's results</button></div></div>`;
}
function vShare() {
  const my = (JSON.parse(localStorage.getItem("ct_my") || "[]")).find(x => x.tid === doc.id), k = my ? my.keys : null;
  if (!k) return `<div class="card"><h2>Share links</h2><p class="mute">Links can only be made on a device that has your control link saved.</p></div>`;
  const L = (params) => base + "?" + new URLSearchParams(params).toString();
  const divs = T() ? T().divs.map(d => d.name) : S().divs.map(d => d[0]);
  const box = (title, url, note, qr) => `<div class="card"><h2>${title}</h2><p class="mute">${note}</p><div class="linkbox"><code>${esc(url)}</code><button data-copy="${esc(url)}">Copy</button></div>${qr ? `<div class="qr">${qrSvg(url)}</div>` : ""}</div>`;
  return `${sync.mode === "local" ? `<div class="warnbox">The cloud isn't connected yet, so these links only work on this device. They'll work everywhere once Firebase is set up.</div>` : ""}
    ${box("👨‍⚖️ Arbiters", L({ t: doc.id, k: k.arb, r: "arb" }), "Send this to Igor or Sherif. It opens their results page; they pick their division. Works on any phone, no sign-in.")}
    ${divs.map((n, i) => `<div class="linkbox"><span class="mute">${esc(n)} only</span><button data-copy="${esc(L({ t: doc.id, k: k.arb, r: "arb", d: i }))}">Copy</button></div>`).join("")}
    ${box("📺 TV", L({ t: doc.id, k: k.tv, r: "tv" }), "Open on the laptop connected to the TV or projector, then full screen (F11, or F in the installed app).")}
    ${box("👪 Parents and players", L({ t: doc.id, r: "view" }), "View-only pairings and standings, first names and last initials. Put the QR on the TV and the welcome sign.", true)}
    ${box("🎛 Your control link", L({ t: doc.id, k: k.owner }), "Full control. Keep it private. Open it on your laptop to control from there too.")}
    <div class="card"><h2>Turn off arbiter and TV links</h2><p class="mute">If a link got forwarded, this makes new arbiter and TV links. Old ones stop working right away. Your control link stays the same.</p><button id="rotate">Make new arbiter and TV links</button></div>`;
}
function vCheck() {
  if (!T()) return noT();
  const c = F.health(doc);
  const flags = T().divs.flatMap(d => d.rounds.flatMap((R, ri) => R.boards.filter(x => x.flag).map(x => `${d.name}, round ${ri + 1}, board ${x.b}: ${E.name(d, x.w)} vs ${E.name(d, x.k)} (${x.flag})`)));
  return `<div class="card"><h2>Rule check</h2>${c.errs.length ? `<div class="warnbox"><b>${c.errs.length} problem(s):</b><ul>${c.errs.map(e => `<li>${esc(e)}</li>`).join("")}</ul><button data-go="help">Get help</button></div>` : `<div class="okbox"><b>All rules OK.</b> Nobody paired twice or left out, points add up, standings in order.</div>`}
    ${c.notes.length ? `<p class="mute">${c.notes.map(esc).join("<br>")}</p>` : ""}</div>
    <div class="card"><h2>Flagged boards (${flags.length})</h2>${flags.length ? `<ul>${flags.map(f => `<li>${esc(f)}</li>`).join("")}</ul>` : `<p class="mute">None so far.</p>`}<p class="mute">A flag only appears when there was no other way.</p></div>`;
}
function vHelp() {
  const snaps = F.snapshots(doc.id).slice().reverse();
  return `<div class="card"><h2>🆘 Something's wrong</h2><p class="mute">Copies where you are, what you did last, any errors, and all the tournament data. Paste it to Claude with a line about what happened.</p>
    <label for="prob">What happened (optional)</label><input id="prob" placeholder="Board 12 shows the wrong players">
    <button class="main bigbtn" id="report" style="margin-top:8px">Copy for Claude</button><textarea id="repout" hidden readonly></textarea></div>
  <div class="card"><h2>Go back to an earlier point</h2><p class="mute">Saved on this device after every pairing and before big changes.</p>
    ${snaps.length ? snaps.map((s, i) => `<div class="spot"><div><b>${esc(s.label)}</b> <span class="mute">${new Date(s.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span></div><button data-snap="${snaps.length - 1 - i}">Go back</button></div>`).join("") : `<p class="mute">None yet.</p>`}</div>
  <div class="card"><h2>Load a fixed copy from Claude</h2><textarea id="fixin" placeholder="Paste the data Claude gave you"></textarea><button id="loadfix" style="margin-top:8px">Check and load it</button></div>
  <div class="card"><h2>Security self-test</h2><p class="mute">Tries what a stranger without a link would try.</p><button id="sectest">Run the test</button><div id="secout"></div></div>
  <div class="card"><h2>About</h2><p class="mute">Version ${F.APP_VERSION} · ${sync.mode === "cloud" ? "Cloud connected" : "This device only"} · tournament ${esc(doc.id)}</p></div>`;
}

// ---------- actions ----------
const curDivHasResults = di => { const R = T().divs[di].rounds[T().round - 1]; return R && R.boards.some(x => x.r); };
function act(label, fn) { try { const m = fn(); commit(label, m); if (m) toast(m); } catch (e) { toast(e.message); F.log("refused " + label, e.message); render(); } }
async function setResult(x, r) {
  if (T().final) return toast("Tournament is final");
  if (x.r && x.r !== r && await ask(`Board ${x.b} already says ${resText(x.r)}. Change it?`, ["Change it", "Keep it"]) !== 0) return;
  const old = { r: x.r, at: x.at, by: x.by };
  x.r = x.r === r ? "" : r; x.at = Date.now(); x.by = me;
  commit("result", `board ${x.b}: ${resText(x.r)}`);
  toast(`Board ${x.b}: ${x.r ? resText(x.r) : "cleared"}`, () => { Object.assign(x, old, { at: Date.now() }); commit("undo result", "board " + x.b); });
}
const findBoard = n => { for (const d of T().divs) { const x = d.rounds[T().round - 1]?.boards.find(y => y.b === n); if (x) return x; } return null; };

function bind() {
  const on = (id, f, ev = "click") => { const el = $("#" + id); if (el) el.addEventListener(ev, f); };
  $$("[data-go]").forEach(b => b.onclick = () => go(b.dataset.go));
  const s = S();
  // setup
  [["tname", "name"], ["torg", "org"], ["tdate", "date"], ["tvenue", "venue"], ["tstart", "start"]].forEach(([id, k]) => on(id, e => { s[k] = e.target.value; doc.rev++; saveLocal(); pushState(); }, "change"));
  on("trounds", e => { s.rounds = +e.target.value; commit("rounds", s.rounds); }, "change");
  on("ttro", e => { s.trophies = +e.target.value; commit("trophies", s.trophies); }, "change");
  on("thide", e => { s.hideLast = e.target.value === "1"; commit("surprise last round", s.hideLast); }, "change");
  $$("[data-quick]").forEach(b => b.onclick = () => { s.players = s.players.filter(p => !p.fake).concat(fakePlayers(+b.dataset.quick)); commit("fake players", b.dataset.quick); toast(b.dataset.quick + " practice players added. Next: Check-in."); });
  on("clearfake", () => { s.players = s.players.filter(p => !p.fake); commit("removed fake players"); });
  $$("[data-move]").forEach(x => x.onchange = () => { const p = s.players.find(y => y.id === x.dataset.move); p.div = +x.value; commit("moved player", p.first); });
  $$("[data-by]").forEach(b => b.onclick = () => { if (s.by === b.dataset.by) return; s.by = b.dataset.by; s.divs = s.by === "age" ? [["Ages 5-7", 5, 7], ["Ages 8-10", 8, 10], ["Ages 11+", 11, 20]] : clone(PRESETS.three[1]); s.players.forEach(p => delete p.div); commit("divide by", s.by); });
  $$("[data-pre]").forEach(b => b.onclick = () => { s.by = PRESETS[b.dataset.pre][0]; s.divs = clone(PRESETS[b.dataset.pre][1]); s.players.forEach(p => delete p.div); commit("division preset", b.dataset.pre); });
  $$("[data-even]").forEach(b => b.onclick = () => act("even split", () => { evenSplit(s, +b.dataset.even); return "Split into " + b.dataset.even + " divisions as evenly as possible"; }));
  $$("[data-dn]").forEach(i => i.onchange = () => { s.divs[+i.dataset.dn][0] = i.value.trim() || "Division " + (+i.dataset.dn + 1); commit("division name"); });
  $$("[data-dl]").forEach(i => i.onchange = () => { s.divs[+i.dataset.dl][1] = +i.value; commit("division range"); });
  $$("[data-dh]").forEach(i => i.onchange = () => { s.divs[+i.dataset.dh][2] = +i.value; commit("division range"); });
  $$("[data-ddel]").forEach(b => b.onclick = () => { const i = +b.dataset.ddel; s.divs.splice(i, 1); s.players.forEach(p => { if (p.div === i) delete p.div; else if (p.div > i) p.div--; }); commit("removed division"); });
  on("adddiv", () => { s.divs.push(["Division " + (s.divs.length + 1), 0, 0]); commit("added division"); });
  $$("[data-sc]").forEach(x => x.onchange = () => { [s, T()].forEach(o => { if (o) { o.scoring = Object.assign({}, E.SC, o.scoring); o.scoring[x.dataset.sc] = +x.value; } }); commit("points", x.dataset.sc + "=" + x.value); toast("Points updated; standings recalculated"); });
  const prio = (b, f) => { const k = b.dataset.pk; [s, T()].forEach(o => { if (o) { o[k] = clone(o[k] || (k === "rules" ? E.DEFAULT_RULES : E.DEFAULT_TB)); f(o[k]); } }); commit("priorities", k); };
  $$("[data-up]").forEach(b => b.onclick = () => prio(b, L => { const i = +b.dataset.up; [L[i - 1], L[i]] = [L[i], L[i - 1]]; }));
  $$("[data-dn2]").forEach(b => b.onclick = () => prio(b, L => { const i = +b.dataset.dn2; [L[i + 1], L[i]] = [L[i], L[i + 1]]; }));
  $$("[data-tg]").forEach(b => b.onclick = () => prio(b, L => { const i = +b.dataset.tg; L[i][1] = !L[i][1]; }));
  on("resetprio", () => { [s, T()].forEach(o => { if (o) { o.rules = clone(E.DEFAULT_RULES); o.tiebreaks = clone(E.DEFAULT_TB); } }); commit("reset priorities"); });
  // check-in
  on("cq", e => { cq = e.target.value; applyFilters(); }, "input");
  $$("[data-cf]").forEach(b => b.onclick = () => { cfilter = b.dataset.cf; render(); });
  on("sortby", () => { s.sortBy = s.sortBy === "last" ? "first" : "last"; commit("sort letters", s.sortBy); });
  $$("[data-az]").forEach(b => b.onclick = () => document.getElementById("L_" + b.dataset.az)?.scrollIntoView({ block: "start" }));
  $$("[data-in]").forEach(b => b.onclick = () => { const p = s.players.find(x => x.id === b.dataset.in); p.here = !p.here; commit(p.here ? "check in" : "un-check", p.first + " " + p.last); if (p.here) toast(p.first + " " + p.last + " checked in", () => { p.here = false; commit("undo check-in", p.first); }); });
  $$("button[data-sch]").forEach(b => b.onclick = () => { editSchool = b.dataset.sch; render(); $("#schin")?.focus(); });
  $$("[data-schsave]").forEach(b => b.onclick = () => { const p = s.players.find(x => x.id === b.dataset.schsave), v = $("#schin").value.trim(); if (v) { p.school = v; p.district = PRACTICE_SCHOOLS[v] || p.district || ""; } editSchool = null; commit("school", p.first); });
  $$("[data-edit]").forEach(b => b.onclick = () => { editP = b.dataset.edit; editSchool = null; render(); $("#ef")?.focus(); });
  $$("[data-ecancel]").forEach(b => b.onclick = () => { editP = null; render(); });
  $$("[data-esave]").forEach(b => b.onclick = () => { const p = s.players.find(x => x.id === b.dataset.esave), f = $("#ef").value.trim(), l = $("#el").value.trim(); if (!f || !l) return toast("First and last name can't be empty");
    Object.assign(p, { first: f, last: l, grade: Math.max(0, Math.min(12, +$("#eg").value || 0)), age: +$("#ea").value || p.age, school: $("#es").value.trim() }); editP = null; commit("edited player", f + " " + l); toast("Saved " + f + " " + l); });
  $$("[data-edel]").forEach(b => b.onclick = async () => { const p = s.players.find(x => x.id === b.dataset.edel); if (await ask("Remove " + p.first + " " + p.last + " from the list?", ["Remove", "Keep"]) !== 0) return; s.players = s.players.filter(x => x !== p); editP = null; commit("removed player", p.first + " " + p.last); });
  on("impread", async () => {
    impMsg = ""; imp = null;
    try {
      const file = $("#impfile").files[0]; let text = $("#imptxt").value;
      if (file && /^image\//.test(file.type)) throw new Error("Pictures can't be read here yet. Send it to Claude and paste the list back here.");
      if (file) { toast("Reading " + file.name + "…"); text = /pdf$/i.test(file.name) || file.type === "application/pdf" ? await pdfText(file) : await file.text(); }
      if (!text.trim()) throw new Error("Pick a file or paste a list first.");
      imp = parseList(text, schoolList()); if (!imp.length) throw new Error("No names found. Try pasting the list as text.");
      F.log("read list", imp.length + " rows");
    } catch (e) { impMsg = e.message; F.log("import failed", e.message); }
    render();
  });
  $$("[data-impon]").forEach(c => c.onchange = () => { imp[+c.dataset.impon].on = c.checked; render(); });
  on("impswap", () => { imp.forEach(r => [r.first, r.last] = [r.last, r.first]); render(); });
  on("impcancel", () => { imp = null; impMsg = ""; render(); });
  const doImport = replace => { const rows = imp.filter(r => r.on).map((r, i) => ({ id: "i" + Date.now().toString(36) + i, first: r.first, last: r.last, grade: r.grade ?? 0, age: r.age ?? (r.grade != null ? r.grade + 5 : null), school: r.school, district: "", fam: "", here: false }));
    s.players = replace ? rows : s.players.concat(rows); imp = null; commit(replace ? "replaced list" : "imported", rows.length + " players"); toast(rows.length + " players " + (replace ? "loaded" : "added")); };
  on("impadd", () => doImport(false));
  on("imprep", async () => { if (await ask("Replace all " + s.players.length + " players with the imported list?", ["Replace", "Cancel"]) === 0) doImport(true); });
  on("walkin", () => { const f = $("#wf").value.trim(), l = $("#wl").value.trim(); if (!f || !l) return toast("Type a first and last name"); const g = Math.max(0, Math.min(12, +$("#wg").value || 0)); s.players.push({ id: "w" + Date.now().toString(36), first: f, last: l, grade: g, age: g + 5, school: $("#ws").value.trim(), district: "", fam: "", here: true }); commit("walk-in", f + " " + l); toast(f + " " + l + " added and checked in"); });
  on("ci90", () => { s.players.forEach(p => p.here = Math.random() < .9); commit("practice check-in 90%"); });
  on("ciall", () => { s.players.forEach(p => p.here = true); commit("practice check-in all"); });
  on("cireset", () => { s.players.forEach(p => p.here = false); commit("reset check-in"); });
  on("start", () => act("closed check-in, paired round 1", () => {
    const here = s.players.filter(p => p.here), { g, un } = groups(s, here);
    if (un.length) throw new Error(un.length + " checked-in player(s) fit no division. Fix it in Setup > Divisions.");
    const parts = g.filter(x => x.list.length);
    if (parts.some(x => x.list.length < 2)) throw new Error("Every division needs at least 2 players here.");
    here.forEach(p => { if (!p.fam && p.school) { const sib = here.find(o => o !== p && o.last === p.last && o.school === p.school); if (sib) { p.fam = sib.fam || ("fam_" + p.last + "_" + p.school); sib.fam = sib.fam || p.fam; } } });
    F.snapshot(doc, "Before round 1");
    doc.T = { name: s.name, rounds: s.rounds, round: 0, seed: String(Math.random()), avoid: [], scoring: clone(s.scoring), rules: clone(s.rules), tiebreaks: clone(s.tiebreaks),
      divs: parts.map(x => ({ name: x.name, players: Object.fromEntries(x.list.map(p => [p.id, { ...p }])), rounds: [] })) };
    E.pairNext(doc.T); view = "round"; fq = ""; fdiv = -1; fmiss = false; window.scrollTo(0, 0); watchResults(); F.snapshot(doc, "Round 1 paired");
    return "Check-in closed. Round 1 paired.";
  }));
  // round
  $$(".res button").forEach(b => b.onclick = () => setResult(T().divs[+b.dataset.d].rounds[T().round - 1].boards[+b.dataset.i], b.dataset.r));
  on("fq", e => { fq = e.target.value; applyFilters(); }, "input");
  $$("[data-fd]").forEach(b => b.onclick = () => { fdiv = +b.dataset.fd; render(); });
  on("fmiss", () => { fmiss = !fmiss; render(); });
  $$("[data-kr]").forEach(b => b.onclick = async () => { const n = +$("#kb").value, x = findBoard(n); if (!x) return toast(n ? "No board " + n + " this round" : "Type a board number first"); await setResult(x, b.dataset.kr); const k = $("#kb"); if (k) { k.value = ""; k.focus(); } });
  $$("[data-jump]").forEach(b => b.onclick = () => { fq = ""; fdiv = -1; fmiss = false; render(); const el = document.getElementById("B_" + b.dataset.jump); if (el) { el.scrollIntoView({ block: "start", behavior: "smooth" }); el.classList.add("hit"); } });
  on("randres", () => act("practice random results", () => { let n = 0; T().divs.forEach(d => d.rounds[T().round - 1].boards.forEach(x => { if (!x.r) { const u = Math.random(); x.r = u < .46 ? "W" : u < .9 ? "B" : "D"; x.at = Date.now(); x.by = me; n++; } })); return n + " random results filled"; }));
  on("pair", () => act("paired round " + (T().round + 1), () => { F.snapshot(doc, "End of round " + T().round); E.pairNext(T()); fq = ""; fmiss = false; window.scrollTo(0, 0); watchResults(); F.snapshot(doc, "Round " + T().round + " paired"); return "Round " + T().round + " paired"; }));
  on("finish", () => act("final standings", () => { F.snapshot(doc, "End of round " + T().round); T().final = true; view = "stand"; return "Final standings. Reveal them from the TV tab during awards."; }));
  // TV remote
  $$("[data-scr]").forEach(b => b.onclick = () => setTv({ screen: b.dataset.scr, spot: null }));
  $$("[data-cd]").forEach(b => b.onclick = () => setTv({ cd: +b.dataset.cd ? Date.now() + b.dataset.cd * 60000 : 0 }));
  on("tvmsgset", () => setTv({ msg: $("#tvmsg").value.trim() }));
  on("tvmsgclear", () => setTv({ msg: "" }));
  $$("[data-theme]").forEach(b => b.onclick = () => setTv({ theme: b.dataset.theme }));
  on("tvres", e => setTv({ showRes: e.target.checked }), "change");
  on("reveal", () => { doc.reveal = true; commit("revealed final standings"); setTv({ screen: "standings", spot: null }); });
  on("unreveal", () => { doc.reveal = false; commit("hid final standings"); });
  $$("[data-spot]").forEach(b => b.onclick = () => { const [dn, id, place] = b.dataset.spot.split("|"), d = T().divs.find(x => x.name === dn), { St } = standings(T(), d, false), p = d.players[id];
    setTv({ screen: "spot", spot: { name: p.first + " " + p.last, school: p.school || "", div: dn, place: +place, pts: St[id].pts } }); });
  on("spotoff", () => setTv({ screen: "awards", spot: null }));
  // more / fixes
  on("home", () => { location.href = base; });
  const sel = id => { const v = $("#" + id).value.split("|"); return { di: +v[0], id: v[1], d: T().divs[+v[0]], p: T().divs[+v[0]].players[v[1]] }; };
  on("wd", () => act("withdraw", () => {
    const { di, d, p } = sel("fp");
    if (p.withdrawnFrom) throw new Error(p.first + " is already withdrawn.");
    if (!curDivHasResults(di) && !T().final) { F.snapshot(doc, "Before withdrawing " + p.first); p.withdrawnFrom = T().round; E.repairDiv(T(), di); clearRoundResults(); return `${p.first} ${p.last} withdrawn. ${d.name} round ${T().round} re-paired.`; }
    p.withdrawnFrom = T().round + 1; return `${p.first} ${p.last} is out from round ${T().round + 1}.`;
  }));
  on("unwd", () => act("undo withdraw", () => {
    const { p } = sel("fp");
    if (!p.withdrawnFrom) throw new Error(p.first + " isn't withdrawn.");
    if (p.withdrawnFrom <= T().round) throw new Error(`${p.first} already missed a round. Bringing them back needs a decision on those rounds: use Something's wrong > Copy for Claude.`);
    delete p.withdrawnFrom; return `${p.first} is back in from round ${T().round + 1}.`;
  }));
  on("hb", async () => {
    const { p } = sel("fp"), r = T().round + 1;
    p.hbyeRounds = p.hbyeRounds || [];
    if (p.hbyeRounds.includes(r)) return toast("Already has a ½-point bye that round");
    if (p.withdrawnFrom) return toast(p.first + " is withdrawn");
    if (r === T().rounds && await ask("No half-point byes in the last round, unless Igor allows it. Allow anyway?", ["Igor allows it", "Cancel"]) !== 0) return;
    if (p.hbyeRounds.length && await ask(p.first + " already had one. A second one only if Igor allows it. Allow?", ["Igor allows it", "Cancel"]) !== 0) return;
    p.hbyeRounds.push(r); commit("half-point bye", p.first + " round " + r); toast(`${p.first} ${p.last}: ½-point bye in round ${r}`);
  });
  on("xp", () => { const { p } = sel("xp"); $("#xf").placeholder = p.first; $("#xl").placeholder = p.last; $("#xs").placeholder = p.school || "School"; }, "change");
  on("xsave", () => act("edited player", () => { const { p } = sel("xp"), f = $("#xf").value.trim(), l = $("#xl").value.trim(), sc = $("#xs").value.trim();
    if (!f && !l && !sc) throw new Error("Type a change first.");
    if (f) p.first = f; if (l) p.last = l; if (sc) p.school = sc;
    const sp = s.players.find(x => x.id === p.id); if (sp) Object.assign(sp, { first: p.first, last: p.last, school: p.school });
    return "Saved " + p.first + " " + p.last; }));
  on("late", () => act("late arrival", () => { const f = $("#lf").value.trim(), l = $("#ll").value.trim(); if (!f || !l) throw new Error("Type a first and last name");
    const d = T().divs[+$("#ld").value], id = "L" + Date.now().toString(36);
    d.players[id] = { id, first: f, last: l, grade: 0, age: 0, school: $("#ls").value.trim(), district: "", fam: "", joinRound: T().round + 1 };
    s.players.push({ ...d.players[id], here: true });
    return `${f} ${l} joins ${d.name} in round ${T().round + 1} with 0 points.`; }));
  on("avoid", () => act("keep apart", () => { const a = sel("a1"), b = sel("a2"); if (a.id === b.id) throw new Error("Pick two different players."); if (a.di !== b.di) throw new Error("They're in different divisions, so they can't meet anyway."); T().avoid.push([a.id, b.id, $("#aall").checked]); return `${a.p.first} and ${b.p.first} kept apart from the next pairing.`; }));
  $$("[data-unav]").forEach(b => b.onclick = () => { T().avoid.splice(+b.dataset.unav, 1); commit("removed keep-apart"); });
  on("swap", () => act("swapped colors", () => { const n = +$("#sb").value, x = findBoard(n); if (!x) throw new Error("No board " + n + " this round."); [x.w, x.k] = [x.k, x.w]; x.r = ""; x.at = Date.now(); x.by = me; return `Board ${n} swapped. Re-tap the result from the real colors.`; }));
  on("repair", () => act("re-paired division", () => { const di = +$("#rd").value; F.snapshot(doc, "Before re-pairing " + T().divs[di].name); E.repairDiv(T(), di); clearRoundResults(); return T().divs[di].name + " re-paired."; }));
  on("undo", async () => {
    if (T().divs.some((d, di) => curDivHasResults(di))) return toast("Clear this round's results first.");
    if (await ask(`Undo the round ${T().round} pairing?`, ["Undo it", "Cancel"]) !== 0) return;
    F.snapshot(doc, "Before undoing round " + T().round); clearRoundResults();
    T().divs.forEach(d => d.rounds.pop()); T().round--; T().final = false;
    if (T().round === 0) { doc.T = null; view = "checkin"; } watchResults(); commit("undid pairing"); toast("Pairing undone");
  });
  on("clearres", async () => { if (await ask("Clear every result entered this round?", ["Clear them", "Cancel"]) !== 0) return; F.snapshot(doc, "Before clearing round " + T().round + " results"); clearRoundResults(); T().divs.forEach(d => d.rounds[T().round - 1]?.boards.forEach(x => { x.r = ""; x.at = Date.now(); })); T().final = false; commit("cleared results"); });
  // share
  $$("[data-copy]").forEach(b => b.onclick = () => { copyText(b.dataset.copy); F.log("copied link"); });
  on("rotate", async () => {
    if (await ask("Make new arbiter and TV links? The old ones stop working right away. You'll need to send the new arbiter link again.", ["Make new links", "Cancel"]) !== 0) return;
    const my = JSON.parse(localStorage.getItem("ct_my") || "[]"), m = my.find(x => x.tid === doc.id);
    const keys = { owner: m.keys.owner, arb: randomKey(20), tv: randomKey(20) };
    try { await sync.rotate(keys); m.keys = keys; localStorage.setItem("ct_my", JSON.stringify(my)); F.log("rotated links"); toast("New links made. Old ones are off."); render(); } catch (e) { F.recordError("rotating links", e); toast("Couldn't make new links: " + e.message); }
  });
  // help
  on("report", () => { const txt = F.report(doc, { role: "director", sync: sync.mode + (sync.online ? "" : " (offline)"), problem: $("#prob").value.trim() }); copyText(txt, $("#repout")); F.log("copied report"); });
  $$("[data-snap]").forEach(b => b.onclick = async () => { const sn = F.snapshots(doc.id)[+b.dataset.snap]; if (await ask(`Go back to "${sn.label}"? Anything after that is undone (a copy of now is saved first).`, ["Go back", "Cancel"]) !== 0) return;
    F.snapshot(doc, "Before going back"); const rev = doc.rev; doc = sn.doc; doc.rev = rev + 1; clearRoundResults(); watchResults(); commit("restored snapshot", sn.label); toast("Back to: " + sn.label); });
  on("loadfix", async () => { try { const d = F.parseFixed($("#fixin").value); if (d.id !== doc.id && await ask("This data is from a different tournament. Load it here anyway?", ["Load it", "Cancel"]) !== 0) return;
    F.snapshot(doc, "Before loading a fixed copy"); const rev = doc.rev; doc = d; doc.id = doc.id || d.id; doc.rev = rev + 1; clearRoundResults(); watchResults(); commit("loaded fixed copy"); toast("Fixed copy loaded and checked"); } catch (e) { toast(e.message); } });
  on("sectest", async () => { $("#secout").innerHTML = `<p class="mute">Testing…</p>`; const r = await selfTest(doc.id); F.log("security test", r.map(x => x.ok).join(","));
    $("#secout").innerHTML = r.map(x => `<p>${x.ok === null ? "•" : x.ok ? "✅" : "❌"} ${esc(x.test)}${x.ok === false ? ` <b>(problem: ${esc(x.detail)})</b>` : ""}</p>`).join(""); });
}
