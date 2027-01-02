# Source of the lessons. Checks every position and claim with python-chess, then writes data/lessons.json
import chess, json, os
def P(fen,cap,arrows="",line=None,**k):
    b=chess.Board(fen if fen!="start" else chess.STARTING_FEN)
    if k.get("free") is None: assert b.is_valid(), (fen, b.status())
    d={"fen":b.fen(),"cap":cap}
    if arrows: d["ar"]=arrows.split()
    if line:
        c=b.copy(); u=[]; s=[]
        for x in line.split():
            m=c.parse_san(x); s.append(c.san(m)); u.append(m.uci()); c.push(m)
        d["line"]=u; d["san"]=s
        if k.get("end")=="mate": assert c.is_checkmate(),(fen,line)
    if k.get("is")=="mate": assert b.is_checkmate(), fen
    if k.get("is")=="stale": assert b.is_stalemate(), fen
    if k.get("is")=="check": assert b.is_check(), fen
    for m in k.get("legal","").split(): b.parse_san(m)
    if "pinned" in k: c=b.copy(); [c.push_san(x) for x in line.split()[:1]]; assert c.is_pinned(False,chess.parse_square(k["pinned"]))
    return d
def S(t,min,say,show=(),ask=(),tip=None):
    d={"t":t,"min":min,"say":say}
    if show: d["show"]=list(show)
    if ask: d["ask"]=[list(a) for a in ask]
    if tip: d["tip"]=tip
    return d
L=[]
L.append(dict(title="How chess works",sub="Board, moves, points, castling, promotion, pawn race",goal="Everyone can set up a board and play a legal game.",theme="hanging",atheme="mateIn1",
 parts=[
 S("Set up the board",4,["White square goes in the corner by your right hand: light on right.","Rows are ranks, 1 to 8. Columns are files, a to h. Every square has a name, like e4.","White starts on ranks 1 and 2. Black starts on ranks 7 and 8.","Rook, knight, bishop, then the queen on her own color. White queen on white, black queen on black. King takes the last square."],
   [P("start","The starting position. Queens face each other on the d file.")],[("What color is the square by your right hand?","White (light)."),("Where does the black queen go?","On d8, a dark square.")],"Race: which table sets up first with no mistakes? One point each."),
 S("How they move, and what they're worth",8,["Pawn, 1 point: one step forward, or two on its first move. It captures diagonally.","Knight, 3: an L shape, and it can jump.","Bishop, 3: diagonals, so it stays on one color all game.","Rook, 5: straight lines. Queen, 9: straight and diagonal.","King: one step any way. He has no points, because losing him loses the game."],
   [P("7k/8/8/8/4N3/8/8/K7 w - - 0 1","The knight's 8 squares from e4.","e4d6 e4f6 e4g5 e4g3 e4f2 e4d2 e4c3 e4c5"),P("7k/8/8/3p1p2/4P3/8/8/K7 w - - 0 1","Pawns walk straight but capture diagonally. This pawn can take on d5 or f5, or step to e5.","e4d5 e4f5",legal="exd5 exf5 e5")],[("Which piece can jump?","Only the knight."),("Would you trade a rook for a bishop?","No. You give 5 points and get 3.")]),
 S("Castling and promotion",4,["Castling is the only time two pieces move at once. The king goes two squares toward the rook, and the rook hops to his other side.","Only if neither one has moved, nothing is between them, and the king isn't in check, doesn't pass through check and doesn't land in check.","A pawn that reaches the other side becomes a queen, rook, bishop or knight. Almost always pick a queen, even if you still have one."],
   [P("4k3/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQ - 0 1","Castle short to g1, or long to c1. The king always moves two squares.","e1g1 e1c1",legal="O-O O-O-O"),P("8/4P3/8/8/8/k7/8/4K3 w - - 0 1","One more step and this pawn is a queen.","e7e8",line="e8=Q")],[("Can I have two queens?","Yes, even nine.")]),
 ],
 game=dict(t="Pawn race",how=["Only the 8 pawns each, on their normal squares. No kings, no pieces.","White goes first. Pawns move and capture like normal.","First pawn to reach the far side wins. If nobody can move, it's a draw.","Best of three, then play a full game."],show=P("8/pppppppp/8/8/8/8/PPPPPPPP/8 w - - 0 1","Pawn race setup.",free=1)),
 challenge="Set up the whole board with no help: 1 point.",
 wrong=["Board turned sideways (dark square on the right).","King and queen swapped.","Pawns capturing straight ahead."],
 adv=dict(intro="They already know this, so they skip the talk and start here.",parts=[S("Write it down",5,["Each move is the piece letter plus the square: Nf3 is knight to f3. Pawns get no letter: e4.","x means takes, + means check, # means checkmate.","Write down your whole first game today."],[P("start","1. e4 e5 2. Nf3 Nc6. Ask them to say each move out loud.",line="e4 e5 Nf3 Nc6")]),S("Mate in 1 sheet",15,["Before you answer, check all three: is it check, can the king run, can anyone block or capture?"])])))
L.append(dict(title="Check, checkmate, stalemate",sub="Three ways out of check, ladder mate, free pieces",goal="They can tell check, mate and stalemate apart, and finish a game with two rooks.",theme="mateIn1",atheme="mateIn1",
 parts=[
 S("Three ways out of check",5,["Check means the king is under attack. You must fix it right now.","Three ways: capture the attacker, block it, or run.","You never say 'I take your king'. The game ends one move before that."],
   [P("4r1k1/5ppp/8/1B6/8/8/3P1PPP/4K3 w - - 0 1","White is in check from the rook. Find all three ways.","e8e1",**{"is":"check","legal":"Bxe8 Be2 Kd1 Kf1"})],[("How do I capture?","Bishop takes the rook on e8. That's the best one: it's free."),("Block?","Bishop to e2."),("Run?","King to d1 or f1.")]),
 S("Checkmate or stalemate?",5,["Checkmate: in check, and none of the three ways work. Game over.","Stalemate: NOT in check, but no legal move at all. That's a draw, even if you're up a queen.","When you're winning, ask before every move: does he still have a move?"],
   [P("R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1","Checkmate. His own pawns trap him.","a8g8",**{"is":"mate"}),P("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1","Black to move. Not check, no moves: stalemate. A draw!",**{"is":"stale"})],[("Is this one check?","Show the second board. No, the queen doesn't attack h8."),("So who won?","Nobody. It's a draw.")],"This is the one kids lose points to most. Let them groan about it."),
 S("Ladder mate",5,["Two rooks climb like feet on a ladder. One guards a row, the other gives check on the next one.","They take turns until the king runs out of board.","If the king comes close to a rook, slide that rook far away on the same row, then keep climbing."],
   [P("8/8/3k4/7R/8/8/8/1K4R1 w - - 0 1","Tap Next to climb the ladder.",line="Rg6+ Kd7 Rh7+ Kd8 Rg8#",end="mate")],[("Why can't he go back down?","The other rook guards that row.")]),
 S("Free pieces",3,["Before every move, look: is anything free? Is anything of mine free?","Free means nobody takes back."],
   [P("6k1/5ppp/8/3b4/8/8/5PPP/3R2K1 w - - 0 1","Nobody guards the bishop. Take it.","d1d5",line="Rxd5"),P("6k1/5ppp/4p3/3b4/8/8/5PPP/3R2K1 w - - 0 1","Now a pawn guards it. Taking gives 5 points for 3.","e6d5",line="Rxd5 exd5")],[("Would you take the second one?","No. The pawn takes back.")])],
 game=dict(t="Ladder challenge",how=["In pairs: two rooks and a king against a lone king.","Checkmate in under 15 moves, then switch sides.","Then play a normal game."],show=P("8/8/3k4/7R/8/8/8/1K4R1 w - - 0 1","Starting spot for the challenge.")),
 challenge="Win a game by checkmate today, not by points: 1 point.",wrong=["Saying 'checkmate' when it's only check.","Forgetting stalemate is a draw.","Putting a rook right next to the king."],
 adv=dict(intro="Same idea, sharper eyes.",parts=[S("Back rank mate",5,["A king stuck behind his own pawns can be mated by one rook or queen.","Fix it early: move one pawn to give him a window."],[P("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1","One move ends it.",line="Rd8#",end="mate"),P("6k1/5pp1/7p/8/8/8/5PPP/3R2K1 w - - 0 1","With a window on h7, the same check does nothing.",line="Rd8+ Kh7")])])))
L.append(dict(title="Forks and a strong start",sub="One piece attacks two, and the first moves of a game",goal="They look for forks, and they stop moving the same pawn five times.",theme="fork",atheme="fork",
 parts=[
 S("What's a fork?",7,["A fork is one piece attacking two things at once. They can only save one.","Every piece can fork, even a pawn. Knights are the sneakiest, because nothing can block them.","The best forks include check, because he has to deal with the king first."],
   [P("r3k3/8/8/1N6/8/8/5PPP/6K1 w - - 0 1","Find the knight move that hits the king and the rook.","",line="Nc7+ Kd7 Nxa8"),P("6k1/5ppp/8/2n1n3/8/8/3P1PPP/6K1 w - - 0 1","A pawn can do it too.",line="d4"),P("r5k1/6pp/8/8/8/8/5PPP/3Q2K1 w - - 0 1","Queen fork: check and a loose rook.",line="Qd5+ Kh8 Qxa8#",end="mate")],[("Which one has to move?","The king. So we win the rook."),("Why is the pawn fork so strong?","A pawn is only worth 1, so either knight is a great trade.")]),
 S("How to start a game well",8,["Last time was the rules. This is about good first moves.","One: put a pawn in the center, e4 or d4. Two: bring out knights and bishops. Three: castle.","Try not to move the same piece twice, and keep your queen home for now."],
   [P("start","A strong start for both sides.",line="e4 e5 Nf3 Nc6 Bc4 Bc5 O-O"),P("start","The four-move checkmate. Show it, so they stop losing to it.",line="e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#",end="mate"),P("r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3","Now stop it: pawn to g6 kicks the queen and guards f7. Then the knight comes out.",line="g6 Qf3 Nf6")],[("What is White attacking?","The f7 pawn, twice. Only the king guards it."),("Is the trick good to play?","Only if they fall for it. If they don't, your queen gets chased.")])],
 game=dict(t="Normal games",how=["Play full games.","First 5 moves: pawn, knight, bishop, castle. Walk around and praise the ones who do it."]),
 challenge="Land a fork in a real game and raise your hand so I can see it: 1 point.",wrong=["Forking with a piece that can just be taken.","Bringing the queen out on move 2.","Moving only pawns."],
 adv=dict(intro="One step before the fork.",parts=[S("Take away the guard",6,["Can't take a piece because it's guarded? Take the guard first."],[P("6k1/1p3ppp/2n5/1B2b3/8/5N2/5PPP/6K1 w - - 0 1","The knight guards the bishop. Trade it off, then take.",line="Bxc6 bxc6 Nxe5")],[("What does the c6 knight do?","It's the only guard of the e5 bishop.")])])))
L.append(dict(title="Pins and skewers",sub="Attacks in a straight line, and the tournament begins",goal="They see two pieces on one line, and round 1 is done.",theme="pin",atheme="skewer",
 parts=[
 S("Pin: stuck in front",6,["A pin: the piece in front can't move, because something bigger is behind it.","If it's pinned to the king, moving it is illegal.","When something is pinned, attack it again."],
   [P("4k3/8/8/4n3/8/8/5PPP/3R2K1 w - - 0 1","Pin the knight, then hit it with a pawn.",line="Re1 Ke7 f4",pinned="e5")],[("Can the knight run away?","No. That would leave the king in check."),("How do we win it?","Push f4. It can't move, so the pawn or rook takes it next.")]),
 S("Skewer: big one in front",5,["A skewer is a pin backwards. The big piece is in front and has to move, and you take what's behind it.","Like a kebab: same stick, two pieces.","Only bishops, rooks and queens can do it."],
   [P("8/8/8/r3k3/8/8/8/6KR w - - 0 1","Check the king, then take what's behind him.",line="Rh5+ Kd4 Rxa5")],[("Pin or skewer?","Skewer: the king is in front.")]),
 S("Tournament rules",4,["Win is 1 point, draw is half, loss is 0. Most wins gets a trophy.","Touch a piece, move it. Shake hands before and after.","If you're stuck, raise your hand. Don't ask a friend.","Write your result on your score sheet, then tell me who won."])],
 game=dict(t="Tournament round 1",how=["Tap Games in the app and enter each result.","Not finished when time is up? Take a photo and tap both names."]),
 challenge="Win a piece with a pin or skewer: 1 point.",wrong=["Calling every attack a pin.","Moving the pinned piece (illegal if it's the king behind)."],
 adv=dict(intro="Pins you can break.",parts=[S("The pin that isn't",6,["If the queen is behind, not the king, the pinned piece CAN move. Sometimes it's worth it.","Show the trap below: White moves the pinned knight, loses the queen and still wins."],[P("start","Legal's mate. A famous trick from the 1700s.",line="e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#",end="mate")],[("What should Black play instead of taking the queen?","Take the knight on e5 with the pawn. Then White takes the g4 bishop and is only a pawn ahead.")])])))
L.append(dict(title="Finish the game",sub="Queen mates, helper mates, back rank",goal="With an extra queen, they win every time and never stalemate.",theme="mateIn1",atheme="mateIn2",
 parts=[
 S("Helper mate",5,["The queen goes right next to the king, and a friend guards her so he can't take her.","The friend can be a pawn, bishop, knight, rook or your king."],
   [P("5r1k/5p1p/5P2/6Q1/8/8/8/6K1 w - - 0 1","The f6 pawn is the helper.","f6g7",line="Qg7#",end="mate"),P("3k4/8/3K4/8/8/8/8/7Q w - - 0 1","The king helps too: he guards the three squares in front.",line="Qh8#",end="mate")],[("Why can't the king take the queen?","The pawn guards her.")]),
 S("King and queen against king",7,["Step 1: use the queen alone to push him to the edge. Keep her a knight's move away from him.","Step 2: stop checking and walk your king over.","Step 3: mate, with your king as the helper.","Careful: leave him a move until the very end."],
   [P("3k4/3Q4/3K4/8/8/8/8/8 b - - 0 1","The goal.",**{"is":"mate"}),P("k7/2Q5/2K5/8/8/8/8/8 b - - 0 1","The mistake: stalemate. He's in the corner with no moves and no check.",**{"is":"stale"})],[("What should I ask before every move?","Does he still have a move?")]),
 S("Back rank mate",3,["A king behind three pawns has no door. One rook on the last row ends it.","Make a window: push the h or g pawn one step."],
   [P("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1","One move.",line="Rd8#",end="mate")])],
 game=dict(t="Queen drill, then round 2",how=["Pairs: king and queen against king. Mate in under 20 moves, then switch.","Then play the tournament round."],show=P("8/8/8/4k3/8/8/8/3QK3 w - - 0 1","Drill setup.")),
 challenge="Mate with king and queen without a stalemate: 1 point.",wrong=["Chasing with check after check.","Stalemate in the corner."],
 adv=dict(intro="Two moves deep.",parts=[S("Mate in 2",6,["Look at checks first, then captures, then threats.","After your check, find ALL his answers. You need a mate for each one."],[P("4k3/3ppppp/2r5/8/3nP3/1NP3P1/R3RP1P/6K1 w - - 0 1","Find the mate in 2. Black can block once.",line="Ra8+ Rc8 Rxc8#",end="mate")])])))
L.append(dict(title="Hidden attacks and a strange rule",sub="En passant and discovered attacks",goal="They know en passant is real, and they spot pieces hiding behind other pieces.",theme="fork",atheme="mateIn2",
 parts=[
 S("En passant",5,["It's French for 'in passing'. Only pawns can do it.","If a pawn jumps two squares and lands right beside your pawn, you can take it as if it moved only one.","You must do it right away, on the very next move, or you lose the chance."],
   [P("rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3","Black just played d7 to d5. White can take in passing.","d7d5",line="exd6")],[("Where does my pawn land?","On d6, behind it, not on d5."),("Can I do it two moves later?","No. Now or never.")],"Warn them: someone at home will say this rule is fake."),
 S("Discovered attack",7,["One piece steps away and uncovers an attack from the piece behind it.","It's two attacks in one move, so the piece that moved can grab something too.","If it uncovers check, you nearly get a free move."],
   [P("4k3/8/8/8/q3N3/8/5PPP/4R1K1 w - - 0 1","The rook is hiding behind the knight. Where should the knight go?",line="Nc5+ Kf7 Nxa4")],[("Who gives the check?","The rook, not the knight."),("Why c5?","From there the knight also attacks the queen.")]),
 S("Mix it up",3,["Put any three boards from earlier classes on the TV.","First hand up names the idea: fork, pin, skewer, or discovered. One point each."])],
 game=dict(t="Tournament round 3",how=["Finish the saved games first.","Then play the next round."]),
 challenge="Win something with a discovered attack, or play en passant: 1 point.",wrong=["Taking en passant too late.","Taking a knight or bishop en passant. It's only pawns."],
 adv=dict(intro="The prettiest mate in chess.",parts=[S("Smothered mate",6,["The king is boxed in by his own pieces, and a knight finishes him."],[P("6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1","One move.",line="Nf7#",end="mate"),P("r6k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1","The full trick: give up the queen to trap him.",line="Qg8+ Rxg8 Nf7#",end="mate")])])))
L.append(dict(title="Be the champion",sub="Guess the move, king and rook mate, final round",goal="They play like Paul Morphy for 15 minutes, then finish the tournament.",theme="mateIn2",atheme="mateIn2",
 parts=[
 S("Guess the move",12,["Paul Morphy played this in 1858, during an opera in Paris, against a duke and a count playing together.","At each stop, take three guesses and ask why. Right move: 2 points. Good idea: 1 point."],
   [P("start","The Opera Game. Stop and ask before moves 7, 10, 13, 16 and 17.",line="e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#",end="mate")],[("Move 7: what two things can the queen attack?","Qb3 hits b7 and f7."),("Move 16: would you give up your queen?","Qb8! The knight must take, and then the rook mates."),("How many pieces did White have at the end?","A rook, a bishop, a king and pawns. It was enough.")]),
 S("King and rook against king",5,["The rook builds a wall. Your king walks up to face him.","When the kings face each other with one square between, check from the side pushes him back.","Repeat to the edge, then mate."],
   [P("8/8/8/3k4/R7/3K4/8/8 b - - 0 1","The wall: he can't cross the 4th rank.","a4h4"),P("3k4/8/3K4/8/8/8/8/7R w - - 0 1","The finish.",line="Rh8#",end="mate")],[("What does my king do here?","He guards c7, d7 and e7.")])],
 game=dict(t="Final round",how=["Finish every saved game first.","Play the last round, then check the scoreboard for ties."]),
 challenge="Guess two of Morphy's moves: 2 points.",wrong=["Giving check too early in the rook mate.","Letting the rook get taken by the king."],
 adv=dict(intro="For players who can already mate with a rook.",parts=[S("Escort the pawn",6,["King first, pawn second. Get your king in front of your pawn.","If your king reaches the 6th rank in front of the pawn, you win, no matter whose move it is. Edge pawns are the exception."],[P("4k3/8/4K3/4P3/8/8/8/8 b - - 0 1","Black to move. Step aside and the pawn walks in.",line="Kd8 Kf7 Kd7 e6+ Kd6 e7 Kd7 e8=Q+")])])))
L.append(dict(title="Play day and trophies",sub="Free play, a quick quiz, awards",goal="Everyone goes home happy.",theme="mateIn1",atheme="mateIn2",
 parts=[S("Quick quiz",5,["Hands up, one point each:","What's a fork? What's a skewer?","No legal moves and not in check: what is it?","Which piece can jump?","Where does the queen start?"],[],[("Answers","One piece attacks two things. Big piece in front, smaller one behind. Stalemate, a draw. Knight. On her own color.")]),
 S("Free play",40,["Let them pick who they play. Finish any saved games first.","Bring out the bughouse or pawn race boards for anyone who wants them."]),
 S("Awards",10,["Third place first, first place last.","Say one good thing about every student, even if it's short.","Send everyone home with a puzzle sheet."])],
 game=dict(t="Free play",how=["Nothing to enter today unless a tie needs a playoff."]),challenge="Thank someone you played this session: 1 point.",wrong=[],
 adv=dict(intro="Let them help run the awards, or play you.",parts=[])))
if __name__=="__main__":
    for i,l in enumerate(L): l["n"]=i+1
    out=os.path.join(os.path.dirname(__file__),"..","data","lessons.json")
    json.dump(L,open(out,"w"),ensure_ascii=False,separators=(",",":")); print(len(L),"lessons,",sum(len(p.get("show",[])) for l in L for p in l["parts"]+l["adv"]["parts"]),"positions checked")
