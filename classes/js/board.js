// Draws a board from a FEN as SVG, and steps through a line of moves.
import PC from "./pieces.js";
// Board colors and piece sets. All sets allow use in a paid app: see classes/data/pieces/LICENSES.md
export const COLORS = [["cove", "Cove", "#f0e6d0", "#7fa08c"], ["green", "Green and white", "#eeeed2", "#769656"], ["mono", "Black and white", "#f4f4f4", "#808080"], ["wood", "Wood", "#f0d9b5", "#b58863"], ["blue", "Blue", "#e3ebf0", "#7c9bb0"], ["gold", "Black and gold", "#f3e3b3", "#9a8350"], ["purple", "Purple", "#ece4f4", "#9b85b8"], ["pink", "Pink", "#fbe6ee", "#cf8da8"], ["red", "Red", "#f6e7df", "#bd7767"], ["ice", "Ice", "#f4fbfd", "#8fc1cf"]];
export const SETS = [["burnett", "Classic"], ["chessnut", "Chessnut"], ["rhosgfx", "Cartoon"], ["fantasy", "Fantasy"], ["spatial", "Modern"], ["celtic", "Celtic"]];
let ST = { c: "cove", p: "burnett" }, IMG = {}; try { ST = { ...ST, ...JSON.parse(localStorage.getItem("cove_board") || "{}") }; } catch (e) {}
export const style = () => ({ ...ST });
// switches the look; resolves once the pieces are loaded
export async function setStyle(s, keep) { ST = { c: COLORS.some(x => x[0] === (s && s.c)) ? s.c : "cove", p: SETS.some(x => x[0] === (s && s.p)) ? s.p : "burnett" }; if (keep) try { localStorage.setItem("cove_board", JSON.stringify(ST)); } catch (e) {} if (ST.p !== "burnett" && !IMG[ST.p]) try { IMG[ST.p] = await (await fetch(new URL(`../data/pieces/${ST.p}.json`, import.meta.url))).json(); } catch (e) {} }
export const ready = () => setStyle(ST);
const one = (p, set) => set && IMG[set] ? `<image width="45" height="45" href="${IMG[set][p]}"/>` : PC[p];
const DEMO = "r1bk3r/p2p1pp1/1p1Q1n2/2p1p2p/4P3/2NB1N2/PPP2PPP/R1B1K2R";
export const styleHtml = () => `<div class="card"><h2>Board and pieces</h2><p class="mute">Used for lessons, puzzles and games on this device${typeof document !== "undefined" && document.getElementById("tvb") ? ", and on the TV" : ""}.</p><div class="gb" style="max-width:300px">${svg(parse(DEMO))}</div><p class="lbl">Board</p><div class="swt">${COLORS.map(([k, n, a, d]) => `<button data-bc="${k}" class="${ST.c === k ? "on" : ""}"><i style="background:conic-gradient(${d} 25%,${a} 0 50%,${d} 0 75%,${a} 0)"></i>${n}</button>`).join("")}</div><p class="lbl">Pieces</p><div class="swt">${SETS.map(([k, n]) => `<button data-bp="${k}" class="${ST.p === k ? "on" : ""}"><svg viewBox="0 0 90 45" width="72" height="36" aria-hidden="true"><rect width="90" height="45" fill="#9fb3a6" rx="6"/>${k === "burnett" || IMG[k] ? `<g>${one("N", k)}</g><g transform="translate(45 0)">${one("q", k)}</g>` : ""}</svg>${n}</button>`).join("")}</div></div>`;
export function bindStyle(redraw) { const miss = SETS.filter(x => x[0] !== "burnett" && !IMG[x[0]]); if (miss.length) Promise.all(miss.map(([k]) => fetch(new URL(`../data/pieces/${k}.json`, import.meta.url)).then(r => r.json()).then(j => { IMG[k] = j; }))).then(redraw, () => {}); document.querySelectorAll("[data-bc],[data-bp]").forEach(b => b.onclick = async () => { await setStyle({ ...ST, ...(b.dataset.bc ? { c: b.dataset.bc } : { p: b.dataset.bp }) }, true); redraw(); }); }
const sq = s => [s.charCodeAt(0) - 97, 8 - +s[1]];
export function parse(fen) { const b = {}; fen.split(" ")[0].split("/").forEach((r, y) => { let x = 0; for (const c of r) if (/\d/.test(c)) x += +c; else b["abcdefgh"[x++] + (8 - y)] = c; }); return b; }
// plays one move written like e2e4 (handles castling, en passant and promotion)
export function play(b, u) {
  const o = { ...b }, f = u.slice(0, 2), t = u.slice(2, 4), p = o[f]; if (!p) return o; const k = p.toLowerCase();
  if (k === "p" && f[0] !== t[0] && !o[t]) delete o[t[0] + f[1]];
  delete o[f]; o[t] = u[4] ? (p === "P" ? u[4].toUpperCase() : u[4]) : p;
  if (k === "k" && Math.abs(f.charCodeAt(0) - t.charCodeAt(0)) === 2) { const s = t[0] === "g", r = f[1]; o[(s ? "f" : "d") + r] = o[(s ? "h" : "a") + r]; delete o[(s ? "h" : "a") + r]; }
  return o;
}
export function svg(b, { arrows = [], last = null, gray = false, coords = true, flip = false, dots = [], sel = null, vote = [], hint = "" } = {}) {
  const X = x => flip ? 7 - x : x, sqf = n => { const [x, y] = sq(n); return [X(x), X(y)]; };
  const col = COLORS.find(x => x[0] === ST.c) || COLORS[0], L = gray ? "#fff" : col[2], D = gray ? "#cfcfcf" : col[3], m = coords ? 18 : 2, W = 360 + m + 2; let s = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const n = "abcdefgh"[X(x)] + (8 - X(y)), hi = sel === n || last && (last.slice(0, 2) === n || last.slice(2, 4) === n); s += `<rect x="${m + x * 45}" y="${2 + y * 45}" width="45" height="45" fill="${hi ? "#f2cf63" : (x + y) % 2 ? D : L}"/>`; }
  for (const n in b) { const [x, y] = sqf(n); s += `<g transform="translate(${m + x * 45} ${2 + y * 45})"><g data-at="${n}">${one(b[n], gray ? "" : ST.p)}</g></g>`; }
  if (hint) { const [x, y] = sqf(hint); s += `<rect x="${m + x * 45 + 2}" y="${4 + y * 45}" width="41" height="41" rx="6" fill="none" stroke="#e0402f" stroke-width="4"/>`; }
  dots.forEach(n => { const [x, y] = sqf(n); s += b[n] ? `<circle cx="${m + x * 45 + 22.5}" cy="${2 + y * 45 + 22.5}" r="19.5" fill="none" stroke="#1f4d3a" stroke-opacity=".6" stroke-width="4"/>` : `<circle cx="${m + x * 45 + 22.5}" cy="${2 + y * 45 + 22.5}" r="7" fill="#1f4d3a" fill-opacity=".55"/>`; });
  const VC = ["#d1495b", "#2f6fb5", "#7a4fb0"]; [...arrows.map(a => [a]), ...vote.map((a, i) => [a, i])].forEach(([a, vi]) => { const ac = vi == null ? "#d98a00" : VC[vi]; const [x1, y1] = sqf(a.slice(0, 2)), [x2, y2] = sqf(a.slice(2, 4)), X1 = m + x1 * 45 + 22.5, Y1 = y1 * 45 + 24.5, X2 = m + x2 * 45 + 22.5, Y2 = y2 * 45 + 24.5, d = Math.hypot(X2 - X1, Y2 - Y1), ux = (X2 - X1) / d, uy = (Y2 - Y1) / d, ex = X2 - ux * 15, ey = Y2 - uy * 15;
    s += `<g opacity="${vi == null ? .82 : .95}"><path d="M${X1 + ux * 12} ${Y1 + uy * 12}L${ex} ${ey}" stroke="${ac}" stroke-width="7"/><path d="M${X2 - ux * 3} ${Y2 - uy * 3}L${ex - uy * 10} ${ey + ux * 10}L${ex + uy * 10} ${ey - ux * 10}Z" fill="${ac}"/>${vi == null ? "" : `<circle cx="${X2}" cy="${Y2}" r="11" fill="${ac}" stroke="#fff" stroke-width="2"/><text x="${X2}" y="${Y2 + 5.5}" font-family="Arial,sans-serif" font-size="15" font-weight="800" fill="#fff" text-anchor="middle">${"ABC"[vi]}</text>`}</g>`; });
  const ct = `font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="${gray ? "#555" : "currentColor"}" text-anchor="middle"`;
  if (coords) for (let i = 0; i < 8; i++) s += `<text x="8" y="${2 + i * 45 + 27}" ${ct}>${8 - X(i)}</text><text x="${m + i * 45 + 22.5}" y="377" ${ct}>${"abcdefgh"[X(i)]}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${coords ? 382 : 364}" role="img" aria-label="Chess board"><rect x="${m - 1}" y="1" width="362" height="362" fill="none" stroke="#333" stroke-width="2"/>${s}</svg>`;
}
