// Practice opponents. From 1350 up, Stockfish limits its own strength (its UCI_Elo setting). Below that, Stockfish goes no lower,
// so these bots look at a few good and bad moves and sometimes pick the worse one. Their numbers are our estimates.
export const BOTS = [
  { id: "pip", n: "Pip", r: 300, d: "Just learned how the pieces move", b: .8, t: 500 }, { id: "moss", n: "Moss", r: 500, d: "Grabs pieces, forgets to look twice", b: .66, t: 400 },
  { id: "juno", n: "Juno", r: 700, d: "Knows the basics, misses forks", b: .53, t: 320 }, { id: "otto", n: "Otto", r: 900, d: "Solid, but slips once or twice", b: .4, t: 260 },
  { id: "wren", n: "Wren", r: 1100, d: "Sees most simple tactics", b: .24, t: 190 }, { id: "atlas", n: "Atlas", r: 1350, d: "Club beginner", elo: 1350 }, { id: "nova", n: "Nova", r: 1550, d: "Punishes loose pieces", elo: 1550 },
  { id: "rook", n: "Sable", r: 1800, d: "Strong club player", elo: 1800 }, { id: "iris", n: "Iris", r: 2100, d: "Expert", elo: 2100 }, { id: "max", n: "Full Stockfish", r: 3000, d: "Nobody beats this one. Good for studying", full: 1 }];
export async function botMove(E, fen, legal, bot, rnd = Math.random) {
  if (bot.full) return (await E.look(fen, { go: "movetime 600" })).best;
  if (bot.elo) return (await E.look(fen, { go: "movetime 250", elo: bot.elo })).best;
  if (rnd() < bot.b) return legal[Math.floor(rnd() * legal.length)];
  const { lines } = await E.look(fen, { go: "depth 5", multi: Math.min(10, legal.length) }), top = lines[0].cp, w = lines.map(l => Math.exp(-(Math.min(top, 1500) - Math.min(l.cp, 1500)) / bot.t)); let x = rnd() * w.reduce((a, c) => a + c, 0);
  for (let i = 0; i < w.length; i++) if ((x -= w[i]) <= 0) return lines[i].uci; return lines[0].uci;
}
