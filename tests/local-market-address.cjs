const assert = require('node:assert/strict');
const { mkdtemp, copyFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE ||
    '/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright',
);

(async () => {
  const { startPreview } = await import('../scripts/local-preview/server.mjs');
  const directory = await mkdtemp(join(tmpdir(), 'market-projects-'));
  let server, browser;
  try {
    await copyFile('deployment/review-data/workspace.json', join(directory, 'original-workspace.json'));
    server = await startPreview({ directory, port: 0 });
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({
      executablePath:
        process.env.CHROMIUM_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(9000);
    await page.addInitScript(() => {
      Object.defineProperty(navigator,'share',{value:async ({url})=>{window.sharedUrl=url;}});
    });
    page.on('pageerror', (e) => console.error(e.message));
    await page.goto(origin + '/market/');
    const map = page.frameLocator('.workplace-market-frame');
    const base = origin + '/market/';
    const search = map.getByRole('textbox', { name:'건물 검색' });
    const first = 'TEST-20261016-A';
    const second = 'TEST-20261016-C';
    const link = (id) => id ? base + '?asset=' + id : base;
    const check = async (id) => {
      await page.waitForURL(link(id), {timeout:4000});
      if (id) await map.locator('.fund-info[data-asset-id="'+id+'"]').waitFor();
      else await map.locator('.asset-detail-layout').waitFor({state:'hidden'});
    };
    await search.fill('센트럴오피스');
    await map.locator('[data-building-id="'+first+'"] .card-main').click();
    await map.locator('.project-detail').waitFor();
    await check(first);
    await page.reload();
    await check(first);
    await map.locator('.project-detail .igis-panel-close').click();
    await check(null);
    await page.goBack();
    await check(first);
    await page.goForward();
    await check(null);
    await search.fill('그랜드파크');
    await map.locator('[data-building-id="'+second+'"] .card-main').click();
    await check(second);
    await page.goto(base+'?asset=broken');
    await search.waitFor();
    await check(null);
    await search.fill('타임워크세운');
    const card=map.locator('.building-card').filter({hasText:'타임워크세운'}).first();
    const id=await card.getAttribute('data-building-id');
    assert.match(id,/^[a-f0-9-]{36}$/);
    await card.locator('.card-main').click();
    await check(id);
    const copied=page.url();
    const send=map.getByRole('button',{name:'자산 보내기',exact:true}).first();
    await send.click();
    assert.equal(await send.evaluate(()=>window.sharedUrl),copied);
    const tab=await browser.newPage({viewport:{width:390,height:844}});
    await tab.goto(copied);
    const phone=tab.frameLocator('.workplace-market-frame');
    await phone.locator('.asset-hero').filter({hasText:'타임워크세운'}).first().waitFor({timeout:15000});
    await phone.getByRole('button',{name:'상세 닫기',exact:true}).first().click();
    await tab.waitForURL(base,{timeout:4000});
    await tab.close();
    await page.setViewportSize({width:390,height:844});
    await map.locator('.asset-hero').filter({hasText:'타임워크세운'}).first().waitFor();
    assert.equal(page.url(),copied);
    await page.goto(origin+'/projects/');
    await page.goBack();
    await page.waitForURL(copied);
    await map.locator('.asset-hero').filter({hasText:'타임워크세운'}).first().waitFor();
    console.log('PASS project IDs, building, history, reload, direct mobile link, resize');
  } finally {
    await browser?.close();
    server?.close();
    await rm(directory,{recursive:true,force:true});
  }
})().catch(e=>{ console.error(e); process.exitCode=1; });
