// TV screen (from the TV link): shows the board page full screen and feeds it the live tournament.
import { overlay, fixDoc, DEFAULT_TV } from "./model.js";
import { boardState, boardDb } from "./bridge.js";
import { keepAwake } from "./awake.js";
import * as F from "./failsafe.js";

export const resultsOf = (doc, r) => { const o = {}; if (doc && doc.T && doc.T.round >= r) doc.T.divs.forEach(d => (d.rounds[r - 1] || { boards: [] }).boards.forEach(x => { if (x.r) o[x.b] = x.r; })); return o; };

export function startTv({ sync, viewerUrl, tid }) {
  const SEEN = "ct_seen_" + tid; keepAwake(); let raw = null, res = {}, tv = { ...DEFAULT_TV }, un = null, round = 0;
  try { raw = fixDoc(JSON.parse(sessionStorage.getItem(SEEN))); } catch (e) { raw = null; }
  const doc = () => raw ? overlay(raw, res) : null;
  const B = window.CTBOARD = boardDb({
    state: () => { const d = doc(); return d ? boardState(d, { publicUrl: viewerUrl }) : null; }, tv: () => tv, players: () => raw && !raw.T ? raw.setup.players : raw ? raw.setup.players.filter(p => p.here) : [],
    results: r => resultsOf(doc(), r), saveTv() {}, playoff() {}
  });
  document.body.classList.add("tvmode");
  const f = document.createElement("iframe"); f.id = "tvframe"; f.src = "board.html#tv"; f.allow = "fullscreen"; f.title = "Tournament TV screen"; document.body.appendChild(f); f.focus();
  const go = () => { try { B.changed(); } catch (e) { F.recordError("tv", e); } };
  sync.on("state", s => { if (!s && raw) return; raw = fixDoc(s); try { sessionStorage.setItem(SEEN, JSON.stringify(s)); const l = JSON.parse(localStorage.getItem("ct_tvlast")); if (l && l.t === tid && l.name !== s.setup.name) localStorage.setItem("ct_tvlast", JSON.stringify({ ...l, name: s.setup.name })); } catch (e) {} const r = s && s.T ? s.T.round : 0; if (r !== round) { round = r; res = {}; if (un) un(); un = r ? sync.on("results/" + r, x => { res = x || {}; go(); }) : null; } go(); },
    e => { f.remove(); document.body.classList.remove("tvmode"); document.getElementById("app").innerHTML = `<div class="card"><h2>This TV link doesn't work anymore</h2><p class="mute">Open the new TV link from the director's app.</p></div>`; F.recordError("tv state", e); });
  sync.on("tv", v => { tv = { ...DEFAULT_TV, ...(v || {}) }; go(); });
}
