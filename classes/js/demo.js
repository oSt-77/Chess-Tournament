// A pretend class for trying things out. Every name and detail is made up.
import { uid, } from "./store.js"; import { iso } from "./roster.js";
export function demo() {
  const K = [["Avery", "Stone", "2", ""], ["Milo", "Park", "3", "Peanuts"], ["Zara", "Quinn", "3", ""], ["Theo", "Banks", "4", "", 1], ["Nora", "Fields", "1", "Dairy"], ["Eli", "Marsh", "5", "", 1], ["Ruby", "Lane", "2", ""], ["Owen", "Hale", "4", ""], ["Ivy", "Brook", "K", ""]];
  const clue = ["Green backpack, loves pawns", "Always first to set up", "", "Plays with his brother", "", "Asks great questions", "Sparkly shoes", "", "Youngest in class"];
  const st = K.map(([first, last, grade, allergy, adv], i) => ({ id: uid(), first, last, grade, allergy, adv: !!adv, note: "", clue: clue[i], parents: [{ name: "Sam " + last, phone: "555-010-01" + (10 + i), email: first.toLowerCase() + ".parent@example.com" }] }));
  const d = new Date(), dates = [...Array(8)].map((_, i) => { const x = new Date(d); x.setDate(x.getDate() + (i - 2) * 7); return iso(x); }), I = st.map(s => s.id), pt = (s, r) => ({ s: I[s], r, v: 1, at: 0 });
  return { id: uid(), demo: true, school: "Demo Elementary", time: "2:45-3:45 pm", dates, skips: [], students: st, sheets: [], meets: {
    1: { absent: [I[7]], pts: [pt(0, "challenge"), pt(1, "help"), pt(3, "puzzle"), pt(3, "puzzle")], games: [], photos: [], note: "" },
    2: { absent: [], pts: [pt(5, "puzzle"), pt(6, "kind"), pt(2, "challenge")], games: [{ a: I[3], b: I[7], r: "A" }, { a: I[5], b: I[1], r: "A" }, { a: I[0], b: I[6], r: "D" }, { a: I[2], b: I[4], r: "B" }], photos: [], note: "Repeat stalemate with the younger table." } } };
}
