# Builds data/book.json from the Lichess opening list (public domain, github.com/lichess-org/chess-openings). Usage: make_openings.py <folder with a..e.tsv>
import chess,json,os,sys
def h(b): # same short fingerprint as play/js/review.js
    x=2166136261
    for c in b.board_fen()+(" w" if b.turn else " b"): x=((x^ord(c))*16777619)&0xffffffff
    return x
rows=[]; book={}; names={}
for f in "abcde":
    for l in open(os.path.join(sys.argv[1],f+".tsv"),encoding="utf8").read().splitlines()[1:]:
        eco,name,pgn=l.split("\t")[:3]; b=chess.Board(); u=[]
        for t in pgn.split():
            if t[0].isdigit(): continue
            m=b.parse_san(t); u.append(m.uci()); b.push(m); book[h(b)]=1
        rows.append([eco,name," ".join(u)]); names[h(b)]=len(rows)-1
b36=lambda n:(lambda s:s or "0")("".join(reversed([ "0123456789abcdefghijklmnopqrstuvwxyz"[n//36**i%36] for i in range(7)])).lstrip("0"))
json.dump({"rows":rows,"book":" ".join(b36(k) for k in book),"names":{b36(k):v for k,v in names.items()}},open(os.path.join(os.path.dirname(__file__),"..","data","book.json"),"w",encoding="utf8"),separators=(",",":"),ensure_ascii=False)
print(len(rows),"openings,",len(book),"positions")
