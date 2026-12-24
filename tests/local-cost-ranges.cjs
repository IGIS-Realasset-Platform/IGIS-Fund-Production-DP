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
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const shot=async name=>{
      if(process.env.MAP_SHOTS)await page.screenshot({path:'/private/tmp/420-'+name+'.png'});
    };
    await page.goto(origin+'/projects/');
    const nav=page.getByRole('button',{name:'공사비 벤치마크',exact:true});
    await nav.click();
    await page.waitForURL('**/market/benchmark/');
    await page.getByRole('heading',{name:'유형별 공사비'}).waitFor();
    const rows=page.locator('.cr-row'), row=id=>page.locator('#cr-toggle-'+id);
    const filters=page.locator('.cr-filters select');
    assert.equal(await rows.count(),13);
    assert.match(await row('officeHigh').innerText(),/840 ~ 930/);
    await page.evaluate(()=>document.fonts.ready);
    await shot('overview');
    await row('officeHigh').click();
    assert.match(await page.locator('.cr-detail').innerText(),/461 ~ 518/);
    assert.equal(await page.locator('.cr-detail-row').count(),13);
    await shot('detail');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.cr-detail').count(),0);
    await filters.first().selectOption({label:'정보통신시설'});
    assert.match(await rows.first().innerText(),/133 ~ 147/);
    await filters.last().selectOption({label:'2020년'});
    assert.equal(await rows.count(),0);
    await filters.first().selectOption({label:'물류시설'});
    await row('cold').press('Enter');
    assert.match(await page.locator('.cr-detail').innerText(),/10,000평/);
    await filters.last().selectOption({label:'2026년'});
    assert.match(await page.locator('.cr-detail').innerText(),/30,000평/);
    await filters.first().selectOption('');
    await row('apt').click();
    assert.match(await page.locator('.cr-detail').innerText(),/하한 25 · 상한 24/);
    const sizes=[1440,1024,768,390,320];
    for(const width of sizes){
      await page.setViewportSize({width,height:844});
      const toggle=page.locator('#sidebar [data-action="sidebar-toggle"]');
      if(width===390 && await toggle.isVisible())await toggle.click();
      await page.waitForTimeout(350);
      await page.locator('.cr-panel').evaluate(el=>el.scrollIntoView({block:'start'}));
      const over=await page.locator('.cr-panel,.cr-line,.cr-detail,.cr-detail-row,.cr-filters,.cr-panel strong').evaluateAll(els=>els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.innerText.slice(0,25)]));
      assert.deepEqual(over,[],width+JSON.stringify(over));
      if(width===390 || width===768 || width===320)await shot(width);
      if(width===390){await row('officeHigh').click();await shot('mobile-detail');}
    }
    await page.reload();
    await row('office').waitFor();
    assert.equal(await rows.count(),13);
    assert.deepEqual(errors,[]);
    console.log('PASS 필터·8시점·공종·단위·원자료 예외·키보드·모바일·새로고침');
  } finally {
    await browser?.close();
    server?.close();
    await rm(directory,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
