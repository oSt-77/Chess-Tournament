# The TV puzzle picker and its stock, with a stand-in for Lichess. Serve on :8766 as for offline.py.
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
    await f.locator('#pzpk summary').click();await f.locator('.pzmini .pzb').wait_for();await d.wait_for_timeout(2500)
    async def cur(): return await d.evaluate("(async()=>{let r;CTBOARD.db.doc('tv/settings').onSnapshot(s=>r=s.data());await new Promise(x=>setTimeout(x,60));return r.pzd&&r.pzd.id})()")
    seen=[]
    for i in range(14): await f.locator('[data-pzb="1"]').click();await d.wait_for_timeout(200);await f.locator('[data-pzshow]').click();await d.wait_for_timeout(250);seen.append(await cur())
    print('shown',seen,'all different',len(set(seen))==len(seen),'fresh ones used',sum(x[0]=='P' and x[1:].isdigit() for x in seen),'| requests',len(calls))
    down[0]=True;await d.evaluate("localStorage.removeItem('ct_pz')");k=[]
    for i in range(8): await f.locator('[data-pzb="1"]').click();await d.wait_for_timeout(200);await f.locator('[data-pzshow]').click();await d.wait_for_timeout(200);k.append(await cur())
    print('Lichess says stop: all different',len(set(k))==8,'| requests after:',len(calls));print('ERR',errs);await br.close()
asyncio.run(main())
