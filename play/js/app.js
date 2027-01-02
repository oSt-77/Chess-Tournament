// Chess Cove Play: rated puzzles, practice bots, famous games, openings and game review. Progress is saved on this device only.
import { $, $$, esc, initToast, toast, ask } from "../../js/ui.js";
import * as Look from "../../js/look.js";
import { parse, svg } from "../../classes/js/board.js";
import { Chess } from "../../vendor/chess.js";
import { engine, win } from "./engine.js";
import { BOTS, botMove } from "./bots.js";

const SS = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, who = (() => { try { return JSON.parse(SS("cove_profile")) || { id: "me", n: "" }; } catch (e) { return { id: "me", n: "" }; } })(), KEY = "cove_play_" + who.id;
let P; try { P = JSON.parse(localStorage.getItem(KEY)); } catch (e) {} P = Object.assign({ pr: 700, pn: 0, ok: 0, streak: 0, best: 0, seen: [], br: 700, bn: 0, log: [], theme: {} }, P);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { toast("Couldn't save on this device"); } };
let PUZ = [], DB = null, tab = "puz", run = 0; const on = (q, f) => $$(q).forEach(b => b.onclick = () => f(b)), SAN = (c, u) => { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return m; };
const NAMES = { hanging: "Free piece", mateIn1: "Mate in 1", mateIn2: "Mate in 2", mateIn3: "Mate in 3", fork: "Fork", pin: "Pin", skewer: "Skewer", backRank: "Back rank mate", sacrifice: "Sacrifice" };

// ---------- a board you can play on: tap a piece, tap where it goes ----------
function board(el, c, { flip = false, can = () => true, onMove, last = null, arrows = [] } = {}) {
  let sel = null; const api = { last, arrows, flip, draw() { const mv = sel ? c.moves({ square: sel, verbose: true }).map(m => m.to) : []; el.innerHTML = svg(parse(c.fen()), { flip: api.flip, last: api.last, sel, dots: mv, arrows: api.arrows }); } };
  el.classList.add("gb"); el.onclick = async e => { if (!onMove || !can()) return; const r = el.querySelector("svg").getBoundingClientRect(), k = 380 / r.width; let x = Math.floor(((e.clientX - r.left) * k - 18) / 45), y = Math.floor(((e.clientY - r.top) * k - 2) / 45); if (x < 0 || y < 0 || x > 7 || y > 7) return; if (api.flip) { x = 7 - x; y = 7 - y; } const s = "abcdefgh"[x] + (8 - y), p = c.get(s);
    if (sel && sel !== s) { const L = c.moves({ square: sel, verbose: true }).filter(m => m.to === s); if (L.length) { let pr = L[0].promotion; if (pr) pr = ["q", "r", "b", "n"][await ask("Promote to", ["Queen", "Rook", "Bishop", "Knight"])] || "q"; const u = sel + s + (pr || ""); sel = null; api.arrows = []; return onMove(u); } }
    sel = p && p.color === c.turn() && sel !== s ? s : null; api.draw(); }; api.draw(); return api;
}

// ---------- rated puzzles ----------
const BASE = { mateIn1: [0, 450, 850, 1000], hanging: [0, 500, 750, 950], backRank: [0, 550, 750, 950], fork: [0, 850, 1150, 1350], skewer: [0, 850, 1100, 1300], pin: [0, 900, 1200, 1400], mateIn2: [0, 1050, 1200, 1500], mateIn3: [0, 1500, 1600, 1750], sacrifice: [0, 1600, 1700, 1850] };
const pzRate = p => BASE[p.t[p.t.length - 1]][p.l] + (p.i.charCodeAt(1) % 11 - 5) * 8;
const elo = (r, o, s, n) => Math.round(Math.max(100, r + (n < 10 ? 64 : n < 30 ? 32 : 20) * (s - 1 / (1 + 10 ** ((o - r) / 400)))));
let Z = null, pick = "";
function nextPz() { const seen = new Set(P.seen); let L = PUZ.filter(p => !pick || p.t.includes(pick)), F = L.filter(p => !seen.has(p.i)); if (F.length < 5) F = L; F.sort((a, b) => Math.abs(pzRate(a) - P.pr) - Math.abs(pzRate(b) - P.pr)); const p = F[Math.floor(Math.random() * Math.min(25, F.length))]; Z = { p, c: new Chess(p.f), at: 0, done: false, bad: false, msg: ["", "White to move. " + (p.t[0].startsWith("mate") ? "Find checkmate in " + p.t[0].slice(-1) + "." : "Find the best move.")] }; puz(); }
function score(ok) { if (Z.scored) return; Z.scored = true; const a = P.pr, t = Z.p.t[Z.p.t.length - 1], T = P.theme[t] = P.theme[t] || [0, 0]; P.pr = elo(P.pr, pzRate(Z.p), ok ? 1 : 0, P.pn); P.pn++; T[1]++; if (ok) { P.ok++; T[0]++; P.streak++; P.best = Math.max(P.best, P.streak); } else P.streak = 0; P.seen = [...P.seen, Z.p.i].slice(-3000); P.log = [...P.log, [Date.now(), P.pr]].slice(-400); Z.diff = P.pr - a; save(); }
function puz() {
  if (!Z) return nextPz(); const p = Z.p;
  $("#app").innerHTML = `<div class="card"><div class="rate"><span><span class="mute">Puzzle rating</span><br><b>${P.pr}</b>${Z.diff != null ? ` <span class="mute">${Z.diff >= 0 ? "+" : ""}${Z.diff}</span>` : ""}</span><span class="mute" style="text-align:right">${P.pn < 10 ? `Finding your level: ${P.pn} of 10` : `${P.ok} of ${P.pn} solved`}<br>Streak ${P.streak}, best ${P.best}</span></div><div id="bd"></div><p class="msg ${Z.msg[0]}" role="status">${esc(Z.msg[1])}</p><div class="ctl">${Z.done ? `<button class="main bigbtn" id="nx">Next puzzle</button>` : `<button id="hint">Hint</button><button id="sol">Show answer</button>`}</div></div>
  <div class="card"><label for="pk">Practice one idea</label><select id="pk"><option value="">Mix of everything</option>${Object.entries(NAMES).map(([k, n]) => `<option value="${k}" ${pick === k ? "selected" : ""}>${n}${P.theme[k] ? ` (${P.theme[k][0]} of ${P.theme[k][1]} right)` : ""}</option>`).join("")}</select><p class="mute">This rating is our own estimate, so it won't match chess.com or Lichess.</p></div>`;
  const B = board($("#bd"), Z.c, { last: Z.last, arrows: Z.arrows || [], can: () => !Z.done && !Z.busy, onMove: u => {
    const want = p.m[Z.at], t = new Chess(Z.c.fen()); SAN(t, u); const good = u === want || (t.isCheckmate() && p.t[0].startsWith("mate"));
    if (!good) { score(false); Z.msg = ["bad", "Not that one. Try again."]; return puz(); }
    SAN(Z.c, u); Z.last = u; Z.at++; Z.arrows = null; if (Z.at >= p.m.length || Z.c.isCheckmate()) { score(true); Z.done = true; Z.msg = ["good", `${Z.diff > 0 || !Z.hinted ? "Yes! " : "Got it. "}${NAMES[p.t[p.t.length - 1]]}: ${p.s.join(" ")}`]; return puz(); }
    Z.msg = ["good", "Good. Keep going."]; Z.busy = true; puz(); const z = Z; setTimeout(() => { if (Z !== z) return; SAN(Z.c, p.m[Z.at]); Z.last = p.m[Z.at]; Z.at++; Z.busy = false; if (tab === "puz") puz(); }, 550); } });
  if ($("#nx")) $("#nx").onclick = nextPz; if ($("#hint")) $("#hint").onclick = () => { const f = p.m[Z.at].slice(0, 2); Z.hinted = true; score(false); Z.msg = ["", "Look at the piece on " + f + "."]; puz(); };
  if ($("#sol")) $("#sol").onclick = () => { score(false); Z.done = true; Z.arrows = [p.m[Z.at].slice(0, 4)]; Z.msg = ["", p.s.slice(Z.at).join(" ")]; puz(); }; $("#pk").onchange = e => { pick = e.target.value; nextPz(); };
}

// ---------- bots ----------
let G = null;
function bots() {
  if (!G) { $("#app").innerHTML = `<div class="card"><div class="rate"><span><span class="mute">Your bot rating</span><br><b>${P.br}</b></span><span class="mute">${P.bn} game${P.bn === 1 ? "" : "s"}</span></div></div><div class="card"><h2>Pick an opponent</h2>${BOTS.map(b => `<button class="bot" data-b="${b.id}" ${Math.abs(b.r - P.br) < 130 ? 'style="border:2px solid var(--gold)"' : ""}><span><b>${b.n}</b><span class="mute">${b.d}</span></span><b>${b.r}</b></button>`).join("")}<p class="mute">Ratings are estimates. They won't match chess.com or Lichess. The gold one is closest to your level.</p></div>`; on("[data-b]", async b => { const k = await ask("Which color do you want?", ["White", "Black", "Surprise me"]); G = { bot: BOTS.find(x => x.id === b.dataset.b), c: new Chess(), me: k === 0 ? "w" : k === 1 ? "b" : Math.random() < .5 ? "w" : "b", undone: false }; bots(); }); return; }
  const c = G.c, over = c.isGameOver() || G.end, mine = c.turn() === G.me && !over; let say = mine ? "Your move" + (c.isCheck() ? ". You're in check!" : "") : G.bot.n + " is thinking…";
  if (over) { const r = G.end === "resign" ? 0 : c.isCheckmate() ? (c.turn() === G.me ? 0 : 1) : .5; if (!G.scored) { G.scored = true; G.r = r; if (!G.undone && !G.bot.full && !G.hints) { const a = P.br; P.br = elo(P.br, G.bot.r, r, P.bn); P.bn++; G.diff = P.br - a; save(); } } say = (r === 1 ? "You won! " : r === 0 ? `${G.bot.n} won. ` : c.isStalemate() ? "Stalemate, a draw. " : "A draw. ") + (G.diff != null ? `Bot rating ${P.br} (${G.diff >= 0 ? "+" : ""}${G.diff})` : "Practice game, rating not changed."); }
  $("#app").innerHTML = `<div class="card"><div class="rate"><span><b style="font-size:20px">${G.bot.n}</b> <span class="mute">${G.bot.r}</span></span><span class="mute">You're ${G.me === "w" ? "White" : "Black"}</span></div><div id="bd"></div><p class="msg" role="status">${esc(say)}</p><div class="ctl">${over ? `<button class="main" id="rv">Review this game</button><button id="ng">New game</button>` : `<button id="tb" ${c.history().length < 2 || !mine ? "disabled" : ""}>Take back</button><button id="hp" ${mine ? "" : "disabled"}>Hint</button><button id="rs">Resign</button>`}</div>${over ? "" : `<p class="mute" style="text-align:center">A take back or hint makes it a practice game.</p>`}</div>`;
  const B = board($("#bd"), c, { flip: G.me === "b", last: G.last, arrows: G.ar || [], can: () => mine, onMove: u => { SAN(c, u); G.last = u; G.ar = null; bots(); } });
  if (over) { $("#ng").onclick = () => { G = null; bots(); }; $("#rv").onclick = () => { c.setHeader("White", G.me === "w" ? who.n || "You" : G.bot.n); c.setHeader("Black", G.me === "b" ? who.n || "You" : G.bot.n); c.setHeader("Result", G.r === .5 ? "1/2-1/2" : (G.r === 1) === (G.me === "w") ? "1-0" : "0-1"); load(c.pgn(), G.me === "b"); go("review"); }; return; }
  $("#tb").onclick = () => { c.undo(); c.undo(); G.undone = true; G.last = null; G.ar = null; bots(); }; $("#rs").onclick = async () => { if (await ask("Resign this game?", ["Resign", "Keep playing"]) === 0) { G.end = "resign"; bots(); } };
  $("#hp").onclick = async () => { G.hints = true; const g = G, f = c.fen(), r = await engine().look(f, { go: "depth 12" }); if (G === g && c.fen() === f) { G.ar = [r.best.slice(0, 4)]; if (tab === "bots") bots(); } };
  if (!mine && !G.wait) { const g = G; g.wait = true; const t0 = Date.now(); botMove(engine(), c.fen(), c.moves({ verbose: true }).map(m => m.lan), g.bot).then(u => new Promise(r => setTimeout(() => r(u), Math.max(0, 600 - (Date.now() - t0))))).then(u => { g.wait = false; if (G !== g || g.end) return; SAN(c, u); g.last = u; if (tab === "bots") bots(); }).catch(e => { g.wait = false; toast("The engine couldn't start: " + e.message); }); }
}

// ---------- famous games and openings ----------
let L = null;
function learn() {
  if (!L) { $("#app").innerHTML = `<div class="card"><h2>Famous games</h2>${DB.games.map((g, i) => `<button class="bot" data-fg="${i}"><span><b>${esc(g.n)}</b><span class="mute">${esc(g.p)}<br>${esc(g.w)}</span></span><span>›</span></button>`).join("")}</div><div class="card"><h2>Openings</h2>${[["w", "For White"], ["b", "For Black"]].map(([s, t]) => `<h3>${t}</h3>${DB.openings.map((o, i) => o.side === s ? `<button class="bot" data-op="${i}"><span><b>${esc(o.n)}</b><span class="mute">${esc(o.why)}</span></span><span>›</span></button>` : "").join("")}`).join("")}</div>`; on("[data-fg]", b => { L = { g: DB.games[+b.dataset.fg], at: 0 }; learn(); scrollTo(0, 0); }); on("[data-op]", b => { const o = DB.openings[+b.dataset.op]; L = { g: o, at: 0, op: 1, flip: o.side === "b" }; learn(); scrollTo(0, 0); }); return; }
  const g = L.g, c = new Chess(); let last = null; for (let i = 0; i < L.at; i++) { SAN(c, g.m[i]); last = g.m[i]; } const note = g.notes && g.notes[L.at], my = L.quiz && (L.at % 2 === 0) === (g.side !== "b") && L.at < g.m.length;
  $("#app").innerHTML = `<button id="bk" style="margin-top:12px">‹ All games and openings</button><div class="card"><h2>${esc(g.n)}</h2><p class="mute">${g.p ? esc(g.p) + ". " : ""}${esc(g.why)}</p><div id="bd"></div><p class="msg ${L.msg ? L.msg[0] : ""}" role="status">${esc(L.msg ? L.msg[1] : L.quiz ? (L.at >= g.m.length ? "You know this one!" : "Your move. What comes next?") : note || (L.at ? `${Math.ceil(L.at / 2)}${L.at % 2 ? "." : "..."} ${g.s[L.at - 1]}` : "Tap Next to start"))}</p>
    <div class="ctl">${L.quiz ? `<button id="qs">Stop practice</button>${L.at < g.m.length ? `<button id="qh">Show me</button>` : `<button id="qa" class="main">Again</button>`}` : `<button data-to="0" aria-label="Start">⏮</button><button data-to="${L.at - 1}" ${L.at ? "" : "disabled"}>‹</button><button class="main" data-to="${L.at + 1}" ${L.at < g.m.length ? "" : "disabled"}>Next ›</button><button id="fl" aria-label="Turn the board">⟲</button>`}</div>
    ${L.op && !L.quiz ? `<ul class="say">${g.ideas.map(x => `<li>${esc(x)}</li>`).join("")}</ul><button class="main" id="qz" style="width:100%">Practice these moves</button>` : ""}${L.quiz ? "" : `<div class="moves">${g.s.map((s, i) => `${i % 2 ? "" : `<i>${i / 2 + 1}.</i>`}<button data-to="${i + 1}" class="${L.at === i + 1 ? "on" : ""}">${esc(s)}</button>`).join("")}</div><button id="an" style="margin-top:10px">Check with Stockfish</button>`}</div>`;
  const play = u => { L.at++; L.msg = null; learn(); const l = L; if (L.at < g.m.length) setTimeout(() => { if (L !== l || !L.quiz) return; if ((L.at % 2 === 0) !== (g.side !== "b")) { L.at++; if (tab === "learn") learn(); } }, 500); };
  const B = board($("#bd"), c, { flip: !!L.flip, last, arrows: L.ar || [], can: () => my, onMove: L.quiz ? u => { L.ar = null; if (u === g.m[L.at]) return play(u); L.msg = ["bad", "That isn't the move in this opening. Try again."]; learn(); } : null });
  $("#bk").onclick = () => { L = null; learn(); }; on("[data-to]", b => { L.at = +b.dataset.to; const y = scrollY; learn(); scrollTo(0, y); const o = $(".moves .on"), m = $(".moves"); if (o) m.scrollTop = o.offsetTop - m.offsetTop - 60; }); if ($("#fl")) $("#fl").onclick = () => { L.flip = !L.flip; learn(); };
  if ($("#qz")) $("#qz").onclick = () => { L.quiz = 1; L.at = g.side === "b" ? 1 : 0; learn(); }; if ($("#qs")) $("#qs").onclick = () => { L.quiz = 0; L.msg = L.ar = null; learn(); }; if ($("#qa")) $("#qa").onclick = () => { L.at = g.side === "b" ? 1 : 0; learn(); }; if ($("#qh")) $("#qh").onclick = () => { L.ar = [g.m[L.at].slice(0, 4)]; learn(); };
  if ($("#an")) $("#an").onclick = () => { const d = new Chess(); g.m.forEach(u => SAN(d, u)); load(d.pgn(), !!L.flip); go("review"); };
}

// ---------- review a game (PGN from chess.com, Lichess or a bot game) ----------
let R = null;
function load(pgn, flip) { const c = new Chess(); c.loadPgn(pgn); const h = c.history({ verbose: true }); if (!h.length) throw new Error("No moves found"); R = { h, H: c.getHeaders ? c.getHeaders() : {}, pgn, at: 0, flip, ev: null, q: [] }; }
// a file or paste can hold several games: split them on the header that starts each one
const splitPgn = t => t.replace(/\r/g, "").split(/\n(?=\[Event )/).map(x => x.trim()).filter(Boolean);
function review() {
  if (!R) { $("#app").innerHTML = `<div class="card"><h2>Review a game</h2><p class="mute">Paste a PGN, the game record from chess.com or Lichess, or open a .pgn file. Stockfish checks every move on this device.</p><textarea id="pg" aria-label="PGN" placeholder="1. e4 e5 2. Nf3 ..."></textarea><div class="row" style="margin-top:10px"><button class="main" id="go">Open game</button><label class="filebtn">Open file<input type="file" id="pf" accept=".pgn,.txt"></label></div><div id="many"></div></div><div class="card"><details><summary>Where do I find the PGN?</summary><p><b>chess.com:</b> open the game, tap Share, then PGN.</p><p><b>Lichess:</b> open the game's analysis page. The PGN is under the board, or in the game's menu.</p></details></div>`;
    const open = t => { const A = splitPgn(t); if (A.length > 1) { $("#many").innerHTML = `<p class="lbl">${A.length} games found</p>` + A.slice(0, 200).map((g, i) => { const k = n => (new RegExp(`\\[${n} "([^"]*)"`).exec(g) || [])[1] || "?"; return `<button class="bot" data-mg="${i}"><span><b>${esc(k("White"))} vs ${esc(k("Black"))}</b><span class="mute">${esc(k("Date"))}</span></span><b>${esc(k("Result"))}</b></button>`; }).join(""); on("[data-mg]", b => one(A[+b.dataset.mg])); } else one(t); }, one = t => { try { load(t.trim()); review(); } catch (e) { toast("That doesn't read as a game. Copy the whole PGN and try again."); } };
    $("#go").onclick = () => $("#pg").value.trim() ? open($("#pg").value) : toast("Paste a game first"); $("#pf").onchange = async e => { const f = e.target.files[0]; if (f) open(await f.text()); }; return; }
  const h = R.h, at = R.at, c = new Chess(at ? h[at - 1].after : h[0].before), e = R.ev && R.ev[at], q = at && R.q[at], LB = { 1: ["Small slip", ""], 2: ["Mistake", "q2"], 3: ["Blunder", "q3"] }, cnt = s => [3, 2].map(k => R.q.filter((x, i) => x && x.k === k && h[i - 1].color === s).length);
  const txt = e ? (e.mate != null ? (c.isCheckmate() ? "Checkmate" : `${e.w > 0 ? "White" : "Black"} can force mate${e.mate ? " in " + Math.abs(e.mate) : ""}`) : Math.abs(e.w) < 40 ? "About even" : `${e.w > 0 ? "White" : "Black"} is better (${(Math.abs(e.w) / 100).toFixed(1)})`) : "";
  $("#app").innerHTML = `<button id="bk" style="margin-top:12px">‹ Another game</button><div class="card"><h2>${esc(R.H.White || "White")} vs ${esc(R.H.Black || "Black")}</h2><p class="mute">${esc([R.H.Result, R.H.Date, R.H.Opening].filter(x => x && !/^\?/.test(x) && x !== "*").join(" · "))}</p>${R.ev ? `<div class="ev" aria-hidden="true"><i style="width:${e ? win(e.w) : 50}%"></i></div>` : ""}<div id="bd"></div>
    <p class="msg ${q && q.k > 1 ? "bad" : ""}" role="status">${at ? `${Math.ceil(at / 2)}${at % 2 ? "." : "..."} ${esc(h[at - 1].san)}` : "Start"}${q ? `: ${LB[q.k][0]}. Better was ${esc(q.better)}` : ""}${txt ? `<br><span class="mute">${esc(txt)}</span>` : ""}</p>${q && q.line ? `<p class="mute" style="text-align:center">The idea: ${esc(q.line)}</p>` : ""}
    <div class="ctl"><button data-to="0" aria-label="Start">⏮</button><button data-to="${at - 1}" ${at ? "" : "disabled"}>‹</button><button class="main" data-to="${at + 1}" ${at < h.length ? "" : "disabled"}>Next ›</button><button id="fl" aria-label="Turn the board">⟲</button></div>
    ${R.ev && R.ev.length > h.length ? `<div class="okbox">White: ${cnt("w")[0]} blunders, ${cnt("w")[1]} mistakes. Black: ${cnt("b")[0]} blunders, ${cnt("b")[1]} mistakes. <button id="nb" style="min-height:36px;margin-top:6px">Next mistake</button></div>` : R.busy ? `<p class="mute" id="pgz">Checking move ${R.ev ? R.ev.length : 0} of ${h.length}…</p>` : `<button class="main bigbtn" id="chk" style="width:100%;margin-top:12px">Check every move with Stockfish</button>`}
    <div class="moves">${h.map((m, i) => `${i % 2 ? "" : `<i>${i / 2 + 1}.</i>`}<button data-to="${i + 1}" class="${at === i + 1 ? "on" : ""} ${R.q[i + 1] ? LB[R.q[i + 1].k][1] : ""}">${esc(m.san)}${R.q[i + 1] ? ["", "?!", "?", "??"][R.q[i + 1].k] : ""}</button>`).join("")}</div><button id="cp" style="margin-top:10px">Copy PGN</button></div>`;
  board($("#bd"), c, { flip: !!R.flip, last: at ? h[at - 1].lan : null, arrows: q ? [q.u.slice(0, 4)] : [] });
  const to = n => { R.at = Math.max(0, Math.min(h.length, n)); const y = scrollY; review(); scrollTo(0, y); const o = $(".moves .on"), m = $(".moves"); if (o) m.scrollTop = o.offsetTop - m.offsetTop - 60; };
  on("[data-to]", b => to(+b.dataset.to)); $("#bk").onclick = () => { R = null; run++; review(); }; $("#fl").onclick = () => { R.flip = !R.flip; review(); }; $("#cp").onclick = () => navigator.clipboard.writeText(R.pgn).then(() => toast("Copied"), () => toast("Couldn't copy here"));
  if ($("#nb")) $("#nb").onclick = () => { const n = R.q.findIndex((x, i) => i > at && x && x.k > 1), f = R.q.findIndex(x => x && x.k > 1); f < 0 ? toast("No mistakes found") : to(n > 0 ? n : f); };
  if ($("#chk")) $("#chk").onclick = check;
}
async function check() {
  const me = ++run, r = R, h = r.h; r.busy = true; r.ev = []; r.q = []; review(); let prev = null;
  try { for (let i = 0; i <= h.length; i++) {
    const fen = i ? h[i - 1].after : h[0].before, c = new Chess(fen), s = c.turn() === "w" ? 1 : -1; let w, mate = null, L0 = null;
    if (c.isCheckmate()) { w = -10000 * s; mate = 0; } else if (c.isGameOver()) w = 0; else { L0 = (await engine().look(fen, { go: "depth 13" })).lines[0]; w = L0.cp * s; mate = L0.mate; }
    if (me !== run || R !== r) return; r.ev.push({ w, mate });
    if (prev && prev.L0 && h[i - 1].lan !== prev.L0.uci) { const d = (win(prev.w) - win(w)) * prev.s, k = d >= 30 ? 3 : d >= 20 ? 2 : d >= 10 ? 1 : 0; if (k) { const t = new Chess(h[i - 1].before), L = []; prev.L0.pv.slice(0, 4).forEach(u => { try { L.push(SAN(t, u).san); } catch (e) {} }); r.q[i] = { k, u: prev.L0.uci, better: L[0], line: L.length > 1 ? L.join(" ") : "" }; } }
    prev = { w, s, L0 }; const z = $("#pgz"); if (z) z.textContent = `Checking move ${i} of ${h.length}…`;
  } } catch (e) { toast("The engine couldn't start: " + e.message); r.ev = null; } r.busy = false; if (tab === "review" && R === r) review();
}

const V = { puz, bots, learn, review };
function go(t) { tab = t; if (location.hash !== "#" + t) history.replaceState(null, "", "#" + t); $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === t)); V[t](); scrollTo(0, 0); }
(async () => {
  Look.apply(); initToast(); $("#status").textContent = who.n ? who.n : "On this device only"; $("#homeb").onclick = () => { location.href = SS("cove_back") || "../"; };
  const j = u => fetch(new URL(u, import.meta.url)).then(r => r.json()); [PUZ, DB] = await Promise.all([j("../../classes/data/puzzles.json"), j("../data/games.json")]);
  on("#nav button", b => go(b.dataset.v)); const pg = SS("cove_review"); if (pg) { sessionStorage.removeItem("cove_review"); try { load(pg); return go("review"); } catch (e) { toast("That game couldn't be opened"); } }
  const h = location.hash.slice(1); go(V[h] ? h : "puz");
})().catch(e => { $("#app").innerHTML = `<div class="card"><h2>Couldn't open</h2><p>${esc(e.message)}</p></div>`; });
