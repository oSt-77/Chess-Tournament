# Four "devices" in one browser, this-device-only mode. Serve the folder on :8765 with firebase-config.js = export default null
import asyncio, re, sys, os
from playwright.async_api import async_playwright
B="http://localhost:8765/"; OUT=os.environ.get("SHOTS","/tmp/shots/"); os.makedirs(OUT,exist_ok=True)
async def main():
    async with async_playwright() as p:
        br=await p.chromium.launch(); ctx=await br.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
        ctx.set_default_timeout(8000); await ctx.route("https://fonts.googleapis.com/**",lambda r:r.abort()); errs=[]
        def watch(pg,n):
            pg.on('pageerror',lambda e:errs.append(f"{n}: {e}")); pg.on('console',lambda m:m.type=='error' and 'ERR_FAILED' not in m.text and errs.append(f"{n} console: {m.text}"))
        d=await ctx.new_page(); watch(d,"director"); await d.goto(B); await d.click('#new'); await d.wait_for_url(re.compile(r"\?t="))
        await d.fill('#tname','Test Winter Open'); await d.press('#tname','Tab'); await d.fill('#torg','Test Chess Club'); await d.press('#torg','Tab')
        # paste import
        await d.fill('#imptxt','Name,Grade,School\n"Lee, Maya",3rd,Maple Grove\nNoah Smith,K,\nAva Garcia,,Pine Hill'); await d.click('#impread'); await d.wait_for_selector('#impadd')
        print("import rows:",await d.eval_on_selector_all('.imp table tr','t=>t.slice(1).map(r=>[...r.cells].slice(1).map(c=>c.innerText).join("|"))')); await d.click('#impadd')
        await d.click('summary:has-text("Practice")'); await d.click('[data-quick="55"]'); print("even:",await d.locator('.evn').all_inner_texts())
        await d.screenshot(path=OUT+'setup.png',full_page=True); await d.click('[data-even="3"]')
        await d.click('#nav [data-v="checkin"]'); await d.click('button.goldtag:has-text("Grade?")'); await d.wait_for_selector('#psheet'); await d.screenshot(path=OUT+'sheet.png'); await d.fill('#ps_grade','4'); await d.click('#psheet [type=submit]')
        await d.click('#walkin'); await d.fill('#ps_first','Walker'); await d.fill('#ps_grade','2'); await d.click('#psheet [type=submit]')
        await d.click('#ciall')
        L=await d.evaluate("Object.fromEntries(CTBOARD.db?[]:[])"); links=await d.evaluate("(async()=>{let r;CTBOARD.db.doc('state/current').onSnapshot(s=>r=s.data().links);await new Promise(x=>setTimeout(x,80));return r})()")
        tvl,arb,view=links[0][1],links[1][1],links[-1][1]; print("links:",[l[0] for l in links])
        t=await ctx.new_page(); watch(t,"tv"); await t.set_viewport_size({'width':1366,'height':768}); await t.goto(tvl); await t.wait_for_timeout(900); tf=t.frame_locator('#tvframe'); await t.screenshot(path=OUT+'tv_welcome.png'); print("tv welcome:",(await tf.locator('#main').inner_text())[:140].replace('\n',' | '))
        v=await ctx.new_page(); watch(v,"results"); await v.goto(view); await v.wait_for_timeout(1500); print("parents before r1:",(await v.inner_text('#main'))[:130].replace('\n',' | '))
        await d.click('#start'); await d.wait_for_selector('.board'); await d.wait_for_timeout(1500)
        a=await ctx.new_page(); watch(a,"arbiter"); await a.goto(arb); await a.fill('#nm','Lee'); await a.click('#nmok'); b=await a.get_attribute('[data-b2]','data-b2'); await a.click(f'[data-b2="{b}"][data-r="W"]'); await d.wait_for_timeout(500)
        print("director got:",await d.get_attribute(f'#B_{b} .res .on','data-r'))
        await d.click('#nav [data-v="tv"]'); f=d.frame_locator('#bframe'); await f.locator('[data-tv=\'"pairings"\']').first.click(); await t.wait_for_timeout(700); await t.screenshot(path=OUT+'tv_pairings.png'); await d.screenshot(path=OUT+'remote.png')
        print("tv boards:",await tf.locator('.bd').count(),"gold:",await tf.locator('.win').count())
        for vw in ['names','np','standings','top','four','podium','schools','stats','puzzle','pizza']:
            await f.locator('details[data-fo=scr] summary').click() if not await f.locator('details[data-fo=scr]').evaluate('e=>e.open') else None
            await f.locator(f'details[data-fo=scr] [data-tv=\'"{vw}"\']').click(); await t.wait_for_timeout(450); await t.screenshot(path=OUT+f'tv_{vw}.png')
        await f.locator('details[data-fo=th] summary').click(); await f.locator('[data-theme=autumn]').click(); await t.wait_for_timeout(500); print("tv theme:",await tf.locator('body').get_attribute('data-th'))
        await f.locator('[data-tmm="25"]').click(); await t.wait_for_timeout(700); print("timer:",await tf.locator('.tmr').inner_text())
        await f.locator('[data-msg]').first.click(); await f.locator('#msgs').click() if await f.locator('#msgs').count() else None
        # tournament
        for r in range(1,6):
            await d.click('#nav [data-v="round"]'); await d.click('#randres'); await d.wait_for_timeout(250)
            if r==3: await v.wait_for_timeout(1500); await v.screenshot(path=OUT+'res_rounds.png')
            if r<5: await d.click('#pair'); await d.wait_for_timeout(200)
            if r==4: await v.wait_for_timeout(1500); print("parents locked:",'🔒' in await v.inner_text('#up'), "results leaked:", await v.locator('.bd .win').count())
        await t.wait_for_timeout(600); print("tv with last round in:",(await tf.locator('#main').inner_text())[:90].replace('\n',' | '))
        print('tabs:',await v.locator('#tabs button').all_inner_texts()); await v.click('#tabs [data-t=stand]'); print("parents header:",await v.inner_text('#up')); await v.click('.row'); print("games shown:",await v.locator('.det div').count()); await v.screenshot(path=OUT+'res_stand.png')
        await v.click('#tabs [data-t=learn]'); print("chess corner:",'Minnesota' in await v.inner_text('#main')); await v.click('#tabs [data-t=how]'); print("how tiebreaks has SB:",'Sonneborn' in await v.inner_text('#main'))
        await d.click('#finish'); await d.click('#nav [data-v="tv"]'); await f.locator('.tabs a[href="#cer"]').click(); await d.wait_for_timeout(500); await d.screenshot(path=OUT+'awards.png'); print("winners listed:",await f.locator('.cerb').count())
        await f.locator('.cerb').first.click(); await t.wait_for_timeout(1500); await t.screenshot(path=OUT+'tv_spot.png')
        await f.locator('[data-cv=unveil]').click(); await t.wait_for_timeout(800); await v.wait_for_timeout(1600); print("parents final:",await v.inner_text('#up')); await t.screenshot(path=OUT+'tv_final.png')
        await d.click('#nav [data-v="more"]'); await d.click('[data-go=emcee]'); await d.wait_for_selector('.cue'); await d.screenshot(path=OUT+'emcee.png'); await d.click('#nav [data-v="more"]'); await d.click('[data-go=look]'); await d.click('[data-v2=swiss]'); await d.click('[data-v2=board]'); await d.screenshot(path=OUT+'look.png')
        await d.click('#nav [data-v="more"]'); await d.click('[data-go=check]'); print("check:",(await d.inner_text('#app'))[:60].replace('\n',' '))
        for pg,n in [(d,'director'),(a,'arbiter'),(t,'tv')]:
            if await pg.is_visible('#crash'): errs.append(n+' crash: '+(await pg.inner_text('#crash'))[:200])
        print("ERRORS:",errs); await br.close()
asyncio.run(main())
