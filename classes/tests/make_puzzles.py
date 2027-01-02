# Takes the raw puzzles from gen.py, proves every mate again with a separate brute-force check, and writes data/puzzles.json
import chess, json, sys, os, random, collections
def mate1s(b):
    o=[]
    for m in b.legal_moves:
        c=b.copy(stack=False); c.push(m)
        if c.is_checkmate(): o.append(m.uci())
    return o
def check(r):
    fen,mv,san,th,l=r; b=chess.Board(fen)
    if not b.is_valid() or not b.turn: return False
    c=b.copy()
    for u,s in zip(mv,san):
        m=chess.Move.from_uci(u)
        if m not in c.legal_moves or c.san(m)!=s: return False
        c.push(m)
    if "mateIn1" in th: return mate1s(b)==[mv[0]]
    if mate1s(b): return False
    if "mateIn2" in th:
        ok=[]
        for m in b.legal_moves:
            c=b.copy(stack=False); c.push(m)
            if c.is_game_over(): continue
            if all(mate1s((lambda d:(d.push(x),d)[1])(c.copy(stack=False))) for x in c.legal_moves): ok.append(m.uci())
        return ok==[mv[0]]
    return True
ROOT=os.path.join(os.path.dirname(__file__),"..")
out=[]; seen=set(); n=collections.Counter(); bad=0
# 1) the Lichess puzzles already in Chess Cove (public domain). Black-to-move ones are mirrored, so White always moves first on the sheets.
LV={("beginner","mateIn1"):1,("easy","mateIn1"):2,("easy","fork"):1,("easy","hangingPiece"):1,("medium","mateIn2"):2,("medium","fork"):2,("medium","pin"):2,("hard","mateIn2"):3,("hard","mateIn3"):3,("hard","sacrifice"):3}
for lv,L in json.load(open(os.path.join(ROOT,"..","data","puzzles.json"))).items():
    for pid,fen,th,mv in L:
        b=chess.Board(fen); ms=[chess.Move.from_uci(u) for u in mv.split()]
        if not b.turn: b=b.mirror(); ms=[chess.Move(chess.square_mirror(m.from_square),chess.square_mirror(m.to_square),m.promotion) for m in ms]
        c=b.copy(); san=[]; good=b.is_valid() and b.turn
        for m in ms:
            if m not in c.legal_moves: good=False; break
            san.append(c.san(m)); c.push(m)
        if not good or (th.startswith("mateIn") and not c.is_checkmate()): bad+=1; continue
        t="hanging" if th=="hangingPiece" else th; l=LV[(lv,th)]; seen.add(b.fen().split()[0]); n[(t,l)]+=1
        out.append({"i":pid,"f":b.fen(),"m":[m.uci() for m in ms],"s":san,"t":[t],"l":l})
# 2) our own small-board puzzles where Lichess's are missing or too crowded for beginners
CAP={("backRank",1):90,("backRank",2):90,("backRank",3):90,("skewer",1):99,("skewer",2):100,("skewer",3):99,("pin",1):50,("pin",2):50,("pin",3):50,("hanging",1):80,("hanging",2):80,("hanging",3):80,("mateIn1",1):80,("fork",1):50,("fork",3):99}
R=json.load(open(sys.argv[1])); random.seed(7); random.shuffle(R); own=collections.Counter()
for r in R:
    k=r[0].split()[0]; key=(r[3][-1],r[4])
    if k in seen or own[key]>=CAP.get(key,0): continue
    if not check(r): bad+=1; continue
    seen.add(k); own[key]+=1; n[key]+=1; out.append({"i":"c%d"%sum(own.values()),"f":r[0],"m":r[1],"s":r[2],"t":r[3],"l":r[4]})
json.dump(out,open(os.path.join(ROOT,"data","puzzles.json"),"w"),separators=(",",":")); print(len(out),"kept,",sum(own.values()),"ours,",bad,"failed",sorted(n.items()))
