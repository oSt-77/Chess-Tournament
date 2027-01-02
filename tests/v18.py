# 1.8: TVs on an old version update themselves, live TV status, the shorter remote, full-screen print pages.
# Makes its own copies of an old and the new version on :8767 (fake Firebase from tests/fake).
import asyncio,re,os,subprocess,shutil
from playwright.async_api import async_playwright
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));W="/tmp/v18site";B="http://localhost:8767/";O="/tmp/shots/"
def put(rev):
    os.makedirs(W,exist_ok=True)
    for x in os.listdir(W): shutil.rmtree(f"{W}/{x}") if os.path.isdir(f"{W}/{x}") else os.remove(f"{W}/{x}")
    subprocess.run(f"cd {R} && "+(f"git archive {rev} | tar x -C {W}" if rev else f"cp -r $(ls) {W}/")+f" && cp {R}/tests/fake/*.js {W}/vendor/",shell=True,check=True)
    open(W+"/firebase-config.js","w").write('export default {apiKey:"x",databaseURL:"http://localhost:8767/none"};')
async def main():
  put(os.environ.get("OLD","15ef043"));srv=subprocess.Popen(["python3","-m","http.server","8767"],cwd=W,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);await asyncio.sleep(1)
  try:
   async with async_playwright() as p:
    br=await p.chromium.launch();c=await br.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True);c.set_default_timeout(15000)
    errs=[]
    d=await c.new_page();d.on('pageerror',lambda e:errs.append(str(e)));await d.goto(B);await d.click('#new');await d.wait_for_url(re.compile(r"\?t="));await d.click('summary:has-text("Practice")');await d.click('[data-quick="55"]');await d.click('#nav [data-v=checkin]');await d.click('#ciall');await d.click('#start');await d.wait_for_selector('.board');await d.wait_for_timeout(2500)
    k=await d.evaluate("JSON.parse(localStorage.ct_my)[0]");url=d.url;TV=f"{B}?t={k['tid']}&k={k['keys']['tv']}&r=tv";await d.goto('about:blank')
    # a TV alone on the old version
    t=await c.new_page();t.on('pageerror',lambda e:errs.append('tv '+str(e)));await t.set_viewport_size({'width':960,'height':540});await t.goto(TV);await t.wait_for_timeout(4000);await t.reload();await t.wait_for_timeout(1500)
    ver="import('./js/failsafe.js').then(m=>m.APP_VERSION)";print('TV starts on',await t.evaluate(ver));put(None);await d.close();await t.wait_for_timeout(500)
    await t.reload();
    for _ in range(25):
      await asyncio.sleep(1)
      try:
        v=await t.evaluate(ver)
        if v!='1.6.0': break
      except Exception: pass
    print('TV now on',v)
    # the director sees it by name
    d=await c.new_page();d.on('pageerror',lambda e:errs.append(str(e)));await d.goto(url);await d.wait_for_timeout(2500);await d.screenshot(path=O+'dd.png');await d.click('#nav [data-v=tv]');f=d.frame_locator('#bframe');await f.locator('#ctcon .tvs.on').wait_for();print('status:',(await f.locator('#ctcon').inner_text()).replace('\n',' | '))
    await f.locator('[data-tv=\'"np"\']').first.click();await d.wait_for_timeout(1500);print('after a change:',(await f.locator('#ctcon').inner_text()).replace('\n',' | '));await d.screenshot(path=O+'rem.png')
    b=[x for x in t.frames if 'board.html' in x.url][0];await t.wait_for_timeout(800);print('names + pairings fits:',await b.evaluate("()=>{let b=0;document.querySelectorAll('#app .bd,#app .nr,#app .bye').forEach(e=>{if(e.offsetParent)b=Math.max(b,e.getBoundingClientRect().bottom)});return [Math.round(b),innerHeight]}"))
    await f.locator('summary:has-text("Moving background")').click();await f.locator('[data-tv=\'"balloons"\']').click();await t.wait_for_timeout(2500);await t.screenshot(path=O+'tvnp.png')
    await d.evaluate("document.querySelector('#bframe').style.height='3200px'");await d.set_viewport_size({'width':390,'height':3400});await d.wait_for_timeout(300);await d.screenshot(path=O+'remfull.png');await d.set_viewport_size({'width':390,'height':844})
    await f.locator('#ctcon').click();await d.fill('[data-tvn]','Gym TV');await d.press('[data-tvn]','Tab');await d.click('[data-tvw]');await t.wait_for_timeout(1200);await t.screenshot(path=O+'who.png');print('TV shows:',await t.inner_text('#tvwho'))
    await d.click('[data-zoom="0.94"]');await t.wait_for_timeout(700);print('smaller picture:',await t.evaluate("JSON.stringify(document.querySelector('#tvframe').getBoundingClientRect())"));await d.screenshot(path=O+'tvs.png',full_page=True);await d.click('[data-zoom="1"]')
    await d.click('[data-tvr]');n=await t.evaluate("performance.timeOrigin");await t.wait_for_timeout(8000);print('refresh worked:',await t.evaluate("performance.timeOrigin")!=n)
    # print: clean chips, full-screen page
    await d.click('#nav [data-v=more]');await d.click('[data-go=print]');await d.click('[data-pset=none]');await d.check('[data-pick=arrows]');await d.check('[data-pick=chart]');await d.click('[data-pap=preview]');await d.wait_for_function("document.querySelectorAll('#pprev canvas').length>5",timeout=40000);await d.locator('[data-pv="Restrooms"]').scroll_into_view_if_needed();await d.screenshot(path=O+'chips.png')
    await d.locator('#pprev canvas').nth(1).click();await d.wait_for_timeout(1200);await d.screenshot(path=O+'full1.png');await d.click('#pvfull [data-d="1"]');await d.wait_for_timeout(700);await d.click('#pvfull canvas');await d.wait_for_timeout(1200);await d.screenshot(path=O+'full2.png');print('viewer:',await d.inner_text('#pvfull .pvbar span'));await d.click('#pvfull [data-x]')
    # the code page on a TV: OK goes full screen, a code connects it, and it comes back by itself next time
    g=await c.new_page();await g.set_viewport_size({'width':1280,'height':720});await g.goto(B+'tv/');await g.evaluate("localStorage.removeItem('ct_tvlast')");await g.reload();await g.wait_for_function("!document.getElementById('code').textContent.includes('·')");await g.screenshot(path=O+'tvcode.png');print('no scrolling needed:',await g.evaluate("document.documentElement.scrollHeight<=innerHeight"))
    await g.keyboard.press('Enter');await g.wait_for_timeout(600);print('OK = full screen:',await g.evaluate("!!document.fullscreenElement"));code=await g.inner_text('#code')
    await d.click('#nav [data-v=tv]');await f.locator('#ctcon').click();await d.fill('#tvcode',code);await d.click('#tvgo');await g.wait_for_selector('iframe');await g.wait_for_timeout(2500);print('shows right away, still full screen:',await g.evaluate("!!document.fullscreenElement"),'| no video:',all([not await x.locator('video').count() for x in g.frames]));await g.screenshot(path=O+'tvauto.png')
    await g.goto('about:blank');await g.goto(B+'tv/');await g.wait_for_timeout(1500);print('next time:',await g.inner_text('#last'));await g.wait_for_selector('iframe',timeout=12000);print('came back by itself');await g.wait_for_timeout(2600);await g.screenshot(path=O+'tvhint.png');await g.close()
    await t.close();await d.click('#nav [data-v=tv]');await d.wait_for_timeout(58000);print('TV off:',(await f.locator('#ctcon').inner_text()).replace('\n',' | '))
    print('ERR',errs);await br.close()
  finally: srv.kill()
asyncio.run(main())
