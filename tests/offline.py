# TV pairing, arbiter links and no-internet, on a stand-in for Firebase (tests/fake). Serve on :8766 with the fake files in vendor/.
import asyncio,re,os
from playwright.async_api import async_playwright
B="http://localhost:8766/";OUT=os.environ.get("SHOTS","/tmp/shots/")
async def main():
    async with async_playwright() as p:
        br=await p.chromium.launch();ctx=await br.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block',accept_downloads=True);ctx.set_default_timeout(9000);await ctx.route("https://fonts.g*/**",lambda r:r.abort());errs=[]
        def w(pg,n): pg.on('pageerror',lambda e:errs.append(f"{n}: {e}"))
        d=await ctx.new_page();w(d,'dir');await d.goto(B);await d.click('#new');await d.wait_for_url(re.compile(r"\?t="))
        await d.fill('#torg','Twin Cities Chess Club');await d.press('#torg','Tab');await d.fill('#thost','Community Education');await d.press('#thost','Tab');print(await d.inner_text('#hostp'))
        await d.click('summary:has-text("Practice")');await d.click('[data-quick="30"]');await d.wait_for_timeout(700);print('cloud:',await d.inner_text('#sync'))
        # TV by code
        t=await ctx.new_page();w(t,'tv');await t.set_viewport_size({'width':1280,'height':720});await t.goto(B+'tv/');await t.wait_for_function("document.getElementById('code').textContent.length==5&&!document.getElementById('code').textContent.includes('·')");code=await t.inner_text('#code');await t.screenshot(path=OUT+'tvpair.png')
        await d.click('#nav [data-v=tv]');await d.frame_locator('#bframe').locator('#ctcon').click();await d.fill('#tvcode','QQQQQ');await d.click('#tvgo');await d.wait_for_selector('.warnbox');print('wrong code:',await d.inner_text('.warnbox'))
        await d.fill('#tvcode',code.lower());await d.click('#tvgo');await d.wait_for_selector('.okbox');print('right code:',await d.inner_text('.okbox'));await d.screenshot(path=OUT+'connect.png',full_page=True)
        await t.wait_for_selector('iframe');await t.wait_for_timeout(1500);tf=t.frame_locator('iframe').frame_locator('#tvframe');print('tv shows:',(await tf.locator('#main').inner_text())[:90].replace('\n',' | '));await t.screenshot(path=OUT+'tvon.png')
        await t.wait_for_timeout(1500);print('code record cleaned:',await t.evaluate("!Object.entries(JSON.parse(localStorage.FAKE_DB).t).some(([k,v])=>k.startsWith('pair-')&&(v.secret||v.results))"))
        # scan route
        t2=await ctx.new_page();w(t2,'tv2');await t2.goto(B+'tv/');await t2.wait_for_timeout(900);c2=await t2.inner_text('#code');q=await ctx.new_page();await q.goto(B+'?pair='+c2);await q.click('[data-tvgo]');await q.wait_for_url(re.compile(r"\?t="));await t2.wait_for_selector('iframe');print('scan route works');await q.close();await t2.close()
        await d.click('#nav [data-v=checkin]');await d.click('#ciall');await d.click('#start');await d.wait_for_selector('.board');await d.wait_for_timeout(600)
        # arbiter: paste, keep, home
        await d.click('#nav [data-v=more]');await d.click('[data-go=share]');arb=await d.locator('code').first.inner_text()
        c3=await br.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block');await c3.close()
        a=await ctx.new_page();w(a,'arb');await a.goto(B);await a.fill('#lkin','Hi coach! here is the link: '+arb+'.');await a.click('#lkgo');await a.fill('#nm','Lee');await a.click('#nmok');await a.wait_for_selector('.board');await a.click('#homeb');await a.wait_for_selector('[data-link]');print('home list:',(await a.inner_text('.tlist')).replace('\n',' | '));await a.screenshot(path=OUT+'home.png')
        await a.click('[data-link="0"]');await a.wait_for_selector('.board')
        # cut the internet
        await d.evaluate("localStorage.FAKE_OFF='1'");await d.wait_for_timeout(500);print('dir status:',await d.inner_text('#sync'),'| arb:',await a.inner_text('#sync'))
        await a.reload();await a.wait_for_selector('.board',timeout=12000);b=await a.get_attribute('[data-b2]','data-b2');await a.click(f'[data-b2="{b}"][data-r="W"]');await a.wait_for_timeout(200);await a.reload();await a.wait_for_selector('.board',timeout=12000);print('arb tap kept after reload:',await a.locator(f'#B_{b} .res .on').count())
        await d.reload();await d.wait_for_selector('#nav');await d.click('#nav [data-v=round]');await d.wait_for_selector('.board');await d.click('#randres') ;await d.click('#pair');await d.wait_for_timeout(200);print('paired offline:',await d.inner_text('#status'))
        await d.click('#nav [data-v=more]');await d.click('[data-go=nonet]');await d.wait_for_timeout(300);await d.screenshot(path=OUT+'nonet.png',full_page=True);await d.evaluate('Element.prototype.requestFullscreen=undefined;0');await d.click('#tvhere');await d.wait_for_timeout(900);await d.set_viewport_size({'width':844,'height':390});await d.wait_for_timeout(1500);await d.screenshot(path=OUT+'here.png');await d.set_viewport_size({'width':390,'height':844});await d.evaluate("document.querySelector('#here button').click()")
        n=await ctx.new_page();w(n,'new');await n.goto(B);await n.click('#new');await n.wait_for_url(re.compile(r"\?t="),timeout=12000);nt=re.search(r't=(\w+)',n.url)[1];print('new tournament offline ok')
        # back online
        await d.evaluate("localStorage.removeItem('FAKE_OFF')");await d.wait_for_timeout(9500);print('dir:',await d.inner_text('#sync'),'| arb:',await a.inner_text('#sync'),'| arb round:',await a.inner_text('#status'))
        db=await d.evaluate("JSON.parse(localStorage.FAKE_DB)");tid=re.search(r't=(\w+)',d.url)[1];import json;print('cloud round:',json.loads(db['t'][tid]['state']['j'])['T']['round'],'| new one created in cloud:','secret' in db['t'].get(nt,{}),'| outbox empty:',await a.evaluate("!Object.keys(localStorage).some(k=>k.startsWith('ct_out_'))"))
        b=await a.get_attribute('[data-b2]','data-b2');await a.click(f'[data-b2="{b}"][data-r="B"]');await d.click('#nav [data-v=round]');await d.wait_for_timeout(700);print('live again, director got:',await d.get_attribute(f'#B_{b} .res .on','data-r'))
        # papers
        await d.click('#nav [data-v=more]');await d.click('[data-go=print]');await d.screenshot(path=OUT+'print.png',full_page=True)
        for i in range(await d.locator('[data-pick]').count()):
            x=d.locator('[data-pick]').nth(i)
            if not await x.is_checked(): await x.check()
        async with d.expect_download() as dl: await d.click('[data-pap=save]')
        x=await dl.value;await x.save_as(OUT+'all.pdf');print(x.suggested_filename)
        await d.evaluate("window.print=()=>{window._p=document.querySelectorAll('#paper img').length};0");await d.click('[data-pap=print]');await d.wait_for_function('window._p>0',timeout=60000);print('print pages:',await d.evaluate('window._p'))
        for ua,nm in [('Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 Chrome/85 TV Safari/537.36','samsung'),('Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/94 Safari/537.36','lg'),('Mozilla/5.0 (Linux; Android 11; AFTKA) Silk/120 like Chrome/120 Safari/537.36','firetv'),('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120 Mobile Safari/537.36','phone')]:
            cx=await br.new_context(user_agent=ua,viewport={'width':1280,'height':720});g=await cx.new_page();await g.goto(B);await g.wait_for_timeout(700);print(nm,'opens',g.url.replace(B,'/'));await cx.close()
        print('ERRORS:',errs);await br.close()
asyncio.run(main())
