// Puzzle sheets, answer keys and score sheets as PDFs, plus the reader that finds red marks on a photographed sheet.
import { parse, svg } from "./board.js";
let lib = null;
const loadPdf = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement("script"); s.src = new URL("../../vendor/jspdf.js", import.meta.url).href; s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => { lib = null; no(new Error("Couldn't load the PDF maker.")); }; document.head.appendChild(s); }));
const safe = t => String(t ?? "").replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/[^\x00-\xff]/g, c => c.normalize("NFD").replace(/[^\x00-\xff]/g, ""));
const png = s => new Promise((ok, no) => { const i = new Image(), u = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s.replace("<svg ", '<svg width="600" height="600" ')); i.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 600; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 600, 600); x.drawImage(i, 0, 0, 600, 600); ok(c.toDataURL("image/png")); }; i.onerror = no; i.src = u; });
// where things sit on the page, in points (letter paper, 612 x 792). The reader uses the same numbers.
export const G = { b: 150, x: i => 46 + (i % 3) * 184, y: i => 100 + Math.floor(i / 3) * 166, box: 18, mk: 14, corners: [[18, 18], [580, 18], [580, 760], [18, 760]] };
const boxAt = i => [G.x(i) + G.b + 5, G.y(i) + 18];
export async function puzzleSheet({ names, title, puzzles, key = true }) {
  const d = new (await loadPdf())({ unit: "pt", format: "letter", compress: true }), im = []; for (const p of puzzles) im.push(await png(svg(parse(p.f), { gray: true, coords: false })));
  const T = (t, x, y, s, b, c = 20, o = {}) => { d.setFont("helvetica", b ? "bold" : "normal"); d.setFontSize(s); d.setTextColor(c); d.text(safe(t), x, y, o); };
  const page = (who, ans) => {
    d.setFillColor(0); if (!ans) G.corners.forEach(([x, y]) => d.rect(x, y, G.mk, G.mk, "F"));
    T(who, 46, 50, 24, 1); T(title, 566, 42, 12, 1, 60, { align: "right" }); T(ans ? "Coach only" : "White moves first in every puzzle.", 566, 57, 10, 0, 90, { align: "right" });
    T(ans ? "First move in bold. Other moves show the best defense." : "Circle the piece you want to move and draw an arrow to where it goes.", 46, 76, 11, 0, 60);
    puzzles.forEach((p, i) => { const x = G.x(i), y = G.y(i); T(String(i + 1), x + G.b + 14, y + 12, 13, 1, 20, { align: "center" }); d.addImage(im[i], "PNG", x, y, G.b, G.b, "b" + i, "FAST");
      if (!ans) { d.setDrawColor(120); d.setLineWidth(1); d.rect(...boxAt(i), G.box, G.box); } else { T(p.s[0], x, y + G.b + 12, 11, 1); if (p.s[1]) T(p.s.slice(1).join('  '), x + 56, y + G.b + 12, 10, 0); } });
    if (!ans) T("The coach marks the boxes.", 306, 772, 8, 0, 130, { align: "center" });
  };
  names.forEach((n, i) => { if (i) d.addPage(); page(n); }); if (key) { if (names.length) d.addPage(); page("Answers", true); }
  return d.output("blob");
}
// two score sheets on a page; the name is big so it shows in photos of the board
export async function scoreSheets({ school, rows, kids }) {
  const d = new (await loadPdf())({ unit: "pt", format: "letter" }), T = (t, x, y, s, b, c = 20, o = {}) => { d.setFont("helvetica", b ? "bold" : "normal"); d.setFontSize(s); d.setTextColor(c); d.text(safe(t), x, y, o); };
  kids.forEach((k, i) => {
    if (i && i % 2 === 0) d.addPage(); const y = i % 2 ? 396 : 0; if (i % 2) { d.setDrawColor(170); d.setLineDashPattern([4, 4], 0); d.line(0, 396, 612, 396); d.setLineDashPattern([], 0); }
    let s = 40; d.setFont("helvetica", "bold"); d.setFontSize(s); while (s > 18 && d.getTextWidth(safe(k.name)) > 350) d.setFontSize(--s);
    T(k.name, 40, y + 62, s, 1); T(school, 572, y + 46, 11, 0, 90, { align: "right" }); T(`Wins ${k.wins}   Points ${Math.max(0, k.points)}`, 572, y + 64, 13, 1, 40, { align: "right" });
    const X = [40, 90, 320, 380, 440, 500, 572], h = Math.min(30, 290 / (rows + 1)), y0 = y + 80; d.setDrawColor(120); d.setLineWidth(.8);
    ["Game", "I played against", "Won", "Draw", "Lost", "Points"].forEach((t, c) => T(t, X[c] + 5, y0 + h * .65, 10, 1, 90));
    for (let r = 1; r <= rows; r++) { const g = k.games[r - 1], yy = y0 + r * h; for (let c = 0; c < 6; c++) d.rect(X[c], yy, X[c + 1] - X[c], h); T(r, X[0] + 8, yy + h * .66, 11, 0); if (g) { T(g.vs, X[1] + 6, yy + h * .66, 12, 0); T("X", X[g.r === "W" ? 2 : g.r === "D" ? 3 : 4] + 26, yy + h * .68, 14, 1); } }
  });
  return d.output("blob");
}

// the "Checkmates & Draws" sheet: page 1 keeps the coach's three columns, page 2 is a shorter one with circles
export async function resultSlips() {
  const d = new (await loadPdf())({ unit: "pt", format: "letter", compress: true }), rook = await png(svg({ d4: "r" }, { gray: true, coords: false }).replace(/<rect[^>]*>/g, "").replace(/viewBox="[^"]*"/, 'viewBox="137 182 45 45"')), T = (t, x, y, s, b, c = 20, o = {}) => { d.setFont("helvetica", b ? "bold" : "normal"); d.setFontSize(s); d.setTextColor(c); d.text(safe(t), x, y, o); }, line = (x, y, w) => { d.setDrawColor(60); d.setLineWidth(.9); d.line(x, y, x + w, y); };
  const top = () => { [[36, 30], [530, 30], [36, 716], [530, 716]].forEach(([x, y]) => d.addImage(rook, "PNG", x, y, 46, 46, "rook", "FAST")); T("Checkmates & Draws", 306, 64, 30, 1, 20, { align: "center" }); T("Name", 60, 118, 13, 1); line(102, 120, 238); T("School", 364, 118, 13, 1); line(412, 120, 140); }, foot = () => { T("Wins", 128, 746, 13, 1); line(164, 748, 56); T("Draws", 240, 746, 13, 1); line(284, 748, 56); T("Points", 360, 746, 13, 1); line(406, 748, 56); };
  const N = 10, y0 = 176, h = 53; top(); [["Player", 84], ["Opponent", 262], ["Winner", 430]].forEach(([t, x]) => T(t, x, 160, 13, 1)); for (let i = 0; i < N; i++) { const y = y0 + i * h + 32; T(i + 1, 70, y - 3, 12, 0, 110, { align: "right" }); line(84, y, 146); T("vs", 246, y - 3, 11, 0, 110, { align: "center" }); line(262, y, 146); line(430, y, 122); } foot();
  d.addPage(); top(); [["I played against", 84], ["Circle one", 330], ["Points", 500]].forEach(([t, x]) => T(t, x, 160, 13, 1)); for (let i = 0; i < N; i++) { const y = y0 + i * h + 32; T(i + 1, 70, y - 3, 12, 0, 110, { align: "right" }); line(84, y, 220); [["Won", 346], ["Draw", 402], ["Lost", 458]].forEach(([t, x]) => T(t, x, y - 3, 14, 0, 40, { align: "center" })); line(500, y, 52); } foot();
  return d.output("blob");
}

// ---------- reading a marked sheet: find the 4 black corner squares, then look for red in the 12 boxes ----------
function solve(src, dst) { // perspective fit, page points -> picture pixels
  const A = []; src.forEach(([x, y], i) => { const [u, v] = dst[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
  for (let i = 0; i < 8; i++) { let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;[A[i], A[p]] = [A[p], A[i]]; for (let r = 0; r < 8; r++) if (r !== i) { const k = A[r][i] / A[i][i]; for (let c = i; c < 9; c++) A[r][c] -= k * A[i][c]; } }
  const h = A.map((r, i) => r[8] / r[i]); return (x, y) => { const w = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
}
export function readMarks(img) { // ImageData
  const { width: W, height: H, data: D } = img, n = W * H, lum = new Float32Array(n); for (let i = 0; i < n; i++) lum[i] = .3 * D[i * 4] + .59 * D[i * 4 + 1] + .11 * D[i * 4 + 2];
  // compare each pixel with the average around it, so shadows don't matter
  const I = new Float64Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += lum[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + s; } }
  const R = Math.round(W / 14), dark = new Uint8Array(n);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = Math.max(0, x - R), b = Math.min(W, x + R), c = Math.max(0, y - R), e = Math.min(H, y + R), m = (I[e * (W + 1) + b] - I[c * (W + 1) + b] - I[e * (W + 1) + a] + I[c * (W + 1) + a]) / ((b - a) * (e - c)); dark[y * W + x] = lum[y * W + x] < m * .62 ? 1 : 0; }
  const st = new Int32Array(n), C = [];
  for (let i = 0; i < n; i++) if (dark[i] === 1) { let p = 0, x0 = W, x1 = 0, y0 = H, y1 = 0, c = 0, sx = 0, sy = 0; st[p++] = i; dark[i] = 2;
    while (p) { const q = st[--p], x = q % W, y = (q - x) / W; c++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x && dark[q - 1] === 1) { dark[q - 1] = 2; st[p++] = q - 1; } if (x < W - 1 && dark[q + 1] === 1) { dark[q + 1] = 2; st[p++] = q + 1; } if (y && dark[q - W] === 1) { dark[q - W] = 2; st[p++] = q - W; } if (y < H - 1 && dark[q + W] === 1) { dark[q + W] = 2; st[p++] = q + W; } }
    const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w > W * .009 && w < W * .05 && w / h > .6 && w / h < 1.65 && c / (w * h) > .68) C.push([sx / c, sy / c, w * h]); }
  const pick = (fx, fy) => C.reduce((b, c) => { const s = fx * c[0] + fy * c[1]; return !b || s < b.s ? { s, c } : b; }, null), q = [pick(1, 1), pick(-1, 1), pick(-1, -1), pick(1, -1)].map(x => x && x.c);
  if (q.some(x => !x) || new Set(q).size < 4) return { ok: false, why: "I couldn't find the 4 black corner squares. Lay the sheet flat and get all 4 in the picture." };
  const sz = q.map(x => x[2]), area = Math.abs(q.reduce((a, p, i) => a + p[0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * p[1], 0)) / 2; if (Math.max(...sz) / Math.min(...sz) > 5 || area < n * .2) return { ok: false, why: "The corners don't look right. Hold the phone straight above the sheet." };
  const to = solve(G.corners.map(([x, y]) => [x + G.mk / 2, y + G.mk / 2]), q), red = [];
  for (let i = 0; i < 12; i++) { const [x, y] = boxAt(i); let r = 0, t = 0; for (let a = 0; a <= G.box; a += .5) for (let b = 0; b <= G.box; b += .5) { const [u, v] = to(x + a, y + b).map(Math.round); if (u < 0 || v < 0 || u >= W || v >= H) continue; t++; const k = (v * W + u) * 4, mx = Math.max(D[k + 1], D[k + 2]); if (D[k] > 70 && D[k] - mx > 28 && D[k] > mx * 1.3) r++; } red.push(t ? r / t : 0); }
  return { ok: true, wrong: red.map((r, i) => r > .035 ? i : -1).filter(i => i >= 0), red };
}
export async function readPhoto(file) { const b = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(b, 0, 0, c.width, c.height); return readMarks(x.getImageData(0, 0, c.width, c.height)); }
