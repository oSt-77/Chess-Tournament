# TV puzzles with a stand-in for Lichess. Serve on :8766 as for offline.py.
import asyncio,re,json
from playwright.async_api import async_playwright
B="http://localhost:8766/"
PG="b3 f5 Bb2 e6 g3 Nf6 Bg2 Be7 e3 O-O Ne2 d5 O-O b6 d3 Bb7 Nd2 c5 c4 Qc7 Nf4 Qd7 Nf3 Nc6 Ng5 Nd8 Qc2 h6 Nf3 Nc6 Ng6 Rfe8 Nxe7+ Qxe7 a3 Rad8 Rfe1 e5 cxd5 Nxd5 d4 e4 Ne5 Nxe5 dxe5 Qe6 Bf1 Ne7 Bb5 Bc6 Bc4 Bd5 Red1 Bxc4 bxc4 Nc6 Rxd8 Rxd8 Rd1 Rxd1+ Qxd1 Nxe5 Qd8+ Kh7 Qc7 Nf3+ Kh1 Qxc4"
async def main():
  async with async_playwright() as p:
    br=await p.chromium.launch();c=await br.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block');c.set_default_timeout(9000);await c.route("https://fonts.g*/**",lambda r:r.abort());n=[0];calls=[];down=[False]
    async def li(r):
      calls.append(r.request.url)
      if down[0]: return await r.fulfill(status=429,body='')
      L=[]
      for i in range(6): n[0]+=1;L.append({"game":{"pgn":PG},"puzzle":{"id":f"P{n[0]}","solution":["c7g7"]}})
      await r.fulfill(json={"puzzles":L},headers={"Access-Control-Allow-Origin":"*"})
    await c.route("https://lichess.org/**",li);errs=[]
    d=await c.new_page();d.on('pageerror',lambda e:errs.append(str(e)));await d.goto(B);await d.click('#new');await d.wait_for_url(re.compile(r"\?t="));await d.click('#nav [data-v=tv]');f=d.frame_locator('#bframe')
    await f.locator('[data-ts=view][data-tv=\'"puzzle"\']').first.click();await f.locator('[data-pzl]').first.wait_for();await d.wait_for_timeout(2500);print(await f.locator('.qk .bye').first.inner_text());print(await f.locator('.qk .bye').nth(1).inner_text())
    seen=[]
    async def cur(): return await d.evaluate("(async()=>{let r;CTBOARD.db.doc('tv/settings').onSnapshot(s=>r=s.data());await new Promise(x=>setTimeout(x,60));return r.pzd&&r.pzd.id})()")
    for i in range(9): seen.append(await cur());await f.locator('[data-pzm="1"]').click();await d.wait_for_timeout(500)
    print('shown',seen,'all different',len(set(seen))==len(seen));a=await cur();await f.locator('[data-pzm="-1"]').click();await d.wait_for_timeout(300);print('prev works',await cur()==seen[-1],'| requests:',len(calls))
    await f.locator('[data-pzl=beginner]').click();await d.wait_for_timeout(1500);await f.locator('[data-pzm=a]').click();await d.wait_for_timeout(400);await d.screenshot(path='/tmp/shots/pzr.png')
    await f.locator('.tabs a[href="#demo"]').click();await d.set_viewport_size({'width':1280,'height':800});await d.wait_for_timeout(1200);await d.screenshot(path='/tmp/shots/pz.png')
    down[0]=True;await d.evaluate("localStorage.removeItem('ct_pz')");await d.evaluate("CTPUZ.get(1,'hard')");await d.wait_for_timeout(2500);k=[]
    for i in range(25): await d.evaluate("CTPUZ.get(1,'hard')");await d.wait_for_timeout(60);k.append(await cur())
    print('Lichess says stop: built-in set, all different',len(set(k))==25,k[:4],'| requests after:',len(calls));print(await d.evaluate("CTPUZ.note('hard')"));print('ERR',errs);await br.close()
asyncio.run(main())
