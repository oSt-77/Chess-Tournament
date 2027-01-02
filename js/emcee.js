// Emcee script: cue cards filled in from the setup. Every card can be reworded; the wording is saved with the tournament.
import E from "./engine.js";
import { esc, half } from "./ui.js";
let CARDS = null;
export const loadCards = async () => CARDS || (CARDS = await (await fetch("data/emcee.json")).json());
// details only the director knows: [key, label, example]
export const DETAILS = [["staff_line", "Introduce the coaches", "I'm Coach Sam, and this is Coach Lee."], ["seating_area", "Where players sit", "the gym"], ["waiting_area", "Where players go after a game", "the hallway"], ["parent_area", "Where parents wait", "the cafeteria"], ["pizza_area", "Where food is", "the cafeteria"], ["pizza_time", "Food time", "around noon"], ["pizza_after", "Food after round", "3"], ["awards_time", "Awards time", "about 2:00"], ["clock_minutes", "Minutes on the clocks", "10"]];
const TIE = { h2h: "head-to-head", buchholz: "Buchholz (BOOK-holts)", median: "Median Buchholz", wins: "most wins", sb: "Sonneborn-Berger" };
function values(doc) {
  const S = doc.setup, T = doc.T, sc = (T || S).scoring, here = S.players.filter(p => p.here).length, divs = T ? T.divs.map(d => d.name) : S.divs.map(d => d[0]);
  return { ...S.emcee, clock_minutes: S.emcee.clock_minutes || "10", name: S.name, organizer: S.org, start_time: S.start, rounds: S.rounds, players: T ? T.divs.reduce((a, d) => a + Object.keys(d.players).length, 0) : here || S.players.length, sections: divs.length, sw: "group", groups: divs.join(", "),
    win: half(sc.win), draw: half(sc.draw), bye: half(sc.bye), hbye: half(sc.hbye), round_minutes: S.roundMin, ties: (T || S).tiebreaks.filter(x => x[1]).slice(0, 3).map(x => TIE[x[0]]).join(", then "),
    tieorder: (T || S).tiebreaks.filter(x => x[1]).map((x, j) => `${j + 1}. ${TIE[x[0]].replace(/ \(.*/, "")}`).join(", "),
    thanks: S.thanks || "Thank you to every parent and volunteer who made today happen!", next: S.nextText ? "Next tournament: " + S.nextText + "." : "See you at the next one!" };
}
// saved edits go by the card's own id, so adding a card never moves them
export const cardId = i => CARDS[i].id;
export const cardText = (doc, i) => (doc.setup.cards || {})[CARDS[i].id] ?? CARDS[i].x;
const LBL = { name: "tournament name", organizer: "organizer", start_time: "start time", ...Object.fromEntries(DETAILS.map(d => [d[0], d[1].toLowerCase()])) };
const fill = (t, V) => esc(t).replace(/\{(\w+)\}/g, (m, k) => V[k] !== undefined && V[k] !== "" && V[k] !== null ? esc(V[k]) : `<mark>[${esc(LBL[k] || k)}]</mark>`);
export const plain = (t, doc) => { const V = values(doc); return t.replace(/\{(\w+)\}/g, (m, k) => V[k] || `[${LBL[k] || k}]`); };
// which card fits right now
export function suggest(doc) {
  const T = doc.T, at = t => Math.max(0, CARDS.findIndex(c => c.t.startsWith(t)));
  if (!T) return doc.setup.players.filter(p => p.here).length > doc.setup.players.length * .7 ? at("Welcome and hype") : 0;
  if (T.final) return at("Awards: build up"); if (T.round === T.rounds) return at("Final round"); if (T.round === 1 && !T.divs.some(d => d.rounds[0].boards.some(x => x.r))) return at("Send-off");
  return at("Between rounds");
}
export function view(doc, i, editing) {
  if (!CARDS) return `<div class="card"><p class="mute">Loading the script…</p></div>`;
  const V = values(doc), c = CARDS[i], t = cardText(doc, i), now = suggest(doc), own = (doc.setup.cards || {})[c.id] !== undefined;
  return `<div class="pills" id="emp">${CARDS.map((x, k) => `<button data-em="${k}" class="${k === i ? "on" : ""}">${k === now ? "● " : ""}${esc(x.t)}</button>`).join("")}</div>
  <div class="card cue"><h2>${esc(c.t)}</h2><p class="mute">${fill(c.w, V)}</p>
    ${editing ? `<textarea id="emt" style="min-height:300px;font:16px/1.5 inherit">${esc(t)}</textarea><p class="mute">Blank line between points. The first line of each point is the bold one. Words in {braces} fill in by themselves.</p><div class="row"><button class="main" id="emsave">Save</button><button id="emcancel">Cancel</button>${own ? `<button id="emreset">Back to the suggested text</button>` : ""}</div>`
      : t.split(/\n\s*\n/).filter(x => x.trim()).map(p => { const [a, ...r] = p.trim().split("\n"); return `<div class="cp"><b>${fill(a, V)}</b>${r.map(x => `<p>${fill(x, V)}</p>`).join("")}</div>`; }).join("") + `<div class="row"><button data-em="${Math.max(0, i - 1)}" ${i ? "" : "disabled"}>◀ Back</button><button class="main" data-em="${Math.min(CARDS.length - 1, i + 1)}" ${i < CARDS.length - 1 ? "" : "disabled"} style="flex:1">Next ▶</button><button id="emedit">Edit</button></div>`}</div>
  <div class="card"><details ${DETAILS.some(d => !doc.setup.emcee[d[0]]) ? "open" : ""}><summary>Fill in the blanks</summary><p class="mute">Names, times and points come from Setup. These are the rest.</p><div class="grid2">${DETAILS.map(([k, l, ex]) => `<div><label for="em_${k}">${l}</label><input id="em_${k}" data-emd="${k}" value="${esc(doc.setup.emcee[k] || "")}" placeholder="${esc(ex)}"></div>`).join("")}</div></details>
    <button id="emcopy">Copy the whole script</button><p class="mute">A suggestion, not a rule: change any card to sound like you. The awards names and tie explanations are on TV > Awards.</p></div>`;
}
export const all = doc => CARDS.map((c, i) => `${c.t.toUpperCase()}\n(${plain(c.w, doc)})\n\n${plain(cardText(doc, i), doc)}`).join("\n\n----------\n\n");
