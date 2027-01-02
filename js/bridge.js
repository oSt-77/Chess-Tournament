// Turns the app's tournament into the data the TV board (board.html) and the results page (results.html) expect,
// and gives the board page a small "database" that is really the app's own sync.
import E from "./engine.js";
import { groups, standings, lastLocked, hostLine } from "./model.js";

const num = x => { x = +x; return x % 1 ? String(Math.round(x * 100) / 100) : String(x); };
const noSchool = s => !s || /^(n\/a|home ?school(ed)?)$/i.test(s.trim());

// ---------- names: full (unique) for the TV and staff, first name + last initial for families ----------
export function names(T) {
  const all = T.divs.flatMap(d => Object.values(d.players)), full = {}, ini = {}, cf = {};
  const fl = p => `${p.first} ${p.last || ""}`.trim(), il = (p, k = 1) => p.last ? `${p.first} ${p.last.slice(0, k)}.` : p.first, same = (p, k) => all.filter(q => il(q, k).toLowerCase() === il(p, k).toLowerCase());
  all.forEach(p => { cf[fl(p).toLowerCase()] = (cf[fl(p).toLowerCase()] || 0) + 1; });
  const n = {};
  all.forEach(p => { const k = fl(p).toLowerCase(); full[p.id] = cf[k] > 1 ? `${fl(p)} (${n[k] = (n[k] || 0) + 1})` : fl(p); 
    // two "Jade P."? add one more letter (Jade Pa., Jade Pe.), at most 3, otherwise a number. Never the whole last name: this page is public.
    const len = [1, 2, 3].find(j => same(p, j).length === 1 && (j === 1 || same(p, 1).every(q => (q.last || "").length > j))); ini[p.id] = len ? il(p, len) : `${il(p)} (${same(p, 1).indexOf(p) + 1})`; });
  return { full, ini };
}
// before round 1 there is no tournament object yet: show the planned groups
function lobby(doc) {
  const S = doc.setup;
  return { name: S.name, rounds: S.rounds, round: 0, scoring: S.scoring, rules: S.rules, tiebreaks: S.tiebreaks, divs: groups(S, S.players).g.filter(x => x.list.length).map(x => ({ name: x.name, players: Object.fromEntries(x.list.map(p => [p.id, p])), rounds: [] })) };
}
const upTo = (T, d, n) => [{ ...T, round: n }, { ...d, rounds: d.rounds.slice(0, n) }];
const gone = (p, n) => p.withdrawnFrom && p.withdrawnFrom <= n;

// one division's rows, only players who are still in or have played
function rows(T, d, n) {
  const [TT, dd] = upTo(T, d, n), St = E.stats(TT, dd), P = E.places(TT, dd, St);
  const keep = P.filter(r => !gone(d.players[r.id], T.round) || St[r.id].g.length);
  return keep.map(r => ({ ...r, s: St[r.id], p: d.players[r.id] }));
}
function games(T, d, id, n) {
  const SC = E.sc(T), out = []; let run = 0;
  d.rounds.slice(0, n).forEach((R, i) => {
    const x = R.boards.find(b => b.w === id || b.k === id);
    if (x && x.r) { const w = x.w === id, p = x.r === "D" ? SC.draw : (x.r === "W") === w ? SC.win : SC.loss; run += p; out.push({ r: i + 1, opp: w ? x.k : x.w, c: w ? "W" : "B", p, res: x.r === "D" ? "Draw" : (x.r === "W") === w ? "Win" : "Loss", run }); }
    else if (R.bye === id) { run += SC.bye; out.push({ r: i + 1, opp: null, c: "-", p: SC.bye, res: "Bye", run, bye: 1 }); }
    else if ((R.hbyes || []).includes(id)) { run += SC.hbye; out.push({ r: i + 1, opp: null, c: "-", p: SC.hbye, res: SC.hbye === .5 ? "½ bye" : num(SC.hbye) + "-pt bye", run, half: 1 }); }
  });
  return out;
}

// bye players from two divisions can play a friendly, unscored game at a spare board
function friendly(T) {
  const out = {}; if (!T.round) return out;
  const by = T.divs.map(d => { const R = d.rounds[T.round - 1]; return R && R.bye ? d.players[R.bye] : null; }).filter(Boolean);
  const busy = new Set(T.divs.flatMap(d => (d.rounds[T.round - 1] || { boards: [] }).boards.map(x => x.b)));
  let b = 1; const spare = () => { while (busy.has(b)) b++; busy.add(b); return b; };
  const left = by.slice();
  while (left.length > 1) {
    const a = left.shift(), i = left.map((x, j) => [Math.abs((+x.age || 9) - (+a.age || 9)), j]).filter(([, j]) => !(a.fam && a.fam === left[j].fam)).sort((x, y) => x[0] - y[0])[0];
    if (!i) { out[a.id] = ["", 0]; continue; }
    const o = left.splice(i[1], 1)[0], bd = spare(); out[a.id] = [o.id, bd]; out[o.id] = [a.id, bd];
  }
  left.forEach(a => out[a.id] = ["", 0]);
  return out;
}
const label = ns => { if (!ns.length) return ""; const s = ns.slice().sort((a, b) => a - b), R = []; s.forEach(b => { const l = R[R.length - 1]; l && b === l[1] + 1 ? l[1] = b : R.push([b, b]); }); return (s.length === 1 ? "Board " : "Boards ") + R.map(([a, b]) => a === b ? a : a + "–" + b).join(", "); };

// ---------- stats and schools ----------
export function schoolStats(T, n, tro) {
  const D = {};
  T.divs.forEach(d => rows(T, d, n).forEach(r => {
    let k = (r.p.school || "").trim() || "N/A"; if (/^home ?school(ed)?$/i.test(k)) k = "Homeschool";
    const o = D[k] = D[k] || { name: k, players: 0, trophies: 0, pts: 0, sc: [] };
    o.players++; o.pts += r.s.pts; o.sc.push(r.s.pts); if (r.rank <= tro && r.s.pts > 0) o.trophies++;
  }));
  return Object.values(D).map(o => ({ ...o, team: o.sc.sort((a, b) => b - a).slice(0, 4).reduce((a, b) => a + b, 0), avg: Math.round(o.pts / o.players * 100) / 100 }))
    .sort((a, b) => (a.name === "N/A") - (b.name === "N/A") || b.trophies - a.trophies || b.avg - a.avg || b.pts - a.pts || a.name.localeCompare(b.name));
}
export function talkingPoints(T, n, tro, nm) {
  const L = [], c = { W: 0, B: 0, D: 0 }, per = T.divs.map(() => ({ W: 0, B: 0, D: 0 }));
  T.divs.forEach((d, i) => d.rounds.slice(0, n).forEach(R => R.boards.forEach(x => { if (x.r) { c[x.r]++; per[i][x.r]++; } })));
  const g = c.W + c.B + c.D, pc = (x, t) => Math.round(100 * x / t); if (!g) return { lines: [], games: 0 };
  const SC = E.sc(T), R = T.divs.map(d => rows(T, d, n)), played = R.flat().filter(r => r.s.g.length || r.s.byes || r.s.hbyes).length;
  L.push([`${played} players, ${T.divs.length} division${T.divs.length === 1 ? "" : "s"}, ${n} round${n === 1 ? "" : "s"}, ${g} games of chess`]);
  L.push([`White won ${c.W} games, Black won ${c.B}, and ${c.D} ended in a draw`, `That's ${pc(c.W, g)}% White wins, ${pc(c.B, g)}% Black wins, ${pc(c.D, g)}% draws`]);
  if (T.divs.length > 1) per.forEach((x, i) => { const t = x.W + x.B + x.D; if (t) L.push([`${T.divs[i].name}: White won ${pc(x.W, t)}%, Black ${pc(x.B, t)}%, draws ${pc(x.D, t)}%`]); });
  const perfect = [], unbeaten = [], comeback = [];
  T.divs.forEach((d, i) => R[i].forEach(r => {
    const G = games(T, d, r.id, n), pl = G.filter(x => x.opp); if (!pl.length) return;
    const stayed = G.length >= n && !r.p.withdrawnFrom, who = `${nm[r.id]} (${d.name}`;
    if (stayed && pl.every(x => x.res === "Win") && G.every(x => x.p >= Math.min(SC.bye, SC.win))) perfect.push(who + ")"); else if (stayed && pl.every(x => x.res !== "Loss")) unbeaten.push(who + ")");
    if (G[0].opp && G[0].res === "Loss" && r.rank <= tro) comeback.push(`${who}, #${r.rank})`);
  }));
  if (perfect.length) L.push([`Perfect score, won every game: ${perfect.join(", ")}`]);
  if (unbeaten.length) L.push([`Undefeated (no losses): ${unbeaten.join(", ")}`]);
  if (comeback.length) L.push(["Comeback kids: Lost round 1, still in the trophies", comeback.join(", ")]);
  const sch = schoolStats(T, n, tro).filter(x => !noSchool(x.name));
  if (sch.length) {
    L.push([`${sch.length} school${sch.length === 1 ? "" : "s"} represented today`]);
    const big = sch.slice().sort((a, b) => b.players - a.players)[0]; L.push([`Biggest team: ${big.name} with ${big.players} player${big.players === 1 ? "" : "s"}`]);
    if (sch[0].trophies) L.push([`Most trophies: ${sch[0].name} with ${sch[0].trophies}`]);
    const two = sch.filter(x => x.players > 1), top = Math.max(0, ...two.map(x => x.team));
    if (top) { const w = two.filter(x => x.team === top); L.push([`Top school${w.length > 1 ? "s" : ""}, best 4 scores added up: ${w.map(x => x.name).join(", ")} with ${num(top)} points`]); }
    if (two.length) { const b = two.slice().sort((a, x) => x.avg - a.avg)[0]; L.push([`Highest average score (2+ players): ${b.name}, ${num(b.avg)} points per player`]); }
  }
  return { lines: L, games: g };
}
const medal = (S, pts) => { const m = S.medals; if (!m || !m.on) return ""; return pts >= m.gold ? "Gold" : pts >= m.silver ? "Silver" : "Bronze"; };

// everything the Awards page reads out
function ceremony(doc, T, nm) {
  const S = doc.setup, n = T.round, tro = S.trophies, tbs = E.tbList(T), K = { buchholz: "bch", median_buchholz: "med", wins: "wins", sb: "sb" }, NM = { buchholz: "Buchholz", median_buchholz: "Median Buchholz", wins: "most wins", sb: "Sonneborn-Berger" };
  const r4 = x => Math.round(x * 1e4) / 1e4, h2h = (a, b) => a.s.g.filter(x => x[0] === b.id).reduce((s, x) => s + x[1], 0) - b.s.g.filter(x => x[0] === a.id).reduce((s, x) => s + x[1], 0);
  const divs = T.divs.map(d => {
    const A = rows(T, d, n), size = p => A.filter(r => r.s.pts === p).length;
    const why = (a, b) => {
      if (!b || a.s.pts !== b.s.pts || a.rank === b.rank) return "";
      const head = `Ahead of ${nm[b.id]}: `;
      if ((T.playoffs || []).some(o => o.includes(a.id) && o.includes(b.id))) return head + "won the playoff";
      if (size(a.s.pts) === 2 && tbs[0] === "h2h" && h2h(a, b)) return head + "won their game";
      for (const k of tbs) if (K[k] && r4(a.s[K[k]]) !== r4(b.s[K[k]])) return `${head}${NM[k]} ${num(a.s[K[k]])} to ${num(b.s[K[k]])}`;
      return h2h(a, b) ? head + "won their game" : "";
    };
    const top = A.filter(r => r.rank <= tro), med = A.filter(r => r.rank > tro), gp = {};
    med.forEach(r => (gp[r.s.pts] = gp[r.s.pts] || []).push(nm[r.id]));
    return {
      name: d.name, sub: "",
      winners: top.slice().reverse().map(r => ({ why: why(r, A[A.indexOf(r) + 1]), place: r.rank, name: nm[r.id], pts: r.s.pts, bch: r.s.bch, school: r.p.school || "", fav: "", tied: r.tied, tie: A.filter(x => x.s.pts === r.s.pts && x !== r).map(x => [nm[x.id], x.s.bch]) })),
      medals: Object.keys(gp).map(Number).sort((a, b) => b - a).map(p => ({ pts: p, tier: medal(S, p), names: gp[p].sort((a, b) => a.localeCompare(b)) })),
      deadties: [...new Set(top.filter(r => r.tied).map(r => r.rank))].sort((a, b) => a - b)
    };
  });
  const tp = talkingPoints(T, n, tro, nm);
  return { divs, stats: tp.lines, thanks: S.thanks || S.host || S.org || "", tbs, venue: S.venue || "", games: tp.games, rounds: n };
}

const allIn = T => !!T.round && T.divs.every(d => { const R = d.rounds[T.round - 1]; return !R || R.boards.every(x => x.r); });
export const isFinal = doc => !!(doc.T && (doc.T.final || (doc.T.round === doc.T.rounds && allIn(doc.T))));

// ---------- what the TV board reads ----------
export function boardState(doc, { publicUrl = "", links = null } = {}) {
  const S = doc.setup, T = doc.T || lobby(doc), n = T.round, N = names(T), SC = E.sc(T), FR = friendly(T);
  const final = isFinal(doc), hide = lastLocked(doc), done = n > 0 && allIn(T), F = id => N.full[id];
  let base = 1;
  const sections = T.divs.filter(d => Object.keys(d.players).length).map(d => {
    const R = d.rounds[n - 1] || { boards: [] }, secDone = n > 0 && R.boards.every(x => x.r) && !(hide && !final), cut = secDone ? n : Math.max(0, n - 1), A = rows(T, d, cut), map = f => Object.fromEntries(A.map(r => [F(r.id), f(r)]));
    const nb = R.boards.length || Math.floor(Object.keys(d.players).length / 2), b0 = R.boards.length ? R.boards[0].b : base; base = b0 + nb + 1;
    const tally = { w: 0, b: 0, d: 0, ls: {}, r1: {} };
    d.rounds.slice(0, Math.max(0, n - 1)).forEach((Q, i) => Q.boards.forEach(x => { if (!x.r) return; tally[x.r.toLowerCase()]++; if (!i) { tally.r1[F(x.w)] = { W: "W", B: "L", D: "D" }[x.r]; tally.r1[F(x.k)] = { W: "L", B: "W", D: "D" }[x.r]; } if (x.r !== "D") { const lo = F(x.r === "W" ? x.k : x.w); tally.ls[lo] = (tally.ls[lo] || 0) + 1; } }));
    return {
      name: d.name, sub: "", rnd: n, done: secDone, tr: S.trophies, tally,
      col: map(r => r.s.col), fam: map(r => r.p.fam || ""), sch: map(r => r.p.school || ""), hadbye: A.filter(r => r.s.byes || r.s.hbyes).map(r => F(r.id)),
      boards: R.boards.map(x => [x.b, F(x.w), F(x.k), N.ini[x.w], N.ini[x.k]]),
      bye: R.bye ? F(R.bye) : null, byepts: R.bye ? SC.bye : 0, byeName: R.bye ? F(R.bye) : null, hbye: (R.hbyes || []).map(F).join(", ") || null,
      st: A.map(r => [F(r.id), r.s.pts, r.s.bch, N.ini[r.id], r.lab]), opp: map(r => r.s.g.map(x => F(x[0]))), gm: map(r => r.s.g.map(x => [F(x[0]), x[1]])), wn: map(r => r.s.wins),
      po: (T.playoffs || []).filter(o => o.every(id => d.players[id])).map(o => o.map(F)), hbp: Object.fromEntries((R.hbyes || []).map(id => [F(id), SC.hbye])),
      base: b0, nb, brd: label(R.boards.length ? R.boards.map(x => x.b) : Array.from({ length: nb }, (_, i) => b0 + i)),
      fr: R.bye && FR[R.bye] ? { [F(R.bye)]: [FR[R.bye][0] ? F(FR[R.bye][0]) : "", FR[R.bye][1]] } : {}
    };
  });
  const cut = done && !(hide && !final) ? n : Math.max(0, n - 1);
  const st = {
    app: 1, name: S.name, round: n, rounds: T.rounds, sample: false, live: n > 0 && !done, mixed: false,
    past: Array.from({ length: Math.max(0, n - 1) }, (_, i) => ({ r: i + 1, secs: T.divs.filter(d => d.rounds[i]).map(d => ({ name: d.name, boards: d.rounds[i].boards.map(x => [x.b, F(x.w), F(x.k)]) })) })),
    pairTitle: n ? `Round ${n} pairings` : "Pairings coming soon",
    standTitle: final ? "Final standings" : cut ? `Standings after round ${cut}` : "Standings",
    final, hide, trophies: S.trophies, win: SC.win, draw: SC.draw, maxPts: SC.win * T.rounds, tbLabel: "Buchholz", tbs: E.tbList(T), sections, gap: 1,
    surprise: !!S.hideLast, revealed: !!doc.reveal, team: 4, publicUrl, org: hostLine(S), venue: S.venue || "", date: S.date || "", start: S.start || "", rm: +S.roundMin || 25,
    schools: Object.fromEntries(T.divs.flatMap(d => Object.values(d.players).map(p => [F(p.id), p.school || "N/A"]))),
    stats: talkingPoints(T, cut, S.trophies, N.full).lines
  };
  if (final) st.cer = ceremony(doc, T, N.full);
  if (publicUrl && globalThis.qrcode) { const q = globalThis.qrcode(0, "M"); q.addData(publicUrl); q.make(); const c = q.getModuleCount(); st.qr = Array.from({ length: c }, (_, r) => Array.from({ length: c }, (_, k) => q.isDark(r, k) ? "1" : "0").join("")); }
  if (links) st.links = links;
  return st;
}

// ---------- what families see (public: first name + last initial, never last-round results before the awards) ----------
export function publicData(doc, tabs) {
  const S = doc.setup, T0 = doc.T || lobby(doc), locked = lastLocked(doc), n = T0.round, N = names(T0).ini, FR = friendly(T0);
  const T = locked ? { ...T0, divs: T0.divs.map(d => ({ ...d, rounds: d.rounds.map((R, i) => i === n - 1 ? { ...R, bye: null, hbyes: [], boards: R.boards.map(x => ({ ...x, r: "" })) } : R) })) } : T0;
  const total = T0.divs.reduce((a, d) => a + (d.rounds[n - 1] || { boards: [] }).boards.length, 0), inn = locked ? 0 : T0.divs.reduce((a, d) => a + (d.rounds[n - 1] || { boards: [] }).boards.filter(x => x.r).length, 0);
  const done = n > 0 && inn === total && !locked, SC = E.sc(T0); let base = 1;
  const sch = schoolStats(T, n, S.trophies);
  return {
    v: 2, name: S.name, date: S.date || "", venue: S.venue || "", org: hostLine(S), start: S.start || "", round: n, rounds: T0.rounds, through: done ? n : Math.max(0, n - 1), live: n && !done && !locked ? [inn, total] : null, trophies: S.trophies,
    scoring: { win: SC.win, draw: SC.draw, loss: SC.loss, bye: SC.bye, req_bye: SC.hbye, ...(S.leaveBye !== "" && S.leaveBye != null ? { leave_bye: +S.leaveBye } : {}) },
    sections: T.divs.map((d, i) => {
      const R0 = T0.divs[i].rounds[n - 1] || { boards: [] }, nb = R0.boards.length || Math.floor(Object.keys(d.players).length / 2), b0 = R0.boards.length ? R0.boards[0].b : base; base = b0 + nb + 1;
      return {
        name: d.name, sub: "", tr: S.trophies, brd: label(R0.boards.length ? R0.boards.map(x => x.b) : Array.from({ length: nb }, (_, j) => b0 + j)),
        fr: R0.bye && FR[R0.bye] ? { [N[R0.bye]]: [FR[R0.bye][0] ? N[FR[R0.bye][0]] : "", FR[R0.bye][1]] } : {},
        players: rows(T, d, n).map(r => ({ rank: r.lab, name: N[r.id], pts: r.s.pts, opp: r.s.bch, w: r.s.wins, games: games(T, d, r.id, n).map(g => ({ r: g.r, o: g.opp ? N[g.opp] : "Bye", c: g.c, p: g.p, res: g.res, run: g.run })) })),
        rounds: T0.divs[i].rounds.map((R, j) => ({ r: j + 1, boards: R.boards.map(x => ({ b: x.b, w: N[x.w], k: N[x.k], res: locked && j === n - 1 ? "" : x.r || "" })), byes: R.bye ? [N[R.bye]] : [], hbyes: (R.hbyes || []).map(id => N[id]) }))
      };
    }),
    final: isFinal(doc) && !locked, locked, updated: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), stats: talkingPoints(T, done ? n : Math.max(0, n - 1), S.trophies, N).lines,
    schools: n ? sch.map(x => ({ name: x.name, players: x.players, trophies: x.trophies, avg: num(x.avg) })) : [], nsch: sch.filter(x => !noSchool(x.name)).length,
    tabs: tabs && tabs.length ? tabs : null, tbs: E.tbList(T0), rm: +S.roundMin || 0, next: S.nextText ? { text: S.nextText, url: S.nextUrl || "" } : null, credit: S.credit || ""
  };
}

// ---------- the board page's "database" ----------
// src: { state(), tv(), roster(), saveTv(obj), playoff(winner, loser) }. Call changed() whenever the app's data changes.
export function boardDb(src) {
  const subs = new Set();
  const read = path => {
    if (path === "state/current") return src.state();
    if (path === "tv/settings") return src.tv();
    if (path === "roster/current") return { players: src.players().map(p => ({ id: p.id, name: p.first + " " + p.last, first: p.first, last: p.last, school: p.school })), sections: [], schools: [] };
    const m = /^results\/r(\d+)$/.exec(path); if (m) return src.results(+m[1]);
    return null;
  };
  const snap = d => ({ exists: d != null, data: () => d == null ? undefined : JSON.parse(JSON.stringify(d)) });
  const fire = s => { const v = s.coll ? src.players().filter(p => p.here).map(p => p.id) : read(s.path), k = JSON.stringify(v ?? null); if (k === s.last) return; s.last = k; s.cb(s.coll ? { docs: s.coll === "checkin" ? v.map(id => ({ id, data: () => ({ here: true }) })) : [] } : snap(v)); };
  const sub = s => { subs.add(s); setTimeout(() => subs.has(s) && fire(s), 0); return () => subs.delete(s); };
  return {
    db: {
      doc: path => ({
        onSnapshot: cb => sub({ path, cb }),
        set: async v => { if (path === "tv/settings") src.saveTv(JSON.parse(JSON.stringify(v))); else if (path === "app/playoff") src.playoff(v.w, v.l); },
        update: async () => {}, delete: async () => {}
      }),
      collection: name => ({ onSnapshot: cb => sub({ coll: name, cb }), add: async () => {} })
    },
    // results first, so the TV can celebrate a result before the standings settle
    changed() { [...subs].sort((a, b) => /^results/.test(b.path || "") - /^results/.test(a.path || "")).forEach(s => { try { fire(s); } catch (e) { console.error(e); } }); },
    reset() { subs.clear(); }
  };
}
