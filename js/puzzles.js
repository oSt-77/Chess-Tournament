// Fresh puzzles for the TV from Lichess (free, public domain, checked with Stockfish). The phone keeps a small stock for
// offline use and remembers every puzzle it has shown, so the same one never comes back on this phone. When Lichess can't be
// reached (or has had enough requests this hour) puzzles come from data/puzzles.json, a few thousand from the same database.
import * as F from "./failsafe.js";
const KEY = "ct_pz", STOCK = 30, LOW = 12, API = "https://lichess.org/api/puzzle/batch/";
// each level mixes a few themes; [theme, Lichess difficulty]
export const LEVELS = [["beginner", "Beginner", [["mateIn1", "easiest"]]], ["easy", "Easy", [["mateIn1", "easier"], ["hangingPiece", "easiest"], ["fork", "easiest"]]], ["medium", "Medium", [["mateIn2", "easiest"], ["fork", "easier"], ["pin", "easiest"]]], ["hard", "Hard", [["mateIn2", "normal"], ["mateIn3", "easier"], ["sacrifice", "easier"]]]];
const GOAL = { mateIn1: "checkmate in 1", mateIn2: "checkmate in 2", mateIn3: "checkmate in 3", fork: "find the fork", pin: "use the pin", hangingPiece: "win a free piece", sacrifice: "find the sacrifice" };
const MEN = { p: "Pawn", n: "Knight", b: "Bishop", r: "Rook", q: "Queen", k: "King" };
const load = () => { try { return Object.assign({ used: [], pool: {} }, JSON.parse(localStorage.getItem(KEY))); } catch (e) { return { used: [], pool: {} }; } };
const save = s => { try { localStorage.setItem(KEY, JSON.stringify({ used: s.used.slice(-8000), pool: s.pool, wait: s.wait || 0 })); } catch (e) {} };
let lib = null, busy = null, pack = null;
// Lichess sends the whole game and the winning moves; the board and the answer in words are worked out (and checked) here
export async function convert(p, theme, lv) {
  const { Chess } = lib = lib || await import("../vendor/chess.js"), c = p.fen ? new Chess(p.fen) : new Chess(); if (!p.fen) p.game.pgn.split(" ").forEach(m => c.move(m));
  const f = c.fen().split(" ").slice(0, 2).join(" "), me = c.turn(), san = [], first = p.puzzle.solution[0]; let piece = null;
  p.puzzle.solution.forEach((u, i) => { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (!i) piece = m; san.push(m.san); });
  if (theme.startsWith("mateIn") && !c.isCheckmate()) return null;
  const line = san.map((s, i) => i % 2 ? s : `${i / 2 + 1}. ${me === "b" ? "... " : ""}${s}`).join(" "), words = `${MEN[piece.piece]}${piece.captured ? " takes " : " to "}${piece.to}`;
  return { id: p.puzzle.id, f, t: `${me === "w" ? "White" : "Black"} to move · ${GOAL[theme]}`, a: san.length === 1 ? `${words}: ${san[0]}` : `${words}! ${line}`, hl: [first.slice(0, 2), first.slice(2, 4)], lv, n: "Puzzle from Lichess" };
}
async function fill(level) {
  const [, name, themes] = LEVELS.find(l => l[0] === level); let added = 0;
  for (const [theme, diff] of themes) {
    const s0 = load(); if ((s0.pool[level] || []).length >= STOCK) break;
    const r = await fetch(`${API}${theme}?nb=${Math.ceil(STOCK / themes.length) + 4}&difficulty=${diff}`, { headers: { Accept: "application/json" } }); if (r.status === 429) { const s = load(); s.wait = Date.now() + 36e5; save(s); } if (!r.ok) throw new Error("Lichess said " + r.status);
    for (const p of (await r.json()).puzzles) {
      const s = load(), L = s.pool[level] = s.pool[level] || []; if (s.used.includes(p.puzzle.id) || Object.values(s.pool).some(q => q.some(x => x.id === p.puzzle.id))) continue;
      try { const z = await convert(p, theme, name); if (z) { L.splice(Math.floor(Math.random() * (L.length + 1)), 0, z); save(s); added++; } } catch (e) { F.log("puzzle skipped", p.puzzle.id); }
    }
    await new Promise(ok => setTimeout(ok, 1200)); // one request at a time, as Lichess asks
  }
  return added;
}
// quietly keep a stock for every level while online
export function topUp(first) {
  if (busy || navigator.onLine === false || Date.now() < (load().wait || 0)) return busy || Promise.resolve();
  return busy = (async () => { try { for (const l of [first, ...LEVELS.map(x => x[0])].filter((x, i, a) => x && a.indexOf(x) === i)) if ((load().pool[l] || []).length < LOW) await fill(l); } catch (e) { F.log("puzzles not loaded", e.message); } finally { busy = null; } })();
}
export const stock = level => (load().pool[level] || []).length;
const openPack = async () => pack = pack || await (await fetch("data/puzzles.json")).json();
openPack().catch(() => {});
// how many built-in ones this phone hasn't shown yet; null until the file is read
export const left = level => { if (!pack) return null; const u = new Set(load().used); return pack[level].filter(x => !u.has(x[0])).length; };
async function fromPack(level, avoid) {
  const all = (await openPack())[level], s = load(), u = new Set(s.used); let L = all.filter(x => !u.has(x[0]) && !avoid.has(x[0]));
  if (!L.length) { const ids = new Set(all.map(x => x[0])); s.used = s.used.filter(x => !ids.has(x)); save(s); L = all; } // every one has been shown: start over
  const [id, fen, theme, mv] = L[Math.floor(Math.random() * L.length)]; return convert({ fen, puzzle: { id, solution: mv.split(" ") } }, theme, LEVELS.find(l => l[0] === level)[1]);
}
// a puzzle to look at, never shown on a TV from this phone: a fresh one if there's stock, otherwise a built-in one. Looking doesn't use it up.
export async function pick(level, avoid = new Set()) {
  const p = (load().pool[level] || []).find(x => !avoid.has(x.id)) || await fromPack(level, avoid); if (stock(level) < LOW) topUp(level); return p;
}
// it went on the TV: don't offer it again
export function use(p) { const s = load(); for (const l in s.pool) s.pool[l] = s.pool[l].filter(x => x.id !== p.id); if (!s.used.includes(p.id)) s.used.push(p.id); save(s); }
