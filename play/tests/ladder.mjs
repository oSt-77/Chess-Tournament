// Plays the practice bots against each other to check that each one really is stronger than the one below it.
// node play/tests/ladder.mjs <engine.cjs> <games per pair> [pair number]. With a folder in SAVE, the games are kept for play/tests/rate.mjs.
import { spawn } from "node:child_process"; import fs from "node:fs"; import { Engine } from "../js/engine.js"; import { BOTS, botMove } from "../js/bots.js"; import { Chess } from "../../vendor/chess.js";
export const io = f0 => { const p = spawn("node", [f0]); let b = "", f = () => {}; p.stdout.on("data", d => { b += d; const L = b.split("\n"); b = L.pop(); L.forEach(l => f(l.trim())); }); return { send: t => p.stdin.write(t + "\n"), onLine: x => { f = x; }, end: () => p.kill() }; };
if (process.argv[1].endsWith("ladder.mjs")) {
  const X = io(process.argv[2]), E = new Engine(X), N = +process.argv[3] || 6, book = JSON.parse(fs.readFileSync(new URL("../data/book.json", import.meta.url))).rows.map(r => r[2]), all = BOTS.slice(0, 9), pairs = all.slice(0, -1).map((b, i) => [all[i + 1], b]).filter((_, i) => process.argv[4] == null || i === +process.argv[4]);
  for (const [hi, lo] of pairs) { let s = 0; for (let g = 0; g < N; g++) { const c = new Chess(), w = g % 2 ? lo : hi, bl = g % 2 ? hi : lo, h = []; while (!c.isGameOver() && h.length < 160) { const mv = c.moves({ verbose: true }).map(m => m.lan), u = await botMove(E, c.fen(), mv, c.turn() === "w" ? w : bl, { h, book }); h.push(u); c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); }
      let r; if (c.isCheckmate()) r = c.turn() === "b" ? 1 : 0; else if (c.isGameOver()) r = .5; else { const q = (await E.look(c.fen(), { go: "depth 8" })).lines[0].cp * (c.turn() === "w" ? 1 : -1); r = q > 300 ? 1 : q < -300 ? 0 : .5; } s += w === hi ? r : 1 - r; if (process.env.SAVE) fs.appendFileSync(process.env.SAVE + `/g${process.argv[4] ?? ""}.txt`, `${w.r} ${bl.r} ${r} ${h.join(" ")}\n`); }
    console.log(`${hi.n} (${hi.r}) scored ${s}/${N} against ${lo.n} (${lo.r})`); }
  X.end(); process.exit(0);
}
