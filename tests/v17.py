# 1.7: parents' page in the app, puzzle picker, one-time arbiter codes, print choices, TV backgrounds. Serve on :8766 as for offline.py.
import asyncio,re,os
from playwright.async_api import async_playwright
B="http://localhost:8766/";O="/tmp/shots/"
async def main():
  async with async_playwright() as p:
    br=await p.chromium.launch();c=await br.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block');c.set_default_timeout(9000);await c.route("https://fonts.g*/**",lambda r:r.abort());await c.route("https://lichess.org/**",lambda r:r.fulfill(status=429,body=''))
    errs=[];d=await c.new_page();d.on('pageerror',lambda e:errs.append(str(e)));await d.goto(B);await d.click('#new');await d.wait_for_url(re.compile(r"\?t="));await d.click('summary:has-text("Practice")');await d.click('[data-quick="30"]');await d.click('#nav [data-v=checkin]');await d.click('#ciall');await d.click('#start');await d.wait_for_selector('.board')
    async def rest(r):
      m=re.search(r'/none/t/([^/]+)/(pubv?)\.json',r.request.url);v=await d.evaluate("([t,k])=>JSON.stringify((((JSON.parse(localStorage.FAKE_DB).t||{})[t]||{})[k])??null)",[m[1],m[2]]);await r.fulfill(body=v,content_type='application/json',headers={'Access-Control-Allow-Origin':'*'})
    await c.route(re.compile(r'/none/t/'),rest)
    await d.wait_for_timeout(4000)
    # parents' page
    await d.click('#nav [data-v=more]');await d.click('[data-go=parents]');f=d.frame_locator('#pframe');await f.locator('.bd').first.wait_for();await d.wait_for_timeout(300);await d.screenshot(path=O+'par.png');print('parents tabs:',await f.locator('#tabs').inner_text());await d.click('#pbar [data-go=more]');print('frame gone:',await d.locator('#pframe').count()==0)
    # puzzles: look, then show
    await d.click('#nav [data-v=tv]');r=d.frame_locator('#bframe');await r.locator('#pzpk summary').click();await r.locator('.pzmini .pzb').wait_for()
    cur=lambda: d.evaluate("(async()=>{let r;CTBOARD.db.doc('tv/settings').onSnapshot(s=>r=s.data());await new Promise(x=>setTimeout(x,60));return [r.view,r.pzd&&r.pzd.id,r.pzA]})()")
    was=await cur()
    seen=[await r.locator('.pzans').inner_text()]
    for l in('beginner','hard'):
      await r.locator(f'[data-pzl={l}]').click();await d.wait_for_timeout(300);seen.append(await r.locator('.pzans').inner_text())
      for _ in range(3): await r.locator('[data-pzb="1"]').click();await d.wait_for_timeout(250);seen.append(await r.locator('.pzans').inner_text())
    print('looked at',len(seen),'all different',len(set(seen))==len(seen),'| TV unchanged while looking:',await cur()==was);await r.locator('#pzpk').scroll_into_view_if_needed();await d.screenshot(path=O+'pick.png')
    await r.locator('[data-pzshow]').click();await d.wait_for_timeout(400);print('shown:',await cur());await r.locator('.pznow [data-pzm=a]').click();await d.wait_for_timeout(300);print('answer on TV:',(await cur())[2]);await d.screenshot(path=O+'pick2.png')
    # one-time code
    await d.click('#nav [data-v=more]');await d.click('[data-go=share]');await d.click('[data-invd="1"]');await d.click('#invgo');await d.wait_for_selector('.invc b');code=(await d.inner_text('.invc b')).lower();await d.screenshot(path=O+'inv.png');print('code',code)
    a=await c.new_page();a.on('pageerror',lambda e:errs.append('arb '+str(e)));await a.goto(B);await a.evaluate("localStorage.setItem('SAVE',localStorage.ct_my);localStorage.removeItem('ct_my')");await a.reload();await a.fill('#lkin',code);await a.click('#lkgo');await a.wait_for_url(re.compile('r=arb'));await a.fill('#nm','Lee');await a.click('#nmok');await a.wait_for_selector('.board');print('arbiter in, division link:',re.search(r'[?&]d=(\d)',a.url).group(1),'| own storage key is the arbiter key:','k=' in a.url)
    await a.goto(B);await a.wait_for_selector('[data-link]');print('arbiter home button:',await a.inner_text('#new'));await a.screenshot(path=O+'ahome.png');await a.fill('#lkin',code);await a.click('#lkgo');await a.wait_for_timeout(1500);print('second use:',await a.inner_text('#toast') if await a.locator('#toast').count() else await a.evaluate("document.body.innerText.slice(-120)"));await a.evaluate("localStorage.setItem('ct_my',localStorage.SAVE)")
    # backgrounds
    k=await d.evaluate("JSON.parse(localStorage.ct_my)[0]");t=await c.new_page();t.on('pageerror',lambda e:errs.append('tv '+str(e)));await t.set_viewport_size({'width':960,'height':540});await t.goto(f"{B}?t={k['tid']}&k={k['keys']['tv']}&r=tv");await t.wait_for_timeout(900)
    for fx,th in(('petals','spring'),('clovers','clover'),('eggs','spring'),('butterflies','spring'),('balloons','summer'),('fireworks','midnight'),('aurora','space'),('ripple','royal'),('tour','graphite'),('moves','classic'),('beams','royal'),('waves','summer')):
      await d.evaluate("([fx,th])=>CTBOARD.db.doc('tv/settings').set({view:'top',auto:false,theme:th,mode:'dark',fx,deco:'none',ping:0,tbox:'off',msg:''})",[fx,th]);await t.wait_for_timeout(2600 if fx!='tour' else 9000);await t.screenshot(path=O+f'fx_{fx}.png')
    print('ERR',errs);await br.close()
asyncio.run(main())
