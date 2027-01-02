// Swiss pairing engine. Pure functions on the tournament object; no screen code here.
// Swiss engine for the practice app. Everything is derived from round history,
// so fixes (swap colors, change a result, withdraw) never leave stale totals.
import { rankRows } from "./core.js";
const ENGINE = (() => {
  const SC = { win: 1, draw: 0.5, loss: 0, bye: 1, hbye: 0.5 };
  const sc = T => Object.assign({}, SC, T.scoring || {});
  // pairing rules in priority order (first = most important). Rematches are never allowed unless there is no other way.
  const RULES = { sib: "Siblings apart", color: "No 3 same colors in a row", avoid: "Asked to be kept apart", school: "Same school apart", district: "Same district apart" };
  // default order: house rules first (US Chess variation 29E8 lets team avoidance outrank color equalization)
  const DEFAULT_RULES = [["sib", true], ["school", true], ["color", true], ["avoid", true], ["district", true]];
  const TB = { h2h: "Head to head", buchholz: "Buchholz", wins: "Most wins", sb: "Sonneborn-Berger", median: "Median Buchholz" };
  const DEFAULT_TB = [["h2h", true], ["buchholz", true], ["wins", true], ["sb", true], ["median", false]];

  // ---------- stats ----------
  function stats(T, d) {
    const SC = sc(T);
    const S = {};
    for (const id in d.players) S[id] = { id, pts: 0, opp: [], col: "", byes: 0, hbyes: 0, wins: 0, res: {}, g: [] };
    d.rounds.forEach((R, ri) => {
      const done = ri < T.round - 1 || R.boards.every(x => x.r);
      R.boards.forEach(x => {
        const w = S[x.w], k = S[x.k];
        w.opp.push(x.k); k.opp.push(x.w); w.col += "W"; k.col += "B";
        if (!x.r) return;
        if (x.r === "W") { w.pts += SC.win; w.wins++; k.pts += SC.loss; }
        else if (x.r === "B") { k.pts += SC.win; k.wins++; w.pts += SC.loss; }
        else { w.pts += SC.draw; k.pts += SC.draw; }
        w.res[ri] = x.r === "W" ? SC.win : x.r === "D" ? SC.draw : SC.loss;
        k.res[ri] = x.r === "B" ? SC.win : x.r === "D" ? SC.draw : SC.loss;
        w.g.push([x.k, w.res[ri]]); k.g.push([x.w, k.res[ri]]);
      });
      if (R.bye) { S[R.bye].pts += SC.bye; S[R.bye].byes++; S[R.bye].col += "-"; }
      (R.hbyes || []).forEach(id => { S[id].pts += SC.hbye; S[id].hbyes++; S[id].col += "-"; });
      void done;
    });
    for (const id in S) {
      // only finished games count (an opponent you are still playing is added when the result is in)
      const o = S[id].g.map(x => S[x[0]].pts).sort((a, b) => a - b);
      S[id].bch = o.reduce((a, v) => a + v, 0);
      S[id].med = o.length > 2 ? o.slice(1, -1).reduce((a, v) => a + v, 0) : S[id].bch;
      S[id].sb = S[id].g.reduce((a, x) => a + S[x[0]].pts * x[1] / (SC.win || 1), 0);
    }
    return S;
  }

  const TBK = { h2h: "h2h", buchholz: "buchholz", wins: "wins", sb: "sb", median: "median_buchholz" };
  const tbList = T => (T.tiebreaks || DEFAULT_TB).filter(x => x[1]).map(x => TBK[x[0]]).filter(Boolean);
  // [{ id, rank, tied, lab }] best first; "T3" = exact tie. Same code as the TV and the results page (core.js).
  function places(T, d, S) {
    S = S || stats(T, d);
    return rankRows(Object.keys(d.players).map(id => ({ n: id, nm: name(d, id), pts: S[id].pts, bch: S[id].bch, mb: S[id].med, sb: S[id].sb, wins: S[id].wins, g: S[id].g })), tbList(T), T.playoffs || [])
      .map(r => ({ id: r.n, rank: r.rank, tied: r.tied, lab: r.lab }));
  }
  const ranked = (T, d, S) => places(T, d, S).map(r => r.id);
  const name = (d, id) => d.players[id].first + " " + d.players[id].last;

  // ---------- pairing ----------
  const whites = c => (c.match(/W/g) || []).length - (c.match(/B/g) || []).length;
  const last2 = c => c.replace(/-/g, "").slice(-2);
  const okAsWhite = c => last2(c) !== "WW";
  const okAsBlack = c => last2(c) !== "BB";
  const colorOK = (a, b) => okAsWhite(a.col) && okAsBlack(b.col);

  function chooseColors(a, b) {
    const pa = whites(a.col), pb = whites(b.col);
    const la = a.col.replace(/-/g, "").slice(-1), lb = b.col.replace(/-/g, "").slice(-1);
    let aw = pa < pb || (pa === pb && (la === "B" && lb !== "B" ? true : la !== "B" && lb === "B" ? false : a.pts >= b.pts));
    if (aw && !colorOK(a, b)) aw = false; else if (!aw && !colorOK(b, a)) aw = true;
    return aw ? [a, b] : [b, a];
  }

  // which players play this round
  function active(T, d, rnd) {
    return Object.keys(d.players).filter(id => {
      const p = d.players[id];
      return !(p.withdrawnFrom && p.withdrawnFrom <= rnd) && !(p.hbyeRounds || []).includes(rnd) && (p.joinRound || 1) <= rnd;
    });
  }

  function pairDiv(T, d, rnd) {
    const S = stats(T, d);
    const order = ranked(T, d, S);
    const act = new Set(active(T, d, rnd));
    const hbyes = Object.keys(d.players).filter(id => { const p = d.players[id]; return !(p.withdrawnFrom && p.withdrawnFrom <= rnd) && (p.joinRound || 1) <= rnd && (p.hbyeRounds || []).includes(rnd); });
    let pool = order.filter(id => act.has(id)).map(id => ({ ...S[id], fam: d.players[id].fam || "", sch: d.players[id].school || "", dist: d.players[id].district || "" }));
    let bye = null, byeWarn = "";
    if (pool.length % 2) {
      // lowest-ranked among those with the fewest full byes (in tiny divisions everyone may already have one)
      const fewest = Math.min(...pool.map(p => p.byes));
      for (let i = pool.length - 1; i >= 0; i--) if (pool[i].byes === fewest) { bye = pool[i]; break; }
      if (fewest > 0) byeWarn = "Everyone here already had a bye, so " + bye.id + " gets a second one.";
      pool = pool.filter(p => p !== bye);
    }
    const avoidOn = rnd <= T.rounds - 2;
    const avoided = (a, b) => (T.avoid || []).some(([x, y, all]) => (all || avoidOn) && ((x === a.id && y === b.id) || (x === b.id && y === a.id)));
    // level k drops the k least important rules (repeats stay forbidden until the last-resort fallback)
    const test = {
      sib: (a, b) => a.fam && a.fam === b.fam,
      color: (a, b) => !colorOK(a, b) && !colorOK(b, a),
      avoid: (a, b) => avoided(a, b),
      school: (a, b) => a.sch && a.sch === b.sch && !/home|n\/a/i.test(a.sch),
      district: (a, b) => a.dist && a.dist === b.dist
    };
    // a school/district rule only matters when the division has more than one school/district
    const kinds = f => new Set(pool.map(p => p[f]).filter(v => v && !/home|n\/a/i.test(v))).size;
    const on = (T.rules || DEFAULT_RULES).filter(x => x[1] && !(x[0] === "district" && kinds("dist") < 2) && !(x[0] === "school" && kinds("sch") < 2)).map(x => x[0]);
    const bad = (a, b, lvl) => a.opp.includes(b.id) || on.slice(0, on.length - lvl).some(k => test[k](a, b));
    // look-ahead for small even divisions: only accept a round if the remaining rounds can still be paired without rematches
    const left = T.rounds - rnd;
    const useLook = pool.length <= 8 && left > 0 && left <= pool.length - 1 - Math.max(...pool.map(p => p.opp.length), 0);
    const played = new Set(); pool.forEach(p => p.opp.forEach(o => played.add(p.id < o ? p.id + "|" + o : o + "|" + p.id)));
    const key = (x, y) => x < y ? x + "|" + y : y + "|" + x;
    function feasible(ids, k, pl) {
      if (!k) return true;
      const go = (rest, added) => {
        if (!rest.length) { const np = new Set(pl); added.forEach(a => np.add(a)); return feasible(ids, k - 1, np); }
        const p = rest[0];
        for (let i = 1; i < rest.length; i++) { const kk = key(p, rest[i]); if (pl.has(kk)) continue; if (go(rest.filter((_, j) => j !== 0 && j !== i), [...added, kk])) return true; }
        return false;
      };
      return go(ids, []);
    }
    const lookOK = acc => { if (!useLook) return true; const np = new Set(played); acc.forEach(([a, b]) => np.add(key(a.id, b.id))); return feasible(pool.map(p => p.id), left, np); };
    let best = null;
    function rec(rest, acc, lvl, budget) {
      if (best) return;
      if (!rest.length) { if (lookOK(acc)) best = acc.slice(); return; }
      if (budget.n-- < 0) return;
      const p = rest[0], others = rest.slice(1);
      const grp = others.filter(o => o.pts === p.pts), half = Math.max(0, Math.floor((grp.length + 1) / 2) - 1);
      const ord = [...grp.slice(half), ...grp.slice(0, half), ...others.filter(o => o.pts !== p.pts).sort((x, y) => Math.abs(x.pts - p.pts) - Math.abs(y.pts - p.pts))];
      for (const o of ord) {
        if (bad(p, o, lvl)) continue;
        acc.push([p, o]); rec(others.filter(x => x !== o), acc, lvl, budget);
        if (best) return; acc.pop();
      }
    }
    // round 1: shuffle within the pool (random, keeps siblings/schools apart via constraints)
    if (rnd === 1) pool = shuffle(pool, T.seed + d.name);
    let warn = "";
    for (let lvl = 0; lvl <= on.length; lvl++) { rec(pool, [], lvl, { n: 150000 }); if (best) { if (lvl) warn = "Couldn't keep every rule: " + on.slice(on.length - lvl).map(k => RULES[k]).join(", ") + " (see flagged boards)."; break; } }
    if (!best) {
      const r = pool.slice(), out = [];
      while (r.length > 1) { const p = r.shift(); let i = r.findIndex(o => !p.opp.includes(o.id)); if (i < 0) i = 0; out.push([p, r.splice(i, 1)[0]]); }
      best = out; warn = "Could not avoid every rematch: check the flagged boards.";
    }
    const pairs = best.map(([a, b]) => chooseColors(a, b));
    return {
      pairs: pairs.map(([w, k]) => ({
        w: w.id, k: k.id, r: "",
        flag: [w.opp.includes(k.id) && "REPEAT", on.includes("sib") && test.sib(w, k) && "SIBLINGS", on.includes("school") && test.school(w, k) && "same school", on.includes("district") && test.district(w, k) && "same district",
          (!okAsWhite(w.col) || !okAsBlack(k.col)) && "3 same colors", avoided(w, k) && "asked apart"].filter(Boolean).join(", ")
      })),
      bye: bye ? bye.id : null, hbyes, warn: [warn, byeWarn && byeWarn.replace(bye.id, name(d, bye.id))].filter(Boolean).join(" ")
    };
  }

  function shuffle(a, seed) {
    let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
    a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a;
  }

  function missing(T) { return T.divs.flatMap(d => { const R = d.rounds[T.round - 1]; return R ? R.boards.filter(x => !x.r).map(x => ({ div: d.name, b: x.b })) : []; }); }

  // pair the next round for every division (or one division with only)
  function pairNext(T) {
    if (T.round >= T.rounds) throw new Error("All rounds are already paired.");
    const m = missing(T); if (m.length) throw new Error("Results missing: " + m.map(x => x.div + " board " + x.b).join(", "));
    T.round++;
    let b = 1;
    T.divs.forEach(d => { const r = pairDiv(T, d, T.round); r.boards = r.pairs.map(x => ({ ...x, b: b++ })); delete r.pairs; d.rounds.push(r); b++; });
    return T;
  }
  // re-pair the current round for one division (only if no results entered there)
  function repairDiv(T, di) {
    const d = T.divs[di], R = d.rounds[T.round - 1];
    if (!R) throw new Error("Nothing to re-pair yet.");
    if (R.boards.some(x => x.r)) throw new Error("Results already entered in " + d.name + ". Clear them first.");
    const first = R.boards.length ? R.boards[0].b : 1;
    d.rounds.pop();
    const r = pairDiv(T, d, T.round); let b = first;
    r.boards = r.pairs.map(x => ({ ...x, b: b++ })); delete r.pairs; d.rounds.push(r);
    renumber(T); return T;
  }
  function renumber(T) { let b = 1; T.divs.forEach(d => { const R = d.rounds[T.round - 1]; if (R) R.boards.forEach(x => x.b = b++); b++; }); }

  // ---------- invariant checks (used by the app's Checks tab and the simulations) ----------
  function check(T) {
    const SC = sc(T);
    const errs = [], notes = [];
    T.divs.forEach(d => {
      const S = stats(T, d);
      const seen = {};
      d.rounds.forEach((R, ri) => {
        const rn = ri + 1, inRound = new Set();
        const add = (id, what) => { if (inRound.has(id)) errs.push(`${d.name} R${rn}: ${name(d, id)} appears twice`); inRound.add(id); void what; };
        R.boards.forEach(x => {
          add(x.w); add(x.k);
          if (x.w === x.k) errs.push(`${d.name} R${rn}: player paired with self`);
          const key = [x.w, x.k].sort().join("|");
          if (seen[key] && !/REPEAT/.test(x.flag)) errs.push(`${d.name} R${rn}: unflagged rematch ${name(d, x.w)} vs ${name(d, x.k)}`);
          if (seen[key]) notes.push(`${d.name} R${rn}: rematch (flagged)`);
          seen[key] = 1;
        });
        if (R.bye) add(R.bye);
        (R.hbyes || []).forEach(id => add(id));
        // everyone active that round is placed
        const shouldPlay = Object.keys(d.players).filter(id => { const p = d.players[id]; return (p.joinRound || 1) <= rn && !(p.withdrawnFrom && p.withdrawnFrom <= rn); });
        shouldPlay.forEach(id => { if (!inRound.has(id)) errs.push(`${d.name} R${rn}: ${name(d, id)} was left out`); });
        if (R.boards.length * 2 + (R.bye ? 1 : 0) !== R.boards.length * 2 + (R.bye ? 1 : 0)) errs.push("count");
        if (!R.bye && (inRound.size - (R.hbyes || []).length) % 2) errs.push(`${d.name} R${rn}: odd players but no bye`);
      });
      for (const id in S) {
        if (S[id].byes > 1 && !d.rounds.some(R => R.bye === id && /already had a bye/.test(R.warn || ""))) errs.push(`${d.name}: ${name(d, id)} got ${S[id].byes} full byes without a warning`);
        if (/WWW|BBB/.test(S[id].col.replace(/-/g, ""))) notes.push(`${d.name}: ${name(d, id)} had 3 same colors in a row`);
        // points re-add
        let p = 0; d.rounds.forEach((R, ri) => { if (S[id].res[ri] !== undefined) p += S[id].res[ri]; if (R.bye === id) p += SC.bye; if ((R.hbyes || []).includes(id)) p += SC.hbye; });
        if (Math.abs(p - S[id].pts) > 1e-9) errs.push(`${d.name}: points mismatch for ${name(d, id)}`);
      }
      // standings order is consistent
      const ord = ranked(T, d, S);
      for (let i = 1; i < ord.length; i++) if (S[ord[i]].pts > S[ord[i - 1]].pts + 1e-9) errs.push(`${d.name}: standings out of order`);
    });
    return { errs, notes };
  }

  return { SC, sc, RULES, DEFAULT_RULES, TB, DEFAULT_TB, tbList, places, stats, ranked, pairDiv, pairNext, repairDiv, renumber, check, missing, name, active };
})();
export default ENGINE;
