// Talks to Stockfish (vendor/stockfish, GPL v3) in plain UCI text. The engine runs as its own program in a Web Worker.
export class Engine {
  constructor(io) { this.io = io; this.q = Promise.resolve(); this.on = null; io.onLine(l => this.on && this.on(l)); this.ready = this.ask("uci", l => l === "uciok"); }
  ask(cmd, done, each) { return new Promise(ok => { this.on = l => { if (each) each(l); if (done(l)) { this.on = null; ok(l); } }; this.io.send(cmd); }); }
  run(f) { const p = this.q.then(() => this.ready).then(f); this.q = p.catch(() => {}); return p; }
  set(o) { for (const k in o) this.io.send(`setoption name ${k} value ${o[k]}`); }
  // lines: [{ uci, cp, mate, pv }] best first, from the side to move; go: "depth 12" or "movetime 300"
  look(fen, { go = "depth 12", multi = 1, elo = 0 } = {}) {
    return this.run(async () => {
      this.set({ UCI_LimitStrength: !!elo, ...(elo ? { UCI_Elo: elo } : {}), MultiPV: multi }); await this.ask("isready", l => l === "readyok"); this.io.send("position fen " + fen); const L = [];
      const end = await this.ask("go " + go, l => l.startsWith("bestmove"), l => { const m = /^info .*?\bdepth (\d+).*?(?: multipv (\d+))?.*? score (cp|mate) (-?\d+)(?! (?:lower|upper)bound).*? pv (.+)$/.exec(l); if (!m) return; const k = / multipv (\d+)/.exec(l); L[(k ? +k[1] : 1) - 1] = { uci: m[5].split(" ")[0], cp: m[3] === "cp" ? +m[4] : (m[4] > 0 ? 10000 - m[4] * 10 : -10000 - m[4] * 10), mate: m[3] === "mate" ? +m[4] : null, pv: m[5].split(" ") }; });
      return { best: end.split(" ")[1], lines: L.filter(Boolean) };
    });
  }
}
let one = null;
export const engine = () => one || (one = new Engine((() => { const w = new Worker(new URL("../../vendor/stockfish/stockfish-19-lite-single.js", import.meta.url)); return { send: t => w.postMessage(t), onLine: f => { w.onmessage = e => String(e.data).split("\n").forEach(l => f(l.trim())); } }; })()));
// chance of winning, 0 to 100, from a score in hundredths of a pawn (the curve Lichess publishes)
export const win = cp => 50 + 50 * (2 / (1 + Math.exp(-.00368208 * cp)) - 1);
