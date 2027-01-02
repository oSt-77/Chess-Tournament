// Practice opponents. From 1350 up, Stockfish limits its own strength (its UCI_Elo setting). Below that, Stockfish goes no lower,
// so these bots look at every move and pick one the way a player at that level might:
//   t    how far they usually stray from the best move (in hundredths of a pawn)
//   slip how often they miss something, and cap the most a slip can cost, so nobody gives a queen away for nothing on move 5
//   bk   how many opening moves they know
// They're steadiest in the opening and shakiest in the endgame, like most players. Their ratings are our estimates.
export const BOTS = [
  { id: "pip", n: "Pip", r: 300, d: "Just learned how the pieces move", t: 260, slip: 0.58, cap: 1000, bk: 1 }, { id: "moss", n: "Moss", r: 500, d: "Grabs pieces, forgets to look twice", t: 215, slip: 0.47, cap: 850, bk: 2 },
  { id: "juno", n: "Juno", r: 700, d: "Knows the basics, misses forks", t: 160, slip: 0.35, cap: 680, bk: 3 }, { id: "otto", n: "Otto", r: 900, d: "Solid, but slips once or twice", t: 138, slip: 0.29, cap: 590, bk: 4 },
  { id: "wren", n: "Wren", r: 1100, d: "Sees most simple tactics", t: 122, slip: 0.27, cap: 530, bk: 5 }, { id: "atlas", n: "Atlas", r: 1350, d: "Club beginner", elo: 1350 }, { id: "nova", n: "Nova", r: 1550, d: "Punishes loose pieces", elo: 1550 },
  { id: "rook", n: "Sable", r: 1800, d: "Strong club player", elo: 1800 }, { id: "iris", n: "Iris", r: 2100, d: "Expert", elo: 2100 }, { id: "max", n: "Full Stockfish", r: 3000, d: "Nobody beats this one. Good for studying", full: 1 }];
// h: the moves so far; book: every known opening as a list of moves
export async function botMove(E, fen, legal, bot, { rnd = Math.random, h = [], book = null } = {}) {
  if (bot.full) return (await E.look(fen, { go: "movetime 600" })).best;
  const know = bot.bk || 5; if (book && h.length < know * 2) { const k = h.join(" "), N = {}; for (const r of book) if (h.length ? r.startsWith(k + " ") : true) { const u = r.slice(k ? k.length + 1 : 0).split(" ")[0]; if (u) N[u] = (N[u] || 0) + 1; } const L = Object.entries(N).filter(([u, n]) => legal.includes(u) && n > 3); if (L.length) { let x = rnd() * L.reduce((a, c) => a + c[1], 0); for (const [u, n] of L) if ((x -= n) <= 0) return u; } }
  if (bot.elo) return (await E.look(fen, { go: "movetime 250", elo: bot.elo })).best;
  const { lines } = await E.look(fen, { go: "depth 6", multi: Math.min(40, legal.length) }), top = Math.min(900, lines[0].cp), M = lines.map(l => ({ u: l.uci, d: Math.max(0, top - Math.min(900, l.cp)) }));
  const men = (fen.split(" ")[0].match(/[nbrq]/gi) || []).length, end = men <= 5, open = h.length < 16, slip = bot.slip * (open ? .45 : end ? 1.5 : 1), cap = bot.cap * (open ? .5 : 1), t = bot.t * (open ? .7 : end ? 1.4 : 1);
  // a mate in one or a piece hanging in plain sight is seen most of the time, more often by stronger bots
  const see = lines[0].mate === 1 ? 1 - bot.slip * .8 : 1 - slip, bad = rnd() > see;
  const P = bad ? M.filter(m => m.d >= 60 && m.d <= cap) : M.filter(m => m.d <= Math.max(40, t * 1.5)), A = P.length ? P : M.filter(m => m.d <= cap), Q = A.length ? A : [M[0]], w = Q.map(m => Math.exp(-m.d / (bad ? cap : t))); let x = rnd() * w.reduce((a, c) => a + c, 0);
  for (let i = 0; i < w.length; i++) if ((x -= w[i]) <= 0) return Q[i].u; return Q[0].u;
}
