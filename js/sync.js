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
async function cloud(tid, key) {
  const F = await firebase(), base = `t/${tid}`, R = p => F.ref(F.db, p ? `${base}/${p}` : base);
  let pending = 0, statusCb = () => {};
  const track = p => { pending++; statusCb(); return p.finally(() => { pending--; statusCb(); }); };
  const api = {
    mode: "cloud", uid: F.uid, online: false,
    get pending() { return pending; },
    onStatus(cb) { statusCb = cb; },
    async create(keys) { await F.set(R("secret"), keys); await F.set(R(`members/${F.uid}`), keys.owner); await F.set(R("created"), Date.now()); },
    async join() { if (key) await F.set(R(`members/${F.uid}`), key); },
    on(path, cb, err) { return F.onValue(R(path), s => cb(s.val()), e => err && err(e)); },
    set(path, v) { return track(F.set(R(path), v)); },
    update(obj) { return track(F.update(R(), obj)); },
    remove(path) { return track(F.remove(R(path))); },
    async rotate(keys) { await F.set(R("secret"), keys); await F.set(R(`members/${F.uid}`), keys.owner); },
    async secret() { return (await F.get(R("secret"))).val(); }
  };
  // connection status (registered after api exists: Firebase can answer right away)
  F.onValue(F.ref(F.db, ".info/connected"), s => { api.online = !!s.val(); statusCb(); });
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
    onStatus() {}, async create() {}, async join() {}, async rotate() {}, async secret() { return null; },
    on(path, cb) { const s = { path, cb }; subs.push(s); cb(clone(get(mem, path))); return () => subs.splice(subs.indexOf(s), 1); },
    set(path, v) { return write([[path, v]]); },
    update(obj) { return write(Object.entries(obj)); },
    remove(path) { return write([[path, null]]); }
  };
}

// The database silently drops empty lists and can't use names with dots as keys, so whole documents are stored as text.
const DOCS = ["state", "tv", "pub"], pack = (p, v) => DOCS.includes(p) && v != null ? { j: JSON.stringify(v) } : v, unpack = (p, v) => DOCS.includes(p) && v && v.j ? JSON.parse(v.j) : v;
export async function openSync(tid, key) {
  const s = cloudReady() ? await cloud(tid, key) : local(tid), on = s.on, set = s.set, update = s.update;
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
