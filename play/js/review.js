// Judges every move of a game: eval, accuracy, move labels, a short coach comment, and missed tactics worth practicing.
// The cut-offs are our own. They're close to what chess.com and Lichess describe, but the results won't match theirs exactly.
import { Chess } from "../../vendor/chess.js";
export const win = cp => 50 + 50 * (2 / (1 + Math.exp(-.00368208 * cp)) - 1);
export const LABEL = { brilliant: ["Brilliant", "!!", "#1baca6"], great: ["Great move", "!", "#4a7fc1"], best: ["Best move", "★", "#5f9b3c"], excellent: ["Excellent", "✓", "#7fa650"], good: ["Good", "", "#8fae7a"], book: ["Book move", "📖", "#a88865"], inaccuracy: ["Inaccuracy", "?!", "#d9a520"], mistake: ["Mistake", "?", "#e0802f"], miss: ["Missed chance", "✗", "#d8604f"], blunder: ["Blunder", "??", "#c62f2b"], forced: ["Only move", "", "#8a938e"] };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }, NAME = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
export const hash = fen => { const s = fen.split(" ").slice(0, 2).join(" "); let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619) >>> 0; return x.toString(36); };
const mv = (c, u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
// what the side to move can win right now by captures on one square
export function swing(c, sq) { const L = c.moves({ verbose: true }).filter(m => m.to === sq && m.captured); if (!L.length) return 0; const m = L.sort((a, b) => VAL[a.piece] - VAL[b.piece])[0], d = new Chess(c.fen()); d.move(m); return Math.max(0, VAL[m.captured] - swing(d, sq)); }
function loose(c) { let b = [0, null]; for (const sq of new Set(c.moves({ verbose: true }).filter(m => m.captured).map(m => m.to))) { const v = swing(c, sq); if (v > b[0]) b = [v, sq]; } return b; }
function forks(c, m) { // c: after the move; pieces worth attacking from where it landed
  const t = c.fen().split(" "); t[1] = m.color; t[3] = "-"; let d; try { d = new Chess(t.join(" ")); } catch (e) { return []; } const a = []; const my = VAL[m.promotion || m.piece]; for (const x of d.moves({ square: m.to, verbose: true })) if (x.captured && x.captured !== "p" && (VAL[x.captured] > my || swing(d, x.to) > 1)) a.push(x.captured); return [...new Set(c.isCheck() ? ["k", ...a] : a)]; }
const line = (fen, pv, n) => { const c = new Chess(fen), o = []; for (const u of pv.slice(0, n)) { try { o.push(mv(c, u).san); } catch (e) { break; } } return o; };

// h: chess.js verbose history. look(fen, opts) is the engine. book: Set of position fingerprints. Calls each(i) as it goes.
export async function judge(h, look, book, each = () => {}, go = "depth 13", opp = {}) {
  const P = [], R = [null]; let inBook = true;
  for (let i = 0; i <= h.length; i++) {
    const fen = i ? h[i - 1].after : h[0].before, c = new Chess(fen), s = c.turn() === "w" ? 1 : -1; let p;
    if (c.isCheckmate()) p = { w: -10000 * s, mate: 0, L: [] }; else if (c.isGameOver()) p = { w: 0, mate: null, L: [] }; else { const L = (await look(fen, { go, multi: 2 })).lines; p = { w: L[0].cp * s, mate: L[0].mate, L }; }
    p.s = s; p.fen = fen; p.n = c.moves().length; P.push(p); if (i) { inBook = inBook && book.has(hash(fen)); try { R.push(grade(h[i - 1], P[i - 1], P[i], inBook, R[i - 1])); } catch (e) { R.push(null); } } if (each(i, P, R) === false) return null;
  }
  R.length = 1; inBook = true;
  // later positions are seen one move deeper, so let them correct the earlier ones
  for (let i = h.length - 1; i >= 0; i--) { const a = P[i], b = P[i + 1]; if (a.L.length && (h[i].lan === a.L[0].uci || b.w * a.s > a.w * a.s)) { a.w = b.w; if (b.mate === 0) a.mate = 1; else if (b.mate != null) a.mate = b.mate < 0 ? 1 - b.mate : -b.mate; else a.mate = null; a.L[0] = { ...a.L[0], cp: a.w * a.s, ...(h[i].lan === a.L[0].uci ? {} : { uci: h[i].lan, pv: [h[i].lan, ...(b.L[0] ? b.L[0].pv : [])] }) }; } }
  for (let i = 1; i <= h.length; i++) { inBook = inBook && book.has(hash(P[i].fen)); R.push(grade(h[i - 1], P[i - 1], P[i], inBook, R[i - 1])); }
  return { P, R, sum: { w: total(R, P, "w", opp.w, opp.res), b: total(R, P, "b", opp.b, opp.res == null ? null : 1 - opp.res) } };
}
function grade(m, a, b, inBook, prev) {
  const s = a.s, W0 = win(a.w * s), W1 = win(b.w * s), drop = Math.max(0, W0 - W1), top = a.L[0], best = m.lan === top.uci, sec = a.L[1] ? win(a.L[1].cp) : 0, r = { c: m.color, drop, san: m.san, acc: Math.max(0, Math.min(100, 103.1668 * Math.exp(-.04354 * drop) - 3.1669)), best: line(a.fen, top.pv, 1)[0], bu: top.uci, pv: line(a.fen, top.pv, 8) }; let k;
  const A = new Chess(a.fen), B = new Chess(b.fen), had = loose(A), now = B.isGameOver() ? [0, null] : loose(B), took = m.captured ? VAL[m.captured] : 0;
  if (a.n === 1) k = "forced"; else if (inBook && drop < 12) k = "book"; else if (best || drop < 2) { k = best ? "best" : "excellent";
    // brilliant: a good move that really gives something up. Great: the only move that keeps what you have.
    const sac = now[0] - took >= 2 && now[1] && b.mate !== 0; if (sac && W1 >= 50 && sec < 97) k = "brilliant"; else if (best && b.mate !== 0 && a.L[1] && W0 - sec >= 18 && !(m.captured && prev && prev.to === m.to)) k = "great";
  } else k = drop < 5 ? "good" : drop < 10 ? "inaccuracy" : drop < 20 ? "mistake" : "blunder";
  if ((k === "mistake" || k === "blunder") && prev && prev.drop >= 10 && W1 >= 35) k = "miss";
  r.k = k; r.to = m.to; r.tag = drop >= 8 ? tag(m, a, b, had, now, top) : ""; r.say = coach(m, a, b, r, had, now, s, drop, top);
  // a missed tactic is worth keeping when one move was clearly better than everything else and wins something real
  if (drop >= 10 && a.L[1] && top.cp >= 150 && win(top.cp) - sec >= 12) { const q = top.mate > 0 ? Math.min(5, top.mate * 2 - 1) : 3, u = []; const c = new Chess(a.fen); for (const x of top.pv.slice(0, q)) { try { mv(c, x); u.push(x); } catch (e) { break; } } if (u.length % 2 === 0) u.pop(); r.pz = { f: a.fen, m: u, s: line(a.fen, u, 9), mate: top.mate > 0 ? top.mate : 0 }; }
  return r;
}
// mate1 to mate3: a checkmate was there. mated: walked into one. hang: left something to be taken. free: didn't take something loose. fork: missed one. forked: allowed one.
function tag(m, a, b, had, now, top) {
  if (a.mate > 0) return "mate" + Math.min(3, a.mate); if (b.mate > 0) return "mated"; const c = new Chess(a.fen), t = mv(c, top.uci);
  if (now[0] - (m.captured ? VAL[m.captured] : 0) >= 2) return "hang"; if (t.captured && swing(new Chess(a.fen), t.to) >= 2) return "free"; if (forks(c, t).length > 1) return "fork";
  if (b.L[0]) { const d = new Chess(b.fen); if (forks(d, mv(d, b.L[0].uci)).length > 1) return "forked"; } return "plan"; }
function coach(m, a, b, r, had, now, s, drop, top) {
  const c = new Chess(a.fen), t = mv(c, top.uci), F = forks(c, t), bad = ["inaccuracy", "mistake", "blunder", "miss"].includes(r.k), mine = forks(new Chess(b.fen), m), x = new Chess(b.fen), list = f => { const z = [...new Set(f)].map(p => "the " + NAME[p]); return z.slice(0, 2).join(" and "); };
  if (!bad) { if (b.mate === 0) return "Checkmate. Well done!"; if (r.k === "brilliant") return "You gave up material and it works. Look at the line to see why."; if (r.k === "great") return "The only move that keeps your position this good."; if (r.k === "book") return "A known opening move."; if (r.k === "forced") return "The only legal move."; if (mine.length > 1) return `This attacks ${list(mine)} at once.`; if (m.captured && swing(new Chess(a.fen), m.to) >= 2) return `Wins ${m.captured === "p" ? "a pawn" : "material"}.`; if (m.san.startsWith("O-O")) return "Good, your king is safer and a rook joins the game."; return r.k === "best" ? "The engine's first choice." : ""; }
  const p = []; if (a.mate != null && a.mate > 0) p.push(a.mate === 1 ? `You had checkmate right here with ${r.best}.` : `You had a forced mate in ${a.mate}, starting with ${r.best}.`);
  else if (b.mate != null && b.mate > 0) p.push(`This lets them force mate in ${b.mate}.`);
  else if (now[0] - (m.captured ? VAL[m.captured] : 0) >= 2 && now[1]) { const q = x.get(now[1]); p.push(`This leaves your ${NAME[q.type]} on ${now[1]} to be taken.`); }
  else if (b.L[0]) { const d = new Chess(b.fen), z = mv(d, b.L[0].uci), f = forks(d, z); if (f.length > 1) p.push(`This allows ${z.san}, attacking ${list(f)} at once.`); }
  if (!p.length || a.mate == null) { if (a.mate == null || a.mate <= 0) { if (F.length > 1) p.push(`${r.best} would attack ${list(F)} at once.`); else if (t.captured && swing(new Chess(a.fen), t.to) >= 1) p.push(`${r.best} would win ${t.captured === "p" ? "a pawn" : "the " + NAME[t.captured]}.`); else p.push(`${r.best} was better.`); } }
  return p.join(" ");
}
// Accuracy: the average of a weighted mean and a harmonic mean, the method Lichess publishes. Moves in a tense part of the game count more,
// and moves played when the game was already decided count less. Book and forced moves don't count, so copying an opening can't raise it.
// Played like: how much was lost per move while the game was still open, pulled toward the opponent's rating because one game is a small sample.
export function total(R, P, c, opp = null, res = null) {
  const L = R.map((r, i) => [r, i]).filter(([r]) => r && r.c === c); if (!L.length) return null; const k = {}; L.forEach(([r]) => { k[r.k] = (k[r.k] || 0) + 1; });
  const W = P.map(p => win(p.w)), z = Math.max(2, Math.min(8, Math.round(P.length / 10))), vol = i => { const a = W.slice(Math.max(0, Math.min(i - 1, W.length - z)), Math.max(0, Math.min(i - 1, W.length - z)) + z), m = a.reduce((x, y) => x + y, 0) / a.length; return Math.max(.5, Math.min(12, Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length))); };
  let M = L.filter(([r]) => r.k !== "book" && r.k !== "forced"); const own = M.length; if (!M.length) M = L; let sw = 0, sa = 0, h = 0; M.forEach(([r, i]) => { const w = vol(i); sw += w; sa += w * r.acc; h += 1 / Math.max(r.acc, 5); }); const acc = (sa / sw + M.length / h) / 2;
  let cpl = 0, q = 0; if (own) M.forEach(([r, i]) => { const s = P[i - 1].s, a = Math.max(-600, Math.min(600, P[i - 1].w * s)), b = Math.max(-600, Math.min(600, P[i].w * s)); if (Math.abs(a) >= 500 && Math.abs(b) >= 500 && a * b > 0) return; cpl += Math.max(0, a - b); q++; }); cpl = q ? cpl / q : 0;
  const o = { acc: own >= 5 ? acc : null, k, n: L.length, cpl, q, elo: null, lo: null, hi: null }; if (q >= 8) { const raw = RATE(cpl), prior = (opp || 1100) + (res == null ? 0 : (res - .5) * (opp ? 300 : 0)), w = q / (q + (opp ? 30 : 18)), e = w * raw + (1 - w) * prior, sp = 420 - Math.min(200, q * 5), f = v => Math.round(Math.max(100, Math.min(2900, v)) / 50) * 50; o.raw = raw; o.elo = f(e); o.lo = f(e - sp / 2); o.hi = f(e + sp / 2); } return o; }
export const RATE = cpl => Math.max(200, Math.min(2900, 2700 * Math.exp(-.0072 * cpl)));
