const RANDRULES = process.argv[3] === 'randrules';
const SWAP = process.argv[2] !== 'noswap';
import E from "../js/engine.js";
let seed = 12345; const R = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(R() * a.length)];
const FN = ["Ava","Liam","Maya","Noah","Zoe","Eli","Mia","Leo","Ivy","Max","Ella","Sam","Aria","Ben","Lily","Omar","Nora","Jack","Sara","Adam","Lucy","Ryan","Amir","Ruby","Owen","Hana","Finn","Jade","Kai","Yara"];
const LN = ["Smith","Nguyen","Garcia","Ali","Johnson","Lee","Patel","Kim","Brown","Hassan","Lopez","Olson","Khan","Davis","Silva","Yang","Ahmed","Moore","Chen","Wright"];
const SCH = ["Hamilton","Glendale","Red Oak","Oak View","Jackson","Homeschool","N/A"];
function make(n, divs) {
  const rules = E.DEFAULT_RULES.map(x => [x[0], R() < .85]); if (RANDRULES) for (let i = rules.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [rules[i], rules[j]] = [rules[j], rules[i]]; }
  const T = { name: "Sim", rounds: 5, round: 0, seed: String(R()), avoid: [], divs: [], rules: RANDRULES ? rules : undefined, scoring: RANDRULES ? { win: pick([1, 2, 3]), draw: pick([.5, 1]), bye: pick([1, .5, 0]) } : undefined, tiebreaks: RANDRULES ? [["median", true], ["buchholz", R() < .5], ["wins", true]] : undefined };
  for (let di = 0; di < divs; di++) {
    const d = { name: "Div" + (di + 1), players: {}, rounds: [] };
    const sizes = n[di];
    let fam = 0;
    for (let i = 0; i < sizes; i++) {
      const id = di + "_" + i;
      let last = pick(LN), sch = pick(SCH), f = "";
      if (i > 0 && R() < 0.08) { const prev = d.players[di + "_" + (i - 1)]; last = prev.last; sch = prev.school; f = prev.fam || ("f" + fam++); prev.fam = f; }
      d.players[id] = { id, first: pick(FN), last, school: sch, fam: f, grade: 3, district: pick(["N", "S", "E"]) };
    }
    T.divs.push(d);
  }
  return T;
}
const by = {}; let gap = 0, boards = 0, errs = 0, runs = 0, warnRuns = 0, repeats = 0, three = 0, sib = 0;
const errSamples = [];
const t0 = Date.now();
for (let run = 0; run < (process.argv[4]|0 || 1500); run++) {
  const divs = 1 + Math.floor(R() * 3);
  const sizes = Array.from({ length: divs }, () => 2 + Math.floor(R() * (R() < .2 ? 6 : 30)));
  const T = make(sizes, divs);
  // chaos before start: avoid pairs
  T.divs.forEach(d => { const ids = Object.keys(d.players); if (ids.length > 3 && R() < .3) T.avoid.push([ids[0], ids[1], R() < .3]); });
  try {
    for (let r = 1; r <= 5; r++) {
      // chaos between rounds
      T.divs.forEach(d => {
        const ids = Object.keys(d.players).filter(id => !d.players[id].withdrawnFrom);
        if (r > 1 && R() < .25 && ids.length > 2) d.players[pick(ids)].withdrawnFrom = r;
        if (r < 5 && R() < .2) { const id = pick(ids); const p = d.players[id]; if (!p.withdrawnFrom && !(p.hbyeRounds || []).length) p.hbyeRounds = [r]; }
        if (r > 1 && R() < .15) { const id = d.name + "_late" + r; d.players[id] = { id, first: pick(FN), last: pick(LN), school: pick(SCH), fam: "", joinRound: r }; }
      });
      E.pairNext(T);
      T.divs.forEach((d, di) => {
        const Rd = d.rounds[r - 1];
        if (Rd.warn) warnRuns++;
        // swapped colors chaos
        if (SWAP && Rd.boards.length && R() < .1) { const x = pick(Rd.boards); [x.w, x.k] = [x.k, x.w]; }
        // occasional re-pair before results
        if (R() < .05) E.repairDiv(T, di);
      });
      T.divs.forEach(d => d.rounds[r - 1].boards.forEach(x => { const u = R(); x.r = u < .45 ? "W" : u < .9 ? "B" : "D"; }));
      // result fixed after the fact
      if (R() < .2) { const d = pick(T.divs), Rd = d.rounds[r - 1]; if (Rd.boards.length) pick(Rd.boards).r = pick(["W", "B", "D"]); }
    }
    const c = E.check(T);
    runs++;
    T.divs.forEach(d => { const St0 = {}; d.rounds.forEach((Rd, ri) => { const tmp = { ...d, rounds: d.rounds.slice(0, ri) }; const st = E.stats(T, tmp); Rd.boards.forEach(x => { if (Math.abs(st[x.w].pts - st[x.k].pts) > 1) gap++; boards++; }); }); });
    T.divs.forEach(d => { const n = Object.keys(d.players).length; const k = n < 6 ? "tiny(<6)" : n < 12 ? "small(6-11)" : "normal(12+)";
      by[k] = by[k] || { divs: 0, rematch: 0, three: 0, sib: 0, dblbye: 0 }; by[k].divs++;
      const S = E.stats(T, d);
      for (const id in S) { if (/WWW|BBB/.test(S[id].col.replace(/-/g, ""))) by[k].three++; if (S[id].byes > 1) by[k].dblbye++; }
      d.rounds.forEach(Rd => Rd.boards.forEach(x => { if (/REPEAT/.test(x.flag)) by[k].rematch++; if (/SIBLINGS/.test(x.flag)) by[k].sib++; })); });
    T.divs.forEach(d => d.rounds.forEach(Rd => Rd.boards.forEach(x => { if (/SIBLINGS/.test(x.flag)) sib++; })));
    if (c.errs.length) { errs++; if (errSamples.length < 8) errSamples.push({ sizes, e: c.errs.slice(0, 3) }); }
  } catch (e) { errs++; if (errSamples.length < 8) errSamples.push({ sizes, e: [String(e.stack).slice(0, 300)] }); }
}
console.log({ runs, errs, warnRuns, flaggedRematches: repeats, threeSameColor: three, siblingBoards: sib, sec: (Date.now() - t0) / 1000 });
console.log(by, 'boards with >1 point gap:', gap, 'of', boards); console.log(JSON.stringify(errSamples.slice(0,4), null, 1));
if (errs) { console.error("FAILED: " + errs + " tournaments broke a rule"); process.exit(1); } else console.log("PASSED: 0 rule violations");
