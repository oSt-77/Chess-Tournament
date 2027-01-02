# Makes kid-friendly puzzles from random legal positions and proves each one by search.
import chess, random, json, sys, multiprocessing as mp, time
V={1:1,2:3,3:3,4:5,5:9,6:0}
def mat(b,c): return sum(V[p.piece_type]*(1 if p.color==c else -1) for p in b.piece_map().values())
def qs(b,a,be,d=0):
    if b.is_check():
        ms=list(b.legal_moves)
        if not ms: return -1000
        if d>6: return mat(b,b.turn)
        best=-2000
    else:
        s=mat(b,b.turn)
        if s>=be: return s
        a=max(a,s); best=s; ms=list(b.generate_legal_captures())+[m for m in b.legal_moves if m.promotion==5 and not b.is_capture(m)]
        if d>8: return best
    ms.sort(key=lambda m:-(V[b.piece_type_at(m.to_square) or 1]*10-V[b.piece_type_at(m.from_square)]))
    for m in ms:
        b.push(m); v=-qs(b,-be,-a,d+1); b.pop()
        best=max(best,v); a=max(a,v)
        if a>=be: break
    return best
def ab(b,d,a,be):
    if b.is_checkmate(): return -1000-d
    if b.is_stalemate() or b.is_insufficient_material(): return 0
    if d<=0: return qs(b,a,be)
    best=-5000
    ms=sorted(b.legal_moves,key=lambda m:-(b.is_capture(m)*10+b.gives_check(m)*5))
    for m in ms:
        b.push(m); v=-ab(b,d-1,-be,-a); b.pop()
        best=max(best,v); a=max(a,v)
        if a>=be: break
    return best
def mates1(b):
    out=[]
    for m in b.legal_moves:
        if b.gives_check(m):
            b.push(m)
            if b.is_checkmate(): out.append(m)
            b.pop()
    return out
def forced2(b,m):
    b.push(m)
    try:
        r=list(b.legal_moves)
        if not r: return None
        line=None
        for x in r:
            b.push(x); k=mates1(b); b.pop()
            if not k: return None
            if line is None or len(k)==1: line=(x,k[0])
        return line
    finally: b.pop()
def rpos(rnd,strong,weak,npw,npb):
    b=chess.Board(None); used=set()
    def put(pt,c,sqs):
        s=[q for q in sqs if q not in used]
        if not s: return
        q=rnd.choice(s); used.add(q); b.set_piece_at(q,chess.Piece(pt,c))
    W,B=True,False
    put(6,W,[chess.G1,chess.H1,chess.G1,chess.B1,chess.C1,chess.F1,chess.G2])
    put(6,B,[chess.G8,chess.H8,chess.G8,chess.B8,chess.C8,chess.E8,chess.F8,chess.D8,chess.D7,chess.E7,chess.F7,chess.H7,chess.H6])
    # pawns near their homes, one per file
    for c,n in((W,npw),(B,npb)):
        k=chess.square_file(b.king(c)); fs=sorted(range(8),key=lambda f:abs(f-k)+rnd.random()*3)[:n]
        for f in fs:
            r=rnd.choices([1,2,3],[7,3,1])[0]; r=r if c else 7-r; q=chess.square(f,r)
            if q not in used: used.add(q); b.set_piece_at(q,chess.Piece(1,c))
    for pt in strong: put(pt,W,range(64))
    for pt in weak: put(pt,B,range(64))
    b.turn=W
    return b
def rays(b,sq,pt):
    ds=[]
    if pt in(3,5): ds+=[(1,1),(1,-1),(-1,1),(-1,-1)]
    if pt in(4,5): ds+=[(1,0),(-1,0),(0,1),(0,-1)]
    for df,dr in ds:
        f,r=chess.square_file(sq)+df,chess.square_rank(sq)+dr; hit=[]
        while 0<=f<8 and 0<=r<8 and len(hit)<2:
            q=chess.square(f,r); p=b.piece_at(q)
            if p: hit.append((q,p))
            f+=df; r+=dr
        if len(hit)==2: yield hit
def tag(b,m):
    """name the idea of a winning move (white to move)"""
    cap=b.piece_type_at(m.to_square); c=b.copy(); c.push(m); pt=c.piece_type_at(m.to_square); me=V[pt] if pt!=6 else 0
    if cap and V[cap]>=3 and not c.attackers(False,m.to_square): return "hanging"
    if cap: return None
    tg=[]
    for q in c.attacks(m.to_square):
        p=c.piece_at(q)
        if p and p.color==False and p.piece_type!=1:
            if p.piece_type==6 or V[p.piece_type]>me or not c.attackers(False,q): tg.append(q)
    sk=pn=None
    if pt in(3,4,5):
        for (q1,p1),(q2,p2) in rays(c,m.to_square,pt):
            if p1.color or p2.color: continue
            a,z=(99 if p1.piece_type==6 else V[p1.piece_type]),(99 if p2.piece_type==6 else V[p2.piece_type])
            if a>z and z>=3 and a>=5: sk=(q1,q2)
            if z>a and a>=3 and z>=9: pn=(q1,q2)
    if sk: return "skewer" if len(tg)<=1 else None
    if pn: return "pin" if len(tg)<=1 else None
    if len(tg)>=2: return "fork"
    return None
def san(b,ms):
    c=b.copy(); o=[]
    for m in ms: o.append(c.san(m)); c.push(m)
    return o
def work(a):
    seed,secs=a; rnd=random.Random(seed); out=[]; t=time.time()
    S1=[[5],[4,4],[5,4],[5,2],[5,3],[4,2],[4,3],[5,4,2],[5,3,2],[5,4,3],[4,4,2],[4,3,2],[5,4,3,2]]
    while time.time()-t<secs:
        strong=rnd.choice(S1); weak=rnd.choice([[4],[2],[3],[4,2],[4,3],[5,4],[4,4],[5,2],[5,3],[5,4,2],[4,4,3],[4,2,3],[5,4,3]])
        npw,npb=rnd.choice([(2,2),(3,3),(4,4),(3,4),(5,5)])
        b=rpos(rnd,strong,weak,npw,npb)
        if not b.is_valid() or b.is_check(): continue
        if b.king(True) is None: continue
        b2=b.copy(); b2.turn=False
        if b2.is_check(): continue
        n=len(b.piece_map()); 
        # Black must not already be down a mountain
        m1=mates1(b)
        if len(m1)==1:
            m=m1[0]
            if m.promotion: continue
            th=["mateIn1"]; bk=b.king(False)
            if chess.square_rank(bk)==7 and chess.square_rank(m.to_square)==7 and b.piece_type_at(m.from_square) in(4,5) and sum(1 for q in chess.SquareSet(chess.BB_KING_ATTACKS[bk]) if chess.square_rank(q)==6 and b.piece_type_at(q)==1 and not b.color_at(q))>=2: th.append("backRank")
            pt=b.piece_type_at(m.from_square); nchk=sum(b.gives_check(x) for x in b.legal_moves)
            lvl=1 if n<=10 and nchk<=5 else 3 if n>=15 or nchk>=10 else 2
            out.append((b.fen(),[m.uci()],san(b,[m]),th,lvl)); continue
        if m1: continue
        d0=mat(b,True)
        if d0>7: continue
        r=rnd.random()
        # mate in 2: a check first, all replies mated, and no other first move works
        cand=[m for m in b.legal_moves if b.gives_check(m)]
        found=None
        for m in cand:
            l=forced2(b,m)
            if l:
                if found: found="many"; break
                found=(m,)+l
        if found and found!="many":
            if not any(forced2(b,m) for m in b.legal_moves if not b.gives_check(m)):
                m,x,y=found
                out.append((b.fen(),[m.uci(),x.uci(),y.uci()],san(b,[m,x,y]),["mateIn2"],2 if n<=11 else 3))
            continue
        if found: continue
        # winning material: exactly one move keeps a 2+ pawn lead over every other move
        if d0>3 or d0<-6: continue
        T={}
        for m in b.legal_moves:
            g=tag(b,m)
            if g: T[m]=g
        if not T: continue
        b.turn=False; thr=-qs(b,-3000,3000) if not b.is_check() else 0; b.turn=True
        sc=[]
        for m in b.legal_moves:
            b.push(m); sc.append((-ab(b,1,-5000,5000),m.uci(),m)); b.pop()
        sc.sort(key=lambda z:-z[0]); 
        if len(sc)<2 or sc[0][2] not in T or sc[0][0]-sc[1][0]<2 or sc[0][0]-d0<2: continue
        m=sc[0][2]; 
        # deeper proof
        vals=[]
        for v,_,x in sc[:4]:
            b.push(x); vals.append(-ab(b,3,-5000,5000)); b.pop()
        if vals[0]-max(vals[1:])<2 or vals[0]-d0<2 or vals[0]>900: continue
        g=T[m]; line=[m]
        b.push(m)
        if g!="hanging":
            # the best defence, then the capture that wins the piece
            bs=None
            for x in b.legal_moves:
                b.push(x); v=ab(b,2,-5000,5000); b.pop()
                if bs is None or v<bs[0]: bs=(v,x)
            b.push(bs[1]); w=None
            for x in b.legal_moves:
                b.push(x); v=-ab(b,1,-5000,5000); b.pop()
                if w is None or v>w[0]: w=(v,x)
            cap=b.is_capture(w[1]) and V[b.piece_type_at(w[1].to_square) or 1]>=3; b.pop(); b.pop()
            if not cap: continue
            line+= [bs[1],w[1]]
        else: b.pop()
        out.append((b.fen(),[x.uci() for x in line],san(b,line),[g],1 if (g=="hanging" and n<=12) or n<=9 else 3 if n>=14 else 2))
    return out
if __name__=="__main__":
    N=mp.cpu_count(); secs=int(sys.argv[1]); 
    with mp.Pool(N) as p: R=sum(p.map(work,[(i+int(sys.argv[2]),secs) for i in range(N)]),[])
    json.dump(R,open(sys.argv[3],"w"))
    from collections import Counter
    print(len(R),Counter((r[3][-1],r[4]) for r in R))
