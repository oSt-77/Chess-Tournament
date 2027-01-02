// Tournament data: defaults, divisions, the parents' summary, and helpers every screen shares.
import E from "./engine.js";
import { clone, pick, rnd } from "./ui.js";

export const PRESETS = { one: ["grade", [["Open", 0, 12]]], two: ["grade", [["Elementary K-5", 0, 5], ["Middle School 6-8", 6, 12]]], three: ["grade", [["Grades K-2", 0, 2], ["Grades 3-5", 3, 5], ["Grades 6+", 6, 12]]] };

export function newDoc(id) {
  return {
    id, v: 1, rev: 0,
    setup: { name: "Winter Open", date: "", venue: "", org: "", host: "", start: "", rounds: 5, by: "grade", divs: clone(PRESETS.three[1]), players: [], scoring: { win: 1, draw: .5, loss: 0, bye: 1, hbye: .5 },
      rules: clone(E.DEFAULT_RULES), tiebreaks: clone(E.DEFAULT_TB), sortBy: "last", schools: [], trophies: 5, hideLast: true, roundMin: 25, thanks: "", nextText: "", nextUrl: "", medals: { on: false, gold: 2, silver: 1 }, emcee: {}, cards: {} },
    T: null, reveal: false
  };
}
// older saves and the database can miss empty lists or newer settings: put them back
export function fixDoc(doc) {
  if (!doc) return doc;
  const S = doc.setup = Object.assign(newDoc(doc.id).setup, doc.setup), T = doc.T;
  const tb = L => { if (L && !L.some(x => x[0] === "sb")) L.splice(Math.max(0, L.findIndex(x => x[0] === "wins") + 1) || L.length, 0, ["sb", true]); };
  tb(S.tiebreaks);
  if (T) { T.avoid = T.avoid || []; T.playoffs = T.playoffs || []; if (T.tiebreaks) tb(T.tiebreaks); T.divs.forEach(d => { d.players = d.players || {}; d.rounds = d.rounds || []; d.rounds.forEach(R => { R.boards = R.boards || []; R.hbyes = R.hbyes || []; R.boards.forEach(x => x.r = x.r || ""); }); }); }
  return doc;
}
// "host" is who families signed up with (a community education program, a school); "org" is the club that runs the day
export const hostLine = S => S.host && S.host !== S.org ? `Hosted by ${S.host}` + (S.org ? ` · Run by ${S.org}` : "") : S.org || "";
export const DEFAULT_TV = { view: "welcome", auto: false, theme: "winter", mode: "dark", fx: "snow", deco: "rows", msg: "", ping: 0 };

// ---------- divisions ----------
// grade or age used for dividing; if only one of them is known, the other is worked out (grade + 5 = age)
const has = v => v !== null && v !== undefined && v !== "" && !isNaN(v);
export const val = (S, p) => S.by === "age" ? (has(p.age) ? +p.age : has(p.grade) ? +p.grade + 5 : NaN) : (has(p.grade) ? +p.grade : has(p.age) ? Math.max(0, +p.age - 5) : NaN);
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
// Even split: count the kids in each grade (or age), try every place the line could go, and keep the cut whose
// groups are closest in size. A grade is never split. Returns the plan; applyEven() uses it.
export function planEven(S, k) {
  const vals = S.players.map(p => val(S, p)).filter(v => !isNaN(v)); if (vals.length < k * 2) return null;
  const lo = Math.min(...vals), hi = Math.max(...vals), counts = []; for (let v = lo; v <= hi; v++) counts.push(vals.filter(x => x === v).length);
  const n = vals.length, m = counts.length; let best = null;
  const go = (start, left, cuts) => {
    if (left === 1) {
      const all = [...cuts, m], sizes = all.map((c, i) => counts.slice(i ? all[i - 1] : 0, c).reduce((a, b) => a + b, 0));
      if (sizes.some(s => s < 2)) return;
      const score = sizes.reduce((a, s) => a + (s - n / k) ** 2, 0) + sizes.filter(s => s % 2).length * .5;   // small nudge toward even numbers (no bye)
      if (!best || score < best.score) best = { score, all, sizes };
      return;
    }
    for (let c = start + 1; c < m; c++) go(c, left - 1, [...cuts, c]);
  };
  go(0, k, []);
  if (!best) return null;
  return { sizes: best.sizes, divs: best.all.map((c, i) => { const a = i ? lo + best.all[i - 1] : 0, b = lo + c - 1, last = i === k - 1, top = last ? (S.by === "age" ? 99 : 12) : b, f = v => S.by === "age" ? v : v === 0 ? "K" : v, w = S.by === "age" ? "Ages " : "Grades ", from = i ? a : lo;
    return [w + (last ? f(from) + "+" : from === b ? f(b) : f(from) + "-" + f(b)), a, top]; }) };
}
export function applyEven(S, k) {
  const p = planEven(S, k); if (!p) throw new Error(`Not enough different ${S.by}s to make ${k} even divisions.`);
  S.divs = p.divs; S.players.forEach(x => delete x.div);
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
  const St = E.stats(TT, dd), P = E.places(TT, dd, St);
  return { St, ord: P.map(r => r.id), tie: P.map(r => r.tied), lab: P.map(r => r.lab), rank: P.map(r => r.rank) };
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
