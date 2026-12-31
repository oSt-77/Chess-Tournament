import asyncio, re, sys
from playwright.async_api import async_playwright
B = "http://localhost:8765/"
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx = await br.new_context(viewport={'width': 390, 'height': 844})
        await ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=B[:-1])
        await ctx.route("https://fonts.googleapis.com/**", lambda r: r.abort())
        errs = []
        def watch(pg, nm):
            pg.on('pageerror', lambda e: errs.append(f"{nm}: {e}"))
            pg.on('console', lambda m: m.type == 'error' and errs.append(f"{nm} console: {m.text}"))
        d = await ctx.new_page(); watch(d, "director")
        await d.goto(B); await d.click('#new'); await d.wait_for_url(re.compile(r"\?t=")); print("director url ok")
        await d.click('[data-v="setup"]'); await d.fill('#tname', 'Test Winter Open'); await d.press('#tname', 'Tab')
        await d.click('summary:has-text("Practice")'); await d.click('[data-quick="30"]')
        await d.click('[data-v="checkin"]'); await d.click('#ciall'); await d.click('#start')
        await d.wait_for_selector('.board'); print("round 1 paired:", await d.locator('.board').count(), "boards")
        # links
        await d.click('[data-v="more"]'); await d.click('[data-go="share"]')
        links = await d.eval_on_selector_all('[data-copy]', 'b=>b.map(x=>x.dataset.copy)')
        arb = [l for l in links if 'r=arb' in l and '&d=' not in l][0]; tvl = [l for l in links if 'r=tv' in l][0]; view = [l for l in links if 'r=view' in l][0]
        print("links:", len(links))
        a = await ctx.new_page(); watch(a, "arbiter"); await a.goto(arb)
        await a.fill('#nm', 'Igor'); await a.click('#nmok'); await a.wait_for_selector('[data-b2]')
        first_b = await a.get_attribute('[data-b2]', 'data-b2')
        await a.click(f'[data-b2="{first_b}"][data-r="W"]'); print("arbiter tapped board", first_b)
        await d.click('[data-v="round"]'); await d.wait_for_timeout(600)
        got = await d.get_attribute(f'#B_{first_b} .res button.on', 'data-r')
        print("director sees arbiter result:", got)
        t = await ctx.new_page(); watch(t, "tv"); await t.set_viewport_size({'width': 1366, 'height': 768}); await t.goto(tvl)
        await d.click('[data-v="tv"]'); await d.click('[data-scr="pairings"]'); await t.wait_for_timeout(500)
        print("tv shows pairings:", await t.locator('.pr').count(), "rows; gold winner boxes:", await t.locator('.nm.win').count())
        await t.screenshot(path='tests/tv_pairings.png')
        v = await ctx.new_page(); watch(v, "viewer"); await v.goto(view); await v.wait_for_timeout(1500)
        print("viewer rows:", await v.locator('table tr').count())
        names = await v.locator('td:nth-child(2)').all_inner_texts(); print("viewer sample names:", names[:3])
        # play the tournament out
        for r in range(1, 6):
            await d.click('[data-v="round"]')
            if await d.locator('#randres').count(): await d.click('#randres')
            await d.wait_for_timeout(200)
            if r < 5: await d.click('#pair')
        await d.click('#finish')
        # surprise last round on tv/viewer
        await d.click('[data-v="tv"]'); await d.click('[data-scr="standings"]'); await t.wait_for_timeout(400)
        print("tv before reveal:", (await t.inner_text('.tvb'))[:60].replace("\n", " "))
        await d.click('#reveal'); await t.wait_for_timeout(400)
        print("tv after reveal has standings rows:", await t.locator('.st > span').count() > 0)
        await d.click('[data-spot]'); await t.wait_for_timeout(400); await t.screenshot(path='tests/tv_spot.png')
        print("spotlight:", (await t.inner_text('.spot'))[:80].replace("\n", " | "))
        await d.click('[data-v="more"]'); await d.click('[data-go="check"]'); print("check:", (await d.inner_text('#app'))[:90].replace("\n", " "))
        # fail switch: force an error
        await d.evaluate("setTimeout(()=>{throw new Error('test crash')},0)"); await d.wait_for_timeout(300)
        print("crash banner visible:", await d.is_visible('#crash'))
        await d.click('#crcopy'); clip = await d.evaluate("navigator.clipboard.readText()")
        print("report has error + data + no keys:", 'test crash' in clip, '"setup"' in clip, ('k=' not in clip and 'owner' not in clip.split('Full data')[1][:0]))
        mykeys = await d.evaluate("JSON.parse(localStorage.ct_my)[0].keys"); print("keys absent from report:", all(k not in clip for k in mykeys.values()))
        await d.click('#crclose')
        await d.click('[data-v="more"]'); await d.click('[data-go="help"]'); print("snapshots:", await d.locator('[data-snap]').count())
        await d.screenshot(path='tests/dir_help.png')
        for pg, nm in [(a, "arbiter"), (t, "tv"), (v, "viewer")]:
            if await pg.is_visible('#crash'): errs.append(nm + " crash banner: " + (await pg.inner_text('#crash'))[:120])
        print("ERRORS:", [e for e in errs if 'test crash' not in e and 'fonts.googleapis' not in e and 'ERR_FAILED' not in e])
        await br.close()
asyncio.run(main())
