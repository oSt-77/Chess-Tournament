// Everything you can print: signs, QR codes, sheets for the day and the no-internet pack. One PDF, made on the device.
import E from "./engine.js";
import { half, gr, toast } from "./ui.js";
import { groups, standings, hostLine } from "./model.js";
import { loadPdfjs } from "./parse.js";

// [id, name, what it is, needs round 1?]
export const SETS = [
  ["Before the event", [["welcome", "Welcome sign", "Name, host and Check in here"], ["parents", "Parents' QR sign", "Scan for pairings and results"], ["checkin", "Check-in list", "By last name, with boxes to tick"], ["groups", "Group lists", "Who is in which division, to hang up"], ["rules", "How it works sheet", "Points, byes, ties and rules on one page"], ["boards", "Board numbers", "Four per page, to cut out"], ["arbqr", "Arbiter QR card", "Staff only: opens the results page"], ["emcee", "Emcee script", "With your details filled in"]]],
  ["During the event", [["find", "Find your name", "This round, by name: board and color", 1], ["sheets", "Result sheets", "This round, by board: circle who won", 1], ["standings", "Standings", "After the finished rounds", 1]]],
  ["No-internet pack", [["chart", "Score charts", "Every player, every round, to fill in by hand"], ["blank", "Blank pairing sheets", "One per division and round"]]]
];
export const PACK = ["checkin", "find", "sheets", "standings", "chart", "blank"];
const INK = [19, 22, 24], MUTE = [95, 100, 105], GOLD = [217, 169, 47], FELT = [31, 77, 58], CREAM = [246, 242, 231], LINE = [170, 175, 178], WHITE = [255, 255, 255];
// the Chess Cove knight as straight lines, so it prints sharp at any size (512 x 512 drawing)
const KN = "M254.2 70.6 L239.4 120.3 L202.6 142.4 L175.0 182.9 L112.5 254.6 L99.6 285.9 L110.6 313.5 L136.4 322.7 L158.5 309.8 L173.2 317.2 L224.7 293.3 L250.5 295.1 L237.6 324.6 L191.6 368.7 L171.4 407.4 L364.6 407.4 L379.3 363.2 L406.9 344.8 L390.3 309.8 L417.9 282.2 L395.8 249.1 L410.6 214.2 L379.3 190.2 L384.8 155.3 L342.5 140.6 L337.0 109.3 L307.5 116.6 L296.5 76.2 L274.4 109.3 ZM156.6 418.4 L377.4 418.4 L388.5 442.3 L145.6 442.3 ZM132.7 453.4 L401.4 453.4 L410.6 481.0 L123.5 481.0 Z";
const CUT = "M176.9 205.0 L230.2 173.7 L222.9 195.8 L202.6 208.6 ZM116.2 276.7 L136.4 263.8 L131.8 279.5 ZM105.1 306.2 L167.7 284.1 L156.6 298.8 L136.4 302.5 ZM311.2 133.2 L331.4 159.0 L373.8 168.2 L325.9 171.8 ZM316.7 184.7 L342.5 205.0 L397.7 219.7 L335.1 217.8 ZM316.7 234.4 L344.3 258.3 L403.2 282.2 L333.3 273.0 ZM307.5 284.1 L335.1 313.5 L390.3 341.1 L322.2 326.4 ZM289.1 331.9 L316.7 361.4 L366.4 374.2 L302.0 370.6 Z";
const safe = t => String(t ?? "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u2026/g, "...").replace(/[\u2013\u2014]/g, "-").replace(/[^\x00-\xff]/g, c => c.normalize("NFD").replace(/[^\x00-\xff]/g, ""));
let lib = null;
const loadPdf = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/jspdf.js"; s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => { lib = null; no(new Error("Couldn't load the PDF maker. Open the app once with internet, then it works offline too.")); }; document.head.append(s); }));

// ---------- drawing helpers ----------
function kit(PDF) {
  const d = new PDF({ unit: "pt", format: "letter" }); let started = false, W = 612, H = 792;
  const K = {
    d, get W() { return W; }, get H() { return H; },
    page(o = "p") { if (started) d.addPage("letter", o); else if (o === "l") { d.addPage("letter", "l"); d.deletePage(1); } started = true; K.last = null; W = o === "l" ? 792 : 612; H = o === "l" ? 612 : 792; },
    font(size, bold, color = INK) { d.setFont("helvetica", bold === "i" ? "italic" : bold ? "bold" : "normal"); d.setFontSize(size); d.setTextColor(...color); },
    text(t, x, y, size, bold, color, align = "left") { K.font(size, bold, color); d.text(safe(t), x, y, { align }); },
    fit(t, max, size, bold = 1) { K.font(size, bold); while (size > 7 && d.getTextWidth(safe(t)) > max) d.setFontSize(--size); return size; },
    wrap(t, w, size, bold) { K.font(size, bold); return d.splitTextToSize(safe(t), w); },
    box(x, y, w, h, fill, r = 0) { d.setFillColor(...fill); r ? d.roundedRect(x, y, w, h, r, r, "F") : d.rect(x, y, w, h, "F"); },
    poly(path, x, y, s, fill, flip) { d.setFillColor(...fill); path.split("M").filter(p => p.trim()).forEach(p => { const P = p.match(/-?[\d.]+/g).map(Number), pt = []; for (let i = 0; i < P.length; i += 2) pt.push([x + (flip ? 512 - P[i] : P[i]) * s, y + P[i + 1] * s]); d.lines(pt.slice(1).map((q, i) => [q[0] - pt[i][0], q[1] - pt[i][1]]), pt[0][0], pt[0][1], [1, 1], "F", true); }); },
    knight(x, y, size, ink = INK, cut = WHITE, flip) { K.poly(KN, x, y, size / 512, ink, flip); K.poly(CUT, x, y, size / 512, cut, flip); },
    qr(url, x, y, size) { const q = window.qrcode(0, "M"); q.addData(url); q.make(); const n = q.getModuleCount(), s = size / (n + 4); K.box(x, y, size, size, WHITE); d.setFillColor(0, 0, 0); for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d.rect(x + (c + 2) * s, y + (r + 2) * s, s + .15, s + .15, "F"); },
    checks(y, sq = 18) { for (let i = 0; i * sq < W; i++) K.box(i * sq, y, sq, sq, i % 2 ? CREAM : INK); },
    head(title, sub) { K.text(title, 40, 52, K.fit(title, W - 80, 20), 1); K.text(sub, 40, 68, 9.5, 0, MUTE); return 84; },
    // cols: [label, width, align]; rows: arrays of text; starts a new page when full
    table(title, sub, o, cols, rows, rh = 19, size = 10.5, gray = [], flow = false) {
      let y = 0; const tot = cols.reduce((a, c) => a + c[1], 0);
      const top = more => { const at = K.last && K.last.y + 26, fits = flow && !more && K.last && K.last.flow && at + 84 - 32 + 18 + rows.length * rh < H - 34; if (fits) { const t = at - 32; K.text(title, 40, t + 52, K.fit(title, W - 80, 20), 1); K.text(sub, 40, t + 68, 9.5, 0, MUTE); y = t + 84; } else { K.page(o); y = K.head(title + (more ? " (continued)" : ""), sub); } const k = (W - 80) / tot; let x = 40; K.box(40, y, W - 80, 18, FELT); cols.forEach(c => { const w = c[1] * k; K.text(c[0], c[2] === "center" ? x + w / 2 : x + 5, y + 12.5, 9, 1, WHITE, c[2]); x += w; }); y += 18; };
      top(false);
      rows.forEach((r, ri) => {
        if (y + rh > H - 34) top(true);
        const k = (W - 80) / tot; let x = 40; if (ri % 2) K.box(40, y, W - 80, rh, [243, 245, 244]); d.setDrawColor(...LINE); d.setLineWidth(.5);
        cols.forEach((c, i) => { const w = c[1] * k; d.rect(x, y, w, rh); if (r[i] !== "" && r[i] != null) { const s = K.fit(r[i], w - 8, size, 0); K.text(r[i], c[2] === "center" ? x + w / 2 : x + 5, y + rh / 2 + s * .35, s, 0, gray.includes(i) && /^\//.test(r[i]) ? LINE : INK, c[2]); } x += w; });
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
    K.page("l"); const { W, H } = K, mid = W / 2; K.checks(0); K.checks(H - 18);
    K.knight(14, 190, 232, INK, WHITE, true); K.knight(W - 246, 190, 232, GOLD, WHITE);
    const host = c.host; if (host) K.text(host, mid, 64, K.fit(host, W - 120, 15, 0), 0, MUTE, "center");
    K.text("Welcome to the", mid, 168, 28, 1, FELT, "center");
    const n = c.S.name.toUpperCase(), L = K.wrap(n, 360, 54, 1).slice(0, 3), s = L.length > 2 ? 38 : L.length > 1 ? 46 : K.fit(n, 360, 60); let y = 168 + s + 12; (L.length > 2 ? K.wrap(n, 360, 38, 1).slice(0, 4) : L).forEach(t => { K.text(t, mid, y, K.fit(t, 360, s), 1, INK, "center"); y += s * 1.06; });
    K.box(mid - 150, H - 176, 300, 58, GOLD, 29); K.text("CHECK IN HERE", mid, H - 139, 27, 1, INK, "center");
    const w = [c.S.date, c.S.start && "Round 1 at " + c.S.start, c.S.venue].filter(Boolean).join("   |   "); if (w) K.text(w, mid, H - 88, K.fit(w, W - 120, 14, 0), 0, MUTE, "center");
  },
  parents(K, c) {
    K.page(); const mid = K.W / 2; K.checks(0); K.checks(K.H - 18); K.text("Parents and players", mid, 96, 38, 1, INK, "center"); K.text("Pairings, results and standings on your phone", mid, 126, 17, 0, MUTE, "center");
    K.qr(c.viewerUrl, mid - 185, 152, 370); K.text("Point your camera here", mid, 560, 26, 1, FELT, "center");
    ["1. Open Standings and tap your child's name", "2. Tap Follow to keep them at the top", "3. The page updates by itself, all day"].forEach((t, i) => K.text(t, mid - 165, 604 + i * 28, 17, 0, INK)); K.text(c.S.name, mid, K.H - 44, 12, 0, MUTE, "center");
  },
  arbqr(K, c) {
    K.page(); const mid = K.W / 2; if (!c.arbUrl) { K.text("No arbiter link on this device", mid, 200, 20, 1, INK, "center"); return; }
    K.text("STAFF ONLY", mid, 84, 16, 1, GOLD, "center"); K.text("Arbiters: enter results here", mid, 122, 30, 1, INK, "center"); K.qr(c.arbUrl, mid - 165, 150, 330);
    ["1. Scan, then type your name", "2. Pick your division", "3. Tap who won as games finish"].forEach((t, i) => K.text(t, mid - 120, 530 + i * 28, 17, 0, INK)); K.text("Anyone with this code can enter results. Don't hang it up; show it to your arbiters.", mid, 640, 11, 0, MUTE, "center");
  },
  checkin(K, c) { const L = c.players.slice().sort(byLast); K.table("Check-in list", `${c.S.name}  |  ${L.length} players`, "p", [["Here", 34, "center"], ["Name", 190], ["Grade", 42, "center"], ["Division", 110], ["School", 150]], L.map(p => ["[   ]", LF(p), p.grade == null || p.grade === "" ? "?" : gr(p.grade), c.divOf(p), p.school || ""]).concat(Array(Math.min(6, (35 - L.length % 35) % 35)).fill(["[   ]", "", "", "", ""]))); },
  groups(K, c) { c.groups.forEach(g => { const L = g.list.slice().sort((a, b) => a.first.localeCompare(b.first)), n = L.length, two = n > 30, rows = two ? Array.from({ length: Math.ceil(n / 2) }, (_, i) => [L[i], L[i + Math.ceil(n / 2)]]) : L.map(p => [p]); K.table(g.name, `${c.S.name}  |  ${n} players  |  Not here, or wrong group? Go to the check-in table.`, "p", two ? [["Player", 1], ["Player", 1]] : [["Player", 1]], rows.map(r => r.map(p => p ? FL(p) : "")), two ? 21 : 21, 13); }); },
  rules(K, c) {
    K.page(); const S = c.S, sc = (c.T || S).scoring, x = 46, w = K.W - 92; K.box(0, 0, K.W, 92, INK); K.text("How the tournament works", x, 48, 25, 1, WHITE); K.text(S.name, x, 70, 12, 0, GOLD);
    const TB = { h2h: "Head-to-head: if exactly two players tied and they played each other, the winner is ahead.", buchholz: "Buchholz: add up the points of everyone you played. Tougher opponents place you higher.", median: "Median Buchholz: Buchholz without your best and worst opponent.", wins: "Most wins.", sb: "Sonneborn-Berger: points of the opponents you beat, plus half the points of those you drew." };
    let y = 122; [["Nobody is knocked out", [`Everyone plays all ${(c.T || S).rounds} rounds. Each round you play someone with about the same score.`]], ["Points", [`Win ${half(sc.win)}, draw ${half(sc.draw)}, loss ${half(sc.loss || 0)}. A bye (sitting out when a group has an odd number) is worth ${half(sc.bye)}. Nobody gets two.`]], ["Coming late or leaving early", [`Tell a coach ahead of time: a missed round is then worth ${half(sc.hbye)}. Without notice it is 0.`]], ["During a game", ["Touch move: if you touch a piece, you move it.", "Need help, or finished? Raise your hand and keep it up. A coach comes to you.", "Parents and friends can't help during a game."]], ["Time", [`Each round has about ${S.roundMin} minutes on the TV timer. Games still going then finish on a clock.`]], ["How ties are broken", ["Points come first. With the same points:"].concat((c.T || S).tiebreaks.filter(t => t[1]).map((t, i) => `${i + 1}. ${TB[t[0]] || t[0]}`))], ...(S.hideLast ? [["The last round is a surprise", ["Last-round results stay hidden until the awards, so everyone hears the winners together."]]] : [])].forEach(([h, L]) => {
      K.text(h, x, y, 16, 1, FELT); y += 19; L.forEach(t => K.wrap(t, w - 10, 12.5).forEach(l => { K.text(l, x + 8, y, 12.5, 0, INK); y += 16.5; })); y += 12; });
    K.qr(c.viewerUrl, K.W - 46 - 96, K.H - 130, 96); K.text("All of this is also on the parents' page:", x, K.H - 70, 11, 0, MUTE);
  },
  boards(K, c) { const n = Math.max(4, c.boards); for (let i = 0; i < n; i += 4) { K.page("l"); const { W, H } = K, w = W / 2, h = H / 2; K.d.setDrawColor(...LINE); K.d.setLineDashPattern([4, 4], 0); K.d.line(w, 0, w, H); K.d.line(0, h, W, h); K.d.setLineDashPattern([], 0); for (let j = 0; j < 4 && i + j < n; j++) { const x = (j % 2) * w, y = Math.floor(j / 2) * h; K.text("BOARD", x + w / 2, y + 66, 20, 1, MUTE, "center"); K.text(String(i + j + 1), x + w / 2, y + 226, 170, 1, INK, "center"); K.knight(x + 18, y + h - 84, 66, GOLD, WHITE); } } },
  emcee(K, c) {
    const b = c.book, d = K.d, M = 46; let y = M; const room = h => { if (y + h > K.H - M) { K.page(); y = M; } }, put = (t, size, style, color, gap, ind = 0) => { K.wrap(t, K.W - 2 * M - ind, size, style).forEach(l => { room(size * 1.3); K.text(l, M + ind, y + size, size, style, color); y += size * 1.3; }); y += gap; };
    b.parts.forEach((p, i) => { K.page(); y = M; if (!i) { put(b.title, 22, 1, INK, 2); put(b.sub, 11, 0, MUTE, 12); } K.box(M, y, K.W - 2 * M, 26, FELT); K.text(p.name, M + 10, y + 18, 14, 1, WHITE); y += 40;
      p.cards.forEach(k => { room(110); put(k.t, 17, 1, FELT, 0); put(k.w, 10.5, "i", MUTE, 6); k.pts.forEach(([h, ...r]) => { room(36 + r.length * 30); put(h, 13.5, 1, INK, 1); r.forEach(t => put(t.replace(/^Or: /, "Or:  "), 12, /^Or: /.test(t) ? "i" : 0, [45, 50, 55], 1, 12)); y += 7; }); y += 12; }); });
  },
  find(K, c) { const T = c.T, r = T.round, L = []; T.divs.forEach(d => { const R = d.rounds[r - 1]; R.boards.forEach(x => [[x.w, "White", x.k], [x.k, "Black", x.w]].forEach(([id, col, o]) => L.push([LF(d.players[id]), String(x.b), col, E.name(d, o), d.name]))); if (R.bye) L.push([LF(d.players[R.bye]), "Bye", "", "Free win this round", d.name]); (R.hbyes || []).forEach(id => L.push([LF(d.players[id]), "Bye", "", "Asked ahead", d.name])); }); L.sort((a, b) => a[0].localeCompare(b[0], undefined, { sensitivity: "base" })); K.table(`Round ${r}: find your name`, c.S.name + "  |  by last name", "p", [["Name", 170], ["Board", 44, "center"], ["Color", 48, "center"], ["Plays", 150], ["Division", 100]], L, 19, 11); },
  sheets(K, c) { const T = c.T, r = T.round; T.divs.forEach(d => { const R = d.rounds[r - 1]; K.table(`${d.name}: round ${r} results`, `Circle who won.  Bye: ${R.bye ? E.name(d, R.bye) : "none"}   |   Arbiter: ____________________`, "p", [["Bd", 30, "center"], ["White", 170], ["Black", 170], ["White won     Draw     Black won", 170, "center"]], R.boards.map(x => [String(x.b), E.name(d, x.w), E.name(d, x.k), x.r ? (x.r === "W" ? "White won" : x.r === "B" ? "Black won" : "Draw") : "W            D            B"]), 27, 12, [], true); }); },
  standings(K, c) { const T = c.T; T.divs.forEach(d => { const { St, ord, tie, lab } = standings(T, d, false); K.table(`${d.name}: standings`, `${c.S.name}  |  Round ${T.round} of ${T.rounds}, results so far${T.round === T.rounds && c.S.hideLast && !c.doc.reveal ? "  |  KEEP PRIVATE until the awards" : ""}`, "p", [["Place", 42, "center"], ["Player", 190], ["Points", 46, "center"], ["Buchholz", 54, "center"], ["Wins", 40, "center"], ["School", 140]], ord.map((id, j) => [lab ? String(lab[j]) : (tie[j] ? "T" : "") + (j + 1), E.name(d, id), half(St[id].pts), half(St[id].bch), String(St[id].wins), d.players[id].school || ""]), 19, 10.5, [], true); }); },
  chart(K, c) { const R = (c.T || c.S).rounds; c.groups.forEach(g => { const L = g.list.slice().sort(byLast); K.table(`${g.name}: score chart`, "Each round write the opponent's number, your color (W or B) and the result (1, ½, 0). Pair equal totals, never the same two twice, keep siblings apart, alternate colors.", "l", [["#", 24, "center"], ["Player", 150], ["Gr", 26, "center"], ...Array.from({ length: R }, (_, i) => ["Round " + (i + 1), 86, "center"]), ["Total", 44, "center"]], L.map((p, i) => [String(i + 1), FL(p), p.grade == null || p.grade === "" ? "" : gr(p.grade), ...Array.from({ length: R }, (_, j) => c.T && c.past(p.id, j) || "/          /"), ""]), 21, 9.5, Array.from({ length: R }, (_, j) => j + 3)); }); },
  blank(K, c) { const R = (c.T || c.S).rounds, from = c.T ? c.T.round + 1 : 1; c.groups.forEach(g => { const n = Math.floor(g.list.length / 2) + 2; for (let r = from; r <= R; r++) K.table(`${g.name}: round ${r}`, "Circle who won.   Bye (free win): ______________________________", "p", [["Board", 40, "center"], ["White", 180], ["Black", 180], ["Result", 130, "center"]], Array(n).fill(["", "", "", "W          D          B"]), 28, 12, [], true); }); }
};
function context(doc, o) {
  const S = doc.setup, T = doc.T, live = !T && S.players.some(p => p.here) ? S.players.filter(p => p.here) : S.players;
  const g = T ? T.divs.map(d => ({ name: d.name, list: Object.values(d.players) })) : groups(S, live).g.filter(x => x.list.length), of = {}; g.forEach(x => x.list.forEach(p => { of[p.id] = x.name; })); if (!T) groups(S, S.players).g.forEach(x => x.list.forEach(p => { of[p.id] = x.name; }));
  const num = {}; g.forEach(x => x.list.slice().sort(byLast).forEach((p, i) => { num[p.id] = i + 1; }));
  return { doc, S, T, ...o, host: hostLine(S), players: S.players, groups: g, divOf: p => of[p.id] || "", boards: T ? Math.max(0, ...T.divs.flatMap(d => d.rounds.flatMap(R => R.boards.map(x => x.b)))) : g.reduce((a, x) => a + Math.floor(x.list.length / 2) + 1, 0),
    past(id, j) { const d = T.divs.find(q => q.players[id]), R = d && d.rounds[j]; if (!R) return ""; if (R.bye === id) return `bye / ${half((T.scoring || S.scoring).bye)}`; const x = R.boards.find(b => b.w === id || b.k === id); if (!x || !x.r) return ""; const w = x.w === id; return `${num[w ? x.k : x.w]} / ${w ? "W" : "B"} / ${x.r === "D" ? "½" : (x.r === "W") === w ? "1" : "0"}`; } };
}
export async function makePdf(doc, ids, o) {
  const PDF = await loadPdf(), K = kit(PDF), c = context(doc, o), all = SETS.flatMap(s => s[1]); let n = 0;
  for (const [id, , , round] of all) { if (!ids.includes(id) || round && !c.T || ["checkin", "groups", "chart", "blank"].includes(id) && !c.groups.length && !c.players.length) continue; PAPERS[id](K, c); n++; }
  if (!n) throw new Error("Nothing to print yet: add players or pair round 1 first."); return K.d.output("blob");
}
const fname = (doc, ids) => { const a = SETS.flatMap(s => s[1]).filter(x => ids.includes(x[0])); return (safe(doc.setup.name) + " " + (a.length === 1 ? a[0][1].toLowerCase() : "papers")).replace(/[^\w -]+/g, "").trim() + ".pdf"; };
function download(b, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
export async function save(doc, ids, o) { download(await makePdf(doc, ids, o), fname(doc, ids)); toast("PDF saved to your downloads"); }
// the phone's own share sheet: pick Gmail or Mail and send it to yourself
export async function share(doc, ids, o) {
  const name = fname(doc, ids), b = await makePdf(doc, ids, o), f = new File([b], name, { type: "application/pdf" });
  if (!navigator.canShare || !navigator.canShare({ files: [f] })) { download(b, name); return toast("This browser can't share files, so the PDF was saved. Attach it to an email."); }
  try { await navigator.share({ files: [f], title: name }); } catch (e) { if (e.name !== "AbortError") { download(b, name); toast("Sharing didn't open, so the PDF was saved instead"); } }
}
// prints the same PDF, page by page
export async function print(doc, ids, o) {
  const b = await makePdf(doc, ids, o), lib = await loadPdfjs(), pdf = await lib.getDocument({ data: await b.arrayBuffer() }).promise;
  let p = document.getElementById("paper"); if (!p) { p = document.createElement("div"); p.id = "paper"; document.body.append(p); } p.innerHTML = "";
  for (let i = 1; i <= pdf.numPages; i++) { const pg = await pdf.getPage(i), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 2, rotation: v0.width > v0.height ? 90 : 0 }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height; await pg.render({ canvasContext: c.getContext("2d"), viewport: v }).promise; const im = new Image(); im.src = c.toDataURL("image/png"); await im.decode().catch(() => {}); p.append(im); }
  document.body.classList.add("paper"); addEventListener("afterprint", () => { document.body.classList.remove("paper"); p.innerHTML = ""; }, { once: true }); window.print();
}
