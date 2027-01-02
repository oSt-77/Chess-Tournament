# Play menu, labels and eval bar right after a game, recommendations, board styles.
import asyncio,os
from playwright.async_api import async_playwright
T=os.environ.get("TMP_OUT","/home/claude/work/out"); bad=0
def ok(c,m):
    global bad; print(("PASS " if c else "FAIL ")+m); bad+=0 if c else 1
PGN='[White "Milo"]\n[Black "Zara"]\n[WhiteElo "500"]\n[BlackElo "700"]\n[Result "0-1"]\n\n1. c4 e5 2. Nc3 Nf6 3. Qc2 h5 4. Qd3 h4 5. a4 Nc6 6. Qc2 Nb4 7. Qb3 h3 8. Kd1 Qe7 9. g3 Qd6 10. Ne4 Nxe4 11. Qf3 Nc5 12. d3 Rb8 13. Qc6 Nbxd3 14. Qf3 Nxf2+ 15. Ke1 Ncd3+ 16. exd3 Nxh1 17. Qe2 Be7 18. Bf4 Nf2 19. Ra2 Nxd3+ 20. Kd1 Qc6 21. Bd2 Qg6 22. Qf3 Bb4 23. Ra1 Nc5 24. Bg5 a5 25. Qh1 b5 26. Bd2 Rh5 27. Be3 Rb7 28. g4 Rb6 29. gxh5 Rd6+ 30. Ke2 Qf6 31. Bd4 Qh4 32. b3 Qg4+ 33. Kf2 Qf5+ 34. Qf3 Qc2+ 35. Kg3 Rc6 36. axb5 d5 37. Qxd5 Rg6+ 38. hxg6 Qxg6+ 39. Kf3 Bb7 40. Bxe5 Bd2 41. Re1 a4 42. Bf4+ Bxe1 43. Bg5 Ba5 44. b4 Qb1 45. Ke2 Qxf1+ 46. Kxf1 Bxd5 47. Nxh3 Bb7 48. Bd8 Nb3 49. Ke1 Bc8 50. Kd1 Bf5 51. Ng1 Bg4+ 52. Ke1 Bxb4+ 53. Kf1 Ba5 54. Kg2 Be6 55. Bg5 Bb6 56. h4 g6 57. Be3 Bxe3 58. c5 Bg5 59. Ne2 Bf4 60. Nd4 Nxc5 61. Kh1 a3 62. Nc2 f5 63. Na1 Bg5 64. h5 Be7 65. Nc2 g5 66. Nd4 Bd8 67. Kh2 Bb3 68. Ne6 Ba4 69. Nxd8 f4 70. Nf7 a2 71. Nxg5 Ne6 72. Nf3 Ng5 73. Kg1 Ke7 74. Kh1 Nxf3 75. Kg2 Ke6 76. Kxf3 Kd6 77. Kf2 a1=B 78. Kg2 Ke7 79. Kh1 Bb3 80. Kg1 Ke8'
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path="/usr/bin/google-chrome"); cx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2); pg=await cx.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        if os.environ.get("COVE_KEY"): await cx.add_init_script("localStorage.setItem('cove_key','%s')"%os.environ["COVE_KEY"].replace("-",""))
        txt=lambda s="#app":pg.inner_text(s)
        await pg.goto("http://localhost:8123/play/"); await pg.wait_for_selector("[data-h=open]"); await pg.screenshot(path=T+"/p1.png"); ok(await pg.locator("#nav [data-m]").count()==4,"main tabs"); 
        for k,w in [("puz","Puzzle rating"),("bots","Pick an opponent"),("open","Openings to learn"),("mid","Middlegame positions"),("end","Endings"),("games","Famous games"),("review","Review a game"),("board","Board and pieces")]: await pg.click(f"[data-h={k}]"); await pg.wait_for_timeout(150); ok(w in await txt(),"menu: "+k); await pg.click("#homeb"); await pg.wait_for_selector("[data-h=open]")
        await pg.click("[data-h=review]"); await pg.fill("#pg",PGN); await pg.click("#go"); await pg.wait_for_timeout(2500); await pg.click(".ctl [data-to='1']"); await pg.click(".ctl [data-to='2']"); await pg.wait_for_timeout(1500); ok(await pg.locator(".coach").count()==1,"label on a move while it's still checking"); ok(await pg.locator(".evb b").count()==1,"eval bar before the check is done"); await pg.screenshot(path=T+"/p2.png")
        await pg.wait_for_selector("text=What to work on",timeout=180000); t=await txt(); i=t.index("What to work on"); print(t[t.index("Report"):i][:420]); print(t[i:i+1500]); await pg.locator("text=What to work on").scroll_into_view_if_needed(); await pg.screenshot(path=T+"/p3.png"); ok(await pg.locator("[data-av]").count()>=2,"links to practice"); await pg.locator("[data-av]").first.click(); await pg.wait_for_timeout(400); ok(await pg.locator(".gb svg").count()==1,"practice opens")
        # a short bot game keeps the opening sane
        await pg.click("#homeb"); await pg.click("[data-h=bots]"); await pg.click("[data-b=wren]"); await pg.click("text=White"); await pg.wait_for_selector(".gb")
        async def tap(s):
            bx=await pg.locator(".gb svg").bounding_box(); k=bx["width"]/380; await pg.mouse.click(bx["x"]+(18+(ord(s[0])-97)*45+22)*k,bx["y"]+(2+(8-int(s[1]))*45+22)*k)
        await tap("e2"); await tap("e4"); await pg.wait_for_selector("text=Your move",timeout=20000); ok(True,"bot answers from the book"); ok(not errs,"no errors "+str(errs)); await b.close(); print("ALL PASS" if not bad else f"{bad} FAILED")
asyncio.run(main())
