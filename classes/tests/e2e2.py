# TV lessons, own positions, prizes, speed rounds, private students, saved games. Uses the fake live-sync in tests/fake.
import asyncio,os,re,json
from playwright.async_api import async_playwright
B="http://localhost:8123/"; T="/home/claude/work/out"; bad=0
def ok(c,m):
    global bad; print(("PASS " if c else "FAIL ")+m); bad+=not c
PGN='[Event "Pretend"]\n[White "Ann"]\n[Black "Bo"]\n[Date "2027.01.02"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0'
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path="/usr/bin/google-chrome"); cx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,accept_downloads=True); errs=[]
        await cx.add_init_script("sessionStorage.FUID=sessionStorage.FUID||('u'+Math.random())")
        await cx.route("**/vendor/firebase-*.js",lambda r:r.fulfill(path="tests/fake/"+r.request.url.split("/")[-1],content_type="text/javascript")); cx.set_default_timeout(12000)
        def watch(p,n): p.on("pageerror",lambda e:errs.append(n+str(e))); p.on("console",lambda m:errs.append(n+m.text) if m.type=="error" and "ERR_" not in m.text else None)
        await cx.add_init_script("localStorage.setItem('cove_key','%s')"%os.environ['COVE_KEY'].replace('-','')); g=await cx.new_page(); watch(g,"phone "); await cx.add_init_script("localStorage.setItem('cove_key','%s')"%os.environ['COVE_KEY'].replace('-','')); tv=await cx.new_page(); await tv.set_viewport_size({"width":1280,"height":720}); watch(tv,"tv "); txt=lambda p=g,s="#app":p.inner_text(s)
        await g.goto(B+"classes/"); await g.fill("#cn","Coach Sam"); await g.press("#cn","Tab"); await g.click("#demo"); await g.click("text=Demo Elementary"); await g.screenshot(path=T+"/c1.png"); ok("Circle time" in await txt(),"circle time question")
        # support notes
        await g.click("[data-v=kids]"); k=g.locator(".kid").first; await k.locator("summary").first.click(); await k.locator("[data-f=note]").fill("Needs a quiet spot PRIVATEWORD"); await k.locator("[data-f=note]").press("Tab"); await g.click(".kid >> nth=0 >> text=/Progress/"); await g.locator("[data-sk]").first.click(); await g.locator("[data-sk]").first.click(); ok("✓" in await g.locator("[data-sk]").first.inner_text(),"skill marked"); await g.screenshot(path=T+"/c2.png"); await g.click("[data-v=today]"); ok("About your students (1)" in await txt(),"support notes on class day")
        # TV
        await tv.goto(B+"classes/tv/"); await tv.wait_for_function("!document.querySelector('#code').textContent.includes('·')"); code=await tv.inner_text("#code")
        await g.bring_to_front(); await g.click("#tvb"); await g.fill("#tc","ZZZZZ"); await g.click("#tg"); await g.wait_for_selector("text=No TV is showing"); ok(True,"wrong code explained"); await g.fill("#tc",code.lower()); await g.click("#tg"); await g.wait_for_selector("#tvb.live"); ok(True,"TV connects")
        await g.select_option("#mp","1"); await g.click("[data-v=lesson]"); ok("I'm Coach Sam" in await g.evaluate("document.querySelector('#app').textContent"),"coach name in lesson 1"); await g.click("[data-list] >> nth=0"); await tv.bring_to_front(); await tv.wait_for_selector("text=Be kind"); await tv.screenshot(path=T+"/tv1.png"); await g.bring_to_front()
        await g.evaluate("document.querySelector('.slim details').open=true"); await g.select_option("#lp","3"); await g.locator("[data-st=tv]").first.click(); await tv.bring_to_front(); await tv.wait_for_selector(".bd svg"); await g.bring_to_front(); await g.locator("[data-fig] [data-st='1']").first.click(); await tv.bring_to_front(); await tv.wait_for_selector("text=Nc7+"); ok("Nc7+" in await tv.inner_text("#show"),"lesson board follows the phone"); await tv.screenshot(path=T+"/tv2.png"); await g.bring_to_front(); await g.screenshot(path=T+"/c3.png")
        # try to push private text through the link by hand: it must be dropped
        await g.evaluate("""()=>document.querySelector('iframe[title="TV link"]').contentWindow.postMessage({type:'show',d:{k:'board',fen:'8/8/8/8/8/8/8/K6k w',title:'PRIVATEWORD',cap:'Avery Stone',mv:'1. HIDDENMOVE'}},location.origin)"""); await tv.wait_for_timeout(700); t=await tv.inner_text("#show"); db=await g.evaluate("localStorage.FAKE_DB"); ok("PRIVATEWORD" not in db and "Avery" not in db and "HIDDENMOVE" not in db and "8/8/8/8/8/8/8/K6k" in db,"names and notes can't pass through the TV link")
        await g.click("[data-v=puzzles]"); await g.click("#zn"); await g.click("[data-st=tv]"); await tv.bring_to_front(); await tv.wait_for_selector("text=White to move"); await g.bring_to_front(); ok(True,"puzzle on TV")
        # speed round
        await g.click("[data-a=speed]"); await g.click("#sg"); 
        for n in("Zara","Theo","Ivy","Eli"): await g.click(f"[data-sp]:has-text('{n}')")
        await g.click("#se"); await g.screenshot(path=T+"/c4.png"); await g.click("#sp"); await g.click("[data-v=today]"); await g.select_option("#mp","1"); await g.click("[data-a=pts]"); ok("3 today" in await g.locator(".names2 button:has-text('Zara')").inner_text(),"speed points: 3 for first")
        # own sheet
        await g.click("[data-v=puzzles]"); await g.click("[data-a=sheets]"); await g.set_input_files("#af",T+"/sheet.pdf"); await g.wait_for_selector("[data-of]"); ok(True,"own PDF kept")
        # position from a Lichess-style screenshot and from a PDF page of our own sheets
        await tv.evaluate("""async()=>{const S=await import('/classes/js/board.js')}"""); shot=await g.evaluate("""async()=>{const B=await import('/classes/js/board.js');const s=B.svg(B.parse('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w'),{coords:false}).replaceAll('#f0e6d0','#f0d9b5').replaceAll('#7fa08c','#b58863').replace('<svg ','<svg width="800" height="800" ');const i=new Image();await new Promise(r=>{i.onload=r;i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s)});const c=document.createElement('canvas');c.width=900;c.height=1700;const x=c.getContext('2d');x.fillStyle='#222';x.fillRect(0,0,900,1700);x.drawImage(i,50,400,800,800);return c.toDataURL('image/png')}""")
        import base64; open(T+"/shot.png","wb").write(base64.b64decode(shot.split(",")[1])); await g.click("#homeb"); await g.click("[data-go=pos]"); await g.set_input_files("#nf",T+"/shot.png"); await g.wait_for_selector("text=Is this the board?"); await g.screenshot(path=T+"/c5.png"); await g.click("#cg"); await g.wait_for_selector("#eb svg"); await g.fill("#et","Scholar's finish"); await g.select_option("#el","3"); await g.click("#es"); await g.wait_for_selector("#ea:has-text('mate in')",timeout=40000); ok("Qxf7#" in await txt(g,"#ea"),"screenshot to board, Stockfish finds Qxf7#"); await g.screenshot(path=T+"/c6.png",full_page=True); await g.click("#ok"); await g.wait_for_selector("text=Saved")
        await g.set_input_files("#nf",T+"/sheet.pdf"); await g.wait_for_selector("#cg",timeout=30000); ok(await g.locator("#pgn").count()==1,"PDF page picker"); await g.click("#cx")
        await g.click("#ne"); await g.click("#ok"); await g.wait_for_timeout(500); ok("legal position" in await txt(g,"#toast"),"empty board is refused"); await g.click("#cx"); await g.click("#homeb")
        # prizes
        await g.click("[data-go=prizes]"); 
        for i,v in((0,2),(1,3),(3,4),(6,20)): await g.fill(f"#q{i}",str(v))
        for n,v in(("North Pretend","12"),("South Pretend","6")): await g.click("#ps"); await g.fill("#p1",n); await g.click("#pok"); await g.locator("[data-n]").last.fill(v); await g.locator("[data-n]").last.press("Tab")
        await g.click("#pg"); t=await txt(); ok("12 students: 3 trophies" in t.replace("\n"," ") and "6 students: 2 trophies" in t.replace("\n"," "),"prizes split"); await g.screenshot(path=T+"/c7.png",full_page=True); await g.click("[data-pm='0|0|1']"); ok("1 too many" in await txt(),"shows when a split is over"); await g.click("#homeb")
        # blank slips
        await g.click("#slip")
        async with g.expect_download() as d: await g.click("#mbtns [data-i='0']")
        await (await d.value).save_as(T+"/slips.pdf"); os.system(f"cd {T}; pdftoppm -r 60 -png slips.pdf slips")
        # private student
        await g.click("#priv"); await g.fill("#p1","Kai Pretend"); await g.click("#pok"); await g.wait_for_selector("text=Next lesson"); ok("Circle time" not in await txt(),"private lesson screen"); await g.fill("#nd","2030-01-02"); await g.click("#na"); ok("of 2" in await txt(g,"#status"),"lesson date added")
        await g.click("[data-v=games]"); await g.click(".names2 >> text=Kai"); await g.click(".names2 >> text=Coach"); await g.click("[data-r=B]"); ok("Coach beat Kai" in await txt(),"coach vs student"); await g.click("[data-a=lib]"); await g.fill("#lt",PGN); await g.click("#la"); await g.wait_for_timeout(500); ok("Ann vs Bo" in await txt(),"PGN saved"); await g.click("[data-rv]"); await g.wait_for_url(re.compile("play/#review")); await g.wait_for_selector("#pgz,#gr"); await g.wait_for_timeout(50); await g.wait_for_selector("#nb",timeout=60000); ok(True,"saved game opens in review with Stockfish"); await g.click("#homeb"); await g.wait_for_selector("#mp,[data-a=lib]"); ok("Kai" in await txt(g,"#ttl"),"back to the same student")
        await g.click("[data-v=kids]"); await g.locator(".kid summary").first.click(); await g.click("[data-pl]"); await g.wait_for_selector("#sol"); ok("Kai" in await txt(g,"#status"),"practice under the student's name"); await g.click("#sol"); await g.click("#homeb"); await g.wait_for_selector(".kid"); await g.locator(".kid summary").first.click(); ok("puzzle rating" in await txt(),"practice shows in progress")
        ok(await g.evaluate("document.documentElement.scrollWidth<=innerWidth"),"no sideways scroll"); ok(not errs,"no errors "+str(errs[:3])); await b.close(); print("ALL PASS" if not bad else "FAILED")
asyncio.run(main())
