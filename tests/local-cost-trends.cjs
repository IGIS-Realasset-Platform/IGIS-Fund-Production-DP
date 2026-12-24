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
    for(const file of ['partners-reference.json','market-reference.json'])await copyFile('deployment/review-data/'+file,join(directory,file));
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
      if(process.env.MAP_SHOTS)await page.screenshot({path:'/private/tmp/423-'+name+'.png'});
    };
    const plot=page.locator('.ct-plot');
    const metrics=page.locator('.ct-metrics b');
    const control=k=>page.locator('.ct-filters [name='+k+']');
    const table=page.locator('.ct-table tbody');
    await page.goto(origin+'/market/benchmark/');
    await page.getByRole('button',{name:'공사비 동향',exact:true}).click();
    await page.waitForURL('**/market/benchmark/trends/');
    await plot.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    await shot('desktop');
    assert.equal(await control('series').inputValue(),'비주거용건물');
    assert.deepEqual(await metrics.allTextContents(),['138.31','▲ 0.25%','▲ 5.43%','▲ 4.92%']);
    assert.match(await table.innerText(),/137.36/);
    assert.equal(await table.locator('tr').count(),12);
    assert.equal(await page.locator('.ct-prelim').count(),2);
    await page.goBack();
    await page.locator('#cr-toggle-office').waitFor();
    await page.goForward();
    await plot.waitFor();
    await page.reload();
    await plot.waitFor();
    for(const [span,n] of [[0,321],[60,61],[36,37],[12,13]]){
      await page.locator('[data-span="'+span+'"]').click();
      assert.equal(await plot.getAttribute('aria-valuemax'),String(n));
    }
    await plot.hover();
    await shot('hover');
    await plot.press('Home');
    assert.match(await plot.getAttribute('aria-valuetext'),/2025.09.*131.19/);
    await plot.press('ArrowRight');
    assert.match(await plot.getAttribute('aria-valuetext'),/2025.10.*131.33/);
    await plot.press('End');
    assert.match(await plot.getAttribute('aria-valuetext'),/138.31 잠정/);
    await plot.press('Escape');
    assert.ok(await plot.locator('output').isHidden());
    await control('year').selectOption('2000');
    await control('month').selectOption('01');
    assert.deepEqual(await metrics.allTextContents(),['46.77','—','—','—']);
    await control('year').selectOption('2025');
    await control('month').selectOption('12');
    assert.equal(await metrics.first().textContent(),'131.83');
    await control('year').selectOption('2026');
    assert.equal(await control('month').inputValue(),'09');
    for(const [label,value] of [['건설','139.48'],['주거용건물','136.6'],['토목건설','144.46'],['건물건설 및 건축보수','137.52']]){
      await control('series').selectOption(label);
      assert.equal(await metrics.first().textContent(),value);
    }
    await page.locator('.ct-materials').scrollIntoViewIfNeeded();
    await shot('materials');
    await page.locator('.ct-chart').evaluate(e=>e.closest('.main-scroll').scrollTop=0);
    for(const width of [1440,1280,1024,880,768,480,390,320]){
      await page.setViewportSize({width,height:880});
      const sidebar=page.locator('#sidebar [data-action="sidebar-toggle"]');
      if(width===480 && await sidebar.isVisible())await sidebar.click();
      await page.waitForTimeout(300);
      await shot('layout-'+width);
      if(width===320){
        await page.locator('.ct-table').scrollIntoViewIfNeeded();
        await shot('table-320');
        const tops=await table.locator('tr').first().locator('td:nth-child(n+3) span').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().top));
        assert.equal(tops.length,3);
        assert.equal(new Set(tops).size,1);
      }
      const issues=await page.locator('.ct-root,.ct-chart,.ct-metrics>div,.ct-filters,.ct-table,.ct-table td,.ct-table th,#content>.subtabs').evaluateAll(els=>els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.innerText.slice(0,30)]));
      assert.deepEqual(issues,[],width+'px');
    }
    await page.getByRole('button',{name:'공사비 사례',exact:true}).click();
    await page.locator('.cc-entry').first().waitFor();
    await page.goBack();
    await plot.waitFor();
    assert.equal(await control('series').inputValue(),'건물건설 및 건축보수');
    const url='**/api/reference-data?kind=partners*';
    await page.route(url,r=>r.fulfill({status:503,json:{error:'UNAVAILABLE'}}));
    await page.reload();
    await page.locator('.ct-message button').waitFor();
    await page.unroute(url);
    await page.locator('.ct-message button').click();
    await plot.waitFor();
    assert.deepEqual(errors,[]);
    console.log('동향 5계열·기간·연월·표·키보드·오류 복귀·320~1440px 통과');
  } finally {
    await browser?.close();
    server?.close();
    await rm(directory,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
