// Judges saved bot games and prints loss per move, accuracy and "played like" against the real strength, to tune RATE in review.js.
// node play/tests/rate.mjs <engine.cjs> <file of games> [max games]
import fs from "node:fs"; import { io } from "./ladder.mjs"; import { Engine } from "../js/engine.js"; import { judge, hash } from "../js/review.js"; import { Chess } from "../../vendor/chess.js";
const X = io(process.argv[2]), E = new Engine(X), B = new Set(JSON.parse(fs.readFileSync(new URL("../data/book.json", import.meta.url))).book.split(" "));
for (const l of fs.readFileSync(process.argv[3], "utf8").trim().split("\n").slice(0, +process.argv[4] || 99)) { const [w, b, r, ...m] = l.split(" "), c = new Chess(); m.forEach(u => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); const h = c.history({ verbose: true }), J = await judge(h, (f, o) => E.look(f, o), B, () => {}, "depth 11", { w: +b, b: +w, res: +r });
  for (const [s, e] of [["w", w], ["b", b]]) { const t = J.sum[s]; console.log([e, t.q, t.cpl.toFixed(0), t.acc.toFixed(1), Math.round(t.raw || 0), t.elo].join(" ")); } }
X.end(); process.exit(0);
