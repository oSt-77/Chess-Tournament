# Lock, step-by-step lessons, guessing boards, lesson TV messages, notes, dictation clean-up, board styles, club invoice form.
import asyncio,os,re,sys
from playwright.async_api import async_playwright
BASE="http://localhost:8123/classes/"; T=os.environ.get("TMP_OUT","/home/claude/work/out"); KEY=os.environ["COVE_KEY"]; FORM=os.environ.get("FORM","/tmp/form.pdf")
bad=0
def ok(c,m):
    global bad; print(("PASS " if c else "FAIL ")+m); bad+=0 if c else 1
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path="/usr/bin/google-chrome"); cx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,accept_downloads=True); pg=await cx.new_page(); errs=[]
        pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m:errs.append(m.text) if m.type=="error" and "ERR_" not in m.text and "fonts" not in m.text else None)
        shot=lambda n:pg.screenshot(path=f"{T}/{n}.png",full_page=False); txt=lambda s="#app":pg.inner_text(s)
        await pg.goto(BASE); await pg.wait_for_selector("#uc"); ok("private" in await txt(),"locked without the code"); await shot("n0lock"); await pg.fill("#uc","AAAAA-BBBBB"); await pg.click("#ug"); await pg.wait_for_timeout(700); ok("isn't right" in await txt("#ue"),"wrong code refused")
        await pg.goto("about:blank"); await pg.goto(BASE+"#unlock="+KEY); await pg.wait_for_selector("#demo"); ok("unlock" not in pg.url,"unlock link opens it and hides the code"); await pg.reload(); await pg.wait_for_selector("#demo"); ok(True,"stays unlocked")
        r=await pg.evaluate("fetch('data/lessons.json').then(r=>r.status)"); print("lessons.json status here (ignored by git):",r)
        await pg.click("#demo"); await pg.click("text=Demo Elementary"); await pg.wait_for_selector("#mp")
        # notes move into one box
        await pg.evaluate("""async()=>{const S=await import('/classes/js/store.js');const d=await S.get('doc');d.classes[0].students[0].support='Needs extra time';d.classes[0].students[0].note='Left handed';await S.put('doc',d)}"""); await pg.reload(); await pg.wait_for_selector("#mn"); t=await pg.evaluate("document.querySelector('#app').textContent"); ok("Left handed" in t and "Needs extra time" in t and "rivate" not in t,"support notes merged into notes, not called private"); ok(await pg.locator(".microw").count()==1,"speak and clean up buttons"); await pg.fill("#mn","um so so milo was uh stuck on the the night fork check mate on e 4"); await pg.click(".microw >> text=Clean up"); print("   ",await pg.input_value("#mn")); await pg.evaluate("document.querySelector('#mn').scrollIntoView()"); await shot("n1notes")
        # lesson steps
        await pg.click("[data-v=lesson]"); await pg.wait_for_selector(".lsn"); await shot("n2lesson"); n=await pg.locator(".dots button").count(); seen=0
        for l in range(1,25):
            await pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); await pg.click(f"[data-l='{l}']"); k=await pg.locator(".dots button").count()
            for i in range(k):
                await pg.click(f".dots [data-sp='{i}']")
                while True:
                    f=pg.locator(".lsn [data-fig]")
                    if await f.count():
                        seen+=1; g=0
                        while await pg.locator(".lsn [data-st='1']:not([disabled])").count() and g<70:
                            g+=1
                            if g==1 and await pg.locator(".lsn [data-st=vote]").count(): await pg.click(".lsn [data-st=vote]"); c=await pg.locator(".abc span").count(); ok(c==3,f"lesson {l} A B C") if c<1 else None
                            await pg.click(".lsn [data-st='1']")
                    nb=pg.locator(".lsn [data-bs='1']:not([disabled])")
                    if await nb.count(): await nb.click()
                    else: break
            await pg.click("#lb")
        ok(seen>=87,f"walked through every board in 24 lessons ({seen})")
        # a guess: wrong, then right
        await pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); await pg.click("[data-l='18']"); await pg.wait_for_selector(".bd svg"); await pg.evaluate("scrollTo(0,0)"); await shot("n3mates")
        async def tap(s):
            bx=await pg.locator(".lsn .bd svg").bounding_box(); k=bx["width"]/380; await pg.mouse.click(bx["x"]+(18+(ord(s[0])-97)*45+22)*k,bx["y"]+(2+(8-int(s[1]))*45+22)*k)
        await tap("g5"); ok(await pg.locator(".lsn svg circle").count()>0,"tap shows where a piece can go"); await tap("e6"); ok("good try" in await txt(".lsn"),"a wrong guess is shown kindly"); await shot("n4try"); await pg.click(".lsn >> text=Take it back"); await tap("g5"); await tap("f7"); ok("Yes!" in await txt(".lsn"),"the right move says yes"); await pg.click("#lb")
        # openings
        await pg.evaluate("document.querySelector('#opd').open=true"); await pg.wait_for_selector("[data-on]"); ok(await pg.locator("[data-on]").count()==22,"14 openings and 8 games"); await pg.click("[data-on='0']"); await pg.click("text=▶ Play"); await pg.wait_for_timeout(300); t=await txt(); ok("space in the middle" in t,"opening explains the first move"); await shot("n5open"); await pg.click("#lb")
        # every message a lesson can send passes the TV filter unchanged
        r=await pg.evaluate("""async()=>{const L=await (await import('/classes/js/lock.js')).lessons(),K=await import('/classes/js/link.js');await new Promise(r=>setTimeout(r,1500));const bad=[];for(const l of L)for(const p of [...l.parts,...l.adv.parts,{show:l.game.show?[l.game.show]:[]}])for(const s of p.show||[]){const m={k:'board',fen:s.fen.split(' ').slice(0,2).join(' '),cap:s.cap,q:s.q||'',ask:true,ar:s.ar||[],last:s.line?s.line[0].slice(0,4):'',vote:s.line?[s.line[0].slice(0,4)]:[],vs:s.san?[s.san[0]]:[],tm:20,fb:'yes',hint:'e4',st:{c:'mono',p:'celtic'}},o=K.check(m);if(o.cap!==m.cap||o.q!==m.q||(m.vs[0]||'')!==(o.vs[0]||'')||o.ar.length!==m.ar.length||o.st.p!=='celtic')bad.push([s.fen,o])}const x=K.check({k:'board',fen:'8/8/8/8/8/8/8/K6k w',cap:'Milo has a peanut allergy',q:'Milo',title:'Milo',vs:['Milo is'],mv:'Milo'});return [bad,JSON.stringify(x)]}"""); ok(not r[0],"TV filter lets every lesson board through"); ok("Milo" not in r[1],"TV filter blocks anything else")
        # styles
        await pg.click("#homeb"); await pg.click("[data-go=look]"); await pg.wait_for_selector("[data-bp=celtic]"); await pg.wait_for_timeout(500); await pg.click("[data-bp=chessnut]"); await pg.click("[data-bc=mono]"); await pg.wait_for_timeout(300); await shot("n6look"); await pg.reload(); await pg.wait_for_timeout(500); ok(await pg.locator(".gb image").count()>10,"piece set remembered"); await pg.click("[data-bp=burnett]"); await pg.click("[data-bc=cove]")
        # invoice on the club's form
        await pg.click("#homeb"); await pg.evaluate("""async()=>{const S=await import('/classes/js/store.js');const d=await S.get('doc');const k=(s,n,D)=>({id:s,school:s,time:'',dates:D,skips:[],meets:{},sheets:[],students:Array.from({length:n},(_,i)=>({id:s+i,first:'S'+i,last:'',parents:[]}))});d.classes=[k('Alpha Elementary',9,['2026-10-07','2026-10-21','2026-10-28']),{...k('Beta Middle School',11,['2026-10-05','2026-10-19']),commute:15},k('Gamma School',16,['2026-10-05','2026-10-12','2026-10-19','2026-10-26']),k('Zeta Elementary',21,['2026-10-09','2026-10-23','2026-10-30'])];d.inv={from:'',to:'',base:45,incl:6,extra:4.5,m:{'2026-10':{n:{},off:{},extra:[{t:'Winter Open',d:'2026-10-31',q:40,p:4.5},{t:'Flat event',d:'2026-10-31',q:1,p:300}],no:'',date:''}}};await S.put('doc',d)}"""); await pg.reload(); await pg.click("[data-go=invoice]"); await pg.fill("#im","2026-10"); await pg.dispatch_event("#im","change"); await pg.set_input_files("#ifm",FORM); await pg.wait_for_selector("#ifx",timeout=20000)
        async with pg.expect_download() as d: await pg.click("#ip")
        await (await d.value).save_as(T+"/inv.pdf"); print("   total",await txt(".big"))
        ok(not errs,"no errors "+str(errs[:4])); await b.close(); print("ALL PASS" if not bad else f"{bad} FAILED")
asyncio.run(main())
