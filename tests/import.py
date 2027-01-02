# Needs sample files in /tmp/imp (list.xlsx, shot.png, photo.jpg, scan.pdf: any 10-player roster). Serve as for e2e.py.
import asyncio,re,time
from playwright.async_api import async_playwright
B="http://localhost:8765/"
async def main():
    async with async_playwright() as p:
        br=await p.chromium.launch(); ctx=await br.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block'); await ctx.route("https://fonts.googleapis.com/**",lambda r:r.abort())
        d=await ctx.new_page(); d.on('pageerror',lambda e:print("ERR",e)); await d.goto(B); await d.click('#new'); await d.wait_for_url(re.compile(r"\?t=")); await d.wait_for_selector('#impfile',state='attached')
        for f in ['list.xlsx','shot.png','photo.jpg','scan.pdf']:
            t=time.time(); await d.set_input_files('#impfile','/tmp/imp/'+f); await d.wait_for_selector('#impadd, .imp .warnbox',timeout=90000)
            rows=await d.eval_on_selector_all('.imp table tr','t=>t.slice(1).map(r=>[...r.cells].slice(1).map(c=>c.innerText).join("|"))'); print(f"== {f} {time.time()-t:.1f}s",len(rows)); [print("  ",r) for r in rows]; 
            if await d.locator('#impcancel').count(): await d.click('#impcancel')
        await br.close()
asyncio.run(main())
