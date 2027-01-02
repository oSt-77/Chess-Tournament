// Everything you can print: signs, QR codes, sheets for the day and the no-internet pack. One PDF, made on the device.
import E from "./engine.js";
import { half, gr, toast } from "./ui.js";
import { groups, standings, hostLine } from "./model.js";
import { loadPdfjs } from "./parse.js";
import { names } from "./bridge.js";

// [id, name, what it is, needs round 1?]
export const SETS = [
  ["Signs", [["welcome", "Welcome sign", "For the check-in table"], ["parents", "Parents' QR sign", "Follow the results live"], ["arbqr", "Arbiter QR sign", "Staff only: opens the results page"], ["arrows", "Arrow signs", "This way to check-in, the playing hall and more"], ["quiet", "Games in progress", "For the hall doors"], ["boards", "Board numbers", "Four to a page, or folding tents"]]],
  ["Before the event", [["checkin", "Check-in list", "By last name, with boxes to tick"], ["groups", "Division lists", "Best printed the day of, after sign-ups close"], ["rules", "How it works sheet", "Points, byes, ties and rules on one page"], ["emcee", "Emcee script", "One sheet, both sides"], ["tips", "Emcee extras", "Tiebreaks explained and delivery tips, one page"]]],
  ["During the event", [["pairings", "Pairings to post", "This round, by board, in big letters for the wall", 1], ["find", "Find your name", "This round, by name: board and color", 1], ["sheets", "Result sheets", "This round, by board: circle who won", 1], ["standings", "Standings", "After the finished rounds", 1]]],
  ["No-internet pack", [["chart", "Score charts", "Every player, every round, to fill in by hand"], ["blank", "Blank pairing sheets", "One per division and round"]]]
];
// looks: [id, name, dark, mid, light, accent, pale, border]. "ink" prints outlines only.
export const STYLES = [["winter", "Hopkins winter", "#0b1730", "#1f3b63", "#8ecae6", "#f2c14e", "#e4eef8", "checks"], ["snow", "Snowflakes", "#14304a", "#2c6e9b", "#a9d3ea", "#e5b94b", "#eaf4fa", "flakes"], ["clover", "St. Patrick's green", "#0d3b24", "#1b7a48", "#8fd0a4", "#f0b429", "#e8f5ec", "clovers"], ["floral", "Spring flowers", "#3a2346", "#7b4a8c", "#f2a7c3", "#f5c242", "#fbeff5", "flowers"], ["eggs", "Painted eggs", "#3b3a6b", "#6b63b5", "#9fdccb", "#ffc857", "#f0f0fb", "eggs"], ["summer", "Summer sun", "#0b3c5d", "#1583ad", "#8fd6ea", "#ff9f3d", "#e7f6fb", "suns"], ["fall", "Fall leaves", "#4a2113", "#a3431f", "#eebd78", "#e0912f", "#fbf0e1", "leaves"], ["cove", "Cove waves", "#0b3d47", "#0b5563", "#9ad5dc", "#ffb454", "#e6f4f5", "waves"], ["gold", "Black and gold", "#15181c", "#3a3f46", "#cfc8b6", "#d9a92f", "#f5f2ea", "frame"], ["ink", "Ink saver", "#111111", "#222222", "#bbbbbb", "#111111", "#f3f3f3", "line"]];
const MOTIF = { snow: ["#2c6e9b", "#a9d3ea", "#6ea9cc"], clover: ["#1b7a48", "#54a873", "#0f5a33"], floral: ["#f2a7c3", "#b78ad0", "#f7c873", "#8cc6a0"], eggs: ["#9fdccb", "#ffc857", "#f4a3b8", "#a9a3e6"], summer: ["#ff9f3d", "#ffc857"], fall: ["#c4572d", "#e0912f", "#a85a2a", "#d9b23a"] };
export const PLACES = ["Check-in", "Playing hall", "Parents' area", "Restrooms", "Awards"], DIRS = [["right", "➡ Right"], ["left", "⬅ Left"], ["up", "⬆ Straight"]];
export const PACK = ["checkin", "pairings", "find", "sheets", "standings", "chart", "blank"];
// everything to print before the day, in one PDF; the paper backup is in it, just in case
export const PRE = ["welcome", "parents", "arbqr", "arrows", "quiet", "boards", "checkin", "groups", "rules", "emcee", "tips", "chart", "blank"];
const COPIES = { welcome: 2, parents: 4, quiet: 2 }; // what we hung up at Hopkins
const INK = [19, 22, 24], MUTE = [95, 100, 105], LINE = [170, 175, 178], WHITE = [255, 255, 255];
const safe = t => String(t ?? "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u2026/g, "...").replace(/[\u2013\u2014]/g, "-").replace(/[^\x00-\u017f\u2022]/g, c => c.normalize("NFD").replace(/[^\x00-\u017f]/g, ""));
let lib = null;
const loadPdf = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/jspdf.js"; s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => { lib = null; no(new Error("Couldn't load the PDF maker. Open the app once with internet, then it works offline too.")); }; document.head.append(s); }));

// ---------- drawing helpers ----------
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
let PCS = null, FONT = null;
const shade = (c, s) => c.map(v => Math.round(s > .5 ? v + (255 - v) * (s - .5) * 1.1 : v * (.45 + s * 1.1)));
function kit(PDF, look) {
  const st = STYLES.find(x => x[0] === look.style) || STYLES[0], ink = st[0] === "ink", C = { dark: rgb(st[2]), mid: rgb(st[3]), light: rgb(st[4]), acc: rgb(st[5]), pale: rgb(st[6]), mute: ink ? [70, 70, 70] : [84, 98, 112] };
  const d = new PDF({ unit: "pt", format: "letter" }); let started = false, W = 612, H = 792;
  for (const [k, v] of Object.entries(FONT)) { d.addFileToVFS(k + ".ttf", v); d.addFont(k + ".ttf", "dj", k); }
  const K = {
    d, C, ink, look, get W() { return W; }, get H() { return H; },
    page(o = "p") { if (Array.isArray(o)) { d.addPage(o, o[0] > o[1] ? "l" : "p"); if (!started) d.deletePage(1); started = true; K.last = null; [W, H] = o; return; } if (started) d.addPage("letter", o); else if (o === "l") { d.addPage("letter", "l"); d.deletePage(1); } started = true; K.last = null; W = o === "l" ? 792 : 612; H = o === "l" ? 612 : 792; },
    font(size, bold, color = INK) { d.setFont("dj", bold === "i" ? "italic" : bold ? "bold" : "normal"); d.setFontSize(size); d.setTextColor(...color); },
    text(t, x, y, size, bold, color, align = "left") { K.font(size, bold, color); d.text(safe(t), x, y, { align }); },
    fit(t, max, size, bold = 1) { K.font(size, bold); while (size > 7 && d.getTextWidth(safe(t)) > max) d.setFontSize(--size); return size; },
    wrap(t, w, size, bold) { K.font(size, bold); return d.splitTextToSize(safe(t), w); },
    box(x, y, w, h, fill, r = 0) { d.setFillColor(...fill); r ? d.roundedRect(x, y, w, h, r, r, "F") : d.rect(x, y, w, h, "F"); },
    qr(url, x, y, size) { const q = window.qrcode(0, "M"); q.addData(url); q.make(); const n = q.getModuleCount(), s = size / (n + 4); K.box(x, y, size, size, WHITE); d.setFillColor(0, 0, 0); for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d.rect(x + (c + 2) * s, y + (r + 2) * s, s + .15, s + .15, "F"); },
    // a chess piece (K Q R B N P) standing on y, centered on x, cut like the Chess Cove knight; just the outline when line is set or in the ink saver look
    piece(p, x, y, h, color, flip, line) {
      const g = PCS[p], k = h / 1000, X = v => x + (flip ? -v : v) * k, Y = v => y - h + v * k;
      const poly = (L, how) => { const P = []; for (let i = 0; i < L.length; i += 2) P.push([X(L[i]), Y(L[i + 1])]); d.lines(P.slice(1).map((q, i) => [q[0] - P[i][0], q[1] - P[i][1]]), ...P[0], [1, 1], how, true); };
      d.setLineJoin("round");
      if (line || ink) { d.setDrawColor(...color); d.setLineWidth(Math.max(.8, h * .016)); g.o.forEach(L => poly(L, "S")); d.setFillColor(...color); (g.e || []).slice(0, 3).forEach(L => poly(L, "F")); return; }
      d.setLineWidth(.35); g.f.forEach(([s, ...L]) => { const c = shade(color, flip ? 1 - s * .9 : s); d.setFillColor(...c); d.setDrawColor(...c); poly(L, "FD"); });
      d.setFillColor(...(color[0] + color[1] > 330 ? C.dark : WHITE)); (g.e || []).forEach(L => poly(L, "F"));
    },
    // outlined digits drawn as plain shapes, so they look the same in every viewer and printer; returns the width
    digits(t, cx, base, size, lw, gap) {
      const k = size / 1000, tw = [...t].reduce((a, q) => a + PCS["d" + q].w * k, 0) + gap * (t.length - 1); let x = cx - tw / 2; d.setDrawColor(...C.dark); d.setLineWidth(lw); d.setLineJoin("round");
      [...t].forEach(q => { const g = PCS["d" + q]; d.path(g.d.map(([op, ...a]) => ({ op, c: a.map((v, i) => i % 2 ? base + v * k : x + v * k) }))); d.stroke(); x += g.w * k + gap; }); return tw;
    },
    // small seasonal drawings for the borders
    motif(kind, x, y, r, i = 0) {
      const M = MOTIF[st[0]] || [st[3]], c = rgb(M[i % M.length]), c2 = rgb(M[(i + 1) % M.length]), F = (...q) => d.setFillColor(...q);
      if (kind === "flowers") { for (let a = 0; a < 6; a++) { const t = a * Math.PI / 3 + i; F(...c); d.circle(x + Math.cos(t) * r * .55, y + Math.sin(t) * r * .55, r * .42, "F"); } F(...(i % 4 === 2 ? C.mid : C.acc)); d.circle(x, y, r * .34, "F"); }
      else if (kind === "clovers") { d.setDrawColor(...c); d.setLineWidth(r * .13); d.lines([[r * .05, r * .5, r * .35, r * .8, r * .5, r * .95]], x, y, [1, 1], "S"); F(...c); [-90, 30, 150].forEach(g => { const t = (g + (i % 3 - 1) * 12) * Math.PI / 180, px = Math.cos(t), py = Math.sin(t); for (const s of [-1, 1]) d.circle(x + px * r * .56 - py * s * r * .25, y + py * r * .56 + px * s * r * .25, r * .33, "F"); d.triangle(x, y, x + px * r * .62 - py * r * .5, y + py * r * .62 + px * r * .5, x + px * r * .62 + py * r * .5, y + py * r * .62 - px * r * .5, "F"); }); }
      else if (kind === "eggs") { F(...c); d.ellipse(x, y, r * .68, r * .92, "F"); F(...WHITE); if (i % 3 === 0) { for (const o of [-.3, 0, .3]) d.circle(x + o * r, y + (o ? .05 : -.1) * r, r * .1, "F"); for (const o of [-.32, .32]) d.circle(x + o * r * .8, y + r * .45, r * .09, "F"); } else if (i % 3 === 1) { d.setDrawColor(...WHITE); d.setLineWidth(r * .12); d.line(x - r * .64, y - r * .2, x + r * .64, y - r * .2); d.line(x - r * .62, y + r * .28, x + r * .62, y + r * .28); } else { d.setDrawColor(...WHITE); d.setLineWidth(r * .11); const w = r * 1.2 / 6; d.lines([[w, -w], [w, w], [w, -w], [w, w], [w, -w], [w, w]], x - r * .6, y + r * .1, [1, 1], "S"); } }
      else if (kind === "suns") { F(...C.acc); for (let a = 0; a < 10; a++) { const t = a * Math.PI / 5; d.triangle(x + Math.cos(t) * r, y + Math.sin(t) * r, x + Math.cos(t + .2) * r * .62, y + Math.sin(t + .2) * r * .62, x + Math.cos(t - .2) * r * .62, y + Math.sin(t - .2) * r * .62, "F"); } F(...c2); d.circle(x, y, r * .52, "F"); }
      else if (kind === "leaves") { const t = (i * 47 % 90 - 45) * Math.PI / 180, q = (a, b) => [a * Math.cos(t) - b * Math.sin(t), a * Math.sin(t) + b * Math.cos(t)]; F(...c); const A = q(0, -r), L = [[q(r * .75, r * .55), q(r * .75, r * 1.35), q(0, r * 1.8)], [q(-r * .75, -r * .45), q(-r * .75, -r * 1.25), q(0, -r * 1.8)]].map(v => v.flat()); d.lines(L, x + A[0], y + A[1], [1, 1], "F", true); d.setDrawColor(...WHITE); d.setLineWidth(.8); const B = q(0, r * .7); d.line(x + A[0] * .6, y + A[1] * .6, x + B[0], y + B[1]); d.setDrawColor(...c); d.setLineWidth(1.6); const S1 = q(0, r * .75), S2 = q(0, r * 1.15); d.line(x + S1[0], y + S1[1], x + S2[0], y + S2[1]); }
      else { d.setDrawColor(...c); d.setLineWidth(r * .12); d.setLineCap("round"); for (let a = 0; a < 6; a++) { const t = a * Math.PI / 3 + Math.PI / 6, u = [Math.cos(t), Math.sin(t)]; d.line(x, y, x + u[0] * r, y + u[1] * r); for (const g of [.45, .72]) for (const s of [-1, 1]) { const v = t + s * .75; d.line(x + u[0] * r * g, y + u[1] * r * g, x + u[0] * r * g + Math.cos(v) * r * .3, y + u[1] * r * g + Math.sin(v) * r * .3); } } }
    },
    // the frame around every sign, different for each look
    border() {
      const b = st[7], sq = 18;
      if (b === "checks") for (const y of [0, H - sq]) for (let i = 0; i * sq < W; i++) K.box(i * sq, y, sq, sq, (i % 2 === 0) === (y === 0) ? C.dark : C.light);
      else if (["flakes", "clovers", "flowers", "eggs", "suns", "leaves"].includes(b)) {
        // two strips of drawings with a thin line inside them
        for (const y of [25, H - 25]) { const n = Math.round(W / 38); for (let i = 0; i < n; i++) K.motif(b, (i + .5) * W / n, y + (i % 2 ? 3 : -3) * (y < 99 ? 1 : -1), i % 2 ? 10.5 : 14, i); }
        K.box(0, 47, W, 2.5, C.mid); K.box(0, H - 49.5, W, 2.5, C.mid);
      }
      else if (b === "waves") { for (const [dy, c, a] of [[46, C.light, 9], [32, C.mid, 7]]) { d.setFillColor(...c); const n = 12, w = W / n, L = []; for (let i = 0; i < n; i++) L.push([w / 3, -a, w * 2 / 3, a, w, 0]); L.push([0, dy], [-W, 0]); d.lines(L, 0, H - dy, [1, 1], "F", true); d.lines(L.map(v => v.length > 2 ? [v[0], -v[1], v[2], -v[3], v[4], 0] : [v[0], -v[1]]), 0, dy * .6, [1, 1], "F", true); } }
      else if (b === "frame") { d.setDrawColor(...C.mid); d.setLineWidth(5); d.rect(16, 16, W - 32, H - 32); d.setDrawColor(...C.acc); d.setLineWidth(1.5); d.rect(25, 25, W - 50, H - 50); for (const [x, y] of [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]]) { K.box(x - 11, y - 11, 22, 22, WHITE); for (let i = 0; i < 4; i++) K.box(x - 10 + (i % 2) * 10, y - 10 + (i >> 1) * 10, 10, 10, (i === 0 || i === 3) ? C.mid : C.light); } }
      else { d.setDrawColor(...C.dark); d.setLineWidth(1.6); d.rect(18, 18, W - 36, H - 36); d.setLineWidth(.5); d.rect(23, 23, W - 46, H - 46); }
    },
    pill(t, x, y, size) { K.font(size, 1); const w = d.getTextWidth(safe(t)) + size * 1.9, h = size * 1.95; if (ink) { d.setDrawColor(...C.dark); d.setLineWidth(2.5); d.roundedRect(x - w / 2, y, w, h, h / 2, h / 2, "S"); } else K.box(x - w / 2, y, w, h, C.acc, h / 2); K.text(t, x, y + h / 2 + size * .36, size, 1, C.dark, "center"); },
    arrow(x, y, s, dir) { const P = [[-.8, -.19], [.25, -.19], [.25, -.55], [.8, 0], [.25, .55], [.25, .19], [-.8, .19]].map(([a, b]) => dir === "left" ? [-a, b] : dir === "up" ? [b, -a] : [a, b]).map(([a, b]) => [x + a * s, y + b * s]); d.setFillColor(...C.acc); d.setDrawColor(...C.dark); d.setLineWidth(3); d.lines(P.slice(1).map((q, i) => [q[0] - P[i][0], q[1] - P[i][1]]), ...P[0], [1, 1], ink ? "S" : "F", true); },
    head(title, sub) { K.text(title, 40, 52, K.fit(title, W - 80, 20), 1, C.dark); const L = K.wrap(sub, W - 80, 9.5); L.forEach((t, i) => K.text(t, 40, 68 + i * 12, 9.5, 0, MUTE)); return 84 + (L.length - 1) * 12; },
    // cols: [label, width, align]; rows: arrays of text; starts a new page when full
    table(title, sub, o, cols, rows, rh = 19, size = 10.5, gray = [], flow = false) {
      let y = 0; const tot = cols.reduce((a, c) => a + c[1], 0);
      const top = more => { const at = K.last && K.last.y + 26, fits = flow && !more && K.last && K.last.flow && at + 84 - 32 + 18 + rows.length * rh < H - 34; if (fits) { const t = at - 32; K.text(title, 40, t + 52, K.fit(title, W - 80, 20), 1); K.text(sub, 40, t + 68, 9.5, 0, MUTE); y = t + 84; } else { K.page(o); y = K.head(title + (more ? " (continued)" : ""), sub); } const k = (W - 80) / tot; let x = 40; K.box(40, y, W - 80, 18, ink ? WHITE : C.pale); d.setDrawColor(...C.mid); d.setLineWidth(1.2); d.line(40, y + 18, W - 40, y + 18); cols.forEach(c => { const w = c[1] * k; K.text(c[0], c[2] === "center" ? x + w / 2 : x + 5, y + 12.5, 9, 1, C.dark, c[2]); x += w; }); y += 18; };
      top(false);
      rows.forEach((r, ri) => {
        if (y + rh > H - 34) top(true);
        const k = (W - 80) / tot; let x = 40; if (ri % 2 && !ink) K.box(40, y, W - 80, rh, [243, 245, 244]); d.setDrawColor(...LINE); d.setLineWidth(.5);
        cols.forEach((c, i) => { const w = c[1] * k; d.rect(x, y, w, rh); if (r[i] !== "" && r[i] != null) { const s = K.fit(r[i], w - 8, size, 0); K.text(r[i], c[2] === "center" ? x + w / 2 : x + 5, y + rh / 2 + s * .35, s, 0, gray.includes(i) && /^W   B/.test(r[i]) ? LINE : INK, c[2]); } x += w; });
        y += rh;
      });
      K.last = { y, flow };
    }
  };
  return K;
}

// ---------- the papers ----------
const byLast = (a, b) => (a.last || a.first).localeCompare(b.last || b.first, undefined, { sensitivity: "base" }) || a.first.localeCompare(b.first), LF = p => p.last ? `${p.last}, ${p.first}` : p.first, FL = p => `${p.first} ${p.last || ""}`.trim();
const PAPERS = {
  welcome(K, c) {
    K.page("l"); const { W, H, C } = K, mid = W / 2, tw = W * .65; K.border();
    K.piece("K", 124, 478, 148, C.mid); K.piece("Q", W - 124, 478, 148, C.acc); K.piece("N", 118, 206, 96, K.ink ? C.light : C.light.map(v => Math.round(v * .55 + 255 * .45)), true); K.piece("N", W - 118, 206, 96, K.ink ? C.light : C.light.map(v => Math.round(v * .55 + 255 * .45)), false);
    if (c.host) K.text(c.host, mid, 74, K.fit(c.host, W - 150, 15, 0), 0, C.mute, "center");
    K.text("Welcome to the", mid, 178, 30, 1, C.mid, "center");
    const full = c.S.name.toUpperCase(), chess = /CHESS|TOURNAMENT/.test(full), one = K.fit(full, tw, 78), L = one >= 32 ? [full] : K.wrap(full, tw, 46, 1).slice(0, 3), s = one >= 32 ? one : L.length > 2 ? 38 : 46; let y = (L.length > 1 ? 178 : 196) + s + 8; L.forEach(t => { K.text(t, mid, y, K.fit(t, tw, s), 1, C.dark, "center"); y += s * 1.08; });
    if (!chess) { K.text("Chess Tournament", mid, y + (L.length > 1 ? 2 : 14), 38, 1, C.mid, "center"); }
    K.pill("CHECK IN HERE", mid, H - 172, 30); const w = [c.S.date, c.S.start && "Round 1 at " + c.S.start, c.S.venue].filter(Boolean).join("  ·  "); if (w) K.text(w, mid, H - 84, K.fit(w, W - 300, 13, 0), 0, C.mute, "center");
  },
  // both QR signs share one layout: text left, code right
  qrSign(K, c, o) {
    K.page("l"); const { W, H, C } = K, q = 281, qx = W * .58, qy = (H - q) / 2 - 8, lx = 52, tw = qx - lx - 30; K.border();
    if (K.ink) { K.d.setDrawColor(...C.dark); K.d.setLineWidth(3); K.d.roundedRect(qx - 10, qy - 10, q + 20, q + 20, 12, 12, "S"); } else K.box(qx - 12, qy - 12, q + 24, q + 24, C.mid, 14);
    K.qr(o.url, qx, qy, q); K.text(o.top, lx, 168, 26, 1, o.topColor || C.mid); let y = 168; const L = K.wrap(o.big, tw, 44, 1); L.forEach(t => { y += 48; K.text(t, lx, y, K.fit(t, tw, 44), 1, C.dark); });
    y += 42; o.lines.forEach(t => { K.text(t, lx, y, K.fit(t, tw, 18, 0), 0, C.mute); y += 27; });
    "RNB".split("").forEach((p, i) => K.piece(p, lx + 34 + i * 76, H - 62, 74, C.acc)); K.text(c.S.name, qx + q / 2, qy + q + 34, K.fit(c.S.name, q + 24, 15), 1, C.mid, "center"); if (o.foot) K.text(o.foot, qx + q / 2, qy + q + 52, K.fit(o.foot, q + 40, 11, 0), 0, C.mute, "center");
  },
  parents(K, c) { PAPERS.qrSign(K, c, { url: c.viewerUrl, top: "Parents and players", big: "Follow the results live", lines: ["Point your phone camera at the code.", "Pairings, standings and every round.", "Tap your child's name, then Follow."], foot: "The page updates by itself" }); },
  arbqr(K, c) { if (!c.arbUrl) return; PAPERS.qrSign(K, c, { url: c.arbUrl, top: "Staff only", big: "Arbiters: enter results here", lines: ["1. Scan, then type your name", "2. Pick your division", "3. Tap who won as games finish"], foot: "Show this to arbiters only. Don't hang it up." }); },
  arrows(K, c) {
    K.look.places.forEach(pl => K.look.dirs.forEach(dir => { K.page("l"); const { W, H, C } = K, mid = W / 2, n = c.S.name.toUpperCase(); K.border(); K.text(n, mid, 132, K.fit(n, W * .8, 46), 1, C.dark, "center");
      const t = pl === "Check-in" ? "Check-in this way" : pl + " this way"; K.text(t, mid, 196, K.fit(t, W * .8, 44), 1, C.mid, "center"); K.arrow(mid, dir === "up" ? 372 : 366, dir === "up" ? 150 : 165, dir);
      const P = { "Check-in": "P", "Playing hall": "N", "Parents' area": "K", "Restrooms": "R", "Awards": "Q" }[pl] || "N"; if (dir === "up") { K.piece(P, 120, 470, 120, C.mid); K.piece(P, W - 120, 470, 120, C.mid, true); } else K.piece(P, dir === "left" ? W - 100 : 100, 440, 118, C.mid, dir === "right"); const w = [c.S.date, c.S.venue].filter(Boolean).join("  ·  "); if (w) K.text(w, mid, H - 62, 13, 0, C.mute, "center"); }));
  },
  quiet(K) {
    K.page("l"); const { W, H, C } = K, mid = W / 2; K.border(); K.text("Shhh...", mid, 138, 70, 1, C.dark, "center"); K.piece("N", mid, 372, 196, C.mid); K.piece("Q", 118, 352, 92, C.acc); K.piece("K", W - 118, 352, 92, C.acc);
    K.text("Games in progress", mid, 440, 46, 1, C.mid, "center"); K.text("Please keep voices low near the boards. Thank you!", mid, 480, 18, 0, C.mute, "center");
  },
  checkin(K, c) { const L = c.players.slice().sort(byLast); K.table("Check-in list", `${c.S.name}  |  ${L.length} players`, "p", [["Here", 34, "center"], ["Name", 190], ["Grade", 42, "center"], ["Division", 110], ["School", 150]], L.map(p => ["[   ]", LF(p), p.grade == null || p.grade === "" ? "?" : gr(p.grade), c.divOf(p), p.school || ""]).concat(Array(Math.min(6, (35 - L.length % 35) % 35)).fill(["[   ]", "", "", "", ""]))); },
  groups(K, c) { c.groups.forEach(g => { const L = g.list.slice().sort((a, b) => a.first.localeCompare(b.first)), n = L.length, two = n > 30, rows = two ? Array.from({ length: Math.ceil(n / 2) }, (_, i) => [L[i], L[i + Math.ceil(n / 2)]]) : L.map(p => [p]); K.table(g.name, `${c.S.name}  |  ${n} players  |  Not here, or wrong group? Go to the check-in table.`, "p", two ? [["Player", 1], ["Player", 1]] : [["Player", 1]], rows.map(r => r.map(p => p ? FL(p) : "")), two ? 21 : 21, 13); }); },
  rules(K, c) {
    K.page(); const S = c.S, sc = (c.T || S).scoring, x = 46, w = K.W - 92; K.text("How the tournament works", x, 56, 26, 1, K.C.dark); K.text(S.name, x, 76, 12, 0, K.C.mute); K.d.setDrawColor(...K.C.acc); K.d.setLineWidth(2.5); K.d.line(x, 88, K.W - x, 88); K.piece("N", K.W - 74, 82, 50, K.C.mid, true);
    const TB = { h2h: "Head-to-head: if exactly two players tied and they played each other, the winner is ahead.", buchholz: "Buchholz: add up the points of everyone you played. Tougher opponents place you higher.", median: "Median Buchholz: Buchholz without your best and worst opponent.", wins: "Most wins.", sb: "Sonneborn-Berger: points of the opponents you beat, plus half the points of those you drew." };
    let y = 122; [["Nobody is knocked out", [`Everyone plays all ${(c.T || S).rounds} rounds. Each round you play someone with about the same score.`]], ["Points", [`Win ${half(sc.win)}, draw ${half(sc.draw)}, loss ${half(sc.loss || 0)}. A bye (sitting out when a group has an odd number) is worth ${half(sc.bye)}. Nobody gets two.`]], ["Coming late or leaving early", [`Tell a coach ahead of time: a missed round is then worth ${half(sc.hbye)}. Without notice it is 0.`]], ["During a game", ["Touch move: if you touch a piece, you move it.", "Need help, or finished? Raise your hand and keep it up. A coach comes to you.", "Parents and friends can't help during a game."]], ["Time", [`Each round has about ${S.roundMin} minutes on the TV timer. Games still going then finish on a clock.`]], ["How ties are broken", ["Points come first. With the same points:"].concat((c.T || S).tiebreaks.filter(t => t[1]).map((t, i) => `${i + 1}. ${TB[t[0]] || t[0]}`))], ...(S.hideLast ? [["The last round is a surprise", ["Last-round results stay hidden until the awards, so everyone hears the winners together."]]] : [])].forEach(([h, L]) => {
      K.text(h, x, y, 16, 1, K.C.mid); y += 19; L.forEach(t => K.wrap(t, w - 10, 12.5).forEach(l => { K.text(l, x + 8, y, 12.5, 0, INK); y += 16.5; })); y += 12; });
    K.qr(c.viewerUrl, K.W - 46 - 96, K.H - 130, 96); K.text("All of this is also on the parents' page:", x, K.H - 70, 11, 0, MUTE);
  },
  // one number in the box x, y, w, h: outlined digits, pieces down both sides, the tournament name along the edge
  desk(K, c, n, x, y, w, h) {
    const d = K.d, C = K.C, k = Math.min(w / 612, h / 396), cx = x + w / 2, t = String(n), fs = (n < 10 ? 310 : n < 100 ? 225 : 160) * k, turn = /^[0689]+$|^[01689]+$/.test(t) && !/0$/.test(t) && [...t].reverse().map(q => ({ 6: 9, 9: 6 })[q] || q).join("") !== t, base = y + h / 2 + fs * .365 - (turn ? 10 * k : 0);
    const tw = K.digits(t, cx, base, fs, 6 * k, t.length > 1 ? fs * .07 : 0);
    if (turn) K.box(cx - Math.min(tw * .55, 150 * k) / 2, base + 20 * k, Math.min(tw * .55, 150 * k), 9 * k, C.dark, 4.5 * k); // 6 or 9? the bar is the bottom
    const soft = (c1, a) => c1.map((v, j) => Math.round(v * a + 255 * (1 - a))), L = K.ink ? [120, 120, 120] : C.acc, Rr = K.ink ? [120, 120, 120] : soft(C.mid, .72);
    ["N", "R", "B"].forEach((p, i) => K.piece(p, x + 86 * k, y + (122 + i * 110) * k, 78 * k, L, true, true)); ["Q", "K", "P"].forEach((p, i) => K.piece(p, x + w - 86 * k, y + (122 + i * 110) * k, 78 * k, Rr, false, true));
    const nm = c.S.name, z = Math.max(5, K.fit(nm, h - 60 * k, Math.round(14 * k))); K.font(z, 1, C.mute); d.text(safe(nm), x + 22 * k, y + h / 2 - d.getTextWidth(safe(nm)) / 2, { angle: -90 });
  },
  boards(K, c) {
    const kind = K.look.card, n = Math.max(2, K.look.count || c.boards + 2), d = K.d, dash = (...a) => { d.setDrawColor(...LINE); d.setLineWidth(.7); d.setLineDashPattern([5, 4], 0); d.line(...a); d.setLineDashPattern([], 0); };
    // a card that folds across the middle: the number on both sides, the far side printed upside down so it stands the right way up
    const tent = (i, x, y) => { const w = 306, h = 396; d.internal.write(`q -1 0 0 -1 ${2 * (x + w / 2)} ${2 * (K.H - (y + h / 2))} cm`); PAPERS.desk(K, c, i, x, y + h / 2, w, h / 2); d.internal.write("Q"); PAPERS.desk(K, c, i, x, y + h / 2, w, h / 2); d.setDrawColor(...LINE); d.setLineWidth(.7); d.line(x + 2, y + h / 2, x + 12, y + h / 2); d.line(x + w - 12, y + h / 2, x + w - 2, y + h / 2); };
    if (kind === "card") for (let i = 1; i <= n; i++) { K.page([306, 396]); tent(i, 0, 0); }
    else if (kind === "tent") for (let i = 1; i <= n; i += 4) { K.page(); for (let j = 0; j < 4 && i + j <= n; j++) tent(i + j, (j % 2) * 306, (j >> 1) * 396); dash(306, 10, 306, 782); dash(10, 396, 602, 396); }
    else for (let i = 1; i <= n; i += 4) { K.page("l"); dash(396, 20, 396, 592); dash(20, 306, 772, 306); for (let j = 0; j < 4 && i + j <= n; j++) PAPERS.desk(K, c, i + j, (j % 2) * 396, (j >> 1) * 306, 396, 306); }
  },
  // cue cards in two columns; shrinks a little until it fits the given number of pages
  cards(K, title, sub, cards, maxPages, foot) {
    const d = K.d, C = K.C, gap = 14, top = 74, bot = 30; let k = 1.16, plan, m;
    // a card that doesn't fit goes on in the next column, but a point is never cut in half
    const build = k => { const cw = (612 - 2 * m - gap) / 2, iw = cw - 14 * k, out = [], hd = 19 * k, H = 792 - bot, sum = L => L.reduce((a, l) => a + l[5], 0); let col = 0, y = top;
      const rows = (t, size, style, color, ind, after = 0, before = 0) => K.wrap(t, iw - ind, size, style).map((l, i, a) => [l, size, style, color, ind, size * 1.2 + (i === 0 ? before : 0) + (i === a.length - 1 ? after : 0), i === 0 ? before : 0]);
      cards.forEach(c => {
        const G = c.pts.map(([h, ...r]) => [...rows("•  " + h, 10.6 * k, 1, C.dark, 0, 0, 3.5 * k), ...r.flatMap(t => rows(t.replace(/^Or: /, "Or:  "), Math.max(8.8 * k, 7.6), /^Or: /.test(t) ? "i" : 0, [60, 64, 68], 11 * k))]); if (c.w) G[0] = [...rows(c.w, Math.max(8 * k, 7), "i", C.mute, 0, 2), ...G[0]];
        let L = [], h = hd + 9 * k, more = false; const flush = () => { out.push({ c, L, col, y, h, hd, more }); y += h + 7 * k; L = []; h = hd + 9 * k; };
        if (y > top && y + h + sum(G[0]) + sum(G[1] || []) > H) { col++; y = top; }
        G.forEach(g => { const gh = sum(g); if (y + h + gh > H && L.length) { flush(); more = true; col++; y = top; } L.push(...g); h += gh; }); flush(); });
      return { out, cw, pages: Math.floor(col / 2) + 1 }; };
    search: for (; k >= .7; k -= .02) for (m of [34, 26]) { plan = build(k); if (plan.pages <= maxPages) break search; }
    for (let p = 0; p < plan.pages; p++) { K.page(); K.text(title, m, 42, K.fit(title, 612 - 2 * m, 16), 1, C.dark); if (sub) K.text(sub, m, 56, 8.5, 0, C.mute); d.setDrawColor(...C.acc); d.setLineWidth(1.5); d.line(m, 63, 612 - m, 63); K.text(foot, m, 778, 7.5, 0, C.mute); K.text(plan.pages > 1 ? `Side ${p + 1} of ${plan.pages}` : "", 612 - m, 778, 7.5, 0, C.mute, "right");
      plan.out.filter(o => o.col >> 1 === p).forEach(o => { const x = m + (o.col % 2) * (plan.cw + gap); if (!K.ink) K.box(x, o.y, plan.cw, o.hd, C.pale); d.setDrawColor(...C.mid); d.setLineWidth(.8); d.rect(x, o.y, plan.cw, o.h); d.line(x, o.y + o.hd, x + plan.cw, o.y + o.hd); K.text(o.c.t + (o.more ? " (continued)" : ""), x + 7 * k, o.y + o.hd * .7, 12 * k, 1, C.dark); let y = o.y + o.hd + 2 * k; o.L.forEach(l => { K.text(l[0], x + 7 * k + l[4], y + l[6] + l[1] * .95, l[1], l[2], l[3]); y += l[5]; }); }); }
  },
  emcee(K, c) { const b = c.book; PAPERS.cards(K, b.title, b.sub, b.parts.slice(0, 3).flatMap(p => p.cards), 2, "Glance, look up, talk to the room"); },
  tips(K, c) { const b = c.book; PAPERS.cards(K, c.S.name + ": tiebreaks and tips", "For you, not for the room", b.parts[3].cards, 1, "Glance, look up, talk to the room"); },
  find(K, c) { const T = c.T, r = T.round, L = []; T.divs.forEach(d => { const R = d.rounds[r - 1]; R.boards.forEach(x => [[x.w, "White", x.k], [x.k, "Black", x.w]].forEach(([id, col, o]) => L.push([LF(d.players[id]), String(x.b), col, E.name(d, o), d.name]))); if (R.bye) L.push([LF(d.players[R.bye]), "Bye", "", "Free win this round", d.name]); (R.hbyes || []).forEach(id => L.push([LF(d.players[id]), "Bye", "", "Asked ahead", d.name])); }); L.sort((a, b) => a[0].localeCompare(b[0], undefined, { sensitivity: "base" })); K.table(`Round ${r}: find your name`, c.S.name + "  |  by last name", "p", [["Name", 170], ["Board", 44, "center"], ["Color", 48, "center"], ["Plays", 150], ["Division", 100]], L, 19, 11); },
  pairings(K, c) { const T = c.T, r = T.round; T.divs.forEach(d => { const R = d.rounds[r - 1], n = R.boards.length, rh = n > 26 ? 21 : n > 18 ? 25 : 31; K.table(`${d.name}: round ${r} pairings`, `${c.S.name}  |  White moves first.${R.bye ? "  |  Bye (free win): " + E.name(d, R.bye) : ""}${(R.hbyes || []).length ? "  |  Asked for a bye: " + R.hbyes.map(id => E.name(d, id)).join(", ") : ""}`, "p", [["Board", 48, "center"], ["White", 210], ["Black", 210]], R.boards.map(x => [String(x.b), E.name(d, x.w), E.name(d, x.k)]), rh, n > 26 ? 13 : n > 18 ? 15 : 18); }); },
  sheets(K, c) { const T = c.T, r = T.round; T.divs.forEach(d => { const R = d.rounds[r - 1]; K.table(`${d.name}: round ${r} results`, `Circle who won.  Bye: ${R.bye ? E.name(d, R.bye) : "none"}   |   Arbiter: ____________________`, "p", [["Bd", 30, "center"], ["White", 170], ["Black", 170], ["White won     Draw     Black won", 170, "center"]], R.boards.map(x => [String(x.b), E.name(d, x.w), E.name(d, x.k), x.r ? (x.r === "W" ? "White won" : x.r === "B" ? "Black won" : "Draw") : "W            D            B"]), 27, 12, [], true); }); },
  standings(K, c) { const T = c.T; T.divs.forEach(d => { const { St, ord, tie, lab } = standings(T, d, false); K.table(`${d.name}: standings`, `${c.S.name}  |  Round ${T.round} of ${T.rounds}, results so far${T.round === T.rounds && c.S.hideLast && !c.doc.reveal ? "  |  KEEP PRIVATE until the awards" : ""}`, "p", [["Place", 42, "center"], ["Player", 190], ["Points", 46, "center"], ["Buchholz", 54, "center"], ["Wins", 40, "center"], ["School", 140]], ord.map((id, j) => [lab ? String(lab[j]) : (tie[j] ? "T" : "") + (j + 1), E.name(d, id), half(St[id].pts), half(St[id].bch), String(St[id].wins), d.players[id].school || ""]), 19, 10.5, [], true); }); },
  chart(K, c) { const R = (c.T || c.S).rounds, sc = (c.T || c.S).scoring; c.groups.forEach(g => { const L = g.list.slice().sort(byLast); K.table(`${g.name}: score chart`, `To fill in: circle the color (W or B), write who they played, then the points (win ${half(sc.win)}, draw ${half(sc.draw)}, loss ${half(sc.loss || 0)}).  Next round: pair equal totals, never the same two twice.`, "l", [["No.", 26, "center"], ["Player", 122], ["Gr", 24, "center"], ...Array.from({ length: R }, (_, i) => ["Round " + (i + 1), 98]), ["Total", 40, "center"]], L.map((p, i) => [String(i + 1), FL(p), p.grade == null || p.grade === "" ? "" : gr(p.grade), ...Array.from({ length: R }, (_, j) => c.T && c.past(p.id, j) || "W   B                                   "), ""]), 21, 9, Array.from({ length: R }, (_, j) => j + 3)); }); },
  blank(K, c) { const R = (c.T || c.S).rounds, from = c.T ? c.T.round + 1 : 1; c.groups.forEach(g => { const n = Math.floor(g.list.length / 2) + 2; for (let r = from; r <= R; r++) K.table(`${g.name}: round ${r}`, "Circle who won.   Bye (free win): ______________________________", "p", [["Board", 40, "center"], ["White", 180], ["Black", 180], ["Result", 130, "center"]], Array(n).fill(["", "", "", "W          D          B"]), n * 20 <= 278 ? Math.min(28, Math.floor(278 / n)) : 28, 12, [], true); }); }
};
function context(doc, o) {
  const S = doc.setup, T = doc.T, live = !T && S.players.some(p => p.here) ? S.players.filter(p => p.here) : S.players;
  const g = T ? T.divs.map(d => ({ name: d.name, list: Object.values(d.players) })) : groups(S, live).g.filter(x => x.list.length), of = {}; g.forEach(x => x.list.forEach(p => { of[p.id] = x.name; })); if (!T) groups(S, S.players).g.forEach(x => x.list.forEach(p => { of[p.id] = x.name; }));
  const ini = T ? names(T).ini : {}, num = {}; g.forEach(x => x.list.slice().sort(byLast).forEach((p, i) => { num[p.id] = i + 1; }));
  return { doc, S, T, ...o, host: hostLine(S), players: S.players, groups: g, divOf: p => of[p.id] || "", boards: T ? Math.max(0, ...T.divs.flatMap(d => d.rounds.flatMap(R => R.boards.map(x => x.b)))) : g.reduce((a, x) => a + Math.floor(x.list.length / 2) + 1, 0),
    past(id, j) { const d = T.divs.find(q => q.players[id]), R = d && d.rounds[j]; if (!R) return ""; if (R.bye === id) return `bye, ${half((T.scoring || S.scoring).bye)} pt`; const x = R.boards.find(b => b.w === id || b.k === id); if (!x || !x.r) return ""; const w = x.w === id; return `${w ? "W" : "B"} vs ${ini[w ? x.k : x.w]}: ${x.r === "D" ? "draw" : (x.r === "W") === w ? "won" : "lost"}`; } };
}
export async function makePdf(doc, ids, o) {
  const PDF = await loadPdf(); PCS = PCS || await (await fetch("data/pieces.json")).json(); FONT = FONT || Object.fromEntries(Object.entries(await (await fetch("vendor/dejavu.json")).json())); const K = kit(PDF, { style: "winter", card: "flat", copies: true, places: PLACES.slice(0, 2), dirs: ["right", "left"], ...o.look }), c = context(doc, o), all = SETS.flatMap(s => s[1]); let n = 0;
  for (const [id, , , round] of all) { if (!ids.includes(id) || round && !c.T || ["checkin", "groups", "chart", "blank"].includes(id) && !c.groups.length && !c.players.length) continue; for (let i = 0; i < (K.look.copies && COPIES[id] || 1); i++) PAPERS[id](K, c); n++; }
  if (!n) throw new Error("Nothing to print yet: add players or pair round 1 first."); return K.d.output("blob");
}
const fname = (doc, ids) => { const a = SETS.flatMap(s => s[1]).filter(x => ids.includes(x[0])); return (safe(doc.setup.name) + " " + (a.length === 1 ? a[0][1].toLowerCase() : PRE.every(x => ids.includes(x)) ? "print before the day" : "papers")).replace(/[^\w -]+/g, "").trim() + ".pdf"; };
function download(b, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
export async function save(doc, ids, o) { download(await makePdf(doc, ids, o), fname(doc, ids)); toast("PDF saved to your downloads"); }
// the phone's own share sheet: pick Gmail or Mail and send it to yourself
export async function share(doc, ids, o) {
  const name = fname(doc, ids), b = await makePdf(doc, ids, o), f = new File([b], name, { type: "application/pdf" });
  if (!navigator.canShare || !navigator.canShare({ files: [f] })) { download(b, name); return toast("This browser can't share files, so the PDF was saved. Attach it to an email."); }
  try { await navigator.share({ files: [f], title: name }); } catch (e) { if (e.name !== "AbortError") { download(b, name); toast("Sharing didn't open, so the PDF was saved instead"); } }
}
// small pictures of every page
// one page, full screen: swipe or use the arrows, tap the page to zoom
function full(pdf, n) {
  const o = document.createElement("div"); o.id = "pvfull"; o.innerHTML = `<div class="pg"><canvas></canvas></div><div class="pvbar"><button data-d="-1" aria-label="Page before">◀</button><span></span><button data-d="1" aria-label="Next page">▶</button><button data-x>✕ Close</button></div>`; document.body.append(o);
  const pg = o.querySelector(".pg"), c = o.querySelector("canvas"), D = Math.min(3, window.devicePixelRatio || 1); let z = false, job = 0, sx = null;
  const draw = async () => { const me = ++job, p = await pdf.getPage(n), v0 = p.getViewport({ scale: 1 }), fit = Math.min((pg.clientWidth - 12) / v0.width, (pg.clientHeight - 12) / v0.height), k = z ? Math.max(fit * 2.4, 1.4) : fit, v = p.getViewport({ scale: k * D }), t = document.createElement("canvas"); t.width = v.width; t.height = v.height; await p.render({ canvasContext: t.getContext("2d"), viewport: v }).promise; if (me !== job) return; c.width = v.width; c.height = v.height; c.getContext("2d").drawImage(t, 0, 0); c.style.width = v.width / D + "px"; c.style.height = v.height / D + "px"; o.querySelector("span").textContent = `${n} of ${pdf.numPages}`; };
  const go = d => { const m = n + d; if (m < 1 || m > pdf.numPages) return; n = m; z = false; pg.scrollTo(0, 0); draw(); }, close = () => { removeEventListener("keydown", key); removeEventListener("resize", draw); o.remove(); }, key = e => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
  o.querySelectorAll("[data-d]").forEach(b => b.onclick = () => go(+b.dataset.d)); o.querySelector("[data-x]").onclick = close; addEventListener("keydown", key); addEventListener("resize", draw);
  c.onclick = () => { z = !z; draw(); }; pg.addEventListener("touchstart", e => { sx = e.touches.length === 1 && !z ? e.touches[0].clientX : null; }, { passive: true }); pg.addEventListener("touchend", e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); }); draw();
}
let turn = 0;
export async function preview(doc, ids, o, el, max = 60) {
  const me = ++turn; el.classList.add("busy"); const b = await makePdf(doc, ids, o), lib = await loadPdfjs(), pdf = await lib.getDocument({ data: await b.arrayBuffer() }).promise; if (me !== turn) return;
  const note = document.createElement("p"); note.className = "mute"; note.textContent = `Tap a page to see it full screen. ${pdf.numPages} page${pdf.numPages === 1 ? "" : "s"}${pdf.numPages > max ? `, first ${max} shown` : ""}. Changes above show here by themselves.`; const out = [note];
  for (let i = 1; i <= Math.min(max, pdf.numPages); i++) { const pg = await pdf.getPage(i), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 490 / Math.max(v0.width, v0.height) }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height; await pg.render({ canvasContext: c.getContext("2d"), viewport: v }).promise; if (me !== turn) return; c.tabIndex = 0; c.onclick = () => full(pdf, i); out.push(c); }
  el.replaceChildren(...out); el.classList.remove("busy");
}
// prints the same PDF, page by page
export async function print(doc, ids, o) {
  const b = await makePdf(doc, ids, o), lib = await loadPdfjs(), pdf = await lib.getDocument({ data: await b.arrayBuffer() }).promise;
  let p = document.getElementById("paper"); if (!p) { p = document.createElement("div"); p.id = "paper"; document.body.append(p); } p.innerHTML = "";
  for (let i = 1; i <= pdf.numPages; i++) { const pg = await pdf.getPage(i), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 2, rotation: v0.width > v0.height ? 90 : 0 }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height; await pg.render({ canvasContext: c.getContext("2d"), viewport: v }).promise; const im = new Image(); im.src = c.toDataURL("image/png"); await im.decode().catch(() => {}); p.append(im); }
  document.body.classList.add("paper"); addEventListener("afterprint", () => { document.body.classList.remove("paper"); p.innerHTML = ""; }, { once: true }); window.print();
}
