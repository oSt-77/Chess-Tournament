// Entry point: decides which screen a link opens (control, arbiter, TV, parents) and shows the home list.
import { $, esc, initToast, toast, ask, copyText } from "./ui.js";
import { newDoc } from "./model.js";
import { openSync, randomKey, cloudReady } from "./sync.js";
import * as F from "./failsafe.js";

const P = new URLSearchParams(location.search), tid = P.get("t"), key = P.get("k"), role = P.get("r") || (tid ? "director" : "home"), div = P.get("d");
const base = location.origin + location.pathname;
const my = () => { try { return JSON.parse(localStorage.getItem("ct_my")) || []; } catch (e) { return []; } };
const saveMy = L => { try { localStorage.setItem("ct_my", JSON.stringify(L)); } catch (e) {} };
let getCurrent = () => ({ doc: null, role, sync: null });

initToast();
F.installCrashCatcher(e => {
  const c = $("#crash");
  c.innerHTML = `<b>Something went wrong.</b> Your data is saved. Tap below and paste it to Claude.<div class="mute" style="color:#ffd9d6;font-size:13px;margin-top:4px">${esc(e.msg)}</div><div class="row"><button id="crcopy">Copy for Claude</button><button id="crclose">Dismiss</button></div>`;
  c.style.display = "block";
  $("#crcopy").onclick = () => { const cur = getCurrent(); copyText(F.report(cur.doc, { role: cur.role, sync: cur.sync ? cur.sync.mode : "none", problem: "App showed an error: " + e.msg })); };
  $("#crclose").onclick = () => { c.style.display = "none"; };
});
F.log("opened", role);

async function main() {
  if (role === "home") return home();
  if (role === "view") { const { startViewer } = await import("./views.js"); return startViewer(tid); }
  const sync = await openSync(tid, key);
  try { await sync.join(); } catch (e) { F.log("join refused", e.message); return dead(); }
  if (role === "tv") { const { startTv } = await import("./tv.js"); return startTv({ sync, viewerUrl: base + "?" + new URLSearchParams({ t: tid, r: "view" }) }); }
  if (role === "arb") { const { startArbiter } = await import("./views.js"); getCurrent = () => ({ doc: null, role: "arbiter", sync }); return startArbiter({ sync, div: div == null || div === "" ? null : +div }); }
  // director (control link)
  let L = my(), m = L.find(x => x.tid === tid);
  if (!m) { if (!key) return dead(); m = { tid, name: "Tournament", keys: { owner: key }, at: Date.now() }; L.unshift(m); saveMy(L); }
  if (!m.keys.arb) { try { const s = await sync.secret(); if (s) { m.keys = s; saveMy(L); } } catch (e) { F.log("couldn't read link keys", e.message); } }
  let doc; try { doc = JSON.parse(localStorage.getItem("ct_doc_" + tid)); } catch (e) {}
  doc = doc || newDoc(tid);
  const { startDirector, current } = await import("./director.js");
  getCurrent = current;
  startDirector({ doc, sync, me: localStorage.getItem("ct_name") || "Director", base });
  // keep the home list's name up to date
  setInterval(() => { const c = current(); const L2 = my(), x = L2.find(y => y.tid === tid); if (x && c.doc && x.name !== c.doc.setup.name) { x.name = c.doc.setup.name; saveMy(L2); } }, 5000);
}

function dead() {
  $("#ttl").textContent = "Link not working";
  $("#app").innerHTML = `<div class="card"><h2>This link doesn't work</h2><p class="mute">It may have been turned off or copied wrong. Ask the tournament director for a new link.</p></div>`;
}

function home() {
  $("#nav").style.display = "none"; document.body.style.paddingBottom = "20px";
  $("#ttl").textContent = "Chess Tournament"; $("#status").textContent = cloudReady() ? "Cloud connected" : "This device only (cloud not set up yet)";
  const L = my();
  $("#app").innerHTML = `<div class="card home"><h2>Your tournaments</h2>${L.length ? `<div class="tlist">${L.map(x => `<button data-open="${esc(x.tid)}"><span><b>${esc(x.name)}</b><br><span class="mute">Made ${new Date(x.at).toLocaleDateString()}</span></span><span>›</span></button>`).join("")}</div>` : `<p class="mute">None yet.</p>`}
    <button class="main bigbtn" id="new" style="margin-top:12px;width:100%">+ New tournament</button></div>
  <div class="card"><h2>Got a link from the director?</h2><p class="mute">Just open it. Arbiter, TV and parents' links go straight to the right page.</p></div>
  <div class="card"><h2>Put it on your home screen</h2><p class="mute">iPhone: Safari > Share > Add to Home Screen. Android: Chrome menu > Install app. It then opens like an app, full screen.</p></div>
  <div class="card"><details><summary>Remove a tournament from this phone</summary>${L.map(x => `<div class="spot"><span>${esc(x.name)}</span><button data-del="${esc(x.tid)}">Remove</button></div>`).join("") || `<p class="mute">Nothing to remove.</p>`}<p class="mute">Removes it from this list only. Keep a copy of the control link if you might need it again.</p></details></div>
  <p class="mute" style="text-align:center">Version ${F.APP_VERSION}</p>`;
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

// updates: a new version waits until you choose to load it (never mid-tournament by surprise)
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").then(reg => {
    const offer = w => { const b = $("#upd"); b.hidden = false; b.onclick = async () => { const c = getCurrent(); if (c.doc && c.doc.T && !c.doc.T.final && await ask("A tournament is in progress. Update now anyway? (Your data is saved.)", ["Update now", "Later"]) !== 0) return; w.postMessage("skip"); }; };
    if (reg.waiting) offer(reg.waiting);
    reg.addEventListener("updatefound", () => { const w = reg.installing; w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) offer(w); }); });
    let reloaded = false; navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded) { reloaded = true; location.reload(); } });
  }).catch(e => F.log("offline support unavailable", e.message));
}

main().catch(e => F.recordError("start", e));
