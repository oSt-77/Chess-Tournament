// Draws a board from a FEN as SVG, and steps through a line of moves.
import PC from "./pieces.js";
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
export function svg(b, { arrows = [], last = null, gray = false, coords = true, flip = false, dots = [], sel = null } = {}) {
  const X = x => flip ? 7 - x : x, sqf = n => { const [x, y] = sq(n); return [X(x), X(y)]; };
  const L = gray ? "#fff" : "#f0e6d0", D = gray ? "#cfcfcf" : "#7fa08c", m = coords ? 18 : 2, W = 360 + m + 2; let s = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const n = "abcdefgh"[X(x)] + (8 - X(y)), hi = sel === n || last && (last.slice(0, 2) === n || last.slice(2, 4) === n); s += `<rect x="${m + x * 45}" y="${2 + y * 45}" width="45" height="45" fill="${hi ? "#f2cf63" : (x + y) % 2 ? D : L}"/>`; }
  for (const n in b) { const [x, y] = sqf(n); s += `<g transform="translate(${m + x * 45} ${2 + y * 45})">${PC[b[n]]}</g>`; }
  dots.forEach(n => { const [x, y] = sqf(n); s += b[n] ? `<circle cx="${m + x * 45 + 22.5}" cy="${2 + y * 45 + 22.5}" r="19.5" fill="none" stroke="#1f4d3a" stroke-opacity=".6" stroke-width="4"/>` : `<circle cx="${m + x * 45 + 22.5}" cy="${2 + y * 45 + 22.5}" r="7" fill="#1f4d3a" fill-opacity=".55"/>`; });
  arrows.forEach(a => { const [x1, y1] = sqf(a.slice(0, 2)), [x2, y2] = sqf(a.slice(2, 4)), X1 = m + x1 * 45 + 22.5, Y1 = y1 * 45 + 24.5, X2 = m + x2 * 45 + 22.5, Y2 = y2 * 45 + 24.5, d = Math.hypot(X2 - X1, Y2 - Y1), ux = (X2 - X1) / d, uy = (Y2 - Y1) / d, ex = X2 - ux * 15, ey = Y2 - uy * 15;
    s += `<g opacity=".82"><path d="M${X1 + ux * 12} ${Y1 + uy * 12}L${ex} ${ey}" stroke="#d98a00" stroke-width="7"/><path d="M${X2 - ux * 3} ${Y2 - uy * 3}L${ex - uy * 10} ${ey + ux * 10}L${ex + uy * 10} ${ey - ux * 10}Z" fill="#d98a00"/></g>`; });
  const ct = `font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="${gray ? "#555" : "currentColor"}" text-anchor="middle"`;
  if (coords) for (let i = 0; i < 8; i++) s += `<text x="8" y="${2 + i * 45 + 27}" ${ct}>${8 - X(i)}</text><text x="${m + i * 45 + 22.5}" y="377" ${ct}>${"abcdefgh"[X(i)]}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${coords ? 382 : 364}" role="img" aria-label="Chess board"><rect x="${m - 1}" y="1" width="362" height="362" fill="none" stroke="#333" stroke-width="2"/>${s}</svg>`;
}
