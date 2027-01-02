// Which TVs are connected right now. Every TV screen checks in every 20 seconds in a small shared room for its tournament;
// the director's phone reads the room, and can ask a TV to refresh or to show its name.
import { openSync, randomKey } from "./sync.js";
import { APP_VERSION } from "./failsafe.js";
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
async function room(tid, k) { const s = await openSync(`pair-tvs-${tid}-${hash(k)}`, null); s.create({ owner: "tv-room-owner-" + k, arb: "tv-room-arb-" + k, tv: "tv-room-tv-" + k }).catch(() => {}); return s; }
const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; };
// browsers don't reveal the name you gave your TV, only the make or model at best
export async function screenName() {
  const u = navigator.userAgent; let m = ""; try { m = (await navigator.userAgentData.getHighEntropyValues(["model"])).model || ""; } catch (e) {}
  if (!m) { const x = /Android [\d.]+; ([^;)]+?)(?: Build[^)]*)?[;)]/.exec(u); if (x && x[1] !== "K" && !/^(wv|Mobile)$/i.test(x[1])) m = x[1]; }
  if (/Tizen|SMART-TV.*Samsung|SamsungBrowser.*TV/i.test(u)) return "Samsung TV"; if (/Web0S|webOS|NetCast/i.test(u)) return "LG TV"; if (/\bAFT\w*/.test(u + " " + m)) return "Fire TV"; if (/CrKey/i.test(u)) return "Chromecast";
  if (m) return m.slice(0, 30); if (/iPad|iPhone/.test(u)) return "iPad or iPhone"; if (/CrOS/.test(u)) return "Chromebook"; if (/Windows/.test(u)) return "Windows computer"; if (/Macintosh/.test(u)) return navigator.maxTouchPoints > 1 ? "iPad" : "Mac"; if (/Android/.test(u)) return "Android screen"; return /TV/i.test(u) ? "TV" : "Computer";
}
// ---------- on the TV ----------
export async function checkIn(tid, k, now, onCmd) {
  const id = LS("ct_tvid") || (LS("ct_tvid", randomKey(8)), LS("ct_tvid") || randomKey(8)), name = await screenName(), s = await room(tid, k);
  const beat = () => s.set("results/1/" + id, { r: "", at: { ".sv": "timestamp" }, by: name, v: APP_VERSION, size: innerWidth + " x " + innerHeight, awake: !!window.CTAWAKE, ...now() }).catch(() => {});
  beat(); setInterval(beat, 20000);
  s.on("results/2/" + id, c => { if (!c || !c.c) return; const last = LS("ct_tvcmd") || 0; if (c.at <= last) return; LS("ct_tvcmd", c.at); if (Date.now() - c.at < 6e5 || c.c === "refresh") onCmd(c.c, String(c.n || name)); });
  return beat;
}
// ---------- on the director's phone ----------
const nick = () => LS("ct_tvnames") || {};
export function watchTvs(tid, k, onChange) {
  const T = {}; let s = null, sig = "";
  const list = () => Object.entries(T).map(([id, x]) => ({ id, name: nick()[id] || x.by || "TV", made: x.by, on: Date.now() - x.rx < 50000, seen: x.seen, v: x.v, old: x.v !== APP_VERSION, view: x.view, fx: x.fx, size: x.size, awake: x.awake })).filter(x => x.on || Date.now() - x.seen < 432e5).sort((a, b) => b.on - a.on || b.seen - a.seen);
  const ping = () => { const L = list(), g = JSON.stringify(L.map(x => [x.id, x.name, x.on, x.v, x.view, x.fx, x.size])); if (g !== sig) { sig = g; onChange(L); } };
  room(tid, k).then(r => { s = r; r.on("results/1", v => { for (const id in v || {}) { const x = v[id]; if (!x || !x.at) continue; const was = T[id]; if (!was || was.at !== x.at) T[id] = { ...x, rx: was ? Date.now() : Math.min(Date.now(), x.at), seen: x.at }; } for (const id in T) if (!v || !v[id]) delete T[id]; ping(); }); });
  setInterval(ping, 5000);
  return { list, rename(id, n) { const N = nick(); if (n) N[id] = n.slice(0, 30); else delete N[id]; LS("ct_tvnames", N); ping(); }, send: (id, c) => s ? s.set("results/2/" + id, { r: "", at: Date.now(), c, n: nick()[id] || (T[id] || {}).by || "TV" }) : Promise.reject(new Error("offline")), forget: id => { delete T[id]; if (s) s.remove("results/1/" + id).catch(() => {}); ping(); } };
}
