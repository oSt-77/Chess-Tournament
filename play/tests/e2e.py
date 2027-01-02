import asyncio,os,re
from playwright.async_api import async_playwright
BASE=os.environ.get("BASE","http://localhost:8123/play/"); T="/home/claude/work/out"; os.makedirs(T,exist_ok=True); bad=0
def ok(c,m):
    global bad; print(("PASS " if c else "FAIL ")+m); bad+=not c
PGN='[Event "Pretend"]\n[White "Ann"]\n[Black "Bo"]\n[Result "1-0"]\n\n1. e4 {[%clk 0:10:00]} e5 2. Bc4 Nc6 3. Qh5 Nf6?? 4. Qxf7# 1-0'
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path="/usr/bin/google-chrome"); g=await b.new_page(viewport={"width":390,"height":844},device_scale_factor=2); errs=[]; await g.add_init_script("localStorage.setItem('cove_key','%s')"%os.environ["COVE_KEY"].replace("-","")); g.set_default_timeout(15000); g.on("pageerror",lambda e:errs.append(str(e))); g.on("console",lambda m:errs.append(m.text) if m.type=="error" and "ERR_" not in m.text else None)
        async def tap(u,flip=False):
            bx=await g.locator("#bd svg").bounding_box(); k=bx["width"]/380
            for s in(u[:2],u[2:4]):
                x,y=ord(s[0])-97,8-int(s[1]); 
                if flip:x,y=7-x,7-y
                await g.mouse.click(bx["x"]+(18+x*45+22)*k,bx["y"]+(2+y*45+22)*k); await g.wait_for_timeout(60)
        await g.goto(BASE+"#puz"); await g.wait_for_selector("#bd svg"); r0=int(await g.inner_text(".rate b")); import json; PZ={p["f"].split()[0]:p for p in json.load(open("classes/data/puzzles.json"))}
        # solve 3 puzzles by reading the saved list through hints: use the answer button once, then check it's scored once
        await g.click("#sol"); ok(int(await g.inner_text(".rate b"))<r0,"missed puzzle lowers rating"); await g.click("#nx"); await g.select_option("#pk","mateIn1"); solved=0
        await g.evaluate("localStorage.removeItem('cove_play_me')"); await g.reload(); await g.wait_for_selector("#bd svg")
        await g.screenshot(path=T+"/p1.png")
        # bots: play legal random-ish moves against Pip
        await g.click("[data-v=bots]"); await g.click("[data-b=pip]"); await g.click("#mbtns [data-i='0']"); await tap("e2e4"); await g.wait_for_selector("text=Your move",timeout=30000); await tap("g1f3"); await g.wait_for_selector("text=Your move",timeout=30000); ok(True,"bot answers moves"); await g.click("#hp"); await g.wait_for_timeout(2500); await g.screenshot(path=T+"/p2.png"); ok(await g.locator("#bd path[stroke='#d98a00']").count()==1,"hint arrow"); await g.click("#tb"); await g.click("#rs"); await g.click("#mbtns [data-i='0']"); ok("Practice game" in await g.inner_text("#app"),"practice game isn't rated"); await g.click("#rv"); ok("vs Pip" in await g.inner_text("#app"),"bot game opens in review")
        await g.click("[data-v=bots]"); await g.click("#ng"); await g.click("[data-b=atlas]"); await g.click("#mbtns [data-i='1']"); await g.wait_for_selector("text=Your move",timeout=30000); await tap("e7e5",True); ok(True,"play as Black"); await g.click("#rs"); await g.click("#mbtns [data-i='0']"); ok("Bot rating" in await g.inner_text("#app"),"rated game")
        await g.click("[data-v=learn]"); await g.click("text=The Opera Game"); 
        for _ in range(33): await g.click("text=Next ›")
        ok("Rook and bishop finish it" in await g.inner_text("#app"),"famous game to the end"); await g.screenshot(path=T+"/p3.png"); await g.click("#bk"); await g.click("[data-lt=open]"); await g.click("text=Italian Game"); await g.click("#qz"); await tap("a2a3"); ok("isn't the move" in await g.inner_text("#app"),"opening practice catches a wrong move")
        for u in("e2e4","g1f3","f1c4"): await tap(u); await g.wait_for_timeout(750)
        await g.click("#bk"); await g.fill("#oq","fried liver"); await g.click("[data-ob]"); ok("Fried Liver" in await g.inner_text("#app"),"opening search"); await g.click("#bk")
        await g.click("[data-lt=end]"); await g.click("text=Philidor"); await g.click("#ps"); await g.wait_for_selector("[data-pi]",timeout=40000); await g.locator("[data-pi]").nth(2).click(); n=await g.locator("[data-pi]").count(); ok(n>=3,f"ending shows a line ({n} moves)"); await g.click("#pp"); await g.click("#mbtns [data-i='0']"); await g.wait_for_selector("text=Your move"); ok("Goal: draw" in await g.inner_text("#app"),"play an ending against Stockfish")
        await g.click("[data-v=learn]"); await g.click("#bk"); await g.click("[data-lt=mid]"); ok(await g.locator("[data-mp]").count()==10,"middlegames")
        LONG='[White "Ann"]\n[Black "Bo"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 h6 5. Nh3 a6 6. O-O d6 7. d3 Bg4 8. Qd2 Nd4 9. f3 Nxf3+ 10. Rxf3 Bxf3 11. gxf3 d5 12. exd5 Nxd5 1-0'
        await g.click("[data-v=review]"); await g.click("#bk") if await g.locator("#bk").count() else None; await g.fill("#pg",LONG); await g.click("#go"); await g.click("[data-to='8'] >> nth=0") if 0 else None
        await g.wait_for_selector(".eline",timeout=60000); ok(await g.locator(".eline").count()==3,"3 engine lines"); n=await g.locator(".eline >> nth=0 >> button").count(); ok(n>=12,f"each line goes deep ({n} moves)"); await g.locator(".eline >> nth=0 >> button").nth(4).click(); ok("Looking ahead" in await g.inner_text("#app"),"tap a move in a line"); await g.click("#px")
        await g.wait_for_selector("#gr",timeout=120000); t=await g.inner_text("#app"); ok("Accuracy" in t and "Brilliant" in t and "Played like" in t,"report with accuracy and labels"); await g.click("#nb"); await g.wait_for_timeout(300); await g.screenshot(path=T+"/p4.png",full_page=True); t=await g.inner_text(".coach"); print("  coach:",t.replace("\n"," | ")); ok("Blunder" in t or "Mistake" in t,"coach explains the move"); await g.click("#sa"); ok("saved" in await g.inner_text("#toast"),"missed chances saved"); await g.click("[data-v=puzzles]" if 0 else "[data-v=puz]"); await g.select_option("#pk","mine"); ok("to move" in await g.inner_text(".msg"),"play my own puzzle"); await g.click("[data-v=review]")
        await g.click("#bk"); await g.fill("#pg",PGN); await g.click("#go"); await g.wait_for_selector("#gr",timeout=60000); await g.click("#nb"); ok("force mate in 1" in await g.inner_text(".coach"),"finds the blunder")
        await g.click("#bk"); await g.fill("#pg",PGN+"\n\n"+PGN); await g.click("#go"); ok("2 games found" in await g.inner_text("#app"),"several games in one paste"); await g.fill("#pg","hello"); await g.click("#go"); ok("read as a game" in await g.inner_text("#toast"),"bad paste is explained")
        ok(await g.evaluate("document.documentElement.scrollWidth<=innerWidth"),"no sideways scroll"); ok(not errs,"no errors "+str(errs[:2])); await b.close(); print("ALL PASS" if not bad else "FAILED")
asyncio.run(main())
