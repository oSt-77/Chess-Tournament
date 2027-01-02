# Runs the whole Classes app in a browser with pretend data: roster PDF, attendance, points, games, photos, sheets, red-mark reading, backup.
import asyncio, io, json, os, random, sys, re
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
BASE=os.environ.get("BASE","http://localhost:8123/classes/"); T=os.environ.get("TMP_OUT","/home/claude/work/out"); os.makedirs(T,exist_ok=True)
def ok(c,m):
    print(("PASS " if c else "FAIL ")+m); 
    if not c: ok.bad+=1
ok.bad=0
def roster():
    from reportlab.lib.pagesizes import letter, landscape
    from reportlab.pdfgen import canvas
    p=T+"/roster.pdf"; c=canvas.Canvas(p,pagesize=landscape(letter)); c.setFont("Helvetica-Bold",14); c.drawString(40,570,"Maple Grove Pretend Elementary School"); c.setFont("Helvetica",10)
    c.drawString(40,552,"Chess Club   Thursdays 2:45 PM - 3:45 PM   Room 12"); c.drawString(40,538,"Class dates: 1/28/2027 - 3/25/2027"); c.drawString(40,524,"No class: 2/11/2027 (conferences)")
    X=[40,140,190,320,420,590]; y=500
    for x,t in zip(X,["Student Name","Grade","Parent/Guardian","Phone","Email","Allergies"]): c.drawString(x,y,t)
    K=[("Lena Ortiz","2","Maria Ortiz","(555) 010-0101","maria.o@example.com","Peanuts, EpiPen"),("Sam O'Neil","K","Pat O'Neil","555-010-0102","pat@example.com","None"),("Jun Woo Kim","4","Hana Kim","555.010.0103","hana.kim@example.com",""),("Priya Nair","3","Asha Nair","555-010-0104","asha@example.com","Dairy"),("Max Bell","5","Jo Bell","555-010-0105","jo@example.com","N/A")]
    for k in K:
        y-=20
        for x,t in zip(X,k): c.drawString(x,y,t)
        if k[0]=="Priya Nair": y-=14; c.drawString(190,y,"Ravi Nair"); c.drawString(320,y,"555-010-0199")
    c.save(); return p
def warp(im,seed,wrong,G,shade=True):
    """a photo of the printed sheet: red marks drawn, tilted, on a desk, uneven light, noise, jpeg"""
    r=random.Random(seed); im=im.convert("RGB"); s=im.width/612; d=ImageDraw.Draw(im)
    for i in wrong:
        x,y=46+(i%3)*184+155,100+(i//3)*166+18; j=lambda:r.uniform(-2,2); red=(r.randint(185,225),r.randint(20,60),r.randint(25,65)); w=int(1.6*s)
        if r.random()<.5: d.line([((x+3+j())*s,(y+10+j())*s),((x+8)*s,(y+16)*s),((x+17+j())*s,(y-1+j())*s)],fill=red,width=w)
        else: d.line([((x+2+j())*s,(y+2+j())*s),((x+16+j())*s,(y+16+j())*s)],fill=red,width=w); d.line([((x+16+j())*s,(y+2+j())*s),((x+2+j())*s,(y+16+j())*s)],fill=red,width=w)
    for i in range(12): # a child's pencil circle and arrow on each board
        x,y=46+(i%3)*184,100+(i//3)*166; a,b=r.uniform(20,130),r.uniform(20,130); d.ellipse([(x+a-9)*s,(y+b-9)*s,(x+a+9)*s,(y+b+9)*s],outline=(70,70,80),width=3); d.line([(x+a)*s,(y+b)*s,(x+r.uniform(10,140))*s,(y+r.uniform(10,140))*s],fill=(70,70,80),width=3)
    W,H=1500,2000; q=[(r.uniform(60,170),r.uniform(60,170)),(W-r.uniform(60,170),r.uniform(60,170)),(W-r.uniform(60,170),H-r.uniform(60,170)),(r.uniform(60,170),H-r.uniform(60,170))]; src=[(0,0),(im.width,0),(im.width,im.height),(0,im.height)]
    A=[]; 
    for (u,v),(x,y) in zip(src,q): A+=[[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]]
    h=np.linalg.solve(np.array(A),np.array(src).reshape(8)); desk=r.choice([(120,85,55),(60,60,65),(190,175,150)])
    mask=Image.new("L",im.size,255).transform((W,H),Image.PERSPECTIVE,h,Image.BICUBIC); ph=im.transform((W,H),Image.PERSPECTIVE,h,Image.BICUBIC); bg=Image.new("RGB",(W,H),desk); bg.paste(ph,(0,0),mask)
    a=np.asarray(bg.filter(ImageFilter.GaussianBlur(r.uniform(.3,1.6)))).astype(float); gx,gy=np.meshgrid(np.linspace(0,1,W),np.linspace(0,1,H)); a*=(r.uniform(.45,.7)+r.uniform(.2,.45)*(gx if r.random()<.5 else gy))[...,None]; a*=np.array(r.choice([(1,.93,.8),(1,1,1),(.93,.97,1)])); a+=np.random.default_rng(seed).normal(0,5,a.shape)
    o=Image.fromarray(np.clip(a,0,255).astype("uint8")); p=f"{T}/scan{seed}.jpg"; o.save(p,quality=80); return p
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path="/usr/bin/google-chrome"); cx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,accept_downloads=True); await cx.add_init_script("localStorage.setItem('cove_key','%s')"%os.environ['COVE_KEY'].replace('-','')); pg=await cx.new_page(); errs=[]; net=set()
        pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m:errs.append(m.text) if m.type=="error" and "fonts.g" not in m.text and "ERR_" not in m.text else None); pg.on("request",lambda r:net.add(re.sub(r"^(\w+:(?://[^/]+)?).*",r"\1",r.url)))
        shot=lambda n:pg.screenshot(path=f"{T}/{n}.png"); txt=lambda s="#app":pg.inner_text(s)
        await pg.goto(BASE); await pg.wait_for_selector("#rf",state="attached"); await shot("1home")
        # roster
        await pg.set_input_files("#rf",roster()); await pg.wait_for_selector("#rs1"); t=await txt(); await shot("2review")
        ok("5 students" in t,"roster PDF: 5 students"); ok("Peanuts, EpiPen" in t and "Dairy" in t,"roster PDF: allergies"); ok(await pg.input_value("#r1")=="Maple Grove Pretend Elementary School","roster PDF: school"); ds=(await pg.input_value("#r3")).split(); ok(len(ds)==8 and "2027-02-11" not in ds and ds[0]=="2027-01-28" and ds[-1]=="2027-03-25","roster PDF: 8 dates, skips no-class day "+str(len(ds)))
        ok("2:45 PM" in await pg.input_value("#r2"),"roster PDF: time"); await pg.click("#rs1"); await pg.wait_for_selector("#pv"); await pg.click("#homeb"); await pg.wait_for_selector("#mp"); t=await txt(); ok("Lena (Peanuts, EpiPen)" in t,"allergy banner on class day")
        await pg.click("[data-v=kids]"); t=await pg.evaluate("document.querySelector('#app').textContent"); ok("Ravi Nair" in t and "(555) 010-0101" in t and "hana.kim@example.com" in t,"contacts kept, second parent too")
        # demo
        await pg.click("#homeb"); await pg.click("#demo"); await pg.wait_for_selector("text=Demo Elementary"); await pg.click("text=Demo Elementary"); await pg.wait_for_selector("#mp"); ok("Class 3 of 8" in await txt("#status"),"opens on today's class")
        await pg.click(".names2 >> text=Milo"); ok("Here 8/9" in await txt(),"absent tap"); await pg.click("[data-a=pts]"); await pg.click("[data-why=challenge]"); await pg.click(".names2 >> text=Zara"); await pg.click(".names2 >> text=Zara"); ok("2 today" in await txt(),"points by tap"); await pg.click("#tundo"); ok("1 today" in await txt(),"undo"); await shot("3today")
        await pg.click("[data-why='+']"); await pg.fill("#p1","Talking -1"); await pg.click("#pok"); await pg.click(".names2 >> text=Owen"); ok("-1 today" in await txt(),"take a point away"); ok("Talking" not in " ".join(await pg.locator("[data-why]").all_inner_texts()),"penalty reasons aren't kept as buttons")
        await pg.click("[data-a=att]"); await shot("3b")
        # games
        await pg.click("[data-v=games]"); await pg.click(".names2 >> text=Zara"); await pg.click(".names2 >> text=Theo"); await pg.click("[data-r=A]"); ok("Zara beat Theo" in await txt(),"result")
        Image.new("RGB",(900,700),(90,120,90)).save(T+"/bd.jpg"); await pg.set_input_files("#pf",T+"/bd.jpg"); await pg.wait_for_selector("text=Whose game is this?"); await pg.click(".names2 >> text=Nora"); await pg.click(".names2 >> text=Ruby"); await pg.click("[data-mv=b]"); await pg.wait_for_selector("text=Unfinished games"); await shot("4games")
        await pg.click("[data-v=today]"); await pg.select_option("#mp","4"); t=await txt(); ok("Nora (White) vs Ruby (Black)" in t and "Black to move" in t,"unfinished game shows next class"); await pg.click("[data-fin$='|B']"); await pg.click("[data-v=games]"); ok("Ruby beat Nora" in await txt() and "Unfinished games" not in await txt(),"finished later"); await pg.click("[data-a=board]"); await shot("5board")
        async with pg.expect_download() as d: await pg.click("#ss")
        await (await d.value).save_as(T+"/scores.pdf"); await pg.click("#sb"); await shot("5show"); ok("Owen" in await txt("#show") and "-1" not in await txt("#show"),"kids' board hides negative points"); await pg.click("#show .x")
        # lessons: open everything, step every board to the end
        await pg.click("[data-v=today]"); await pg.select_option("#mp","3"); await pg.click("[data-v=lesson]"); await pg.evaluate("document.querySelectorAll('#app details').forEach(d=>d.open=true)"); await shot("6lesson"); tot=0
        for n in range(1,9):
            await pg.select_option("#lp",str(n)); tot+=await pg.evaluate("()=>{document.querySelectorAll('#app details').forEach(d=>d.open=true);let n=0;document.querySelectorAll('[data-fig]').forEach(f=>{n++;for(let i=0;i<60;i++){const b=f.querySelector('[data-st=\"1\"]');if(!b||b.disabled)break;b.click()}});return n}")
        await pg.select_option("#lp","3"); await pg.evaluate("document.querySelectorAll('#app .les').forEach((d,i)=>d.open=i<2)"); await pg.screenshot(path=T+"/6b.png",full_page=True)
        # puzzles
        await pg.click("[data-v=puzzles]"); await pg.select_option("#zt","fork"); await pg.click("[data-fig] [data-st='1']"); await shot("7puz"); await pg.click("[data-a=sheets]"); await pg.select_option("#kt","mateIn1"); await pg.select_option("#kl","0")
        await pg.click("#kpv"); await shot("8prev")
        async with pg.expect_download() as d: await pg.click("#km")
        await (await d.value).save_as(T+"/sheet.pdf"); await pg.wait_for_selector("[data-gr]",state="attached"); await shot("8sheets")
        os.system(f"cd {T}; pdftoppm -r 150 -png sheet.pdf sh; pdftoppm -r 60 -png scores.pdf sc"); f=sorted(x for x in os.listdir(T) if x.startswith("sh-")); ok(len(f)==9,f"sheet PDF: 8 students + answers ({len(f)} pages)")
        await pg.click("#app .qa summary"); await pg.click("[data-gr]"); N=int(os.environ.get("SCANS","30")); good=0; bad=[]
        for s in range(N):
            w=sorted(random.Random(s).sample(range(12),random.Random(s).choice([0,1,2,3,5,8]))); p=warp(Image.open(f"{T}/{f[0]}"),s,w,None); await pg.set_input_files("#gf",p); await pg.wait_for_function("n=>{const e=document.querySelector('#app .okbox,#app .warnbox');return e&&!e.dataset.seen}",arg=0); await pg.evaluate("()=>{const e=document.querySelector('#app .okbox,#app .warnbox');e.dataset.seen=1}")
            g=[int(x)-1 for x in re.findall(r"\d+"," ".join(await pg.locator(".twelve .bad").all_inner_texts()))]; good+=g==w; 
            if g!=w: bad.append((s,w,g,(await txt())[:160]))
        ok(good==N,f"red marks read right on {good}/{N} made-up photos {bad[:3]}"); await shot("9grade"); await pg.click("#gs"); ok("/12" in await txt("#toast"),"grade saved")
        # blank sheet photo that isn't a sheet
        await pg.set_input_files("#gf",T+"/bd.jpg"); await pg.wait_for_selector(".warnbox"); ok("corner squares" in await txt(),"says so when it isn't a sheet")
        # backup, wipe, restore
        await pg.click("#homeb"); await pg.click("#bk"); await pg.fill("#p1","pretend-pass"); await pg.fill("#p2","pretend-pass")
        async with pg.expect_download() as d: await pg.click("#pok")
        await (await d.value).save_as(T+"/b.txt"); raw=open(T+"/b.txt").read(); ok("Ortiz" not in raw and "example.com" not in raw,"backup file is unreadable without the password"); await pg.wait_for_timeout(300)
        c2=await b.new_context(viewport={"width":390,"height":844}); await c2.add_init_script("localStorage.setItem('cove_key','%s')"%os.environ['COVE_KEY'].replace('-','')); p2=await c2.new_page(); await p2.goto(BASE); await p2.set_input_files("#rs",T+"/b.txt"); await p2.fill("#p1","wrong-pass"); await p2.click("#pok"); await p2.wait_for_selector("text=Wrong password"); await p2.set_input_files("#rs",T+"/b.txt"); await p2.fill("#p1","pretend-pass"); await p2.click("#pok"); await p2.wait_for_selector("text=Maple Grove"); ok(True,"restores on another device; wrong password refused")
        # the browser refuses to send anything out
        r=await pg.evaluate("fetch('https://example.com/?x=1').then(()=>'sent',()=>'blocked')"); ok(r=="blocked","sending to another site is blocked"); print("contacted:",net); ok(all(x in("http://localhost:8123","https://fonts.googleapis.com","https://fonts.gstatic.com") or x.startswith(("blob:","data:")) for x in net),"no requests except this app and the font")
        await pg.reload(); await pg.wait_for_selector("text=Demo Elementary"); ok(True,"still there after reload"); ov=await pg.evaluate("document.documentElement.scrollWidth-innerWidth"); ok(ov<=0,"no sideways scroll"); errs=[e for e in errs if "example.com" not in e]; ok(not errs,"no errors "+str(errs[:3])); await b.close()
    print("FAILED" if ok.bad else "ALL PASS",ok.bad)
asyncio.run(main())
