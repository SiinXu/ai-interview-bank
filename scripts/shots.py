import sys, asyncio
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8931/ai-interview-bank'
OUT = '/workspace/interview-notes/shots/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        errs = []
        for name, vp, scheme in [('desk-light', {'width': 1366, 'height': 900}, 'light'), ('desk-dark', {'width': 1366, 'height': 900}, 'dark'), ('mob-light', {'width': 390, 'height': 844}, 'light'), ('mob-dark', {'width': 390, 'height': 844}, 'dark')]:
            pg = await b.new_page(viewport=vp, color_scheme=scheme)
            pg.on('console', lambda m: m.type == 'error' and errs.append(m.text)); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(BASE + '/', wait_until='networkidle')
            await pg.wait_for_selector('#grid .card')
            ov = await pg.evaluate('document.documentElement.scrollWidth - innerWidth')
            await pg.screenshot(path=OUT + name + '.png')
            # click card body (meta area, not the title)
            c = pg.locator('#grid .card').nth(1); await c.scroll_into_view_if_needed(); bb = await c.bounding_box(); await pg.mouse.click(bb['x'] + 30, bb['y'] + bb['height'] - 18)
            await pg.wait_for_selector('#modal:not([hidden]) .q-title')
            url = pg.url
            await pg.wait_for_timeout(400)
            await pg.screenshot(path=OUT + name + '-modal.png')
            await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
            closed = await pg.evaluate('document.getElementById("modal").hidden')
            print(name, 'overflow', ov, 'modal-url', url.split('?')[-1], 'esc-closed', closed)
            await pg.close()
        for path in ['/en/', '/ja/practice/', '/de/company/openai/', '/vi/sources/']:
            pg = await b.new_page(viewport={'width': 390, 'height': 844})
            pg.on('pageerror', lambda e: errs.append(path + str(e)))
            await pg.goto(BASE + path, wait_until='networkidle'); await pg.wait_for_timeout(500)
            ov = await pg.evaluate('document.documentElement.scrollWidth - innerWidth')
            print(path, 'overflow', ov)
            await pg.screenshot(path=OUT + path.strip('/').replace('/', '_') + '.png'); await pg.close()
        print('errors', errs[:5])
        await b.close()
asyncio.run(main())
