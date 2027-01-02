// Emcee script: cue cards filled in from the setup. Every card can be reworded; the wording is saved with the tournament.
import E from "./engine.js";
import { esc, half } from "./ui.js";
import { hostLine } from "./model.js";
let CARDS = null;
export const loadCards = async () => CARDS || (CARDS = await (await fetch("data/emcee.json")).json());
// details only the director knows: [key, label, example]
export const DETAILS = [["staff_line", "Introduce the coaches", "I'm Coach Sam, and this is Coach Lee."], ["seating_area", "Where players sit", "the gym"], ["waiting_area", "Where players go after a game", "the hallway"], ["parent_area", "Where parents wait", "the cafeteria"], ["pizza_area", "Where food is", "the cafeteria"], ["pizza_time", "Food time", "around noon"], ["pizza_after", "Food after round", "3"], ["awards_time", "Awards time", "about 2:00"], ["clock_minutes", "Minutes on the clocks", "10"]];
const TIE = { h2h: "head-to-head", buchholz: "Buchholz (BOOK-holts)", median: "Median Buchholz", wins: "most wins", sb: "Sonneborn-Berger" };
function values(doc) {
  const S = doc.setup, T = doc.T, sc = (T || S).scoring, here = S.players.filter(p => p.here).length, divs = T ? T.divs.map(d => d.name) : S.divs.map(d => d[0]);
  return { ...S.emcee, clock_minutes: S.emcee.clock_minutes || "10", name: S.name, organizer: S.host && S.host !== S.org ? S.host + (S.org ? " and run by " + S.org : "") : S.org, start_time: S.start, rounds: S.rounds, players: T ? T.divs.reduce((a, d) => a + Object.keys(d.players).length, 0) : here || S.players.length, sections: divs.length, sw: "group", groups: divs.join(", "),
    win: half(sc.win), draw: half(sc.draw), bye: half(sc.bye), hbye: half(sc.hbye), round_minutes: S.roundMin, ties: (T || S).tiebreaks.filter(x => x[1]).slice(0, 3).map(x => TIE[x[0]]).join(", then "),
    tieorder: (T || S).tiebreaks.filter(x => x[1]).map((x, j) => `${j + 1}. ${TIE[x[0]].replace(/ \(.*/, "")}`).join(", "),
    thanks: S.thanks || "Thank you to every parent and volunteer who made today happen!", next: S.nextText ? "Next tournament: " + S.nextText + "." : "See you at the next one!" };
}
// saved edits go by the card's own id, so adding a card never moves them
export const cardId = i => CARDS[i].id;
export const cardText = (doc, i) => (doc.setup.cards || {})[CARDS[i].id] ?? CARDS[i].x;
const LBL = { name: "tournament name", organizer: "organizer", start_time: "start time", ...Object.fromEntries(DETAILS.map(d => [d[0], d[1].toLowerCase()])) };
const fill = (t, V) => esc(t).replace(/\{(\w+)\}/g, (m, k) => V[k] !== undefined && V[k] !== "" && V[k] !== null ? esc(V[k]) : `<mark>[${esc(LBL[k] || k)}]</mark>`);
// which card fits right now
export function suggest(doc) {
  const T = doc.T, at = t => Math.max(0, CARDS.findIndex(c => c.t.startsWith(t)));
  if (!T) return doc.setup.players.filter(p => p.here).length > doc.setup.players.length * .7 ? at("Welcome and hype") : 0;
  if (T.final) return at("Awards: build up"); if (T.round === T.rounds) return at("Final round"); if (T.round === 1 && !T.divs.some(d => d.rounds[0].boards.some(x => x.r))) return at("Send-off");
  return at("Between rounds");
}
// four parts of the day, so the script isn't one long row of tabs
const PARTS = [["Opening", [0, 1, 2, 3, 4, 5]], ["Rounds", [6, 7, 8, 9]], ["Awards", [11, 12, 13]], ["For you", ["ties", 10, "blanks"]]];
const at = id => id === "blanks" ? id : CARDS.findIndex(c => c.id === id), ORDER = () => PARTS.flatMap(p => p[1]).map(at);
const partOf = i => PARTS.findIndex(p => p[1].map(at).includes(i));
const empty = doc => DETAILS.filter(d => !doc.setup.emcee[d[0]] && d[0] !== "clock_minutes").length;
const points = t => t.split(/\n\s*\n/).filter(x => x.trim()).map(x => x.trim().split("\n"));
export function view(doc, i, editing) {
  if (!CARDS) return `<div class="card"><p class="mute">Loading the script…</p></div>`;
  const V = values(doc), now = suggest(doc), part = Math.max(0, partOf(i)), ord = ORDER(), pos = ord.indexOf(i), left = empty(doc);
  const body = k => {
    if (k === "blanks") return `<p class="mute">Names, times and points come from Setup. These are the rest. They fill in everywhere, also on paper.</p><div class="grid2">${DETAILS.map(([d, l, ex]) => `<div><label for="em_${d}">${l}</label><input id="em_${d}" data-emd="${d}" value="${esc(doc.setup.emcee[d] || "")}" placeholder="${esc(ex)}"></div>`).join("")}</div>`;
    const c = CARDS[k], t = cardText(doc, k), own = (doc.setup.cards || {})[c.id] !== undefined;
    return `<p class="mute">${fill(c.w, V)}</p>` + (editing ? `<textarea id="emt" style="min-height:300px;font:16px/1.5 inherit">${esc(t)}</textarea><p class="mute">Blank line between points. The first line of each point is the bold one. Start a line with "Or:" for another way to say it. Words in {braces} fill in by themselves.</p><div class="row"><button class="main" id="emsave">Save</button><button id="emcancel">Cancel</button>${own ? `<button id="emreset">Back to the suggested text</button>` : ""}</div>`
      : points(t).map(([a, ...r]) => `<div class="cp"><b>${fill(a, V)}</b>${r.map(x => /^Or: /.test(x) ? `<p class="alt"><i>Or</i>${fill(x.slice(4), V)}</p>` : `<p>${fill(x, V)}</p>`).join("")}</div>`).join("") + `<div class="row"><button data-em="${ord[pos - 1]}" ${pos > 0 ? "" : "disabled"}>◀ Back</button><button class="main" data-em="${ord[pos + 1]}" ${pos < ord.length - 1 ? "" : "disabled"} style="flex:1">Next ▶</button><button id="emedit">Edit</button></div>`);
  };
  const name = k => k === "blanks" ? "Fill in the blanks" : CARDS[k].t.replace(/^Awards: (.)/, (m, c) => c.toUpperCase()).replace(" (just for you)", "");
  return `<div class="emhead"><h2>🎤 Emcee script</h2><div class="parts" role="group" aria-label="Part of the day">${PARTS.map((p, k) => `<button data-em="${at(p[1][0])}" class="${k === part ? "on" : ""}" aria-pressed="${k === part}">${p[0]}</button>`).join("")}</div></div>
  ${left && i !== "blanks" ? `<button class="blankbar" data-em="blanks"><span>${left} blank${left === 1 ? "" : "s"} to fill in</span><span>Fill in ›</span></button>` : ""}
  <div class="card cue acc">${PARTS[part][1].map(at).map(k => `<section class="${k === i ? "open" : ""}"><button class="acch" data-em="${k}" aria-expanded="${k === i}"><span>${esc(name(k))}</span>${k === now ? `<em>Now</em>` : k === "blanks" && left ? `<em>${left} left</em>` : ""}<i aria-hidden="true">${k === i ? "−" : "+"}</i></button>${k === i ? `<div class="accb">${body(k)}</div>` : ""}</section>`).join("")}</div>
  <div class="card"><h2>On paper</h2><p class="mute">The whole script in large print, with your details filled in. Anything still blank gets a line to write on.</p><div class="screens"><button class="bigbtn main" id="empdf">✉ Email or share PDF</button><button class="bigbtn" id="emsavepdf">⬇ Save PDF</button><button class="bigbtn" id="emprint">🖨 Print</button></div>
    <p class="mute" style="margin-bottom:0">To email it, pick Gmail or Mail and send it to yourself. The winners' names and tie explanations are on TV > Awards.</p></div>`;
}
// everything in day order, filled in, for paper
export function book(doc) {
  const V = values(doc), f = t => t.replace(/\{(\w+)\}/g, (m, k) => V[k] || V[k] === 0 ? V[k] : `________ (${LBL[k] || k})`);
  return { title: (doc.setup.name ? doc.setup.name + " " : "") + "emcee script", sub: [hostLine(doc.setup), doc.setup.date, doc.setup.venue].filter(Boolean).join("  ·  ") || "Made with Chess Cove",
    parts: PARTS.map(([name, ids]) => ({ name, cards: ids.filter(x => x !== "blanks").map(at).map(k => ({ t: CARDS[k].t, w: f(CARDS[k].w), pts: points(cardText(doc, k)).map(p => p.map(f)) })) })) };
}
