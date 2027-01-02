// Entry point: decides which screen a link opens (control, arbiter, TV, parents) and shows the home list.
import { $, esc, initToast, toast, ask, copyText } from "./ui.js";
import { newDoc } from "./model.js";
import { openSync, randomKey, cloudReady } from "./sync.js";
import * as F from "./failsafe.js";
import * as Look from "./look.js";

const P = new URLSearchParams(location.search), tid = P.get("t"), key = P.get("k"), role = P.get("r") || (tid ? "director" : "home"), div = P.get("d");
const base = location.origin + location.pathname;
const my = () => { try { return JSON.parse(localStorage.getItem("ct_my")) || []; } catch (e) { return []; } };
const saveMy = L => { try { localStorage.setItem("ct_my", JSON.stringify(L)); } catch (e) {} };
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
  const sync = await openSync(tid, key);
  try { await sync.join(); } catch (e) { F.log("join refused", e.message); return dead(); }
  if (role === "tv") { const { startTv } = await import("./tv.js"); return startTv({ sync, viewerUrl: viewer() }); }
  if (role === "arb") { const { startArbiter } = await import("./views.js"); getCurrent = () => ({ doc: null, role: "arbiter", sync }); return startArbiter({ sync, div: div == null || div === "" ? null : +div }); }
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

function dead() {
  $("#ttl").textContent = "Link not working";
  $("#app").innerHTML = `<div class="card"><h2>This link doesn't work</h2><p class="mute">It may have been turned off or copied wrong. Ask the tournament director for a new link.</p></div>`;
}

// opened from the home screen icon (installed), or in a browser tab?
const installed = () => matchMedia("(display-mode: standalone),(display-mode: fullscreen),(display-mode: minimal-ui)").matches || navigator.standalone === true;
let instEv = null; const hasPrompt = () => !!instEv;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); instEv = e; if ($("#inst")) home(); });
addEventListener("appinstalled", () => { instEv = null; const c = $("#inst"); if (c) c.innerHTML = `<h2>Installed</h2><p class="mute">Open Chess Cove from your home screen from now on.</p>`; });
function lookPage() { $("#app").innerHTML = `<button id="bk" style="margin-top:12px">‹ Back</button>` + Look.view(); $("#bk").onclick = home; Look.bind(lookPage); }
function home() {
  $("#nav").style.display = "none"; document.body.classList.add("nonav");
  $("#ttl").textContent = "Chess Cove"; $("#sync").hidden = true; $("#status").textContent = cloudReady() ? "Cloud connected" : "This device only (cloud not set up yet)";
  const L = my();
  $("#app").innerHTML = `<div class="card home"><h2>Your tournaments</h2>${L.length ? `<div class="tlist">${L.map(x => `<button data-open="${esc(x.tid)}"><span><b>${esc(x.name)}</b><br><span class="mute">Made ${new Date(x.at).toLocaleDateString()}</span></span><span>›</span></button>`).join("")}</div>` : `<p class="mute">None yet.</p>`}
    <button class="main bigbtn" id="new" style="margin-top:12px;width:100%">+ New tournament</button></div>
  <div class="card"><h2>Got a link from the director?</h2><p class="mute">Just open it. Arbiter, TV and parents' links go straight to the right page.</p></div>
  <div class="card"><h2>App look</h2><p class="mute">Colors, light or dark, layout, text size and backgrounds.</p><button id="look">🎨 Change the look</button></div>
  ${installed() ? "" : `<div class="card" id="inst"><h2>Install the app</h2><p class="mute">${hasPrompt() ? "Puts Chess Cove on your home screen. It opens full screen and works like any other app." : /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? "Open this page in Safari, tap Share, then Add to Home Screen." : "Open your browser's menu, then tap Install app or Add to Home screen."}</p>${hasPrompt() ? `<button class="main" id="doinst">Install</button>` : ""}</div>`}
  <div class="card"><details><summary>Remove a tournament from this phone</summary>${L.map(x => `<div class="spot"><span>${esc(x.name)}</span><button data-del="${esc(x.tid)}">Remove</button></div>`).join("") || `<p class="mute">Nothing to remove.</p>`}<p class="mute">Removes it from this list only. Keep a copy of the control link if you might need it again.</p></details></div>
  <p class="mute foot">Version ${F.APP_VERSION} · <button id="chk" class="lk">Check for updates</button></p>`;
  if ($("#doinst")) $("#doinst").onclick = async () => { const e = instEv; if (!e) return; instEv = null; e.prompt(); const r = await e.userChoice; F.log("install", r.outcome); if (r.outcome !== "accepted") home(); };
  $("#look").onclick = lookPage; $("#chk").onclick = () => window.CTUPDATE(true);
  document.querySelectorAll("[data-open]").forEach(b => b.onclick = () => { const m = my().find(x => x.tid === b.dataset.open); location.href = base + "?" + new URLSearchParams({ t: m.tid, k: m.keys.owner }); });
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { if (await ask("Remove this tournament from this phone's list?", ["Remove", "Cancel"]) !== 0) return; saveMy(my().filter(x => x.tid !== b.dataset.del)); home(); });
  $("#new").onclick = async () => {
    const id = randomKey(10), keys = { owner: randomKey(20), arb: randomKey(20), tv: randomKey(20) };
    try {
      const sync = await openSync(id, keys.owner); await sync.create(keys);
      const L2 = my(); L2.unshift({ tid: id, name: "New tournament", keys, at: Date.now() }); saveMy(L2);
      const d = newDoc(id); localStorage.setItem("ct_doc_" + id, JSON.stringify(d));
      F.log("created tournament", id);
      location.href = base + "?" + new URLSearchParams({ t: id, k: keys.owner });
    } catch (e) { F.recordError("creating tournament", e); toast("Couldn't create it: " + e.message); }
  };
}

// Updates: the phone fetches a new version in the background, then asks. It never switches by itself, so nothing changes mid-tournament.
const say = t => toast(t);
async function offer(w) {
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
    let reloaded = false; navigator.serviceWorker.addEventListener("controllerchange", () => { if (had && !reloaded) { reloaded = true; location.reload(); } });
    window.CTUPDATE = async manual => {
      try { await reg.update(); if (reg.waiting) return offer(reg.waiting); if (reg.installing) return manual && say("Downloading the update…"); if (manual) say("You're up to date (version " + F.APP_VERSION + ")"); }
      catch (e) { if (manual) say("Couldn't check. Are you online?"); }
    };
    // apps on the home screen stay open for days: look again whenever it comes back to the front, and every hour
    document.addEventListener("visibilitychange", () => { if (!document.hidden) window.CTUPDATE(false); }); setInterval(() => window.CTUPDATE(false), 36e5);
  }).catch(e => F.log("offline support unavailable", e.message));
}
// on phones, hide the bottom tabs while the keyboard is up and keep the field you're typing in visible
if (matchMedia("(pointer:coarse)").matches) {
  const typing = e => /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !/^(checkbox|radio|file|range|button)$/.test(e.target.type);
  addEventListener("focusin", e => { if (!typing(e)) return; document.body.classList.add("kb"); if (!e.target.closest("#psheet,.sticky")) setTimeout(() => e.target.scrollIntoView({ block: "center", behavior: "smooth" }), 320); });
  addEventListener("focusout", () => setTimeout(() => { const a = document.activeElement; if (!a || !/^(INPUT|TEXTAREA)$/.test(a.tagName)) document.body.classList.remove("kb"); }, 60));
}

main().catch(e => F.recordError("start", e));
