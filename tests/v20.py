# 2.0: arbiter check-in, handing over a locked device, main tabs, Settings, one TV code for tournaments and lessons, no surprise switching.
import asyncio,re,os,subprocess,shutil
from playwright.async_api import async_playwright
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));W="/tmp/v20site";B="http://localhost:8768/";O="/tmp/shots/";os.makedirs(O,exist_ok=True);KEY=os.environ["COVE_KEY"];bad=0
def ok(c,m):
    global bad;print(("PASS " if c else "FAIL ")+m);bad+=0 if c else 1
async def main():
  shutil.rmtree(W,ignore_errors=True);os.makedirs(W);subprocess.run(f"cd {R} && cp -r $(ls) {W}/ && cp {R}/tests/fake/*.js {W}/vendor/",shell=True,check=True);open(W+"/firebase-config.js","w").write('export default {apiKey:"x",databaseURL:"http://localhost:8768/none"};')
  srv=subprocess.Popen(["python3","-m","http.server","8768"],cwd=W,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);await asyncio.sleep(1)
  try:
   async with async_playwright() as p:
    br=await p.chromium.launch(executable_path="/usr/bin/google-chrome");c=await br.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True);c.set_default_timeout(15000);errs=[]
    await c.add_init_script("localStorage.setItem('cove_key','%s')"%KEY.replace('-',''))
    async def page(n):
        x=await c.new_page();x.on('pageerror',lambda e:errs.append(n+' '+str(e)));return x
    d=await page('director');await d.goto(B);ok(await d.locator('#nav [data-m]').count()==4,'four main tabs');await d.screenshot(path=O+'20home.png')
    await d.click('#nav [data-m=set]');await d.wait_for_selector('[data-set=look]');await d.screenshot(path=O+'20set.png');ok('Appearance' in await d.inner_text('#app'),'Settings, Appearance')
    for k in ['look','board','data','about']: await d.click(f'[data-set={k}]');await d.wait_for_selector('#bk');await d.click('#bk')
    await d.go_back();await d.wait_for_selector('#new');ok(True,'back goes to Tournaments')
    await d.click('#new');await d.wait_for_url(re.compile(r"\?t="));await d.click('summary:has-text("Practice")');await d.click('[data-quick="55"]');await d.click('#nav [data-v=checkin]');await d.wait_for_selector('#start');url=d.url;k=await d.evaluate("JSON.parse(localStorage.ct_my)[0]")
    a=await page('arbiter');await a.goto(f"{B}?t={k['tid']}&k={k['keys']['arb']}&r=arb");await a.fill('#nm','Coach Lee');await a.click('#nmok');await a.wait_for_selector('.kci button');await a.wait_for_selector('#instbar');ok('home screen' in await a.inner_text('#instbar'),'arbiter link offers the app');await a.screenshot(path=O+'20inst.png');await a.click('#ibno');n=await a.locator('.kci button').count();ok(n==55,f'arbiter sees check-in ({n})');ok(not await a.locator('#nav').is_visible(),'no other tabs before round 1')
    await a.fill('#cq',(await a.locator('.kci button').nth(5).inner_text()).split()[0][:3]);await a.locator('.kci button:visible').first.click();await a.wait_for_timeout(900);ok('1 of 55' in await d.inner_text('#status'),'the tap reaches the director: '+await d.inner_text('#status'));ok('1 of 55' in await a.inner_text('#status'),'arbiter count')
    await a.click('#cadd');await a.fill('#wf','Walk');await a.fill('#wl','Inn');await a.fill('#wg','3');await a.fill('#ws','Pretend School');await a.click('#wok');await a.wait_for_timeout(900);ok('2 of 56' in await d.inner_text('#status'),'walk-in reaches the director: '+await d.inner_text('#status'));await a.screenshot(path=O+'20arb.png')
    await a.locator('.kci button.in').first.click();await a.wait_for_timeout(700);ok('1 of 56' in await d.inner_text('#status'),'undo a check-in')
    # hand over the director's own device
    await d.click('#hand');await d.click('text=Lock it');await d.wait_for_selector('#lockb');await d.fill('#nm','Helper');await d.click('#nmok');await d.wait_for_selector('.kci button');await d.screenshot(path=O+'20lock.png')
    for i in range(30): await d.locator('.kci button:not(.in)').first.click()
    ok('31 of 56' in await d.inner_text('#status'),'check-in on the locked device: '+await d.inner_text('#status'));await d.reload();await d.wait_for_selector('#nm');ok(await d.locator('#lockb').count()==1,'still locked after a reload');await d.fill('#nm','Helper');await d.click('#nmok');await d.wait_for_selector('.kci button');ok(await d.locator('.kci button.in').count()==31,'nothing lost')
    async def unlock():
        bx=await d.locator('#lockb').bounding_box();await d.mouse.move(bx['x']+20,bx['y']+15);await d.mouse.down();await d.wait_for_timeout(2300);await d.mouse.up();await d.click('#mbtns >> text=Unlock');await d.wait_for_selector('#nav [data-v=checkin]')
    await d.locator('#lockb').click();await d.wait_for_timeout(300);ok(not await d.locator('#mbtns >> text=Unlock').is_visible(),'a quick tap does not unlock');await unlock();await d.click('#nav [data-v=checkin]');await d.click('#start');await d.wait_for_selector('.board');await a.wait_for_selector('.board',timeout=8000);ok(await a.locator('.kci').count()==0 and await a.locator('#nav').is_visible(),'check-in is gone, rounds are there')
    await a.locator('.board').first.locator('[data-r=W]').click();await a.wait_for_timeout(900);ok(await d.locator('.board button.on').count()>=1,'arbiter result reaches the director')
    await d.click('#nav [data-v=more]');await d.click('[data-go=share]');await d.click('#hand');await d.click('text=Lock it');await d.fill('#nm','Helper');await d.click('#nmok');await d.wait_for_selector('.board');await d.locator('.board').nth(2).locator('[data-r=B]').click();await d.wait_for_timeout(900);ok(await a.locator('.board').nth(2).locator('button.on').count()==1,'result on the locked device reaches others');await unlock()
    # an arbiter's own phone: no main tabs
    c2=await br.new_context(viewport={'width':390,'height':844});h=await c2.new_page();await h.goto(B);await h.wait_for_selector('#lkgo');ok(not await h.locator('#nav').is_visible(),'a new visitor gets no tabs');await h.screenshot(path=O+'20guest.png');await h.goto(B+'play/');await h.wait_for_selector('#uc');ok('Puzzles' not in await h.inner_text('#app') and not await h.locator('#nav').is_visible(),'Play is locked without the code');await h.screenshot(path=O+'20playlock.png');await h.goto(B);await h.evaluate("localStorage.setItem('ct_links',JSON.stringify([{tid:'x',k:'y',name:'Pretend Open',at:Date.now()}]))");await h.reload();await h.wait_for_selector('#lkgo');ok(not await h.locator('#nav').is_visible() and 'Classes' not in await h.inner_text('#app'),'an arbiter phone shows no Classes, Play or Settings')
    # TV: a tournament from earlier today must not take over
    t=await page('tv');await t.set_viewport_size({'width':1280,'height':720});await t.goto(B+'tv/');await t.evaluate("localStorage.setItem('ct_tvlast',JSON.stringify({t:'old',k:'k',at:Date.now()-36e5,name:'Old Open'}));localStorage.removeItem('ct_tvbeat')");await t.reload();await t.wait_for_timeout(17000);ok(await t.locator('iframe').count()==0,'TV stays on the code after a tournament from an hour ago');ok('Reopen Old Open' in await t.inner_text('#pair'),'offers to reopen it');await t.screenshot(path=O+'20tv.png')
    code=(await t.inner_text('#code')).strip()
    cl=await page('classes');await cl.goto(B+'classes/#unlock='+KEY);await cl.click('#demo');await cl.click('text=Demo Elementary');await cl.click('[data-v=lesson]');await cl.click('#tvb');await cl.fill('#tc',code);await cl.click('#tg');await cl.wait_for_selector('#tvb.live',timeout=25000);ok(True,'class phone connects with the same code')
    await cl.click('.lsn [data-st=tv]');fr=t.frame_locator('iframe');await fr.locator('#show .bd svg').wait_for();await t.wait_for_timeout(500);ok(await fr.locator('.turn').count()==1 and await fr.locator('.mv').count()==0,'TV asks without giving it away');await t.screenshot(path=O+'20q.png')
    await cl.click('.lsn [data-st=vote]');await cl.click('.lsn [data-st=time]');await t.wait_for_timeout(900);ok(await fr.locator('.vote div').count()==3 and await fr.locator('.tm').count()==1,'TV shows A B C and the clock');await t.screenshot(path=O+'20vote.png')
    await cl.click('.lsn [data-st="1"]');await t.wait_for_timeout(1000);ok(await fr.locator('.mv').count()==1,'TV shows the answer');await t.screenshot(path=O+'20ans.png');await cl.click('.stepnav .main');await t.wait_for_timeout(1000);await t.screenshot(path=O+'20next.png')
    await cl.evaluate("document.querySelector('#opd').open=true");await cl.click("[data-on='0']");await cl.click('text=▶ Play');await t.wait_for_timeout(3500);await t.screenshot(path=O+'20open.png');ok(await fr.locator('.mv').count()==1 or await fr.locator('.turn').count()==1,'opening plays on the TV')
    ok(not errs,'no page errors '+str(errs[:4]));print('ALL PASS' if not bad else f'{bad} FAILED')
  finally: srv.kill()
asyncio.run(main())
