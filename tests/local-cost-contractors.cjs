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
      if(process.env.MAP_SHOTS)await page.screenshot({path:'/private/tmp/424-'+name+'.png'});
    };
    const company=name=>page.locator('.cb-company').filter({hasText:name}).first();
    const pick=id=>page.locator('.cc-pick input[value="'+id+'"]');
    const search=page.getByRole('searchbox',{name:'시공사 검색'});
    const rows=page.locator('.cb-company');
    const sort=page.locator('.cb-filters [name=sort]');
    const year=page.locator('.cb-filters [name=year]');
    const count=page.locator('.cb-filters span');
    await page.goto(origin+'/market/benchmark/');
    await page.getByRole('button',{name:'시공사별 비교',exact:true}).click();
    await page.waitForURL('**/market/benchmark/contractors/');
    await search.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    await shot('desktop');
    assert.equal(await count.textContent(),'사례 40건 · 단가 기재 37건');
    assert.equal(await rows.count(),17);
    assert.equal(await rows.first().locator('strong').innerText(),'KCC건설');
    assert.match(await rows.first().locator('.cb-median').innerText(),/1,016/);
    await page.goBack();
    await page.locator('#cr-toggle-office').waitFor();
    await page.goForward();
    await search.waitFor();
    await page.reload();
    await search.waitFor();
    await sort.selectOption('rank');
    assert.match(await rows.first().innerText(),/삼성물산/);
    await search.fill('kcc 건설');
    await year.selectOption('2026');
    assert.equal(await count.textContent(),'사례 2건 · 단가 기재 2건');
    await rows.first().press('Enter');
    await page.locator('[data-case=office-5]').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.cc-context').count(),0);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.cc-entry').count(),0);
    assert.equal(await rows.first().evaluate(b=>b===document.activeElement),true);
    await search.fill('없는회사');
    await page.getByText('검색 결과가 없습니다.').waitFor();
    await page.locator('[data-reset]').click();
    await company('KCC').click();
    await pick('office-5').check();
    await shot('expanded');
    await search.fill('삼성');
    await company('삼성').click();
    await pick('office-6').check();
    await pick('office-10').check();
    assert.ok(await pick('office-25').isDisabled());
    await page.locator('[data-compare]').click();
    await page.waitForURL('**/market/benchmark/compare/');
    for(const [i,id] of ['office-5','office-6','office-10'].entries()){
      assert.equal(await page.locator('[data-column="'+i+'"]').inputValue(),id);
    }
    await page.goBack();
    await search.waitFor();
    assert.equal(await search.inputValue(),'삼성');
    assert.ok(await pick('office-6').isChecked());
    await page.locator('[data-reset-picks]').click();
    await page.locator('[data-reset]').click();
    await company('CJ').click();
    await page.locator('[data-case=office-4]').click();
    assert.match(await page.locator('.cc-context').innerText(),/16,487억원/);
    await page.locator('[data-kind=물류]').click();
    assert.equal(await count.textContent(),'사례 65건 · 단가 기재 51건');
    assert.equal(await rows.count(),24);
    await company('시공사 미기재').click();
    assert.equal(await page.locator('.cc-entry').count(),6);
    await page.locator('[data-reset]').click();
    await company('KCC').click();
    assert.match(await page.locator('[data-case=logistics-70]').innerText(),/3,124/);
    for(const width of [1440,1280,1120,1024,960,880,768,480,390,320]){
      await page.setViewportSize({width,height:900});
      const sidebar=page.locator('#sidebar [data-action="sidebar-toggle"]');
      if(width===480 && await sidebar.isVisible())await sidebar.click();
      await page.locator('.cb-panel').evaluate(e=>e.closest('.main-scroll').scrollTop=0);
      await page.waitForTimeout(280);
      await shot('layout-'+width);
      const issues=await page.locator('.cb-panel,.cb-filters,.cb-company,.cb-line>span,.cb-line>strong,.cc-entry,.cc-line>span,#content>.subtabs').evaluateAll(els=>els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.innerText.slice(0,25)]));
      assert.deepEqual(issues,[],width+'px '+JSON.stringify(issues.slice(0,3)));
    }
    await page.locator('[data-case=logistics-5]').click();
    await page.locator('.cc-context').waitFor();
    await shot('narrow-detail');
    assert.deepEqual(errors,[]);
    console.log('시공사별 비교·선택·해제·상세·필터·복귀·키보드·320~1440px 통과');
  } finally {
    await browser?.close();
    server?.close();
    await rm(directory,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
