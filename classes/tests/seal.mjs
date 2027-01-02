// Locks or opens the lesson files. The code is never in this repo; pass it in COVE_KEY.
// COVE_KEY=... node classes/tests/seal.mjs        make_lessons.py -> lessons.src.bin, data/lessons.json -> data/lessons.bin
// COVE_KEY=... node classes/tests/seal.mjs open   the other way around, to edit them or run the tests
import fs from "node:fs"; import { seal, unseal } from "../js/lock.js"; const d = new URL("../", import.meta.url).pathname, k = process.env.COVE_KEY; if (!k) throw new Error("Set COVE_KEY");
const F = [["tests/make_lessons.py", "tests/lessons.src.bin"], ["data/lessons.json", "data/lessons.bin"], ["data/puzzles.json", "data/puzzles.bin"], ...["games", "positions", "book"].map(x => [`../play/data/${x}.json`, `../play/data/${x}.bin`])];
for (const [a, b] of F) if (!fs.existsSync(d + (process.argv[2] === "open" ? b : a))) console.log("skipped", a); else if (process.argv[2] === "open") fs.writeFileSync(d + a, await unseal(fs.readFileSync(d + b), k)); else { const t = fs.readFileSync(d + a, "utf8"); fs.writeFileSync(d + b, await seal(t, k)); if (await unseal(fs.readFileSync(d + b), k) !== t) throw new Error("check failed"); console.log(b, fs.statSync(d + b).size); }
