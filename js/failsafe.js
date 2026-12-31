// Fail switch: action log, crash catcher, snapshots and the "Copy for Claude" report.
// Nothing here ever includes the secret link keys.
import ENGINE from "./engine.js";

export const APP_VERSION = "1.0.1";
const LOG_KEY = "ct_log", SNAP_KEY = id => "ct_snaps_" + id, MAX_LOG = 60, MAX_SNAPS = 15;
const errors = [];
let onCrash = () => {};

const rd = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

export function log(action, detail = "") {
  const L = rd(LOG_KEY, []);
  L.push({ t: new Date().toLocaleTimeString(), a: action, d: String(detail).slice(0, 200) });
  wr(LOG_KEY, L.slice(-MAX_LOG));
}
export const recent = (n = 30) => rd(LOG_KEY, []).slice(-n);

export function recordError(where, err) {
  const e = { t: new Date().toLocaleTimeString(), where, msg: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || "").split("\n").slice(0, 4).join(" | ") };
  errors.push(e); if (errors.length > 20) errors.shift();
  log("ERROR " + where, e.msg);
  onCrash(e);
}
export function installCrashCatcher(cb) {
  onCrash = cb;
  addEventListener("error", ev => recordError("page", ev.error || ev.message));
  addEventListener("unhandledrejection", ev => recordError("async", ev.reason));
}
export const lastErrors = () => errors.slice();

// ---- snapshots (kept on this device) ----
export function snapshot(doc, label) {
  if (!doc || !doc.id) return;
  const S = rd(SNAP_KEY(doc.id), []);
  S.push({ label, at: Date.now(), doc: JSON.parse(JSON.stringify(doc)) });
  wr(SNAP_KEY(doc.id), S.slice(-MAX_SNAPS));
}
export const snapshots = id => rd(SNAP_KEY(id), []);

// ---- rule check used by the banner and the report ----
export function health(doc) {
  if (!doc || !doc.T) return { errs: [], notes: [] };
  try { return ENGINE.check(doc.T); } catch (e) { return { errs: ["Rule check crashed: " + e.message], notes: [] }; }
}

// ---- the report ----
export function report(doc, { role, sync, problem = "" } = {}) {
  const T = doc && doc.T, h = health(doc), L = [];
  L.push(`CHESS TOURNAMENT APP REPORT (v${APP_VERSION})`);
  L.push(`What went wrong: ${problem || "(type it here)"}`);
  L.push(`Time: ${new Date().toLocaleString()} · Role: ${role || "director"} · Sync: ${sync || "unknown"}`);
  L.push(`Tournament: ${doc ? doc.setup.name : "none"}${T ? `, round ${T.round} of ${T.rounds}${T.final ? " (final)" : ""}` : " (not started)"}`);
  L.push("", "Errors:", ...(errors.length ? errors.map(e => `- ${e.t} [${e.where}] ${e.msg} ${e.stack}`) : ["- none caught"]));
  L.push("", "Rule check:", ...(h.errs.length ? h.errs.map(e => "- " + e) : ["- all OK"]));
  L.push("", "Last actions:", ...recent(30).map(x => `- ${x.t} ${x.a}${x.d ? ": " + x.d : ""}`));
  if (T) {
    T.divs.forEach(d => {
      const R = d.rounds[T.round - 1]; if (!R) return;
      L.push("", `== ${d.name}, round ${T.round} ==`);
      R.boards.forEach(x => L.push(`Board ${x.b}: ${ENGINE.name(d, x.w)} (W) vs ${ENGINE.name(d, x.k)} (B) ${x.r || "no result"}${x.flag ? " [" + x.flag + "]" : ""}`));
      if (R.bye) L.push("Bye: " + ENGINE.name(d, R.bye));
    });
  }
  L.push("", "Full data (paste all of this):", JSON.stringify(doc));
  return L.join("\n");
}

// Load a fixed copy back in (from Claude or a saved report). Accepts the report text or the raw JSON.
export function parseFixed(text) {
  const i = text.indexOf("{");
  if (i < 0) throw new Error("No tournament data found in what you pasted.");
  let doc;
  try { doc = JSON.parse(text.slice(i, text.lastIndexOf("}") + 1)); } catch (e) { throw new Error("That data is incomplete. Paste everything, from the first { to the last }."); }
  if (!doc.setup || !doc.id) throw new Error("That doesn't look like tournament data from this app.");
  if (doc.T) { const h = ENGINE.check(doc.T); if (h.errs.length) throw new Error("This data still fails the rule check: " + h.errs[0]); }
  return doc;
}
