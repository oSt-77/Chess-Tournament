// Tournament data: defaults, divisions, the parents' summary, and helpers every screen shares.
import E from "./engine.js";
import { clone, pick, rnd, publicNames } from "./ui.js";

export const PRESETS = { one: ["grade", [["Open", 0, 12]]], two: ["grade", [["Elementary K-5", 0, 5], ["Middle School 6-8", 6, 12]]], three: ["grade", [["Grades K-2", 0, 2], ["Grades 3-5", 3, 5], ["Grades 6+", 6, 12]]] };

export function newDoc(id) {
  return {
    id, v: 1, rev: 0,
    setup: { name: "Winter Open", date: "", venue: "", org: "", start: "", rounds: 5, by: "grade", divs: clone(PRESETS.three[1]), players: [], scoring: { win: 1, draw: .5, loss: 0, bye: 1, hbye: .5 },
      rules: clone(E.DEFAULT_RULES), tiebreaks: clone(E.DEFAULT_TB), sortBy: "last", schools: [], trophies: 5, hideLast: true },
    T: null, reveal: false
  };
}
export const DEFAULT_TV = { screen: "welcome", theme: "dark", msg: "", cd: 0, spot: null, showRes: true, at: 0 };

// ---------- divisions ----------
export const val = (S, p) => S.by === "age" ? +p.age : +p.grade;
export function divOf(S, p) {
  if (p.div != null && S.divs[p.div]) return p.div;
  return S.divs.findIndex(([, lo, hi]) => val(S, p) >= lo && val(S, p) <= hi);
}
export function groups(S, list) {
  const g = S.divs.map(([name]) => ({ name, list: [] })), un = [];
  list.forEach(p => { const i = divOf(S, p); (i < 0 ? un : g[i].list).push(p); });
  return { g, un };
}
export function rangeLabel(S, lo, hi) {
  const f = v => S.by === "age" ? v : (+v === 0 ? "K" : v);
  return (S.by === "age" ? "Ages " : "Grades ") + (lo === hi ? f(lo) : hi >= 12 && S.by === "grade" ? f(lo) + "+" : f(lo) + "-" + f(hi));
}
export function evenSplit(S, k) {
  const vals = S.players.map(p => val(S, p)), lo = Math.min(...vals), hi = Math.max(...vals);
  const counts = []; for (let v = lo; v <= hi; v++) counts.push(vals.filter(x => x === v).length);
  const n = vals.length, m = counts.length; let best = null;
  const go = (start, left, cuts) => {
    if (left === 1) {
      const all = [...cuts, m], sizes = all.map((c, i) => counts.slice(i ? all[i - 1] : 0, c).reduce((a, b) => a + b, 0));
      if (sizes.some(s => s === 0)) return;
      const score = sizes.reduce((a, s) => a + (s - n / k) ** 2, 0) + sizes.filter(s => s % 2).length * .5;
      if (!best || score < best.score) best = { score, all };
      return;
    }
    for (let c = start + 1; c < m; c++) go(c, left - 1, [...cuts, c]);
  };
  go(0, k, []);
  if (!best) throw new Error(`Not enough different ${S.by}s to make ${k} divisions.`);
  S.divs = best.all.map((c, i) => { const a = lo + (i ? best.all[i - 1] : 0), b = lo + c - 1, top = i === k - 1 ? (S.by === "age" ? 20 : 12) : b; return [rangeLabel(S, a, top), a, top]; });
  S.players.forEach(p => delete p.div);
}

// ---------- practice players ----------
const FIRST = ["Ava","Liam","Maya","Noah","Zoe","Eli","Mia","Leo","Ivy","Max","Ella","Sam","Aria","Ben","Lily","Omar","Nora","Jack","Sara","Adam","Lucy","Ryan","Amir","Ruby","Owen","Hana","Finn","Jade","Kai","Yara","Isaac","Layla","Mateo","Grace","Ethan","Leila","Lucas","Chloe","Yusuf","Emma","Jonah","Sofia","Ali","Hazel","Diego","Amara","Henry","Zara","Caleb","Nina","Theo","Aisha","Miles","Rosa","Ezra","Mila","Gabe","Fatima","Arlo","June"];
const LAST = ["Smith","Nguyen","Garcia","Ali","Johnson","Lee","Patel","Kim","Brown","Hassan","Lopez","Olson","Khan","Davis","Silva","Yang","Ahmed","Moore","Chen","Wright","Anderson","Martinez","Nelson","Ibrahim","Larson","Thao","Vang","Peterson","Rivera","Hughes","Okafor","Schmidt","Novak","Rossi","Haddad","Carlson","Diaz","Mohamed","Lindqvist","Baker"];
export const PRACTICE_SCHOOLS = { "Maple Grove": "North", "Cedar Ridge": "North", "Lakeview": "North", "Pine Hill": "South", "Riverside": "South", "Birchwood": "South", "Oakmont": "East", "Willow Creek": "East", "Homeschool": "" };
export function fakePlayers(n) {
  const out = [], used = new Set(), sch = Object.keys(PRACTICE_SCHOOLS); let fam = 0;
  for (let i = 0; i < n; i++) {
    let first, last, school, f = ""; const prev = out[out.length - 1];
    if (prev && Math.random() < .07) { last = prev.last; school = prev.school; f = prev.fam || ("fam" + fam++); prev.fam = f; }
    else { last = pick(LAST); school = Math.random() < .1 ? "" : pick(sch); }
    do { first = pick(FIRST); } while (used.has(first + last));
    used.add(first + last);
    const g = Math.random() < .7 ? rnd(6) : 6 + rnd(3);
    out.push({ id: "p" + Date.now().toString(36) + i, first, last, grade: g, age: g + 5 + (Math.random() < .5 ? 1 : 0), school, district: PRACTICE_SCHOOLS[school] || "", fam: f, here: false, fake: true });
  }
  return out;
}
export const randomName = () => [pick(FIRST), pick(LAST)];

// ---------- round helpers ----------
export function pointsBefore(T, d) {
  const c = { ...d, rounds: d.rounds.map((R, i) => i === T.round - 1 ? { ...R, bye: null, hbyes: [], boards: R.boards.map(x => ({ ...x, r: "" })) } : R) };
  return E.stats(T, c);
}
// standings, optionally frozen "after round N-1" for the surprise last round
export function standings(T, d, frozen) {
  const dd = frozen ? { ...d, rounds: d.rounds.slice(0, T.round - 1) } : d;
  const TT = frozen ? { ...T, round: T.round - 1 } : T;
  const St = E.stats(TT, dd), ord = E.ranked(TT, dd, St);
  const tie = ord.map((id, j) => { const same = o => o && St[o].pts === St[id].pts && St[o].bch === St[id].bch && St[o].wins === St[id].wins && St[o].med === St[id].med; return same(ord[j - 1]) || same(ord[j + 1]); });
  return { St, ord, tie };
}
export const lastLocked = doc => !!(doc.T && doc.setup.hideLast && doc.T.round === doc.T.rounds && !doc.reveal);
// results arriving from arbiters: apply only to the same pairing (white player id) and only if newer
export function mergeResults(doc, res) {
  const T = doc.T; if (!T || !res) return [];
  const changed = [];
  T.divs.forEach(d => { const R = d.rounds[T.round - 1]; if (!R) return; R.boards.forEach(x => {
    const n = res[x.b]; if (!n || n.w !== x.w || !(n.at > (x.at || 0))) return;
    if (n.r !== x.r) changed.push({ b: x.b, r: n.r, by: n.by });
    x.r = n.r; x.at = n.at; x.by = n.by || "";
  }); });
  return changed;
}
export function overlay(doc, res) {
  if (!doc.T || !res) return doc;
  const d2 = clone(doc); mergeResults(d2, res); return d2;
}

// ---------- the parents' summary (public: first name + last initial only) ----------
export function buildPub(doc) {
  const S = doc.setup, T = doc.T;
  const pub = { name: S.name, date: S.date, venue: S.venue, org: S.org, start: S.start, rounds: S.rounds, at: Date.now() };
  if (!T) { pub.here = S.players.filter(p => p.here).length; pub.total = S.players.length; pub.divs = groups(S, S.players).g.map(x => ({ name: x.name, n: x.list.length })); return pub; }
  const locked = lastLocked(doc);
  Object.assign(pub, { round: T.round, final: !!T.final, reveal: !!doc.reveal, locked, trophies: S.trophies });
  pub.divs = T.divs.map(d => {
    const nm = publicNames(Object.values(d.players)), R = d.rounds[T.round - 1] || { boards: [] };
    const { St, ord, tie } = standings(T, d, locked);
    return {
      name: d.name,
      boards: R.boards.map(x => ({ b: x.b, w: nm[x.w], k: nm[x.k], r: locked ? "" : x.r || "" })),
      bye: R.bye ? nm[R.bye] : "", hbyes: (R.hbyes || []).map(id => nm[id]),
      st: ord.filter(id => !(d.players[id].withdrawnFrom && d.players[id].withdrawnFrom <= T.round)).map((id) => ({ n: nm[id], pts: St[id].pts, bch: St[id].bch, pl: ord.indexOf(id) + 1, t: tie[ord.indexOf(id)] ? 1 : 0 }))
    };
  });
  return pub;
}
