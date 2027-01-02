// Director (your control app): setup, check-in, rounds, standings, TV remote, share links, fixes, fail switch.
import E from "./engine.js";
import { $, $$, esc, half, gr, clone, toast, ask, copyText, qrSvg, resText } from "./ui.js";
import { PRESETS, DEFAULT_TV, divOf, groups, hostLine, planEven, applyEven, fixDoc, fakePlayers, PRACTICE_SCHOOLS, pointsBefore, standings, mergeResults, lastLocked } from "./model.js";
import { parseList, fileText } from "./parse.js";
import { boardState, publicData, boardDb, isFinal, names } from "./bridge.js";
import { bigFrame, resultsOf } from "./tv.js";
import { openSheet, closeSheet } from "./sheet.js";
import { watchTvs } from "./tvs.js";
import * as PZL from "./puzzles.js";
import * as PP from "./papers.js";
import { keepAwake } from "./awake.js";
import * as EM from "./emcee.js";
import * as Look from "./look.js";
import * as F from "./failsafe.js";
import { randomKey, selfTest } from "./sync.js";

let doc, sync, me, tv = clone(DEFAULT_TV), view = "setup", base = "";
let fq = "", fdiv = -1, fmiss = false, cq = "", cfilter = "all", imp = null, impMsg = "", impBusy = "", emI = -1, emEdit = false, board = null, resUnsub = null, stateTimer = null, pubTimer = null, lastRound = -1;
const S = () => doc.setup, T = () => doc.T;
const saveLocal = () => { try { localStorage.setItem("ct_doc_" + doc.id, JSON.stringify(doc)); } catch (e) {} };

// the TV remote's puzzle picker: look through puzzles here first, then put one on the TV. Shown puzzles travel inside the TV settings.
const pzL = {}, pzI = {}; let pzBusy = false;
window.CTPUZ = {
  levels: PZL.LEVELS.map(l => [l[0], l[1]]), cur: l => (pzL[l] || [])[pzI[l] || 0] || null, at: l => pzL[l] ? [pzI[l] + 1, pzL[l].length] : [0, 0],
  note: l => { const n = PZL.stock(l), m = PZL.left(l); return `Real Lichess puzzles. One that has been on the TV is never offered again on this phone. ${[n ? n + " fresh" : "", m === null ? "" : m.toLocaleString() + " built in"].filter(Boolean).join(" + ")}${n || m !== null ? " left at this level. " : ""}Works offline.`; },
  async go(l, dir = 0) {
    if (pzBusy) return; const L = pzL[l] = pzL[l] || [], i = (pzI[l] || 0) + dir; if (i < 0) return toast("That's the first one");
    if (i >= L.length) { pzBusy = true; try { L.push(await PZL.pick(l, new Set(Object.values(pzL).flat().map(x => x.id)))); } catch (e) { F.log("puzzle failed", e.message); } pzBusy = false; }
    pzI[l] = Math.min(i, Math.max(0, L.length - 1));
  },
  async show(l) { if (!this.cur(l)) await this.go(l); const p = this.cur(l); if (!p) return; p.on = true; PZL.use(p); saveTv({ ...tv, pzl: l, pzd: p, pzA: false, view: tv.view === "pizza" ? "pizza" : "puzzle" }); }
};
window.CTCONNECT = () => { tvMsg = ""; go("tvc"); };
// the TVs that are on right now, by name
let TVS = null, tvsKey = ""; const VNAME = { welcome: "Welcome", divs: "Check your group", names: "Find your name", np: "Name + Pairings", pairings: "Pairings", top: "Top boards", standings: "Standings", podium: "Podium", four: "Split screen", schools: "Schools", stats: "Stats", reveal: "Awards", puzzle: "Puzzle", pizza: "Pizza + puzzle", arma: "Armageddon" };
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : Math.round(m / 60) + " h ago"; };
function tvsStart() { const k = keysOf(); if (sync.mode !== "cloud" || !k || tvsKey === k.tv) return; tvsKey = k.tv; TVS = watchTvs(doc.id, k.tv, tvsShow); }
function tvsShow() { const f = $("#bframe"); try { if (f && f.contentWindow.onTvs) f.contentWindow.onTvs(); } catch (e) {} const e = $("#tvlist"); if (e && !(document.activeElement && document.activeElement.dataset.tvn)) { e.innerHTML = tvsList(); bindTvs(); } }
const tvLine = x => x.on ? `<b>Connected to ${esc(x.name)}</b><small>${x.old ? "Updating itself to the new version…" : "Showing: " + esc(VNAME[x.view] || "Welcome")}</small>` : `<b>${esc(x.name)} isn't answering</b><small>Last seen ${ago(x.seen)}. Is the page still open on it?</small>`;
window.CTTVS = () => { tvsStart(); const L = TVS ? TVS.list() : []; return L.length ? L.map(x => `<span class="tvs ${x.on ? "on" : "off"}"><i></i><span>${tvLine(x)}</span></span>`).join("") : `<span class="tvs none"><i></i><span><b>No TV connected</b><small>${sync.online || sync.mode === "local" ? "Tap to connect one" : "Your phone is offline"}</small></span></span>`; };
const tvsList = () => { const L = TVS ? TVS.list() : []; return L.length ? L.map(x => `<div class="tvrow ${x.on ? "on" : "off"}"><div class="tvs ${x.on ? "on" : "off"}"><i></i><span>${tvLine(x)}</span></div><label class="mute">Name<input data-tvn="${x.id}" value="${esc(x.name)}" maxlength="30"></label><div class="pills wrapp"><button data-tvw="${x.id}" ${x.on ? "" : "disabled"}>Show its name on it</button><button data-tvr="${x.id}" ${x.on ? "" : "disabled"}>Refresh it</button><button data-tvx="${x.id}">Remove</button></div><p class="mute" style="margin:6px 0 0">Version ${esc(x.v || "?")} · screen ${esc(x.size || "?")}${x.on && !x.old && !x.awake ? " · This TV may start its own screen saver. If it does, turn it off in the TV's settings." : ""}</p></div>`).join("") : `<p class="mute">None yet. A TV shows up here a few seconds after it connects. If one is on but missing here, close and reopen the page on it once: it's running an older version.</p>`; };
function bindTvs() {
  $$("[data-tvn]").forEach(i => i.onchange = () => { TVS.rename(i.dataset.tvn, i.value.trim()); toast("Name saved on this phone"); });
  $$("[data-tvw]").forEach(b => b.onclick = () => TVS.send(b.dataset.tvw, "who").then(() => toast("Look at the TV"), () => toast("Couldn't reach it")));
  $$("[data-tvr]").forEach(b => b.onclick = () => TVS.send(b.dataset.tvr, "refresh").then(() => toast("Refreshing the TV. Give it about 10 seconds."), () => toast("Couldn't reach it")));
  $$("[data-tvx]").forEach(b => b.onclick = () => TVS.forget(b.dataset.tvx));
  $$("[data-zoom]").forEach(b => b.onclick = () => { saveTv({ ...tv, zoom: +b.dataset.zoom }); render(); });
}
window.CTPARENTS = () => go("parents");
export const current = () => ({ doc, sync, role: "director" });
export function startDirector(opts) {
  ({ doc, sync, me } = opts); base = opts.base; fixDoc(doc);
  board = window.CTBOARD = boardDb({
    state: () => boardState(doc, { publicUrl: viewUrl(), links: linkList() }), tv: () => tv, players: () => doc.setup.players, results: r => resultsOf(doc, r), saveTv,
    playoff(w, l) {
      const N = names(T()).full, id = n => Object.keys(N).find(k => N[k] === n), a = id(w), b = id(l); if (!a || !b) return;
      F.snapshot(doc, "Before the playoff result"); T().playoffs = (T().playoffs || []).filter(o => !(o.includes(a) && o.includes(b))).concat([[a, b]]); commit("playoff", `${w} beat ${l}`); toast(`${w} is now ahead of ${l}`);
    }
  });
  EM.loadCards().then(() => { if (view === "emcee") render(); }).catch(e => F.log("emcee script not loaded", e.message));
  view = sessionStorage.getItem("ct_view_" + doc.id) || (doc.T ? "round" : "setup");
  // follow the cloud copy (another of your devices may have changed it)
  sync.on("state", remote => {
    if (remote && remote.rev > doc.rev) { doc = fixDoc(remote); saveLocal(); watchResults(); render(); }
    else if (!remote || remote.rev < doc.rev) pushState(true);
  }, e => F.recordError("state listener", e));
  sync.on("tv", v => { if (v && v.view) { tv = Object.assign(clone(DEFAULT_TV), v); board.changed(); } });
  sync.onStatus(() => status());
  watchResults(); if (localStorage.getItem("ct_lock") === doc.id) lockArb(); if (sync.mode === "cloud") setTimeout(() => PZL.topUp(), 9000);
  $("#nav").onclick = e => { const b = e.target.closest("button"); if (!b) return; go(b.dataset.v); };
  render();
}
function go(v) { view = v; sessionStorage.setItem("ct_view_" + doc.id, v); window.scrollTo(0, 0); render(); }

// ---------- saving and syncing ----------
function commit(label, detail) {
  doc.rev++; saveLocal(); F.log(label, detail);
  pushState(); render(); board.changed();
}
function pushState(now) {
  clearTimeout(stateTimer);
  const send = () => sync.set("state", doc).catch(e => F.recordError("saving to cloud", e));
  now ? send() : (stateTimer = setTimeout(send, 250));
  clearTimeout(pubTimer); pubTimer = setTimeout(pushPub, 1200);
}
function pushPub() { sync.update({ pub: publicData(doc, tv.pub), pubv: Date.now() }).catch(e => F.recordError("parents' page", e)); }
// the TV remote saves here; two of its buttons also change the tournament itself
function saveTv(v) {
  const pub = JSON.stringify(v.pub) !== JSON.stringify(tv.pub), was = tv.view;
  if (v.rounds) { const n = +v.rounds; delete v.rounds; if (T() && n >= T().round && n !== T().rounds) { F.snapshot(doc, "Before changing to " + n + " rounds"); T().rounds = n; S().rounds = n; T().final = false; tv = v; commit("number of rounds", n); } else if (!T()) { S().rounds = n; tv = v; commit("number of rounds", n); } }
  tv = v; sync.set("tv", tv).catch(e => F.recordError("TV", e)); if (v.view !== was) { F.log("TV screen", v.view); if ((v.view === "puzzle" || v.view === "pizza") && !v.pzd) setTimeout(() => window.CTPUZ.show(tv.pzl || "easy"), 50); }
  if (v.unveil && isFinal(doc) && !doc.reveal) { T().final = true; doc.reveal = true; commit("revealed final standings"); toast("Final results are on the TV and the parents' page"); }
  else if (pub) pushPub();
  board.changed();
}
function watchResults() {
  const r = T() ? T().round : 0;
  if (r === lastRound) return; lastRound = r;
  if (resUnsub) resUnsub();
  if (!r) { resUnsub = sync.on("results/0", v => applyCheckins(v, true)); return; }
  resUnsub = sync.on("results/" + r, res => {
    const ch = mergeResults(doc, res);
    if (ch.length) { ch.forEach(c => F.log("result from " + (c.by || "arbiter"), `board ${c.b}: ${resText(c.r)}`)); commit("results merged", ch.length + " board(s)"); toast(ch.length === 1 ? `Board ${ch[0].b}: ${resText(ch[0].r)}${ch[0].by ? " (" + ch[0].by + ")" : ""}` : ch.length + " results came in"); }
  });
}
// check-ins tapped by arbiters
function applyCheckins(v, clear) {
  if (T() || !v) return; const L = []; for (const id in v) { const x = v[id]; if (!x || x.c == null) continue; let p = S().players.find(q => q.id === id);
    if (!p && x.first && x.c) { p = { id, first: String(x.first).slice(0, 40), last: String(x.last || "").slice(0, 40), grade: x.grade ?? "", age: "", school: String(x.school || "").slice(0, 60), district: "", fam: "", here: true }; S().players.push(p); L.push(p.first + " " + p.last + " added"); }
    else if (p && p.here !== !!x.c) { p.here = !!x.c; L.push(p.first + " " + p.last + (p.here ? " here" : " not here")); } if (clear) sync.remove("results/0/" + id).catch(() => {}); }
  if (L.length) commit("check-in by an arbiter", L.join(", "));
}
// "Hand over this device": the same arbiter screen, run by this device itself. It works with no internet, and only check-in and results can be changed.
let locked = null;
async function lockArb() {
  const { startArbiter } = await import("./views.js"); localStorage.setItem("ct_lock", doc.id); const subs = []; locked = { push: () => subs.forEach(f => f(clone(doc))) };
  const b = document.createElement("button"); b.id = "lockb"; b.textContent = "🔒 Hold to unlock"; $(".hrow").append(b); $("#homeb").hidden = true; let t = 0; const off = () => { clearTimeout(t); b.textContent = "🔒 Hold to unlock"; };
  b.onpointerdown = () => { b.textContent = "Keep holding…"; t = setTimeout(async () => { off(); if (await ask("Unlock this device? It goes back to full control of the tournament.", ["Unlock", "Stay locked"]) === 0) { localStorage.removeItem("ct_lock"); sessionStorage.setItem("ct_view_" + doc.id, T() ? "round" : "checkin"); location.reload(); } }, 2000); }; b.onpointerup = b.onpointerleave = b.onpointercancel = off; b.oncontextmenu = e => e.preventDefault();
  history.pushState(null, ""); addEventListener("popstate", () => { if (locked) history.pushState(null, ""); }); keepAwake();
  startArbiter({ tid: doc.id + "_here", div: null, askName: true, sync: { mode: sync.mode, get online() { return true; }, pending: 0, waiting: () => ({}), onStatus() {}, on(p, cb) { if (p === "state") { subs.push(cb); cb(clone(doc)); } else cb({}); return () => {}; },
    async set(p, v) { const [, r, b2] = p.split("/"); if (r === "0") applyCheckins({ [b2]: v }); else if (T() && +r === T().round) { const ch = mergeResults(doc, { [b2]: v }); if (ch.length) commit("result on this device", `board ${b2}: ${resText(v.r)}${v.by ? " (" + v.by + ")" : ""}`); } } } });
}
const clearRoundResults = () => T() && sync.remove("results/" + T().round).catch(e => F.recordError("clearing results", e));
function status() {
  const p = $("#sync"); if (!p) return;
  const off = sync.mode === "cloud" && !sync.online && !sync.starting;
  p.className = "pill" + (sync.mode === "local" ? " off" : off ? " bad" : "");
  p.innerHTML = `<i></i>${sync.mode === "local" ? "This device only" : off ? "Offline: saving here, will send" : sync.starting ? "Connecting…" : sync.pending ? sync.pending + " sending" : "Live"}`;
}

// ---------- render ----------
function render() { if (locked) return locked.push();
  $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === view || ["fix", "share", "check", "help", "emcee", "look", "print", "nonet", "parents"].includes(view) && b.dataset.v === "more" || view === "tvc" && b.dataset.v === "tv"));
  $("#ttl").textContent = S().name || "Tournament";
  const here = S().players.filter(p => p.here).length;
  $("#status").textContent = !T() ? (S().players.length ? `${here} of ${S().players.length} checked in` : "Setting up") : T().final ? "Final" : `Round ${T().round} of ${T().rounds}`;
  status();
  if (view === "parents") { if (!$("#pbar")) { $("#app").innerHTML = vParents(); bind(); } } else if (view === "tv") $("#app").innerHTML = "";
  frame(view); if (view === "tv" || view === "parents") return;
  try { $("#app").innerHTML = ({ setup: vSetup, checkin: vCheckin, round: vRound, stand: vStand, more: vMore, emcee: () => EM.view(doc, emI < 0 ? emI = EM.suggest(doc) : emI, emEdit), look: Look.view, tvc: vConnect, print: vPrint, nonet: vNoNet, fix: vFix, share: vShare, check: vCheck, help: vHelp })[view](); bind(); applyFilters(); }
  catch (e) { F.recordError("drawing " + view, e); }
}
// the remote is the real board page in a frame; it is made once and only shown or hidden, so it never loses its place
function frame(v) {
  const on = v === "tv", par = v === "parents"; let f = $("#bframe"), p = $("#pframe"); document.body.classList.toggle("framed", on || par); if (par) scrollTo(0, 0);
  document.documentElement.style.setProperty("--hh", $("header").offsetHeight + (par ? $("#pbar").offsetHeight : 0) + "px");
  // the real parents' page, exactly as families get it; removed when you leave so it isn't loading in the background
  if (par && !p) { p = document.createElement("iframe"); p.id = "pframe"; p.className = "bfr"; p.title = "Parents' page"; p.src = viewUrl(); document.body.appendChild(p); } else if (!par && p) p.remove();
  if (on && !f) { f = document.createElement("iframe"); f.id = "bframe"; f.className = "bfr"; f.title = "TV remote"; f.src = "board.html#remote"; document.body.appendChild(f); }
  if (f) f.hidden = !on;
}
const noT = () => `<div class="card"><h2>Not started yet</h2><p class="mute">Set up players, check them in, then start round 1.</p><button class="main" data-go="checkin">Go to Check-in</button></div>`;

// clubs and hosts used before on this device, offered while typing; the last club is filled in for new tournaments
const orgs = () => { try { return JSON.parse(localStorage.getItem("ct_orgs")) || []; } catch (e) { return []; } };
const addOrg = (o, k) => { try { if (k === "org") localStorage.setItem("ct_org", o); if (o) localStorage.setItem("ct_orgs", JSON.stringify([o, ...orgs().filter(x => x !== o)].slice(0, 12))); } catch (e) {} };
function vSetup() {
  const s = S(), { g, un } = groups(s, s.players), locked = !!T();
  return `${locked ? `<div class="card"><h2>Tournament running</h2><p class="mute">${T().divs.map(d => esc(d.name) + ": " + Object.keys(d.players).length).join(" · ")}. Divisions and players are locked; points, pairing priorities and tiebreaks still apply from the next pairing.</p><button class="main" data-go="round">Go to the round</button></div>` : ""}
  <div class="card"><h2>1. Tournament</h2><div class="grid2" style="margin-top:10px">
    <div><label for="tname">Name</label><input id="tname" value="${esc(s.name)}"></div>
    <div><label for="torg">Run by</label><input id="torg" list="orgs" value="${esc(s.org)}" placeholder="Your chess club"></div>
    <div><label for="thost">Hosted by, if someone else</label><input id="thost" list="orgs" value="${esc(s.host)}" placeholder="Community education, a school"></div>
    <div><label for="tdate">Date</label><input id="tdate" value="${esc(s.date)}" placeholder="Sat, Jan 17"></div>
    <div><label for="tvenue">Venue</label><input id="tvenue" value="${esc(s.venue)}" placeholder="School and room"></div>
    <div><label for="tstart">Round 1 starts</label><input id="tstart" value="${esc(s.start)}" placeholder="9:30"></div>
    <div><label for="trounds">Rounds</label><select id="trounds" ${locked ? "disabled" : ""}>${[3, 4, 5, 6, 7].map(n => `<option ${n == s.rounds ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    <div><label for="ttro">Trophies per division</label><select id="ttro">${[3, 4, 5, 6, 8, 10].map(n => `<option ${n == s.trophies ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    <div><label for="thide">Surprise last round</label><select id="thide"><option value="1" ${s.hideLast ? "selected" : ""}>On: hide last-round results until awards</option><option value="0" ${s.hideLast ? "" : "selected"}>Off</option></select></div>
  </div><datalist id="orgs">${orgs().map(o => `<option value="${esc(o)}">`).join("")}</datalist><p class="mute" id="hostp" style="margin-bottom:0" ${hostLine(s) ? "" : "hidden"}>Families see: <b>${esc(hostLine(s))}</b></p></div>
  ${locked ? "" : `<div class="card"><h2>2. Players</h2><p class="mute">${s.players.length ? `<b>${s.players.length} on the list.</b> Names, grades and ages can be edited in Check-in.` : "Nobody on the list yet. Import one, or add players by hand."}</p>
    ${impCard(!s.players.length)}<button id="addp" style="margin-top:8px">+ Add a player by hand</button>
    <details><summary>Practice: add fake players</summary><div class="row">${[12, 30, 55].map(n => `<button data-quick="${n}">${n} fake players</button>`).join("")}<button id="clearfake">Remove fake players</button></div></details></div>
  <div class="card"><h2>3. Divisions</h2>
    <label>Divide by</label><div class="pills"><button data-by="grade" class="${s.by === "grade" ? "on" : ""}">Grade</button><button data-by="age" class="${s.by === "age" ? "on" : ""}">Age</button></div>
    <p class="mute" style="margin:10px 0 4px">Quick setups</p>
    <div class="pills"><button data-pre="one">One division</button><button data-pre="two">K-5 / 6-8</button><button data-pre="three">K-2 / 3-5 / 6+</button></div>
    ${s.players.length ? `<p class="mute" style="margin:12px 0 4px"><b>Even split</b> (worked out from your list)</p>${[2, 3, 4].map(k => [k, planEven(s, k)]).filter(x => x[1]).map(([k, p]) => `<button class="evn" data-even="${k}"><b>${k} divisions</b><span>${p.divs.map((d, i) => `${esc(d[0])}: ${p.sizes[i]}`).join(" · ")}</span></button>`).join("")}
    <p class="mute" style="margin:6px 0 0">How: it counts the kids in each ${s.by}, tries every place the line could go, and keeps the one with the closest group sizes. A ${s.by} is never split, so sizes can differ by a few.${s.players.some(p => !(s.by === "age" ? p.age : p.grade === 0 || p.grade)) ? ` Missing ${s.by}s are estimated (${s.by === "age" ? "grade + 5" : "age − 5"}) when the other one is known.` : ""}</p>` : ""}
    ${s.divs.map(([n, lo, hi], i) => `<div class="divrow"><div><label for="dn${i}">Division ${i + 1}${s.players.length ? ` · ${g[i].list.length} players${g[i].list.length % 2 ? " (bye each round)" : ""}` : ""}</label><input id="dn${i}" data-dn="${i}" value="${esc(n)}"></div>
      <div><label for="dl${i}">From</label><input id="dl${i}" data-dl="${i}" type="number" value="${lo}"></div><div><label for="dh${i}">To</label><input id="dh${i}" data-dh="${i}" type="number" value="${hi}"></div>
      <button data-ddel="${i}" aria-label="Remove division ${i + 1}" ${s.divs.length < 2 ? "disabled" : ""}>✕</button></div>`).join("")}
    <button id="adddiv" style="margin-top:8px">+ Add division</button>
    <p class="mute">${s.by === "grade" ? "Grades: 0 = K." : "Ages."} Move single players from the lists below.</p>
    ${un.length ? `<div class="warnbox">${un.length} player(s) fit no division: ${un.map(p => `<button class="goldtag" data-edit="${p.id}">${esc(p.first + " " + p.last)}</button>`).join(" ")} Tap a name to add the missing grade or age, or widen a range.</div>` : ""}
    ${s.players.length ? g.map((x, i) => `<details><summary>${esc(x.name)} (${x.list.length})</summary><table><tr><th>Name</th><th>${s.by === "age" ? "Age" : "Gr"}</th><th>Move to</th></tr>${x.list.map(p => `<tr><td>${esc(p.first + " " + p.last)}${p.fam ? " 👥" : ""}<div class="mute">${esc(p.school || "No school yet")}</div></td><td>${s.by === "age" ? esc(p.age ?? "?") : gr(p.grade)}</td><td><select data-move="${p.id}" aria-label="Move ${esc(p.first)}">${s.divs.map(([n], j) => `<option value="${j}" ${j === i ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></td></tr>`).join("")}</table></details>`).join("") : ""}</div>`}
  <div class="card"><details><summary>Awards, timer and next event</summary><div class="grid2" style="margin-top:6px">
    <div><label for="xmin">Round timer (minutes)</label><input id="xmin" type="number" min="5" max="120" value="${esc(s.roundMin)}"></div>
    <div><label for="xthx">Who to thank at the awards</label><input id="xthx" value="${esc(s.thanks)}" placeholder="the school, volunteers, families"></div>
    <div><label for="xnt">Next tournament (shown to families)</label><input id="xnt" value="${esc(s.nextText)}" placeholder="Spring Open, March 14"></div>
    <div><label for="xnu">Sign-up link</label><input id="xnu" type="url" value="${esc(s.nextUrl)}" placeholder="https://"></div>
    <div><label for="xmd">Medals by points</label><select id="xmd"><option value="0">Same medal for everyone</option><option value="1" ${s.medals.on ? "selected" : ""}>Gold, silver, bronze</option></select></div>
    ${s.medals.on ? `<div><label for="xmg">Gold from (points)</label><input id="xmg" type="number" step="0.5" value="${esc(s.medals.gold)}"></div><div><label for="xms">Silver from (points)</label><input id="xms" type="number" step="0.5" value="${esc(s.medals.silver)}"></div>` : ""}</div></details></div>
  <div class="card"><details ${locked ? "open" : ""}><summary>4. Points, pairing priorities and tiebreaks</summary>
    <h3 style="margin-top:6px">Points</h3><div class="grid2" style="margin-top:6px">${[["win", "Win", [1, 2, 3]], ["draw", "Draw", [.5, 1, 0]], ["loss", "Loss", [0]], ["bye", "Bye (odd number)", [1, .5, 0]], ["hbye", "Requested ½-point bye", [.5, 1, 0]]].map(([k, l, o]) => `<div><label for="sc_${k}">${l}</label><select id="sc_${k}" data-sc="${k}">${o.map(v => `<option value="${v}" ${+cfg().scoring[k] === v ? "selected" : ""}>${half(v)}</option>`).join("")}</select></div>`).join("")}</div>
    <h3 style="margin-top:16px">Pairing priorities</h3><p class="mute" style="margin:4px 0">Same points meet first and nobody plays the same opponent twice. After that, these rules in this order; when they can't all be kept, the bottom one gives way first. Default follows US Chess practice (keeping teammates apart outranks color balancing) plus your house rules.</p>
    ${prioList("rules", E.RULES)}
    <h3 style="margin-top:16px">Tiebreaks (after points)</h3>${prioList("tiebreaks", E.TB)}
    <details><summary>What do these mean?</summary><p class="mute"><b>Head to head:</b> exactly two players tied and they played each other: the winner is ahead.<br><b>Buchholz:</b> add up the points of everyone you played. Tougher opponents, higher place. (US Chess calls it Solkoff.)<br><b>Most wins:</b> more wins, fewer draws.<br><b>Sonneborn-Berger:</b> add up the points of the players you beat, plus half the points of those you drew. It rewards beating strong players.<br><b>Median Buchholz:</b> Buchholz without your best and worst opponent. Off by default; some US events use it first.</p></details>
    <button id="resetprio" style="margin-top:8px">Reset to recommended</button></details></div>`;
}
const cfg = () => T() || S();
function prioList(key, names) {
  const L = cfg()[key] || (key === "rules" ? E.DEFAULT_RULES : E.DEFAULT_TB);
  return L.map(([k, on], i) => `<div class="prio ${on ? "" : "off"}"><span class="num">${i + 1}</span><span class="lbl">${esc(names[k])}</span>
    <button data-pk="${key}" data-up="${i}" aria-label="Move up" ${i ? "" : "disabled"}>↑</button><button data-pk="${key}" data-dn2="${i}" aria-label="Move down" ${i < L.length - 1 ? "" : "disabled"}>↓</button><button data-pk="${key}" data-tg="${i}">${on ? "On" : "Off"}</button></div>`).join("");
}

function impCard(open) {
  return `<div class="imp"><details ${open || imp || impBusy || impMsg ? "open" : ""}><summary>📄 Import a list</summary><p class="mute">PDF, Excel, CSV, a photo or a screenshot. It's read right here on your device; nothing is sent anywhere.</p>
    <div class="row"><label class="filebtn main">Choose a file<input id="impfile" type="file" accept=".pdf,.txt,.csv,.tsv,.xlsx,text/plain,text/csv,application/pdf,image/*"></label><label class="filebtn">📷 Take a photo<input id="impcam" type="file" accept="image/*" capture="environment"></label></div>
    ${impBusy ? `<div class="okbox" id="impbusy">${esc(impBusy)}</div>` : ""}
    <label for="imptxt" style="margin-top:10px">Or paste the list</label><textarea id="imptxt" placeholder="One player per line, e.g.&#10;Maya Lee, 3rd grade, Maple Grove&#10;Smith, Noah    K    Riverside"></textarea>
    <div class="row" style="margin-top:8px"><button id="impread">Read the pasted list</button></div>
    ${impMsg ? `<div class="warnbox">${esc(impMsg)}</div>` : ""}
    ${imp ? `<p style="margin:10px 0 4px"><b>${imp.filter(r => r.on).length} of ${imp.length} players found.</b> Untick anything that isn't a player.</p>
      <div class="scroll"><table><tr><th></th><th>First</th><th>Last</th><th>Gr</th><th>Age</th><th>School</th></tr>${imp.map((r, i) => `<tr><td><input type="checkbox" data-impon="${i}" ${r.on ? "checked" : ""} style="width:auto;min-height:0" aria-label="Include ${esc(r.first)}"></td><td>${esc(r.first)}</td><td>${esc(r.last)}</td><td>${r.grade == null ? `<span class="goldtag">?</span>` : gr(r.grade)}</td><td>${r.age ?? ""}</td><td>${r.school ? esc(r.school) : `<span class="goldtag">School?</span>`}</td></tr>`).join("")}</table></div>
      <div class="row" style="margin-top:8px"><button id="impswap">Swap first and last names</button><button class="main" id="impadd">Add ${imp.filter(r => r.on).length} to the list</button><button id="imprep">Replace the list</button><button id="impcancel">Cancel</button></div>
      <p class="mute">Names with a "?" need a grade before round 1: tap Edit next to them in Check-in. Same last name and school = siblings. After a photo, compare the names with the paper.</p>` : ""}</details></div>`;
}

function vCheckin() {
  const s = S();
  if (T()) return `<div class="card"><h2>Check-in is closed</h2><p class="mute">${s.players.filter(p => p.here).length} players checked in. A kid who shows up late: More > Fixes > Late arrival.</p><button class="main" data-go="fix">Go to Fixes</button></div>`;
  if (!s.players.length) return `<div class="card"><h2>No players yet</h2>${impCard(true)}<button id="addp" style="margin-top:8px">+ Add a player by hand</button></div>`;
  const here = s.players.filter(p => p.here).length, n = s.players.length, noSch = s.players.filter(p => !p.school).length;
  const key = p => s.sortBy === "last" ? p.last + " " + p.first : p.first + " " + p.last;
  const list = s.players.slice().sort((a, b) => key(a).localeCompare(key(b)));
  let lastL = "", body = "";
  list.forEach(p => {
    const L = (key(p)[0] || "?").toUpperCase();
    if (L !== lastL) { body += `<div class="letter" id="L_${esc(L)}">${esc(L)}</div>`; lastL = L; }
    const d = divOf(s, p), dn = d >= 0 ? s.divs[d][0] : "No division";
    body += `<div class="ci" data-ci="${esc((p.first + " " + p.last).toLowerCase())}" data-here="${p.here ? 1 : 0}" data-sch="${p.school ? 1 : 0}"><div><div class="nm">${esc(s.sortBy === "last" ? p.last + ", " + p.first : p.first + " " + p.last)}${p.fam ? " 👥" : ""}</div>
      <div class="mute">${s.by === "age" ? (p.age ? "Age " + esc(p.age) : `<button class="goldtag" data-edit="${p.id}">Age?</button>`) : p.grade === 0 || p.grade ? "Grade " + gr(p.grade) : `<button class="goldtag" data-edit="${p.id}">Grade?</button>`} · ${esc(dn)} · ${p.school ? esc(p.school) : `<button class="goldtag" data-edit="${p.id}">School?</button>`}</div>
</div>
      <div style="display:grid;gap:6px"><button class="${p.here ? "here" : ""}" data-in="${p.id}">${p.here ? "Here ✓" : "Check in"}</button><button data-edit="${p.id}" style="min-height:34px;font-size:14px">Edit</button></div></div>`;
  });
  const letters = [...new Set(list.map(p => (key(p)[0] || "?").toUpperCase()))];
  return `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px"><span class="mute">Arbiters with your link or code can check players in from their own phones. Or hand them this device.</span><button id="hand" style="flex:none">Hand over</button></div><div class="card">${impCard()}</div><div class="sticky"><div class="row" style="justify-content:space-between"><b>${here} of ${n} here</b><span class="mute">${noSch} without a school</span></div><div class="bar" style="margin:6px 0 8px"><i style="width:${n ? here / n * 100 : 0}%"></i></div>
    <input id="cq" placeholder="Search first or last name" value="${esc(cq)}" autocomplete="off">
    <div class="pills" style="margin-top:8px">${[["all", "All"], ["out", "Not here yet"], ["in", "Here"], ["nosch", "No school"]].map(([k, l]) => `<button data-cf="${k}" class="${cfilter === k ? "on" : ""}">${l}</button>`).join("")}<button id="sortby">Letters by ${s.sortBy === "last" ? "last" : "first"} name ⇄</button></div></div>
    <div class="az">${letters.map(L => `<button data-az="${esc(L)}">${esc(L)}</button>`).join("")}</div>
  <div class="card" id="cilist">${body}</div>
  <div class="card"><h2>Walk-in</h2><p class="mute">Someone who isn't on the list. They're checked in right away.</p><button id="walkin">+ Add a walk-in</button></div>
  ${s.players.some(p => p.fake) ? `<div class="card"><h2>Practice shortcuts</h2><div class="row"><button id="ci90">Check in a random 90%</button><button id="ciall">Check in everyone</button><button id="cireset">Reset check-in</button></div></div>` : ""}
  <div class="card"><h2>Close check-in</h2><p class="mute">Only players marked Here are paired. Round 1 is random, keeping siblings and schools apart where it can.</p>
    <button class="main bigbtn" id="start" ${here >= 2 ? "" : "disabled"}>Close check-in and pair round 1 (${here} players)</button></div>`;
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
    ${lastLocked(doc) ? `<p class="mute" style="margin:4px 0 0">🔒 Last round: the TV and parents' page hide these results until you show the final standings (TV > Awards).</p>` : ""}`;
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
  return (t.final ? `<div class="okbox">Final standings. Gold rows = trophy places; "T" = exact tie to settle before awards.</div><div class="row"><button class="main" data-go="tv">🏆 Run the awards (TV tab)</button><button id="reveal">${doc.reveal ? "Hide final results from families again" : "Show final results to families now"}</button></div>` : `<p class="mute">Live, including results tapped this round${lastLocked(doc) ? " (only you see this; the TV and parents' page are frozen after round " + (t.round - 1) + ")" : ""}. Gold = trophy places.</p>`) +
    t.divs.map(d => {
      const { St, ord, lab, rank } = standings(t, d, false);
      return `<div class="card"><h2>${esc(d.name)}</h2><table><tr><th class="n">#</th><th>Player</th><th class="n">Pts</th><th class="n">Buchholz</th><th class="n">Wins</th></tr>
      ${ord.map((id, j) => { const p = d.players[id], out = p.withdrawnFrom && p.withdrawnFrom <= t.round;
        return `<tr class="${rank[j] <= tro && !out ? "tro" : ""}"><td class="n">${lab[j]}</td><td>${esc(E.name(d, id))}${out ? ' <span class="mute">(withdrew)</span>' : ""}<div class="mute">${esc(p.school || "No school")} · ${St[id].col.split("").map(c => c === "W" ? "⚪" : c === "B" ? "⚫" : "–").join("")}</div></td><td class="n"><b>${half(St[id].pts)}</b></td><td class="n">${half(St[id].bch)}</td><td class="n">${St[id].wins}</td></tr>`; }).join("")}</table>
      <p class="mute">Ties broken by: ${tb.length ? tb.map(esc).join(", then ") : "nothing (shared places)"}. Circles = colors by round; – = bye.</p></div>`;
    }).join("");
}

// ---------- More: fixes, share, checks, help ----------
const vParents = () => `<div id="pbar"><button data-go="more">‹ More</button><span><b>Parents' page, live</b><small>New results show within about 15 seconds</small></span><button data-go="share">Share</button></div>`;
function vMore() {
  return `<div class="card"><h2>More</h2><div class="screens" style="margin-top:8px">
    ${[["share", "🔗 Share links"], ["parents", "👪 See parents' page"], ["tvc", "📺 Connect a TV"], ["print", "🖨 Print and PDF"], ["emcee", "🎤 Emcee script"], ["fix", "🛠 Fixes"], ["check", "✓ Checks"], ["nonet", "📶 No internet?"], ["look", "🎨 App look"], ["help", "🆘 Something's wrong"]].map(([v, n]) => `<button data-go="${v}" class="bigbtn">${n}</button>`).join("")}<button id="chkupd" class="bigbtn">⟳ Check for updates</button></div><p class="mute" style="margin-bottom:0">Version ${F.APP_VERSION}</p></div>
    <div class="card"><h2>All tournaments</h2><p class="mute">Go back to your list to open another tournament or start a new one.</p><button id="home">My tournaments</button></div>`;
}
const tvAddr = () => (location.host + location.pathname.replace(/index\.html$/, "")).replace(/^www\./, "").replace(/\/$/, "");
let tvMsg = "", tvCode = "";
function vConnect() {
  const has = !!keysOf(); tvsStart(); const z = +tv.zoom || 1;
  return `<button data-go="tv" style="margin-top:12px">‹ TV remote</button>
  <div class="card"><h2>Your TVs</h2><div id="tvlist">${tvsList()}</div>
    <h3>Edges cut off on the TV?</h3><div class="pills wrapp opt">${[[1, "Full size"], [.97, "97%"], [.94, "94%"], [.9, "90%"]].map(([v, n]) => `<button data-zoom="${v}" class="${z === v ? "on" : ""}">${z === v ? "✓ " : ""}${n}</button>`).join("")}</div></div>
  <div class="card"><h2>📺 Connect a TV</h2><ol class="steps"><li>On the TV, open its web browser. It's called <b>Internet</b> on Samsung, <b>Web browser</b> on LG, <b>Silk</b> on Fire TV.</li><li>Go to<div class="tvaddr">${esc(tvAddr())}</div><span class="mute">If it shows the app instead of a code, tap <b>Use this screen as a TV</b>.</span></li><li>Type the code the TV shows:</li></ol>
    ${has ? `<div class="linkbox"><input id="tvcode" class="codein" maxlength="7" value="${esc(tvCode)}" placeholder="ABC34" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Code on the TV"><button class="main" id="tvgo">Connect</button></div>` : `<p class="warnbox">Open your control link once with internet first.</p>`}
    ${tvMsg ? `<div class="${tvMsg[0] === "!" ? "warnbox" : "okbox"}" role="status">${esc(tvMsg.replace(/^!/, ""))}</div>` : ""}<p class="mute" style="margin-bottom:0">Or point your phone's camera at the code on the TV. Two TVs? Do it once on each. After that, everything is controlled from your TV tab.</p></div>
  <div class="card"><h2>No browser on the TV, or a projector?</h2><p class="mute"><b>Tablet or spare phone with a USB-C to HDMI adapter:</b> connect it to the HDMI port, open Chess Cove on it and tap <b>Use this screen as a TV</b>. Your own phone stays the remote.</p><p class="mute"><b>Streaming stick:</b> plug a stick that has a web browser into the HDMI port, then do the steps above. Bookmark the page once and you never type it again.</p><p class="mute"><b>Only this phone:</b> show the TV screen here, then use Cast or Smart View (Android), AirPlay (iPhone), or the HDMI adapter. The adapter works with no internet. The room sees whatever your phone shows, so turn on auto rotate in the TV tab first.</p><button id="tvhere" class="bigbtn">Show the TV screen on this phone</button></div>
  <div class="card"><h2>Laptop</h2><p class="mute">Open the same address in any browser, or copy the TV link from More > Share links.</p></div>`;
}
const keysOf = () => { const m = (JSON.parse(localStorage.getItem("ct_my") || "[]")).find(x => x.tid === doc.id); return m && m.keys && m.keys.tv ? m.keys : null; };
// the TV screen, full screen on this phone, fed from this phone's own copy (no internet needed)
function showHere() {
  const o = document.createElement("div"); o.id = "here"; o.innerHTML = `<iframe src="board.html#tv" title="TV screen"></iframe><button aria-label="Close">✕ Close</button>`; document.body.append(o); bigFrame(o.querySelector("iframe")); keepAwake();
  const b = o.querySelector("button"), peek = () => { b.classList.add("on"); clearTimeout(o.t); o.t = setTimeout(() => b.classList.remove("on"), 3500); };
  const tap = document.createElement("div"); tap.className = "tap"; o.insertBefore(tap, b); tap.onclick = peek; peek();
  b.onclick = () => { o.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); try { screen.orientation.unlock(); } catch (e) {} };
  if (o.requestFullscreen) o.requestFullscreen().then(() => screen.orientation && screen.orientation.lock ? screen.orientation.lock("landscape") : 0).catch(() => {});
}
let picks = null, pv = false, pvEl = null, pvT = 0;
const LOOK0 = { style: "winter", card: "flat", copies: true, places: ["Check-in", "Playing hall"], dirs: ["right", "left"], count: 0 };
const plook = () => { try { return { ...LOOK0, ...JSON.parse(localStorage.getItem("ct_paper")) }; } catch (e) { return { ...LOOK0 }; } }, setPlook = o => { try { localStorage.setItem("ct_paper", JSON.stringify({ ...plook(), ...o })); } catch (e) {} };
function vPrint() {
  picks = picks || (T() ? ["pairings", "find", "sheets"] : [...PP.PRE]); const k = plook();
  const chips = (key, L, many) => `<div class="pills wrapp opt">${L.map(([v, n]) => { const on = many ? k[key].includes(v) : k[key] === v; return `<button data-po="${key}" data-pv="${esc(v)}" class="${on ? "on" : ""}" aria-pressed="${on}">${on ? "✓ " : ""}${n}</button>`; }).join("")}</div>`;
  const extra = { boards: () => `${chips("card", [["flat", "4 per page, flat"], ["tent", "4 folding tents per page"], ["card", "Tents on quarter-page cards"]])}<p class="mute">${{ flat: "Cut along the dashed lines.", tent: "Print on heavy paper, cut in four, fold each across the middle. The number shows on both sides.", card: "For heavy cards already cut to 4¼ × 5½ inches, one tent each. Print these on their own, with the paper size set to 4¼ × 5½ and Actual size." }[k.card] || ""}</p><div class="cntrow"><label for="pcount">How many numbers</label><input id="pcount" type="number" min="2" max="200" inputmode="numeric" value="${k.count || ""}" placeholder="Auto"></div>`, arrows: () => `<p class="mute">Where to</p>${chips("places", PP.PLACES.map(x => [x, x]), 1)}<p class="mute">Arrow</p>${chips("dirs", PP.DIRS, 1)}` };
  return `<div class="card"><h2>🖨 Print and PDF</h2><p class="mute">Tick what you need. It all goes into one PDF, made on this phone. To email it, tap Email and send it to yourself.</p>
    <h3>Look</h3><div class="pals">${PP.STYLES.map(x => `<button data-po="style" data-pv="${x[0]}" class="${k.style === x[0] ? "on" : ""}"><i style="background:${x[0] === "ink" ? "#fff" : `linear-gradient(135deg,${x[3]} 40%,${x[4]} 40% 70%,${x[5]} 70%)`};${x[0] === "ink" ? "border:2px solid #111" : ""}"></i>${x[1]}</button>`).join("")}</div>
    <button class="main bigbtn" data-pset="pre" style="margin-top:16px">⭐ Everything before the day, in one PDF</button><p class="mute">Signs, arrows, QR codes, board numbers, check-in list, script and the paper backup. Untick anything you don't need.</p>
    <label class="tick"><input type="checkbox" id="pcopies" ${k.copies ? "checked" : ""}><span><b>Extra copies of signs</b><small>2 welcome, 4 parents' QR, 2 "Games in progress", like Hopkins</small></span></label>
    <div class="pills wrapp" style="margin-top:14px"><button data-pset="signs">Signs</button>${T() ? `<button data-pset="now">This round</button>` : ""}<button data-pset="pack">No-internet pack</button><button data-pset="none">Clear</button></div>
    ${PP.SETS.map(([h, L]) => `<h3>${h}</h3>${L.map(([id, n, w, r]) => `<label class="tick ${r && !T() ? "dim" : ""}"><input type="checkbox" data-pick="${id}" ${picks.includes(id) ? "checked" : ""} ${r && !T() ? "disabled" : ""}><span><b>${n}</b><small>${r && !T() ? "After round 1 is paired" : w}</small></span></label>${extra[id] && picks.includes(id) ? `<div class="popt">${extra[id]()}</div>` : ""}`).join("")}`).join("")}</div>
  ${pv ? `<div class="card"><h2>Preview <button id="pvx" class="pvx">Hide</button></h2><div id="pprev" class="pprev"></div></div>` : ""}
  <div class="card papbar"><button data-pap="preview">👁 Preview</button><button class="main" data-pap="share">✉ Email</button><button data-pap="save">⬇ Save</button><button data-pap="print">🖨 Print</button></div>`;
}
// the preview stays open and follows every change; the old pictures stay up until the new ones are ready
function makePreview() { clearTimeout(pvT); pvT = setTimeout(async () => { const el = pvEl; if (!el) return; if (!picks.length) { el.innerHTML = `<p class="mute">Nothing ticked yet.</p>`; return; } try { await EM.loadCards(); await PP.preview(doc, picks, papOpt(), el); } catch (e) { el.classList.remove("busy"); el.innerHTML = `<p class="mute">${esc(e.message)}</p>`; } }, 350); }
function showPreview() { pv = true; if (!pvEl) { pvEl = document.createElement("div"); pvEl.id = "pprev"; pvEl.className = "pprev"; pvEl.innerHTML = `<p class="mute">Making it…</p>`; } render(); makePreview(); pvEl.parentElement.scrollIntoView({ block: "start", behavior: "smooth" }); }
function redoPrint() { const y = scrollY; render(); scrollTo(0, y); if (pv) makePreview(); }
const papOpt = () => { const k = keysOf(); return { viewerUrl: viewUrl(), arbUrl: k ? link({ t: doc.id, k: k.arb, r: "arb" }) : "", book: EM.book(doc), look: plook() }; };
async function paper(b, how, ids) {
  const t = b.textContent; if (!ids.length) return toast("Tick at least one thing first"); b.disabled = true; b.textContent = "Making it…";
  try { await EM.loadCards(); await PP[how](doc, ids, papOpt()); F.log("papers " + how, ids.join(", ")); } catch (e) { toast(e.message); F.log("papers failed", e.message); } b.disabled = false; b.textContent = t;
}
let offOk = null;
function vNoNet() {
  const on = sync.mode === "local" || sync.online;
  return `<div class="card"><h2>📶 No internet?</h2>${on ? `<div class="okbox">You're online right now.</div>` : `<div class="warnbox"><b>You're offline.</b> Keep going: everything is saved on this phone and sent when you're back.</div>`}
    <p><b>Your phone runs the whole tournament without internet.</b> Check-in, pairing, results, standings, awards and printing all work.</p>
    ${offOk === null ? "" : offOk ? `<div class="okbox">This phone is ready for offline use.</div>` : `<div class="warnbox">This phone hasn't saved the app yet. Open it once with internet and wait a minute.</div>`}</div>
  <div class="card"><h2>First try a hotspot</h2><p class="mute">School Wi-Fi blocking things? Turn on your phone's hotspot and connect the TV and arbiters to it. Live results use very little data.</p></div>
  <div class="card"><h2>Really no connection</h2><ol class="steps"><li><b>Arbiters:</b> use printed result sheets and bring them to you. Type them in on the Round tab: board number, then who won. Taps they make on their own phones are kept there and sent later.</li><li><b>TV:</b> it keeps showing its last screen. To update it, connect your phone with an HDMI cable.<button id="tvhere" style="margin:8px 0 0;display:block">Show the TV screen on this phone</button></li><li><b>Parents:</b> hang up the printed pairings and standings. Their page catches up once you're back online.</li></ol>
    <div class="row"><button data-go="round" class="main">Enter results</button><button id="packgo">Print the no-internet pack</button></div></div>
  <div class="card"><h2>If this phone dies too</h2><p class="mute">Print the no-internet pack the night before. It has score charts and blank pairing sheets, so you can pair by hand.</p></div>`;
}
function playerOptions() {
  return T().divs.map((d, di) => `<optgroup label="${esc(d.name)}">${Object.values(d.players).sort((a, b) => (a.first + a.last).localeCompare(b.first + b.last)).map(p => `<option value="${di}|${p.id}">${esc(p.first + " " + p.last)}${p.withdrawnFrom ? " (withdrawn)" : ""}</option>`).join("")}</optgroup>`).join("");
}
const nameAny = id => { for (const d of T().divs) if (d.players[id]) return E.name(d, id); return id; };
function vFix() {
  if (!T()) return noT();
  const t = T(), nxt = t.round + 1, canNext = nxt <= t.rounds;
  return `<div class="card"><h2>A player</h2><label for="fp">Pick a player</label><select id="fp">${playerOptions()}</select>
    <div class="row" style="margin-top:10px"><button id="xedit">Edit name or school</button><button id="wd">Withdraw</button><button id="unwd">Undo withdraw</button><button id="hb" ${canNext ? "" : "disabled"}>½-point bye in round ${nxt}</button></div>
    <p class="mute">Withdraw: if nobody in that division has a result yet this round, the division is re-paired now; otherwise they're out from round ${nxt}. Half-point byes: one per player, not in the last round (you'll be asked).</p></div>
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
const link = o => base + "?" + new URLSearchParams(o).toString(), viewUrl = () => new URL("results.html?t=" + doc.id, base).href;
function linkList() {
  const m = (JSON.parse(localStorage.getItem("ct_my") || "[]")).find(x => x.tid === doc.id), k = m && m.keys; if (!k || !k.arb) return [["👪 Parents' page", viewUrl()]];
  const dv = T() ? T().divs.map(d => d.name) : S().divs.map(d => d[0]);
  return [["📺 TV (open on the TV laptop)", link({ t: doc.id, k: k.tv, r: "tv" })], ["👨‍⚖️ Arbiters, all divisions", link({ t: doc.id, k: k.arb, r: "arb" })], ...dv.map((n, i) => ["🔒 " + n + " results only", link({ t: doc.id, k: k.arb, r: "arb", d: i })]), ["👪 Parents' page", viewUrl()]];
}
let invD = "", invs = [];
function vShare() {
  const my = (JSON.parse(localStorage.getItem("ct_my") || "[]")).find(x => x.tid === doc.id), k = my ? my.keys : null;
  if (!k) return `<div class="card"><h2>Share links</h2><p class="mute">Links can only be made on a device that has your control link saved.</p></div>`;
  const L = link;
  const divs = T() ? T().divs.map(d => d.name) : S().divs.map(d => d[0]);
  const box = (title, url, note, qr) => `<div class="card"><h2>${title}</h2><p class="mute">${note}</p><div class="linkbox"><code>${esc(url)}</code><button data-copy="${esc(url)}">Copy</button></div>${qr ? `<div class="qr">${qrSvg(url)}</div>` : ""}</div>`;
  return `${sync.mode === "local" ? `<div class="warnbox">The cloud isn't connected yet, so these links only work on this device. They'll work everywhere once Firebase is set up.</div>` : ""}
    ${box("👨‍⚖️ Arbiters", L({ t: doc.id, k: k.arb, r: "arb" }), "Send this to your arbiters. Before round 1 it shows check-in. Once you close check-in, it switches to results by itself. It opens in their browser and offers to install the app. No sign-in.")}
    <div class="card"><h2>🔒 Hand over this device</h2><p class="mute">Turns this tablet or phone into an arbiter screen: check-in first, then results. Nothing else can be changed until you hold the lock button for 2 seconds. It works offline.</p><button class="main" id="hand">Lock to arbiter screen</button></div>
    ${divs.map((n, i) => `<div class="linkbox"><span class="mute">${esc(n)} only</span><button data-copy="${esc(L({ t: doc.id, k: k.arb, r: "arb", d: i }))}">Copy</button></div>`).join("")}
    <div class="card"><h2>🎟 One-time arbiter code</h2><p class="mute">For one person. They open <b>${esc(tvAddr())}</b>, type the code, and see only this tournament. It works once, within 24 hours.</p><div class="pills wrapp opt" id="invd">${[["", "All divisions"], ...divs.map((n, i) => [i, n + " only"])].map(([v, n]) => `<button data-invd="${v}" class="${String(invD) === String(v) ? "on" : ""}">${String(invD) === String(v) ? "✓ " : ""}${esc(n)}</button>`).join("")}</div><button class="main" id="invgo" style="margin-top:12px">Make a code</button>${invs.map((x, i) => `<div class="invc"><b>${x.code.slice(0, 3)} ${x.code.slice(3)}</b><span class="mute">${esc(x.who)}</span><button data-invc="${i}">Cancel</button></div>`).join("")}</div>
    ${box("📺 TV", L({ t: doc.id, k: k.tv, r: "tv" }), "Open on the laptop connected to the TV or projector, then full screen (F11, or F in the installed app).")}
    ${box("👪 Parents and players", viewUrl(), "View-only pairings, standings and every player's games, first names and last initials. Put the QR on the TV and the welcome sign.", true)}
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
  [["tname", "name"], ["torg", "org"], ["thost", "host"], ["tdate", "date"], ["tvenue", "venue"], ["tstart", "start"]].forEach(([id, k]) => on(id, e => { s[k] = e.target.value.trim(); if (k === "org" || k === "host") { addOrg(s[k], k); const h = $("#hostp"); if (h) { h.hidden = !hostLine(s); h.querySelector("b").textContent = hostLine(s); } } doc.rev++; saveLocal(); pushState(); }, "change"));
  [["xthx", "thanks"], ["xnt", "nextText"], ["xnu", "nextUrl"]].forEach(([id, k]) => on(id, e => { s[k] = e.target.value.trim(); commit("details", k); }, "change"));
  on("xmin", e => { s.roundMin = +e.target.value || 25; commit("round timer", s.roundMin); }, "change");
  on("xmd", e => { s.medals.on = e.target.value === "1"; commit("medals", s.medals.on); }, "change"); [["xmg", "gold"], ["xms", "silver"]].forEach(([id, k]) => on(id, e => { s.medals[k] = +e.target.value || 0; commit("medals", k); }, "change"));
  // emcee, look, updates
  $$("[data-em]").forEach(b => b.onclick = () => { const v = b.dataset.em; emI = v === "blanks" ? v : +v; emEdit = false; render(); const o = $(".acc .open"); scrollTo(0, o && o.previousElementSibling ? o.getBoundingClientRect().top + scrollY - 12 : 0); });
  on("emedit", () => { emEdit = true; render(); }); on("emcancel", () => { emEdit = false; render(); });
  on("emsave", () => { s.cards[EM.cardId(emI)] = $("#emt").value.trim(); emEdit = false; commit("emcee card", emI); }); on("emreset", () => { delete s.cards[EM.cardId(emI)]; emEdit = false; commit("emcee card reset", emI); });
  $$("[data-emd]").forEach(i => i.onchange = () => { s.emcee[i.dataset.emd] = i.value.trim(); commit("emcee details", i.dataset.emd); }); 
  [["empdf", "share"], ["emsavepdf", "save"], ["emprint", "print"]].forEach(([id, how]) => on(id, e => paper(e.target, how, ["emcee"])));
  $$("[data-pap]").forEach(b => b.onclick = () => b.dataset.pap === "preview" ? (picks.length ? showPreview() : toast("Tick at least one thing first")) : paper(b, b.dataset.pap, picks)); $$("[data-pick]").forEach(c => c.onchange = () => { picks = c.checked ? [...picks, c.dataset.pick] : picks.filter(x => x !== c.dataset.pick); redoPrint(); });
  $$("[data-po]").forEach(b => b.onclick = () => { const k = b.dataset.po, v = b.dataset.pv, L = plook()[k]; if (Array.isArray(L)) { const n = L.includes(v) ? L.filter(x => x !== v) : [...L, v]; if (n.length) setPlook({ [k]: n }); else toast("Keep at least one"); } else setPlook({ [k]: v }); redoPrint(); });
  if (pv && $("#pprev") && pvEl && $("#pprev") !== pvEl) $("#pprev").replaceWith(pvEl); if ($("#pvx")) $("#pvx").onclick = () => { pv = false; pvEl = null; render(); }; if ($("#pcopies")) $("#pcopies").onchange = e => { setPlook({ copies: e.target.checked }); redoPrint(); };
  on("pcount", e => { setPlook({ count: Math.min(200, Math.max(0, +e.target.value || 0)) }); if (pv) makePreview(); }, "change");
  $$("[data-pset]").forEach(b => b.onclick = () => { const k = b.dataset.pset; picks = k === "pack" ? PP.PACK.filter(x => T() || !["pairings", "find", "sheets", "standings"].includes(x)) : k === "pre" ? [...PP.PRE] : k === "now" ? ["pairings", "find", "sheets", "standings"] : k === "none" ? [] : k === "signs" ? ["welcome", "parents", "arbqr", "arrows", "quiet", "boards"] : ["checkin", "rules", "emcee", "tips"]; redoPrint(); });
  on("packgo", () => { picks = PP.PACK.filter(x => T() || !["pairings", "find", "sheets", "standings"].includes(x)); go("print"); }); on("tvhere", showHere);
  on("tvcode", e => { tvCode = e.target.value = e.target.value.toUpperCase(); }, "input"); on("tvcode", e => { if (e.key === "Enter") $("#tvgo").click(); }, "keydown");
  if (view === "tvc") bindTvs();
  on("tvgo", async () => { const b = $("#tvgo"), k = keysOf(); b.disabled = true; b.textContent = "Connecting…"; try { const { sendToTv } = await import("./pair.js"); await sendToTv(tvCode, doc.id, k.tv); tvMsg = "TV connected. Use the TV tab to choose what it shows."; tvCode = ""; F.log("TV connected"); } catch (e) { tvMsg = "!" + e.message; } render(); });
  if (view === "nonet" && offOk === null) caches.keys().then(async ks => { const c = ks.find(k => k.startsWith("ct-")); offOk = !!(c && await (await caches.open(c)).match("js/director.js")); if (view === "nonet") render(); }).catch(() => {});
  if (view === "look") Look.bind(render);
  on("chkupd", () => window.CTUPDATE && window.CTUPDATE(true));
  on("trounds", e => { s.rounds = +e.target.value; commit("rounds", s.rounds); }, "change");
  on("ttro", e => { s.trophies = +e.target.value; commit("trophies", s.trophies); }, "change");
  on("thide", e => { s.hideLast = e.target.value === "1"; commit("surprise last round", s.hideLast); }, "change");
  $$("[data-quick]").forEach(b => b.onclick = () => { s.players = s.players.filter(p => !p.fake).concat(fakePlayers(+b.dataset.quick)); commit("fake players", b.dataset.quick); toast(b.dataset.quick + " practice players added. Next: Check-in."); });
  on("clearfake", () => { s.players = s.players.filter(p => !p.fake); commit("removed fake players"); });
  $$("[data-move]").forEach(x => x.onchange = () => { const p = s.players.find(y => y.id === x.dataset.move); p.div = +x.value; commit("moved player", p.first); });
  $$("[data-by]").forEach(b => b.onclick = () => { if (s.by === b.dataset.by) return; s.by = b.dataset.by; s.divs = s.by === "age" ? [["Ages 5-7", 5, 7], ["Ages 8-10", 8, 10], ["Ages 11+", 11, 20]] : clone(PRESETS.three[1]); s.players.forEach(p => delete p.div); commit("divide by", s.by); });
  $$("[data-pre]").forEach(b => b.onclick = () => { s.by = PRESETS[b.dataset.pre][0]; s.divs = clone(PRESETS[b.dataset.pre][1]); s.players.forEach(p => delete p.div); commit("division preset", b.dataset.pre); });
  $$("[data-even]").forEach(b => b.onclick = () => act("even split", () => { applyEven(s, +b.dataset.even); return "Split into " + b.dataset.even + " divisions as evenly as possible"; }));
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
  const DV = () => s.divs.map(([n], i) => [i, n]);
  function edit(p, save, divs = DV(), remove) { openSheet(p, { title: p.id ? "Edit player" : "Add a player", divs, by: s.by, schools: schoolList(), save, remove }); }
  const put = (p, v) => { if (v.div === null) delete v.div, delete p.div; if (v.school !== p.school) p.district = PRACTICE_SCHOOLS[v.school] || ""; if (v.last !== p.last || v.school !== p.school) p.fam = ""; Object.assign(p, v); };
  $$("[data-edit]").forEach(b => b.onclick = () => { const p = s.players.find(x => x.id === b.dataset.edit); edit(p, v => { put(p, v); commit("edited player", p.first + " " + p.last); toast("Saved " + p.first + " " + p.last); }, DV(),
    async () => { if (await ask("Remove " + p.first + " " + p.last + " from the list?", ["Remove", "Keep"]) !== 0) return; closeSheet(); s.players = s.players.filter(x => x !== p); commit("removed player", p.first + " " + p.last); }); });
  const add = here => edit({ school: "" }, v => { const p = { id: "w" + Date.now().toString(36), district: "", fam: "", here }; put(p, v); s.players.push(p); commit(here ? "walk-in" : "added player", p.first + " " + p.last); toast(p.first + " " + p.last + (here ? " added and checked in" : " added")); });
  on("walkin", () => add(true)); on("addp", () => add(false));
  const readList = async file => {
    impMsg = ""; imp = null;
    const say = t => { impBusy = t; const e = $("#impbusy"); if (e && t) e.textContent = t; else render(); };
    try {
      let text = file ? "" : $("#imptxt").value;
      if (file) { say("Reading " + file.name + "…"); text = await fileText(file, n => say("Reading the picture… " + n + "%")); }
      if (!text.trim()) throw new Error(file ? "No text found in that file. Try a sharper photo, straight from above." : "Paste a list first.");
      imp = parseList(text, schoolList()); if (!imp.length) { imp = null; throw new Error("No names found. Try pasting the list as text."); }
      F.log("read list", (file ? file.name.split(".").pop() : "pasted") + ", " + imp.length + " rows");
    } catch (e) { impMsg = e.message; F.log("import failed", e.message); }
    impBusy = ""; render();
  };
  on("impread", () => readList(null)); ["impfile", "impcam"].forEach(i => on(i, e => e.target.files[0] && readList(e.target.files[0]), "change"));
  $$("[data-impon]").forEach(c => c.onchange = () => { imp[+c.dataset.impon].on = c.checked; render(); });
  on("impswap", () => { imp.forEach(r => [r.first, r.last] = [r.last, r.first]); render(); });
  on("impcancel", () => { imp = null; impMsg = ""; render(); });
  const doImport = replace => { const rows = imp.filter(r => r.on).map((r, i) => ({ id: "i" + Date.now().toString(36) + i, first: r.first, last: r.last, grade: r.grade, age: r.age, school: r.school, district: "", fam: "", here: false }));
    s.players = replace ? rows : s.players.concat(rows); imp = null; commit(replace ? "replaced list" : "imported", rows.length + " players"); toast(rows.length + " players " + (replace ? "loaded" : "added")); };
  on("impadd", () => doImport(false));
  on("imprep", async () => { if (await ask("Replace all " + s.players.length + " players with the imported list?", ["Replace", "Cancel"]) === 0) doImport(true); });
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
  on("finish", () => act("final standings", () => { F.snapshot(doc, "End of round " + T().round); T().final = true; view = "stand"; return "Final standings. Run the awards from the TV tab."; }));
  on("reveal", () => { doc.reveal = !doc.reveal; if (!doc.reveal) { delete tv.unveil; sync.set("tv", tv).catch(() => {}); } commit(doc.reveal ? "revealed final standings" : "hid final standings"); toast(doc.reveal ? "Families can see the final results" : "Hidden again"); });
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
    if (r === T().rounds && await ask("No half-point byes in the last round, unless the chief arbiter allows it. Allow anyway?", ["Allowed", "Cancel"]) !== 0) return;
    if (p.hbyeRounds.length && await ask(p.first + " already had one. A second one only if the chief arbiter allows it. Allow?", ["Allowed", "Cancel"]) !== 0) return;
    p.hbyeRounds.push(r); commit("half-point bye", p.first + " round " + r); toast(`${p.first} ${p.last}: ½-point bye in round ${r}`);
  });
  on("xedit", () => { const { p } = sel("fp"); edit(p, v => { const old = names(T()).full[p.id]; Object.assign(p, v); const sp = s.players.find(x => x.id === p.id); if (sp) Object.assign(sp, v); commit("edited player", old + " → " + p.first + " " + p.last); toast("Saved " + p.first + " " + p.last); }, null); });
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
  $$("[data-invd]").forEach(b => b.onclick = () => { invD = b.dataset.invd; const y = scrollY; render(); scrollTo(0, y); });
  $$("[data-invc]").forEach(b => b.onclick = async () => { const x = invs.splice(+b.dataset.invc, 1)[0]; const y = scrollY; render(); scrollTo(0, y); await x.cancel(); toast("Code cancelled"); });
  on("invgo", async () => { const b = $("#invgo"), k = keysOf() || JSON.parse(localStorage.getItem("ct_my")).find(x => x.tid === doc.id).keys; b.disabled = true; b.textContent = "Making it…"; try { const { makeInvite } = await import("./pair.js"), v = await makeInvite({ t: doc.id, k: k.arb, d: invD === "" ? null : +invD }); v.who = invD === "" ? "All divisions" : (T() ? T().divs.map(d => d.name) : S().divs.map(d => d[0]))[+invD] + " only"; invs.unshift(v); F.log("made an arbiter code", v.who); } catch (e) { toast(e.message); } const y = scrollY; render(); scrollTo(0, y); });
  on("rotate", async () => {
    if (await ask("Make new arbiter and TV links? The old ones stop working right away. You'll need to send the new arbiter link again.", ["Make new links", "Cancel"]) !== 0) return;
    const my = JSON.parse(localStorage.getItem("ct_my") || "[]"), m = my.find(x => x.tid === doc.id);
    const keys = { owner: m.keys.owner, arb: randomKey(20), tv: randomKey(20) };
    try { await sync.rotate(keys); m.keys = keys; localStorage.setItem("ct_my", JSON.stringify(my)); F.log("rotated links"); toast("New links made. Old ones are off."); render(); } catch (e) { F.recordError("rotating links", e); toast("Couldn't make new links: " + e.message); }
  });
  // help
  on("report", () => { const txt = F.report(doc, { role: "director", sync: sync.mode + (sync.online ? "" : " (offline)"), problem: $("#prob").value.trim() }); copyText(txt, $("#repout")); F.log("copied report"); });
  $$("[data-snap]").forEach(b => b.onclick = async () => { const sn = F.snapshots(doc.id)[+b.dataset.snap]; if (await ask(`Go back to "${sn.label}"? Anything after that is undone (a copy of now is saved first).`, ["Go back", "Cancel"]) !== 0) return;
    F.snapshot(doc, "Before going back"); const rev = doc.rev; doc = fixDoc(sn.doc); doc.rev = rev + 1; clearRoundResults(); watchResults(); commit("restored snapshot", sn.label); toast("Back to: " + sn.label); });
  on("hand", async () => { if (await ask(T() ? "Lock this device to the results screen? Hold the lock button at the top for 2 seconds to get back." : "Lock this device to check-in? When check-in closes, it switches to results by itself. To close check-in, unlock here or use your other phone with the control link.", ["Lock it", "Cancel"]) === 0) lockArb(); });
  on("loadfix", async () => { try { const d = F.parseFixed($("#fixin").value); if (d.id !== doc.id && await ask("This data is from a different tournament. Load it here anyway?", ["Load it", "Cancel"]) !== 0) return;
    F.snapshot(doc, "Before loading a fixed copy"); const rev = doc.rev; doc = fixDoc(d); doc.id = doc.id || d.id; doc.rev = rev + 1; clearRoundResults(); watchResults(); commit("loaded fixed copy"); toast("Fixed copy loaded and checked"); } catch (e) { toast(e.message); } });
  on("sectest", async () => { $("#secout").innerHTML = `<p class="mute">Testing…</p>`; const r = await selfTest(doc.id); F.log("security test", r.map(x => x.ok).join(","));
    $("#secout").innerHTML = r.map(x => `<p>${x.ok === null ? "•" : x.ok ? "✅" : "❌"} ${esc(x.test)}${x.ok === false ? ` <b>(problem: ${esc(x.detail)})</b>` : ""}</p>`).join(""); });
}
