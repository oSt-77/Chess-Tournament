// Sync layer. "cloud" = Firebase Realtime Database (free plan); "local" = this device only
// (used before Firebase is connected, and by the tests). Same functions either way.
import CONFIG from "../firebase-config.js";

const enc = s => encodeURIComponent(s);
export const cloudReady = () => !!(CONFIG && CONFIG.databaseURL && CONFIG.apiKey);
export const randomKey = n => { const a = new Uint8Array(n), c = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; crypto.getRandomValues(a); return [...a].map(x => c[x % c.length]).join(""); };

// ---------------- cloud (Firebase) ----------------
let fb = null;
async function firebase() {
  if (fb) return fb;
  const [{ initializeApp }, auth, db] = await Promise.all([import("../vendor/firebase-app.js"), import("../vendor/firebase-auth.js"), import("../vendor/firebase-database.js")]);
  const app = initializeApp(CONFIG);
  const A = auth.getAuth(app);
  const cred = await auth.signInAnonymously(A);
  fb = { db: db.getDatabase(app), uid: cred.user.uid, ...db };
  return fb;
}
// Starts right away, with or without internet. Until the first connection, changes wait here; results and new tournaments
// also wait in this device's storage, so closing the app while offline loses nothing.
const wait = ms => new Promise(r => setTimeout(r, ms)), LS = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
function cloud(tid, key) {
  const OUT = "ct_out_" + tid, MAKE = "ct_make_" + tid, base = `t/${tid}`, subs = new Set(), held = {};
  let F = null, R = null, ready = false, pending = 0, statusCb = () => {}, deadCb = () => {}, dead = null, settle; const first = new Promise((ok, no) => { settle = [ok, no]; }); first.catch(() => {});
  const isRes = p => p.startsWith("results/"), track = p => { pending++; statusCb(); return p.finally(() => { pending--; statusCb(); }); };
  const keep = (p, v) => { const o = LS.get(OUT) || {}; o[p] = v; LS.set(OUT, o); }, drop = (p, v) => { const o = LS.get(OUT); if (!o || !(p in o) || v !== undefined && JSON.stringify(o[p]) !== JSON.stringify(v)) return; delete o[p]; LS.set(OUT, Object.keys(o).length ? o : null); };
  const attach = s => { s.un = F.onValue(R(s.path), x => s.cb(x.val()), e => s.err && s.err(e)); };
  const write = (p, v) => {
    if (isRes(p)) keep(p, v);
    const done = pr => pr.then(() => { if (isRes(p)) drop(p, v); }, e => { if (isRes(p)) drop(p, v); throw e; });
    if (ready) return track(done(F.set(R(p), v)));
    const h = held[p] = held[p] || { waits: [] }; h.v = v; return track(new Promise((ok, no) => h.waits.push([ok, no])));
  };
  async function connect() {
    try { F = await firebase(); } catch (e) { statusCb(); await Promise.race([wait(8000), new Promise(r => addEventListener("online", r, { once: true }))]); return connect(); }
    R = p => F.ref(F.db, p ? `${base}/${p}` : base);
    F.onValue(F.ref(F.db, ".info/connected"), s => { api.online = !!s.val(); if (api.online) api.starting = false; statusCb(); });
    api.uid = F.uid;
    try {
      const mk = LS.get(MAKE);
      if (mk) { let no = null; await F.set(R("secret"), mk).catch(e => { no = e; }); await F.set(R(`members/${F.uid}`), mk.owner).catch(e => { throw no || e; }); await F.set(R("created"), Date.now()).catch(() => {}); LS.set(MAKE, null); }
      else if (key) await F.set(R(`members/${F.uid}`), key);
    } catch (e) { dead = e; settle[1](e); deadCb(e); return; }
    ready = true; subs.forEach(attach);
    // "state" is left out: the listener above compares versions and sends ours if it's newer
    const old = LS.get(OUT) || {}; for (const p in old) if (!held[p]) F.set(R(p), old[p]).then(() => drop(p, old[p]), () => drop(p));
    for (const p in held) { const h = held[p]; delete held[p]; if (p === "state") { h.waits.forEach(w => w[0]()); continue; } F.set(R(p), h.v).then(() => { if (isRes(p)) drop(p, h.v); h.waits.forEach(w => w[0]()); }, e => { if (isRes(p)) drop(p); h.waits.forEach(w => w[1](e)); }); }
    settle[0]("online"); statusCb();
  }
  // waits a few seconds for the internet, then goes on without it ("offline"); a wrong or switched-off link is refused
  const soon = () => Promise.race([first, wait(navigator.onLine === false ? 400 : 7000).then(() => "offline")]);
  const api = {
    mode: "cloud", uid: null, online: false, starting: true,
    get pending() { return pending; },
    waiting: () => LS.get(OUT) || {},
    onStatus(cb) { statusCb = cb; },
    onDead(cb) { deadCb = cb; if (dead) cb(dead); },
    create(keys) { LS.set(MAKE, keys); if (!started) start(); return soon(); },
    join() { if (!started) start(); return soon(); },
    on(path, cb, err) { const s = { path, cb, err }; subs.add(s); if (ready) attach(s); return () => { subs.delete(s); if (s.un) s.un(); }; },
    set: write,
    update(obj) { return Promise.all(Object.entries(obj).map(([p, v]) => write(p, v))); },
    remove(path) { if (!ready) return Promise.resolve(); return track(F.remove(R(path))); },
    async rotate(keys) { if (!ready) throw new Error("This needs internet. Try again when you're connected."); await F.set(R("secret"), keys); await F.set(R(`members/${F.uid}`), keys.owner); },
    async secret() { if (await soon() === "offline") throw new Error("offline"); return (await F.get(R("secret"))).val(); }
  };
  let started = false; const start = () => { started = true; connect(); wait(navigator.onLine === false ? 300 : 6000).then(() => { api.starting = false; statusCb(); }); };
  return api;
}

// ---------------- local (this device only) ----------------
function local(tid) {
  // each tab keeps its own copy of the tree; writes are broadcast with their data, so nobody reads a stale copy
  const K = "ct_cloud_" + tid, ch = new BroadcastChannel("ct_" + tid), subs = [];
  let mem; try { mem = JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { mem = {}; }
  const get = (t, p) => p.split("/").filter(Boolean).reduce((o, k) => o == null ? o : o[k], t);
  const put = (t, p, v) => { const ks = p.split("/").filter(Boolean); let o = t; ks.slice(0, -1).forEach(k => { o = o[k] = (o[k] && typeof o[k] === "object") ? o[k] : {}; }); if (v === null || v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = v; };
  const clone = v => v === undefined ? null : JSON.parse(JSON.stringify(v));
  const fire = () => subs.forEach(s => s.cb(clone(get(mem, s.path))));
  const apply = ops => { ops.forEach(([p, v]) => put(mem, p, clone(v))); fire(); };
  const write = ops => { apply(ops); try { localStorage.setItem(K, JSON.stringify(mem)); } catch (e) {} ch.postMessage(ops); return Promise.resolve(); };
  ch.onmessage = e => apply(e.data);
  return {
    mode: "local", uid: "local", online: true, pending: 0,
    onStatus() {}, onDead() {}, waiting: () => ({}), async create() {}, async join() {}, async rotate() {}, async secret() { return null; },
    on(path, cb) { const s = { path, cb }; subs.push(s); cb(clone(get(mem, path))); return () => subs.splice(subs.indexOf(s), 1); },
    set(path, v) { return write([[path, v]]); },
    update(obj) { return write(Object.entries(obj)); },
    remove(path) { return write([[path, null]]); }
  };
}

// The database silently drops empty lists and can't use names with dots as keys, so whole documents are stored as text.
const DOCS = ["state", "tv", "pub"], pack = (p, v) => DOCS.includes(p) && v != null ? { j: JSON.stringify(v) } : v, unpack = (p, v) => DOCS.includes(p) && v && v.j ? JSON.parse(v.j) : v;
export async function openSync(tid, key) {
  const s = cloudReady() ? cloud(tid, key) : local(tid), on = s.on, set = s.set, update = s.update;
  s.on = (p, cb, err) => on(p, v => cb(unpack(p, v)), err);
  s.set = (p, v) => set(p, pack(p, v));
  s.update = o => update(Object.fromEntries(Object.entries(o).map(([p, v]) => [p, pack(p, v)])));
  return s;
}

// Parents' page: no live connection (keeps the free plan's 100-connection limit for staff and the TV).
// Checks a tiny version number every few seconds and downloads the summary only when it changed.
const unwrap = p => { if (p && p.j) { try { return JSON.parse(p.j); } catch (e) { return null; } } return null; };
export function pollPub(tid, cb0, every = 15000) {
  const cb = (p, e) => cb0(e ? p : unwrap(p), e);
  if (!cloudReady()) {
    const K = "ct_cloud_" + tid, ch = new BroadcastChannel("ct_" + tid);
    let pub = null; try { pub = (JSON.parse(localStorage.getItem(K)) || {}).pub || null; } catch (e) {}
    ch.onmessage = e => { const op = e.data.find(([p]) => p === "pub"); if (op) { pub = op[1]; cb(pub, null); } };
    cb(pub, null); return () => ch.close();
  }
  let last = null, stop = false;
  const url = p => `${CONFIG.databaseURL}/t/${enc(tid)}/${p}.json`;
  const tick = async () => {
    if (stop) return;
    try {
      const v = await (await fetch(url("pubv"), { cache: "no-store" })).json();
      if (v !== last) { const pub = await (await fetch(url("pub"), { cache: "no-store" })).json(); last = v; cb(pub, null); }
    } catch (e) { cb(undefined, e); }
    if (!stop) setTimeout(tick, document.hidden ? every * 3 : every);
  };
  tick();
  return () => { stop = true; };
}

// Security self-test: tries what a stranger without a link would try. Every line should say "blocked" except the parents' summary.
export async function selfTest(tid) {
  if (!cloudReady()) return [{ test: "Cloud not connected yet", ok: null }];
  const url = p => `${CONFIG.databaseURL}/t/${enc(tid)}/${p}.json`, out = [];
  const tryIt = async (test, p, opts, expectOk) => {
    try { const r = await fetch(url(p), { cache: "no-store", ...opts }); out.push({ test, ok: expectOk ? r.ok : !r.ok, detail: r.status }); }
    catch (e) { out.push({ test, ok: !expectOk, detail: "network" }); }
  };
  await tryIt("A stranger can't read the secret link keys", "secret", {}, false);
  await tryIt("A stranger can't read the full tournament (full names, schools)", "state", {}, false);
  await tryIt("A stranger can't change the tournament", "state", { method: "PUT", body: '"hacked"' }, false);
  await tryIt("A stranger can't enter results", "results/1/1", { method: "PUT", body: '{"r":"W","at":1}' }, false);
  await tryIt("A stranger can't change the parents' page", "pub", { method: "PUT", body: '"hacked"' }, false);
  await tryIt("Parents can read the parents' summary", "pubv", {}, true);
  return out;
}
