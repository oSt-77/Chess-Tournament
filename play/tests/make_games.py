# Famous games and openings. Every move is checked as legal (and every mate as mate) before it's written.
import chess,json,os
G=[
("The Opera Game","Paul Morphy vs the Duke of Brunswick and Count Isouard","Paris, 1858","Every piece joins the attack. The best first game to learn.","e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#",{13:"Two threats at once: f7 and b7.",19:"A knight for two pawns and open lines.",23:"Castling brings a rook into the attack with no time lost.",31:"The queen sacrifice. Black must take.",33:"Rook and bishop finish it."},1),
("The Immortal Game","Adolf Anderssen vs Lionel Kieseritzky","London, 1851","White gives up both rooks and the queen, and mates with three small pieces.","e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#",{3:"The King's Gambit: a pawn for fast attack.",35:"White lets both rooks go.",43:"The queen goes too, to pull the knight away from e7.",45:"Checkmate with two knights and a bishop."},1),
("The Evergreen Game","Adolf Anderssen vs Jean Dufresne","Berlin, 1852","A quiet rook move, then a queen sacrifice and a double check.","e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#",{7:"The Evans Gambit.",37:"A quiet move that sets everything up.",41:"The queen pulls the king out.",43:"Double check. The king has to run."},1),
("The Game of the Century","Donald Byrne vs Bobby Fischer","New York, 1956","Fischer was 13. He lets his queen go and wins with teamwork.","Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6 Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ Kg1 Ne2+ Kf1 Nc3+ Kg1 axb6 Qb4 Ra4 Qxb6 Nxd1 h3 Rxa2 Kh2 Nxf2 Re1 Rxe1 Qd8+ Bf8 Nxe1 Bd5 Nf3 Ne4 Qb8 b5 h4 h5 Ne5 Kg7 Kg1 Bc5+ Kf1 Ng3+ Ke1 Bb4+ Kd1 Bb3+ Kc1 Ne2+ Kb1 Nc3+ Kc1 Rc2#",{22:"The knight can't be taken safely.",34:"Leaving the queen! The most famous move of the game.",36:"The windmill: check, grab, check, grab.",82:"Rook, bishops and knight work together for mate."},1),
("Reti's double check","Richard Reti vs Savielly Tartakower","Vienna, 1910","Eleven moves. The clearest double check ever played.","e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8#",{15:"White castles and leaves the knight hanging, on purpose.",17:"Queen sacrifice.",19:"Double check: bishop and rook together."},1),
("The king hunt","Edward Lasker vs George Alan Thomas","London, 1912","Black's king walks from g8 all the way to g1.","d4 e6 Nf3 f5 Nc3 Nf6 Bg5 Be7 Bxf6 Bxf6 e4 fxe4 Nxe4 b6 Ne5 O-O Bd3 Bb7 Qh5 Qe7 Qxh7+ Kxh7 Nxf6+ Kh6 Neg4+ Kg5 h4+ Kf4 g3+ Kf3 Be2+ Kg2 Rh2+ Kg1 Kd2#",{21:"Queen takes h7! The hunt begins.",23:"Double check.",35:"The king steps aside and the rook gives mate."},1),
("Legal's mate","A trap credited to Kermur de Legal","Paris, 1700s","Watch what happens when Black grabs the queen.","e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#",{9:"The knight leaves the pin and offers the queen.",10:"Greedy. Taking the knight was better.",13:"Three small pieces, mate."},1),
("Greco's quick win","From the notes of Gioachino Greco","About 1620","One of the oldest recorded traps. Black goes after a rook and loses the king.","e4 b6 d4 Bb7 Bd3 f5 exf5 Bxg2 Qh5+ g6 fxg6 Nf6 gxh7+ Nxh5 Bg6#",{9:"Check first. The rook on h1 can wait.",13:"Discovered check from the queen. Black takes her, and that loses.",15:"Mate on move 8."},1)]
O=[("Italian Game","w","Easy to learn and aims at f7.","e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O",["Bishop to c4 looks at f7.","c3 gets ready for d4.","Castle early."]),
("Scotch Game","w","Opens the middle right away.","e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 Bd3 d5",["Trade center pawns and get open lines.","Bring pieces out fast."]),
("Ruy Lopez","w","A classic played by world champions.","e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O",["The bishop pressures the knight that guards e5.","White builds slowly toward d4."]),
("London System","w","The same setup against almost anything.","d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3",["Bishop out before e3.","Pawns on c3, d4 and e3 make a strong wall."]),
("Queen's Gambit","w","Offers a side pawn for control of the middle.","d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7",["It isn't really a sacrifice. White usually gets the pawn back.","Pressure on d5."]),
("King's Gambit","w","Old, sharp and fun.","e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5",["A pawn for a fast attack.","Watch your own king."]),
("Vienna Game","w","Like the King's Gambit, but safer.","e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7",["Knight first, then f4."]),
("Two Knights Defense","b","Black fights back against the Italian.","e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6",["Know this one, because many kids attack f7 with Ng5.","Answer with d5, then Na5."]),
("Sicilian Defense","b","The fighting answer to e4.","e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6",["Trade a side pawn for a center pawn.","Black plays on the c file."]),
("French Defense","b","Solid, with a pawn chain.","e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6",["Attack White's chain at the base with c5.","The light bishop is the problem piece."]),
("Caro-Kann Defense","b","Solid, and the bishop gets out.","e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6",["Support d5 with c6.","Get the bishop out before e6."]),
("Scandinavian Defense","b","Simple plans and quick to learn.","e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6",["The queen moves twice, but the plan is easy to remember."]),
("King's Indian Defense","b","Let White build, then attack.","d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5",["Castle fast.","Hit the center with e5."]),
("Slav Defense","b","A sturdy answer to the Queen's Gambit.","d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5",["c6 guards d5 and keeps the bishop free."])]
def run(m,mate=False):
    b=chess.Board(); u=[]; s=[]
    for x in m.split(): k=b.parse_san(x); s.append(b.san(k)); u.append(k.uci()); b.push(k)
    if mate: assert b.is_checkmate(),m
    return u,s
out={"games":[],"openings":[]}
for n,p,w,why,m,notes,mate in G: u,s=run(m,mate); out["games"].append(dict(n=n,p=p,w=w,why=why,m=u,s=s,notes=notes))
for n,side,why,m,ideas in O: u,s=run(m); out["openings"].append(dict(n=n,side=side,why=why,m=u,s=s,ideas=ideas))
json.dump(out,open(os.path.join(os.path.dirname(__file__),"..","data","games.json"),"w"),separators=(",",":"))
print(len(G),"games,",len(O),"openings checked")
if __name__=="__main__":
    for g in out["games"]: print(g["n"],{k:g["s"][int(k)-1] for k in g["notes"]})
