const K = "FAKE_DB", read = () => JSON.parse(localStorage.getItem(K) || "{}"), ch = new BroadcastChannel("fake"), subs = [], uid = () => sessionStorage.FUID, off = () => !!localStorage.FAKE_OFF;
const get_ = (o, p) => p.split("/").reduce((a, k) => a == null ? a : a[k], o), until = async f => { while (!f()) await new Promise(r => setTimeout(r, 120)); };
const norm = v => { if (v && typeof v === "object" && !Array.isArray(v)) { const k = Object.keys(v); if (k.length && k.every(x => /^\d+$/.test(x)) && Math.max(...k) < k.length * 2) { const a = []; k.forEach(x => a[x] = v[x]); return a; } } return v === undefined ? null : v; };
function allowed(p, v, db) { const [, tid, part, x, y] = p.split("/"), t = (db.t || {})[tid] || {}, s = t.secret, m = (t.members || {})[uid()], own = s && m === s.owner;
  if (part === "secret") return !s || own; if (part === "members") return v === null || s && Object.values(s).includes(v); if (part === "results" && y && s && m === s.arb) return true; return !!own; }
function put(p, v) { const db = read(); if (!allowed(p, v, db)) throw new Error("PERMISSION_DENIED " + p); const ks = p.split("/"); let o = db; ks.slice(0, -1).forEach(k => { o = o[k] = o[k] || {}; }); v === null ? delete o[ks.at(-1)] : o[ks.at(-1)] = v; localStorage.setItem(K, JSON.stringify(db)); fire(); ch.postMessage(1); }
const fire = () => { if (off()) return; subs.forEach(s => { const v = JSON.stringify(s.p === ".info/connected" ? true : norm(get_(read(), s.p))); if (v !== s.last) { s.last = v; s.cb({ val: () => JSON.parse(v) }); } }); };
ch.onmessage = fire; setInterval(() => { if (off()) subs.filter(s => s.p === ".info/connected" && s.last !== "false").forEach(s => { s.last = "false"; s.cb({ val: () => false }); }); else fire(); }, 150);
export const getDatabase = () => ({}), ref = (d, p) => p;
export async function set(p, v) { await until(() => !off()); put(p, v === undefined ? null : JSON.parse(JSON.stringify(v), (k, x) => x && x[".sv"] === "timestamp" ? Date.now() : x)); }
export const update = async (p, o) => { for (const k in o) await set(p + "/" + k, o[k]); }, remove = p => set(p, null);
export async function get(p) { await until(() => !off()); return { val: () => norm(get_(read(), p)) }; }
export function onValue(p, cb) { const s = { p, cb }; subs.push(s); setTimeout(fire, 0); return () => subs.splice(subs.indexOf(s), 1); }
