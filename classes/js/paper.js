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

// the "Checkmates & Draws" sheet, one page per student: "names" keeps the coach's three columns, "circle" has Won, Draw, Lost to circle
export async function resultSlips(kind = "names") {
  const d = new (await loadPdf())({ unit: "pt", format: "letter", compress: true }), rook = await png(svg({ d4: "r" }, { gray: true, coords: false }).replace(/<rect[^>]*>/g, "").replace(/viewBox="[^"]*"/, 'viewBox="137 182 45 45"')), T = (t, x, y, s, b, c = 20, o = {}) => { d.setFont("helvetica", b ? "bold" : "normal"); d.setFontSize(s); d.setTextColor(c); d.text(safe(t), x, y, o); }, line = (x, y, w) => { d.setDrawColor(60); d.setLineWidth(.9); d.line(x, y, x + w, y); };
  const top = () => { [[36, 30], [530, 30], [36, 716], [530, 716]].forEach(([x, y]) => d.addImage(rook, "PNG", x, y, 46, 46, "rook", "FAST")); T("Checkmates & Draws", 306, 64, 30, 1, 20, { align: "center" }); T("Name", 60, 118, 13, 1); line(102, 120, 238); T("School", 364, 118, 13, 1); line(412, 120, 140); }, foot = () => { T("Wins", 128, 746, 13, 1); line(164, 748, 56); T("Draws", 240, 746, 13, 1); line(284, 748, 56); T("Points", 360, 746, 13, 1); line(406, 748, 56); };
  const N = 10, y0 = 176, h = 53; top();
  if (kind === "names") { [["Player", 84], ["Opponent", 262], ["Winner", 430]].forEach(([t, x]) => T(t, x, 160, 13, 1)); for (let i = 0; i < N; i++) { const y = y0 + i * h + 32; T(i + 1, 70, y - 3, 12, 0, 110, { align: "right" }); line(84, y, 146); T("vs", 246, y - 3, 11, 0, 110, { align: "center" }); line(262, y, 146); line(430, y, 122); } }
  else { [["I played against", 84], ["Circle one", 330], ["Points", 500]].forEach(([t, x]) => T(t, x, 160, 13, 1)); for (let i = 0; i < N; i++) { const y = y0 + i * h + 32; T(i + 1, 70, y - 3, 12, 0, 110, { align: "right" }); line(84, y, 220); [["Won", 346], ["Draw", 402], ["Lost", 458]].forEach(([t, x]) => T(t, x, y - 3, 14, 0, 40, { align: "center" })); line(500, y, 52); } }
  foot();
  return d.output("blob");
}

// ---------- letters to parents and invoices ----------
const INK = 25, MUTE = 105, FELT = [31, 77, 58];
async function pen() {
  const d = new (await loadPdf())({ unit: "pt", format: "letter", compress: true }), knight = await png(svg({ d4: "N" }, { gray: true, coords: false }).replace(/<rect[^>]*>/g, "").replace(/viewBox="[^"]*"/, 'viewBox="137 182 45 45"')); let y = 0;
  const K = { d, get y() { return y; }, set y(v) { y = v; }, font(s, b) { d.setFont("helvetica", b === "i" ? "italic" : b ? "bold" : "normal"); d.setFontSize(s); }, t(x, t, s = 11, b = 0, c = INK, o = {}) { K.font(s, b); Array.isArray(c) ? d.setTextColor(...c) : d.setTextColor(c); d.text(safe(t), x, y, o); },
    w(x, t, w, s = 11, b = 0, c = INK, lh = 1.35) { K.font(s, b); for (const l of d.splitTextToSize(safe(t), w)) { K.room(s * lh); K.t(x, l, s, b, c); y += s * lh; } }, room(h, cb) { if (y + h > 748) { d.addPage(); y = 56; if (cb) cb(); } }, rule(c = 200) { d.setDrawColor(c); d.setLineWidth(.7); d.line(48, y, 564, y); },
    top(title, sub, right) { d.addImage(knight, "PNG", 44, 34, 44, 44, "kn", "FAST"); y = 58; K.font(22, 1); let s = 22; while (s > 13 && d.getTextWidth(safe(title)) > (right ? 330 : 460)) d.setFontSize(--s); K.t(96, title, s, 1); if (right) K.t(564, right, 11, 0, MUTE, { align: "right" }); y = 75; K.t(96, sub, 11, 0, MUTE); y = 92; K.rule(120); y = 114; }, h(t) { K.room(50); y += 8; K.t(48, t, 13, 1, FELT); y += 17; } };
  return K;
}
export async function outline(o) {
  const K = await pen(); K.top("Chess class: " + o.school, [o.term, o.time, o.coach && "Coach: " + o.coach.replace(/^coach /i, "")].filter(Boolean).join("   |   "));
  K.w(48, "Welcome! Here's what we'll cover this session. Plans can shift a little depending on how the class is doing.", 516); K.h("Class by class");
  o.rows.forEach(([d, t, s], i) => { K.font(10); const n = K.d.splitTextToSize(safe(s), 388).length; K.room(20 + n * 13); K.t(48, String(i + 1), 11, 1, MUTE); K.t(66, d, 11, 0); const y = K.y; K.w(176, t, 388, 11, 1); K.w(176, s, 388, 10, 0, MUTE, 1.3); K.y = Math.max(K.y, y + 14) + 7; });
  if (o.skips.length) { K.h("No class"); K.w(48, o.skips.join(", "), 516); }
  K.h("Points and prizes"); K.w(48, "Students earn points for solving puzzles, using the day's idea in a game, helping out and being kind. The class tournament starts after the first few classes. Wins and points count toward trophies and medals on the last day.", 516);
  K.h("How to help at home"); K.w(48, "Play a game or two each week, and ask your child to teach you something from class. Explaining it is the best practice.", 516); if (o.extra) { K.h("Also good to know"); K.w(48, o.extra, 516); } return K.d.output("blob");
}
export async function studentReports(L) {
  const K = await pen(); L.forEach((r, i) => { if (i) K.d.addPage(); K.top(r.name, [r.school, r.term].filter(Boolean).join("   |   "), r.dates);
    const box = [["Classes attended", `${r.here} of ${r.held}`], r.rec ? ["Tournament", `${r.rec[0]} won, ${r.rec[1]} drew, ${r.rec[2]} lost`] : null, r.puz ? ["Puzzles solved", `${r.puz[0]} of ${r.puz[1]}`] : null, ["Points earned", String(r.pts)], r.level ? ["Estimated level", "About " + r.level] : null].filter(Boolean), w = 516 / box.length, y0 = K.y - 6;
    box.forEach(([t, v], k) => { K.d.setFillColor(241, 245, 242); K.d.roundedRect(48 + k * w + (k ? 4 : 0), y0, w - (k ? 4 : 0) - (k < box.length - 1 ? 4 : 0), 48, 6, 6, "F"); const x = 48 + k * w + (k ? 4 : 0) + 9; K.y = y0 + 18; K.t(x, t, 9.5, 0, MUTE); K.y = y0 + 36; let s = 14; K.font(s, 1); while (s > 8 && K.d.getTextWidth(v) > w - 24) K.d.setFontSize(--s); K.t(x, v, s, 1); }); K.y = y0 + 66;
    if (r.place) { K.w(48, `${r.place} place in the class tournament. Congratulations!`, 516, 12, 1); K.y += 2; } K.h("A note from your coach"); K.w(48, r.note, 516, 11.5); if (r.coach) { K.y += 2; K.t(48, r.coach, 11, "i", MUTE); K.y += 10; }
    if (r.learned.length) { K.h("What we learned"); const two = r.learned.length > 4, h = Math.ceil(r.learned.length / (two ? 2 : 1)), y = K.y; let end = y; r.learned.forEach(([t, s], k) => { if (two && k === h) K.y = y; const x = two && k >= h ? 312 : 48, ww = two ? 248 : 516; K.w(x, t, ww, 11, 1); K.w(x, s, ww, 9.5, 0, MUTE, 1.25); K.y += 5; end = Math.max(end, K.y); }); K.y = end; }
    if (r.got.length) { K.h("Skills learned"); K.w(48, r.got.join(", "), 516); } if (r.learning.length) { K.h("Still practicing"); K.w(48, r.learning.join(", "), 516); }
    if (r.home.length) { K.h("Try this at home"); r.home.forEach(t => K.w(48, t, 516)); } if (r.next) { K.h("Coming up next session"); K.w(48, r.next[0].toUpperCase() + r.next.slice(1).replace(/\.$/, "") + ".", 516); } }); return K.d.output("blob");
}
export async function invoicePdf(o) {
  const K = await pen(), X = [48, 116, 330, 372, 564]; K.y = 62; K.t(48, "INVOICE", 26, 1, FELT); K.t(564, o.title, 13, 1, INK, { align: "right" }); K.y = 80; K.t(564, [o.no && "Invoice # " + o.no, o.date].filter(Boolean).join("   "), 10.5, 0, MUTE, { align: "right" });
  K.y = 104; const y = K.y; K.t(48, "From", 10, 1, MUTE); K.y += 15; K.w(48, o.from || " ", 240, 11); const a = K.y; K.y = y; K.t(312, "To", 10, 1, MUTE); K.y += 15; K.w(312, o.to || " ", 250, 11); K.y = Math.max(a, K.y) + 14;
  const head = () => { K.t(X[0], "Date", 10, 1, MUTE); K.t(X[1], "Description", 10, 1, MUTE); K.t(X[2] + 22, "Qty", 10, 1, MUTE, { align: "right" }); K.t(X[3], "Rate", 10, 1, MUTE); K.t(X[4], "Amount", 10, 1, MUTE, { align: "right" }); K.y += 7; K.rule(120); K.y += 17; }; head();
  o.rows.forEach(([s, R], i) => { K.room(44, head); if (i) K.y += 14; K.t(X[0], s, 12, 1); K.y += 17; R.forEach(r => { K.room(18, head); K.t(X[0], r[0], 11); K.t(X[1], r[1], 11); K.t(X[2] + 22, r[2], 11, 0, INK, { align: "right" }); K.t(X[3], r[3], 10.5); K.t(X[4], r[4], 11, 0, INK, { align: "right" }); K.y += 17; }); });
  K.room(50); K.y += 4; K.rule(80); K.y += 22; K.t(440, "Total", 14, 1); K.t(564, o.total, 16, 1, INK, { align: "right" }); return K.d.output("blob");
}
// ---------- the club's own invoice form ----------
// The form is a PDF the coach adds once; it stays on this device. Its top part is kept exactly as it is (letterhead, number, date).
// The old rows and total are erased, the lines stay, and the new rows are typed in.
const F = { l: 40, r: 580, top: 340, end: 640, col: { d: 76, s: 128, n: 350, rate: 446, amt: 535 }, tot: [498, 535, 657] };
export async function readForm(blob) {
  const { loadPdfjs } = await import("../../js/parse.js"), L = await loadPdfjs(), doc = await L.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise, pg = await doc.getPage(1), v1 = pg.getViewport({ scale: 1 }), K = 3.5, v = pg.getViewport({ scale: K * 612 / v1.width }), c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height);
  const x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: x, viewport: v }).promise;
  const W = c.width, H = c.height, I = x.getImageData(0, 0, W, H), D = I.data, lum = i => .3 * D[i * 4] + .59 * D[i * 4 + 1] + .11 * D[i * 4 + 2], a = Math.round(F.l * K), b = Math.round(F.r * K), ys = [];
  // long horizontal lines are the rows of the table
  for (let y = Math.round(300 * K); y < Math.min(H, Math.round(F.end * K)); y++) { let run = 0, best = 0; for (let i = a; i < b; i++) { if (lum(y * W + i) < 190) { if (++run > best) best = run; } else run = 0; } if (best > (b - a) * .28) { const z = y / K; if (!ys.length || z - ys[ys.length - 1] > 8) ys.push(z); else ys[ys.length - 1] = z; } }
  let rows = ys.filter(y => y > 355 && y < 635); const g = rows.slice(1).map((y, i) => y - rows[i]), m = [...g].sort((p, q) => p - q)[Math.floor(g.length / 2)]; if (rows.length < 6 || !(m > 10 && m < 40)) throw new Error("I couldn't find the table on that page. Add the PDF of an invoice you've sent the club before.");
  // erase everything that isn't a line, from the first row down
  const y0 = Math.round((rows[0] + 1) * K), y1 = Math.min(H, Math.round(780 * K)), keep = new Uint8Array(W * H), dark = i => lum(i) < 215;
  for (let y = y0; y < y1; y++) for (let i = a, s = -1; i <= b; i++) { const k = i < b && dark(y * W + i); if (k && s < 0) s = i; if (!k && s >= 0) { if (i - s > 30 * K) keep.fill(1, y * W + s, y * W + i); s = -1; } }
  for (let i = a; i < b; i++) for (let y = y0, s = -1; y <= y1; y++) { const k = y < y1 && dark(y * W + i); if (k && s < 0) s = y; if (!k && s >= 0) { if (y - s > 15 * K) for (let z = s; z < y; z++) keep[z * W + i] = 1; s = -1; } }
  for (let y = y0; y < y1; y++) for (let i = a; i < b; i++) { const p = y * W + i; if (keep[p] || keep[p - 1] || keep[p + 1] || keep[p - W] || keep[p + W]) continue; if (lum(p) < 252) { D[p * 4] = D[p * 4 + 1] = D[p * 4 + 2] = 255; } }
  x.putImageData(I, 0, 0); return { img: c.toDataURL("image/jpeg", .93), rows };
}
// rows: [school, [[date, what, students, rate, amount], ...]], the way the club groups them, with an empty row between schools
export async function formPdf(form, groups, total) {
  const d = new (await loadPdf())({ unit: "pt", format: "letter", compress: true }), fonts = await (await fetch(new URL("../../vendor/liberation.json", import.meta.url))).json(); for (const k in fonts) { d.addFileToVFS(`ls-${k}.ttf`, fonts[k]); d.addFont(`ls-${k}.ttf`, "ls", k); }
  const N = form.rows.length - 1, P = [[]]; groups.forEach(([, g]) => { let q = [...g]; if (P[P.length - 1].length && P[P.length - 1].length + 1 + q.length > N) P.push([]); if (P[P.length - 1].length) P[P.length - 1].push(null); while (q.length) { const room = N - P[P.length - 1].length; if (room <= 0) { P.push([]); continue; } P[P.length - 1].push(...q.splice(0, room)); } });
  const T = (t, x, y, s, b, al, max) => { d.setFont("ls", b ? "bold" : "normal"); d.setFontSize(s); t = safe(t); while (max && s > 7 && d.getTextWidth(t) > max) d.setFontSize(s -= .5); d.setTextColor(0); d.text(t, x, y, { align: al || "left" }); };
  P.forEach((L, i) => { if (i) d.addPage(); d.addImage(form.img, "JPEG", 0, 0, 612, 792, "form", "FAST"); L.forEach((r, k) => { if (!r) return; const y = (form.rows[k] + form.rows[k + 1]) / 2 + 4; T(r[0], F.col.d, y, 11, 0, "center"); T(r[1], F.col.s, y, 11, 0, "left", 200); T(r[2], F.col.n, y, 11, 0, "center"); T(r[3], F.col.rate, y, 11, 0, "center", 88); T(r[4], F.col.amt, y, 11, 0, "center"); });
    T("TOTAL:", F.tot[0], F.tot[2], 14, 1, "right"); if (i === P.length - 1) T(total, F.tot[1], F.tot[2] - 1, 12, 1, "center"); if (P.length > 1) T(`Page ${i + 1} of ${P.length}`, 563, 760, 8, 0, "right"); });
  return d.output("blob");
}
// photos of paper sheets, cleaned up and put in one PDF
export async function photoPdf(list) { const d = new (await loadPdf())({ unit: "pt", format: "letter", compress: true }); list.forEach((c, i) => { const land = c.width > c.height; if (i || land) { d.addPage("letter", land ? "l" : "p"); if (!i) d.deletePage(1); } const W = land ? 792 : 612, H = land ? 612 : 792, k = Math.min((W - 24) / c.width, (H - 24) / c.height); d.addImage(c.toDataURL("image/jpeg", .82), "JPEG", (W - c.width * k) / 2, (H - c.height * k) / 2, c.width * k, c.height * k); }); return d.output("blob"); }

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
