// Entry point: decides which screen a link opens (control, arbiter, TV, parents) and shows the home list.
import { $, esc, initToast, toast, ask, copyText } from "./ui.js";
import { newDoc } from "./model.js";
import { openSync, randomKey, cloudReady } from "./sync.js";
import * as F from "./failsafe.js";
import * as Look from "./look.js";
import { mainNav, arbiterOnly } from "./mainnav.js";

const P = new URLSearchParams(location.search), tid = P.get("t"), key = P.get("k"), role = P.get("r") || (tid ? "director" : "home"), div = P.get("d");
const base = location.origin + location.pathname;
const my = () => { try { return JSON.parse(localStorage.getItem("ct_my")) || []; } catch (e) { return []; } };
const saveMy = L => { try { localStorage.setItem("ct_my", JSON.stringify(L)); } catch (e) {} };
// links someone sent you (arbiter), remembered so you can get back in from the home screen
const links = () => { try { return JSON.parse(localStorage.getItem("ct_links")) || []; } catch (e) { return []; } };
const saveLink = l => { const L = links().filter(x => !(x.tid === l.tid && (x.d || "") === (l.d || ""))); L.unshift({ ...l, at: Date.now() }); try { localStorage.setItem("ct_links", JSON.stringify(L.slice(0, 20))); } catch (e) {} };
// any Chess Cove link, pasted with or without a message around it
export function readLink(txt) {
  const m = /https?:\/\/[^\s<>"']+/.exec(txt) || /\?[^\s<>"']*\bt=[^\s<>"']+/.exec(txt); if (!m) return null;
  let u; try { u = new URL(m[0].replace(/[).,;!]+$/, ""), base); } catch (e) { return null; }
  const q = u.searchParams, t = q.get("t"); if (q.get("pair")) return base + "?pair=" + encodeURIComponent(q.get("pair")); if (!t) return null;
  if (!q.get("k") || q.get("r") === "view") return new URL("results.html?t=" + encodeURIComponent(t), base).href;
  const o = { t, k: q.get("k") }; if (q.get("r")) o.r = q.get("r"); if (q.get("d")) o.d = q.get("d"); return base + "?" + new URLSearchParams(o);
}
let getCurrent = () => ({ doc: null, role, sync: null });

Look.apply(); initToast();
F.installCrashCatcher(e => {
  const c = $("#crash");
  c.innerHTML = `<b>Something went wrong.</b> Your data is saved. Tap below and paste it to Claude.<div class="mute" style="color:#ffd9d6;font-size:13px;margin-top:4px">${esc(e.msg)}</div><div class="row"><button id="crcopy">Copy for Claude</button><button id="crclose">Dismiss</button></div>`;
  c.style.display = "block";
  $("#crcopy").onclick = () => { const cur = getCurrent(); copyText(F.report(cur.doc, { role: cur.role, sync: cur.sync ? cur.sync.mode : "none", problem: "App showed an error: " + e.msg })); };
  $("#crclose").onclick = () => { c.style.display = "none"; };
});
F.log("opened", role);

const viewer = () => new URL("results.html?t=" + encodeURIComponent(tid), base).href;
async function main() {
  if (role === "home") return home();
  if (role === "view") return location.replace(viewer());
  const hb = $("#homeb"); if (role === "arb" || role === "director") { hb.hidden = false; hb.onclick = () => { location.href = base; }; }
  const sync = await openSync(tid, key), refused = e => { F.log("link refused", e.message); dead(); };
  // with a copy on this phone, start right away and connect in the background (works with no internet)
  const go = sync.join(), mine = role === "director" && localStorage.getItem("ct_doc_" + tid);
  if (mine) { go.catch(() => {}); sync.onDead(refused); } else { try { await go; } catch (e) { return refused(e); } sync.onDead(refused); }
  if (role === "tv") { const { startTv } = await import("./tv.js"); return startTv({ sync, tid, key, viewerUrl: viewer() }); }
  if (role === "arb") { const { startArbiter } = await import("./views.js"); getCurrent = () => ({ doc: null, role: "arbiter", sync }); return startArbiter({ sync, tid, div: div == null || div === "" ? null : +div, onName: name => saveLink({ tid, k: key, d: div, name }) }); }
  // director (control link)
  let L = my(), m = L.find(x => x.tid === tid);
  if (!m) { if (!key) return dead(); m = { tid, name: "Tournament", keys: { owner: key }, at: Date.now() }; L.unshift(m); saveMy(L); }
  if (!m.keys.arb) { try { const s = await sync.secret(); if (s) { m.keys = s; saveMy(L); } } catch (e) { F.log("couldn't read link keys", e.message); } }
  let doc; try { doc = JSON.parse(localStorage.getItem("ct_doc_" + tid)); } catch (e) {}
  doc = doc || newDoc(tid);
  const { startDirector, current } = await import("./director.js");
  getCurrent = current;
  startDirector({ doc, sync, me: "Director", base });
  // keep the home list's name up to date
  setInterval(() => { const c = current(); const L2 = my(), x = L2.find(y => y.tid === tid); if (x && c.doc && x.name !== c.doc.setup.name) { x.name = c.doc.setup.name; saveMy(L2); } }, 5000);
}

let isDead = false;
function dead() {
  isDead = true; if ($("#instbar")) $("#instbar").remove(); $("#nav").style.display = "none"; $("#sync").hidden = true; $("#status").textContent = "Chess Cove";
  $("#ttl").textContent = "Link not working";
  $("#app").innerHTML = `<div class="card"><h2>This link doesn't work</h2><p class="mute">It may have been turned off or copied wrong. Ask the tournament director for a new link.</p></div>`;
}

// opened from the home screen icon (installed), or in a browser tab?
const installed = () => matchMedia("(display-mode: standalone),(display-mode: fullscreen),(display-mode: minimal-ui)").matches || navigator.standalone === true;
let instEv = null; const hasPrompt = () => !!instEv;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); instEv = e; if ($("#inst")) home(); if (role === "arb") offerInstall(); });
// An arbiter link opens in the browser. This offers the app, and the tournament is waiting in it afterwards.
// iPhones keep a home screen app's storage apart, so there the icon opens this exact link (no manifest: Safari then saves the current address).
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
if (role === "arb" && iOS) { const m = document.querySelector("link[rel=manifest]"); if (m) m.remove(); }
function offerInstall() {
  let no = null; try { no = localStorage.getItem("ct_noinst"); } catch (e) {} if (role !== "arb" || isDead || no || installed()) return; let b = $("#instbar"); if (!b) { b = document.createElement("div"); b.id = "instbar"; b.className = "wrap"; $("#app").before(b); }
  b.innerHTML = `<div class="card" style="margin-bottom:0"><b>Keep this on your home screen</b><p class="mute" style="margin:4px 0 10px">${iOS ? "Tap Share, then Add to Home Screen. The icon opens this tournament." : instEv ? "Install Chess Cove. This tournament will be in it." : "Open your browser's menu, then tap Install app or Add to Home screen. If this opened inside another app, open it in Chrome first."}</p><div class="row">${instEv ? `<button class="main" id="ibgo">Install</button>` : ""}<button id="ibno">${instEv ? "Not now" : "Got it"}</button></div></div>`;
  $("#ibno").onclick = () => { b.remove(); try { localStorage.setItem("ct_noinst", "1"); } catch (e) {} }; if ($("#ibgo")) $("#ibgo").onclick = async () => { const e = instEv; if (!e) return; instEv = null; e.prompt(); const c = await e.userChoice; F.log("arbiter install", c.outcome); if (c.outcome === "accepted") b.remove(); else offerInstall(); };
}
if (role === "arb") setTimeout(offerInstall, 3500);
addEventListener("appinstalled", () => { instEv = null; if ($("#instbar")) $("#instbar").remove(); const c = $("#inst"); if (c) c.innerHTML = `<h2>Installed</h2><p class="mute">Open Chess Cove from your home screen from now on.</p>`; });
function lookPage() { $("#app").innerHTML = `<button id="bk" style="margin-top:12px">‹ Back</button>` + Look.view(); $("#bk").onclick = home; Look.bind(lookPage); }
// opened by scanning the code on a TV: pick which tournament it should show
function pairPage(code, L) {
  $("#ttl").textContent = "Connect a TV"; $("#status").textContent = "Code " + code;
  $("#app").innerHTML = `<div class="card home"><h2>Show which tournament?</h2>${L.length ? `<div class="tlist">${L.map(x => `<button data-tvgo="${esc(x.tid)}"><span><b>${esc(x.name)}</b><br><span class="mute">Made ${new Date(x.at).toLocaleDateString()}</span></span><span>›</span></button>`).join("")}</div>` : `<p class="mute">This browser has no tournaments of yours. Open the Chess Cove app, go to <b>TV > Connect a TV</b> and type the code <b>${esc(code)}</b>.</p>`}</div><button id="bk">‹ Home</button>`;
  $("#bk").onclick = () => { location.href = base; };
  document.querySelectorAll("[data-tvgo]").forEach(b => b.onclick = async () => {
    const m = L.find(x => x.tid === b.dataset.tvgo); document.querySelectorAll("[data-tvgo]").forEach(x => { x.disabled = true; }); toast("Connecting…");
    try { const { sendToTv } = await import("./pair.js"); if (!m.keys.tv) throw new Error("Open this tournament once first, then try again."); await sendToTv(code, m.tid, m.keys.tv); sessionStorage.setItem("ct_view_" + m.tid, "tv"); toast("TV connected"); setTimeout(() => { location.href = base + "?" + new URLSearchParams({ t: m.tid, k: m.keys.owner }); }, 700); }
    catch (e) { toast(e.message); document.querySelectorAll("[data-tvgo]").forEach(x => { x.disabled = false; }); }
  });
}
// only when the club password is switched on in the database: new tournaments need it, joining one doesn't
function askClub(wrong) {
  $("#app").innerHTML = `<div class="card home"><h2>Club password</h2><p class="mute">${wrong ? "The password saved on this phone isn't right anymore." : "New tournaments need the club's password."} Arbiters don't need it: use the code or link from the director.</p><div class="linkbox"><input id="clubin" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Club password"><button class="main" id="clubgo">Save</button></div></div><button id="bk">‹ Home</button>`;
  $("#bk").onclick = home; $("#clubgo").onclick = () => { const v = $("#clubin").value.trim(); if (!v) return; localStorage.setItem("ct_club", v); home(); setTimeout(() => $("#new").click(), 50); };
}
const removeCard = (L, K) => `<div class="card"><details><summary>Remove a tournament from this phone</summary>${L.map(x => `<div class="spot"><span>${esc(x.name)}</span><button data-del="${esc(x.tid)}">Remove</button></div>`).join("") + K.map((x, i) => `<div class="spot"><span>${esc(x.name || "Tournament")} (arbiter)</span><button data-dell="${i}">Remove</button></div>`).join("") || `<p class="mute">Nothing to remove.</p>`}<p class="mute">Removes it from this list only. Keep a copy of the control link if you might need it again.</p></details></div>`;
function bindRemove(L, K, back) {
  document.querySelectorAll("[data-dell]").forEach(b => b.onclick = async () => { if (await ask("Remove this arbiter link from your list?", ["Remove", "Cancel"]) !== 0) return; K.splice(+b.dataset.dell, 1); localStorage.setItem("ct_links", JSON.stringify(K)); back(); });
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { if (await ask("Remove this tournament from this phone's list?", ["Remove", "Cancel"]) !== 0) return; saveMy(my().filter(x => x.tid !== b.dataset.del)); back(); });
}
// ---------- settings ----------
const openSet = () => { history.pushState(null, "", "?home#settings"); settings(); scrollTo(0, 0); };
addEventListener("popstate", () => { if (role === "home") home(); });
const NEWS = () => fetch("whatsnew.json?" + Date.now(), { cache: "no-store" }).then(r => r.json()).catch(() => ({}));
function settings(page) {
  $("#ttl").textContent = "Settings"; $("#sync").hidden = true; $("#status").textContent = "On this device"; $("#nav").style.display = ""; mainNav("set", { tour: () => { history.pushState(null, "", "?home"); home(); scrollTo(0, 0); }, set: () => { settings(); scrollTo(0, 0); } });
  const sub = (h, f) => { $("#app").innerHTML = `<button id="bk" style="margin-top:12px">‹ Settings</button>` + h; $("#bk").onclick = () => { settings(); scrollTo(0, 0); }; if (f) f(); };
  if (page === "look") return sub(Look.view(), () => Look.bind(() => settings("look")));
  if (page === "board") return import("../classes/js/board.js").then(B => B.ready().then(() => sub(B.styleHtml(), () => B.bindStyle(() => { if ($(".swt")) settings("board"); }))));
  if (page === "rem") return sub(removeCard(my(), links()).replace("<details>", "<details open>"), () => bindRemove(my(), links(), () => settings("rem")));
  if (page === "data") return sub(`<div class="card"><h2>Privacy and storage</h2><p><b>Classes:</b> students, parents, allergies and notes stay in this browser on this device. They're only in your own locked backup file.</p><p><b>Tournaments:</b> names, grades, schools and results are saved online so arbiters, the TV and parents can see them. Parents only see first names and last initials.</p><p><b>Play:</b> ratings and saved puzzles stay on this device.</p><p><b>Voice typing:</b> your browser turns sound into text, which usually means sending it to Google.</p><p class="mute" id="use"></p></div>`, async () => { try { const e = await navigator.storage.estimate(); if ($("#use")) $("#use").textContent = `Using about ${(e.usage / 1e6).toFixed(0)} MB on this device.`; } catch (e) {} });
  if (page === "about") return sub(`<div class="card"><h2>About Chess Cove</h2><p>Version ${F.APP_VERSION}</p><h3>Credits</h3><p class="mute">Stockfish chess engine (GPL v3). Puzzles and opening names from Lichess (CC0). Chess.js, jsPDF and PDF.js. Piece sets by Colin Burnett, Alexis Luengas, RhosGFX and Maurizio Monge.</p><p><a href="https://github.com/ChessCove/chesscove.github.io" target="_blank" rel="noopener">Source code and licenses</a></p></div>`);
  const row = (k, t, d) => `<button data-set="${k}"><span><b>${t}</b><br><span class="mute">${d}</span></span><span>›</span></button>`, key = localStorage.getItem("cove_key");
  $("#app").innerHTML = `<div class="card"><h2>Display</h2><div class="setl">${row("look", "Appearance", "Theme, light or dark, tabs, text size, background")}${row("board", "Board and pieces", "Colors and piece styles for lessons, puzzles and games")}</div></div>
  <div class="card"><h2>Tournaments</h2><label for="sorg" style="margin-top:8px">Your club or program</label><input id="sorg" value="${esc(localStorage.getItem("ct_org") || "")}" placeholder="Filled in for new tournaments"><label for="sname" style="margin-top:8px">Your name when you enter results</label><input id="sname" value="${esc(localStorage.getItem("ct_name") || "")}"><div class="setl">${row("tv", "Use this screen as a TV", "For a laptop or tablet plugged into a TV or projector")}${row("rem", "Remove a tournament", "From this device's list")}</div></div>
  <div class="card"><h2>Classes and Play</h2><div class="setl">${key ? row("lock", "Lock Classes and Play on this device", "You'll need your unlock code to open it again") : row("unlock", "Unlock Classes and Play", "Type your unlock code")}${localStorage.getItem("cove_mic") ? row("mic", "Turn off voice typing", "It asks again before the next time") : ""}</div></div>
  <div class="card"><h2>App</h2><div class="setl">${row("upd", "Check for updates", "Version " + F.APP_VERSION)}${row("news", "What's new", "Changes in this version")}${row("data", "Privacy and storage", "What's saved, and where")}${row("help", "Report a problem", "Copies the details so you can paste them to Claude")}${row("about", "About", "Credits and licenses")}</div></div>
  ${installed() ? "" : `<div class="card" id="inst"><h2>Install the app</h2><p class="mute">${hasPrompt() ? "Puts Chess Cove on your home screen." : /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? "Open this page in Safari, tap Share, then Add to Home Screen." : "Open your browser's menu, then tap Install app or Add to Home screen."}</p>${hasPrompt() ? `<button class="main" id="doinst">Install</button>` : ""}</div>`}`;
  $("#sorg").onchange = e => localStorage.setItem("ct_org", e.target.value.trim()); $("#sname").onchange = e => localStorage.setItem("ct_name", e.target.value.trim()); if ($("#doinst")) $("#doinst").onclick = () => { const e = instEv; if (e) { instEv = null; e.prompt(); } };
  document.querySelectorAll("[data-set]").forEach(b => b.onclick = async () => { const k = b.dataset.set;
    if (["look", "board", "rem", "data", "about"].includes(k)) { settings(k); return scrollTo(0, 0); } if (k === "tv") location.href = new URL("tv/", base).href; if (k === "upd") window.CTUPDATE(true); if (k === "unlock") location.href = new URL("classes/", base).href;
    if (k === "lock" && await ask("Lock Classes and Play on this device? Your students stay saved. Make sure you have your unlock code.", ["Lock", "Cancel"]) === 0) { localStorage.removeItem("cove_key"); settings(); } if (k === "mic") { localStorage.removeItem("cove_mic"); settings(); }
    if (k === "help") copyText(F.report(null, { role: "home", sync: cloudReady() ? "cloud" : "local", problem: "Reported from Settings" })); if (k === "news") { const n = await NEWS(); sub(`<div class="card"><h2>What's new in ${esc(n.version || F.APP_VERSION)}</h2><ul>${(n.notes || ["No internet right now."]).map(x => `<li style="margin:8px 0">${esc(x)}</li>`).join("")}</ul></div>`); } });
}
function home() {
  if (location.hash === "#settings" && !arbiterOnly()) return settings();
  $("#nav").style.display = "none"; document.body.classList.add("nonav"); $("#homeb").hidden = true; if (!P.get("pair") && mainNav("tour", { tour: home, set: openSet })) $("#nav").style.display = "";
  $("#ttl").textContent = "Chess Cove"; $("#sync").hidden = true; $("#status").textContent = cloudReady() ? "Cloud connected" : "This device only (cloud not set up yet)";
  const L = my(), K = links(), pair = P.get("pair"), bigCard = `<div class="card"><h2>Big screen</h2><p class="mute">On a TV, or a laptop, tablet or spare phone plugged into a TV or projector. Your own phone stays the remote.</p><button id="astv">📺 Use this screen as a TV</button></div>`;
  if (pair) return pairPage(pair, L);
  const guest = arbiterOnly(), codeCard = `<div class="card"><h2>Got a code or a link?</h2><p class="mute">Arbiters: type the 6-character code from the director, or paste the link. The tournament stays in your list here.</p><div class="linkbox"><input id="lkin" placeholder="Code or link" autocomplete="off" autocapitalize="off" aria-label="Tournament link"><button class="main" id="lkgo">Open</button></div></div>`;
  $("#app").innerHTML = `${guest ? codeCard : ""}${guest && !K.length ? "" : `<div class="card home"><h2>Your tournaments</h2>${L.length || K.length ? `<div class="tlist">${L.map(x => `<button data-open="${esc(x.tid)}"><span><b>${esc(x.name)}</b><br><span class="mute">Made ${new Date(x.at).toLocaleDateString()}</span></span><span>›</span></button>`).join("")}${K.map((x, i) => `<button data-link="${i}"><span><b>${esc(x.name || "Tournament")}</b> <em class="role">Arbiter${x.d ? ", division " + (+x.d + 1) : ""}</em><br><span class="mute">Opened ${new Date(x.at).toLocaleDateString()}</span></span><span>›</span></button>`).join("")}</div>` : `<p class="mute">None yet.</p>`}
    ${guest ? "" : `<button class="main bigbtn" id="new" style="margin-top:12px;width:100%">+ New tournament</button>`}</div>`}
  ${!navigator.maxTouchPoints && innerWidth >= 900 && !guest ? bigCard : ""}${guest ? "" : codeCard}
  ${!navigator.maxTouchPoints && innerWidth >= 900 ? "" : bigCard}
  ${installed() ? "" : `<div class="card" id="inst"><h2>Install the app</h2><p class="mute">${hasPrompt() ? "Puts Chess Cove on your home screen. It opens full screen and works like any other app." : /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? "Open this page in Safari, tap Share, then Add to Home Screen." : "Open your browser's menu, then tap Install app or Add to Home screen."}</p>${hasPrompt() ? `<button class="main" id="doinst">Install</button>` : ""}</div>`}
  ${guest ? (K.length ? removeCard(L, K) : "") + `<p style="text-align:center"><button id="look" class="lk">Appearance</button> · <button id="new" class="lk">Start a tournament</button> · <button id="unl" class="lk">Coach sign-in</button></p>` : ""}
  <p class="mute foot">Version ${F.APP_VERSION} · <button id="chk" class="lk">Check for updates</button></p>`;
  if ($("#doinst")) $("#doinst").onclick = async () => { const e = instEv; if (!e) return; instEv = null; e.prompt(); const r = await e.userChoice; F.log("install", r.outcome); if (r.outcome !== "accepted") home(); };
  $("#astv").onclick = () => { location.href = new URL("tv/", base).href; }; if ($("#look")) $("#look").onclick = lookPage; if ($("#unl")) $("#unl").onclick = () => { location.href = new URL("classes/", base).href; }; $("#chk").onclick = () => window.CTUPDATE(true);
  document.querySelectorAll("[data-open]").forEach(b => b.onclick = () => { const m = my().find(x => x.tid === b.dataset.open); location.href = base + "?" + new URLSearchParams({ t: m.tid, k: m.keys.owner }); });
  document.querySelectorAll("[data-link]").forEach(b => b.onclick = () => { const x = K[+b.dataset.link], o = { t: x.tid, k: x.k, r: "arb" }; if (x.d) o.d = x.d; location.href = base + "?" + new URLSearchParams(o); });
  // one tap when the phone lets us read the clipboard; otherwise paste it in by hand
  $("#lkgo").onclick = async () => { const i = $("#lkin"); let v = i.value.trim(); if (!v) { try { v = (await navigator.clipboard.readText()).trim(); i.value = v; } catch (e) {} } const cd = v.toUpperCase().replace(/[\s-]/g, ""); if (/^[A-Z0-9]{6}$/.test(cd)) { const b = $("#lkgo"); b.disabled = true; toast("Checking the code…"); try { const { useInvite } = await import("./pair.js"), m = await useInvite(cd); location.href = base + "?" + new URLSearchParams({ ...m, r: "arb" }); } catch (e) { toast(e.message); b.disabled = false; } return; }
    const u = v && readLink(v); if (u) location.href = u; else { toast(v ? "That doesn't look like a Chess Cove link" : "Type the code or paste the link first"); i.focus(); } };
  $("#lkin").onkeydown = e => { if (e.key === "Enter") $("#lkgo").click(); };
  bindRemove(L, K, home);
  $("#new").onclick = async () => {
    const id = randomKey(10), keys = { owner: randomKey(20), arb: randomKey(20), tv: randomKey(20) }, club = localStorage.getItem("ct_club"); if (club) keys.club = club;
    try {
      const sync = await openSync(id, keys.owner); await sync.create(keys);
      const L2 = my(); L2.unshift({ tid: id, name: "New tournament", keys, at: Date.now() }); saveMy(L2);
      const d = newDoc(id); d.setup.org = localStorage.getItem("ct_org") || ""; localStorage.setItem("ct_doc_" + id, JSON.stringify(d));
      F.log("created tournament", id);
      location.href = base + "?" + new URLSearchParams({ t: id, k: keys.owner });
    } catch (e) { F.recordError("creating tournament", e); localStorage.removeItem("ct_make_" + id); if (/permission/i.test(e.message + e.code)) return askClub(!!club); toast("Couldn't create it: " + e.message); }
  };
}

// Updates: the phone fetches a new version in the background, then asks. It never switches by itself, so nothing changes mid-tournament.
const say = t => toast(t);
async function offer(w) {
  if (role === "tv") return w.postMessage("skip"); // a TV updates by itself
  let n = {}; try { n = await (await fetch("whatsnew.json?" + Date.now(), { cache: "no-store" })).json(); } catch (e) {}
  const b = $("#updbar"), c = getCurrent(), busy = c.doc && c.doc.T && !c.doc.T.final; b.hidden = false;
  b.innerHTML = `<div><b>Update ready${n.version ? ": version " + esc(n.version) : ""}</b>${(n.notes || []).length ? `<ul>${n.notes.slice(0, 4).map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${busy ? `<p>A tournament is running. Your data is safe either way, but it's best to update after the event.</p>` : ""}</div><div class="row"><button id="updgo">Update now</button><button id="updno">Later</button></div>`;
  $("#updgo").onclick = () => { $("#updgo").textContent = "Updating…"; w.postMessage("skip"); }; $("#updno").onclick = () => { b.hidden = true; };
}
window.CTUPDATE = async manual => { if (manual) say("Updates load by themselves when you reopen this page"); };
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost") && role !== "view") {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(reg => {
    const had = !!navigator.serviceWorker.controller;
    if (reg.waiting && had) offer(reg.waiting);
    reg.addEventListener("updatefound", () => { const w = reg.installing; w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) offer(w); }); });
    let reloaded = false; navigator.serviceWorker.addEventListener("controllerchange", () => { const last = +sessionStorage.getItem("ct_rl") || 0; if (had && !reloaded && Date.now() - last > 30000) { reloaded = true; sessionStorage.setItem("ct_rl", Date.now()); location.reload(); } });
    window.CTUPDATE = async manual => {
      try { await reg.update(); if (reg.waiting) return offer(reg.waiting); if (reg.installing) return manual && say("Downloading the update…"); if (manual) say("You're up to date (version " + F.APP_VERSION + ")"); }
      catch (e) { if (manual) say("Couldn't check. Are you online?"); }
    };
    // apps on the home screen stay open for days: look again whenever it comes back to the front, and every hour
    document.addEventListener("visibilitychange", () => { if (!document.hidden) window.CTUPDATE(false); }); setInterval(() => window.CTUPDATE(false), role === "tv" ? 3e5 : 36e5);
  }).catch(e => F.log("offline support unavailable", e.message));
}
// on phones, hide the bottom tabs while the keyboard is up and keep the field you're typing in visible
if (matchMedia("(pointer:coarse)").matches) {
  const typing = e => /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !/^(checkbox|radio|file|range|button)$/.test(e.target.type);
  addEventListener("focusin", e => { if (!typing(e)) return; document.body.classList.add("kb"); if (!e.target.closest("#psheet,.sticky")) setTimeout(() => e.target.scrollIntoView({ block: "center", behavior: "smooth" }), 320); });
  addEventListener("focusout", () => setTimeout(() => { const a = document.activeElement; if (!a || !/^(INPUT|TEXTAREA)$/.test(a.tagName)) document.body.classList.remove("kb"); }, 60));
}

main().catch(e => F.recordError("start", e));
