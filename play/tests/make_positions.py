# Endgame and middlegame collection. Stockfish checks that each one is really a win or a draw as labelled.
import chess,chess.engine,json,os,sys
E=[("King and queen","w","win","8/8/8/4k3/8/8/8/3QK3 w - - 0 1","Shrink his box with the queen, a knight's move away. Then bring your king. Watch for stalemate.",1),
("King and rook","w","win","8/8/8/4k3/8/8/8/R3K3 w - - 0 1","The rook builds a wall. When the kings face each other, check from the side.",2),
("Two rooks: the ladder","w","win","8/8/3k4/7R/8/8/8/1K4R1 w - - 0 1","One rook guards a row, the other checks on the next.",1),
("Two bishops","w","win","8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1","Keep the bishops side by side to build a wall, and use your king. Mate comes in a corner.",3),
("King in front of the pawn","w","win","4k3/8/4K3/4P3/8/8/8/8 w - - 0 1","King first, pawn second. Step aside at the right moment.",1),
("Hold the draw","b","draw","4k3/8/4P3/4K3/8/8/8/8 b - - 0 1","Stay straight in front of the pawn, and step straight back. That keeps the kings facing each other.",2),
("The rook pawn draw","b","draw","7k/8/6K1/7P/8/8/8/8 b - - 0 1","On the edge, your king in the corner always draws. Don't leave it.",1),
("Run, pawn, run","w","win","8/8/8/P6k/8/8/8/K7 w - - 0 1","Draw a square from the pawn to the last row. If the king can't step into it, the pawn wins the race.",1),
("Pawn breakthrough","w","win","8/ppp3k1/8/PPP5/8/8/6K1/8 w - - 0 1","Push the middle pawn and give up two to let one through.",2),
("Queen against a pawn","w","win","8/8/8/8/6K1/8/3kp3/Q7 w - - 0 1","Check and pin until his king blocks his own pawn. Then bring your king one step.",3),
("Lucena: build a bridge","w","win","1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1","Check his king away, then put your rook on the 4th rank to block the side checks.",3),
("Vancura: guard from the side","b","draw","R7/6k1/P4r2/8/4K3/8/8/8 b - - 0 1","Keep your rook on the side, watching the edge pawn. When his king comes to help, check him from the side.",3),
("The short side","b","draw","5k2/R7/4K3/4P3/8/8/8/1r6 b - - 0 1","Keep your king on the side with fewer files, and your rook far away on the other side, ready to check.",3),
("Philidor: the third rank","b","draw","4k3/R7/7r/4P3/3K4/8/8/8 b - - 0 1","Keep your rook on your third rank. When the pawn steps there, go to the far end and check from behind.",3),
("The wrong bishop","b","draw","7k/8/6K1/7P/8/8/4B3/8 b - - 0 1","His bishop can't cover the corner square. Stay in the corner and it's a draw.",2),
("Extra pawn with rooks off","w","win","6k1/5ppp/8/8/8/8/PP3PPP/6K1 w - - 0 1","Make a passed pawn on the side where you have more. His king has to chase it, and yours eats the rest.",2)]
G={g["n"]:g for g in json.load(open(os.path.join(os.path.dirname(__file__),"..","data","games.json")))["games"]}
def at(name,ply):
    b=chess.Board(); [b.push_uci(u) for u in G[name]["m"][:ply]]; return b.fen()
M=[("Attack a king in the middle","w",at("The Opera Game",22),"Black hasn't castled. Open lines and bring every piece. What's still at home?","Morphy vs the Duke and the Count, 1858"),
("Double check","w",at("Reti's double check",16),"Your queen can pull the king onto a bad square.","Reti vs Tartakower, 1910"),
("Bring the king out","w",at("The king hunt",20),"Count your attackers near his king. Then look at h7.","Edward Lasker vs Thomas, 1912"),
("A quiet move, then a storm","w",at("The Evergreen Game",38),"Your rooks are lined up. Which one goes in first?","Anderssen vs Dufresne, 1852"),
("The windmill","b",at("The Game of the Century",35),"Check, take, check, take. Your pieces are worth more than the queen.","Byrne vs Fischer, 1956"),
("The Greek gift","w","rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1","Bishop, knight and queen are all pointed at the king.",""),
("Knight on an outpost","w","r4rk1/pp3ppp/3p4/4p3/4P3/2N5/PPP2PPP/R4RK1 w - - 0 1","Find the square no pawn can ever attack. Then double on the d file.",""),
("Rook on the 7th","w","6k1/1p3pp1/p6p/8/8/8/1P3PPP/3R2K1 w - - 0 1","Go behind the pawns and keep the king on the edge.",""),
("Wreck the king's pawns","w","r1bq1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P3/2NP1N2/PPP2PPP/R2QK2R w KQ - 0 1","The f6 knight is pinned. Add pressure, then trade on f6.",""),
("Trade when you're ahead","w","3r2k1/4bpp1/7p/8/4N3/6B1/5PPP/3R2K1 w - - 0 1","You're up a knight. Fewer pieces means an easier win.","")]
e=chess.engine.SimpleEngine.popen_uci(["node",sys.argv[1]],timeout=30); out={"end":[],"mid":[]}; bad=0
for n,s,goal,f,tip,l in E:
    b=chess.Board(f); assert b.is_valid(),n; v=e.analyse(b,chess.engine.Limit(depth=26))["score"].pov(s=="w").score(mate_score=9999); ok=v>350 if goal=="win" else -160<v<=160; bad+=not ok; print("" if ok else "<<<",n,goal,v); out["end"].append(dict(n=n,side=s,goal=goal,f=f,tip=tip,l=l))
for n,s,f,tip,src in M:
    b=chess.Board(f); assert b.is_valid() and b.turn==(s=="w"),n; r=e.analyse(b,chess.engine.Limit(depth=18)); v=r["score"].pov(s=="w").score(mate_score=9999); ok=v>60; bad+=not ok; print("" if ok else "<<<",n,v,b.san(r["pv"][0])); out["mid"].append(dict(n=n,side=s,goal="win",f=f,tip=tip,src=src))
e.quit(); json.dump(out,open(os.path.join(os.path.dirname(__file__),"..","data","positions.json"),"w"),separators=(",",":")); print("bad",bad)
