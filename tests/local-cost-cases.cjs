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
      if(process.env.MAP_SHOTS)await page.screenshot({path:'/private/tmp/421-'+name+'.png'});
    };
    const byId=id=>page.locator('[data-case="'+id+'"]');
    const list=page.locator('.cc-entry');
    const first=list.first();
    const input=page.getByRole('searchbox',{name:'사례 검색'});
    const select=name=>page.locator('.cc-panel [name='+name+']');
    await page.goto(origin+'/market/benchmark/');
    await page.getByRole('button',{name:'공사비 사례',exact:true}).click();
    await page.waitForURL('**/market/benchmark/cases/');
    await first.waitFor();
    assert.equal(await list.count(),105);
    await page.evaluate(()=>document.fonts.ready);
    await shot('desktop');
    await page.goBack();
    await page.locator('#cr-toggle-office').waitFor();
    await page.goForward();
    await first.waitFor();
    await page.reload();
    await first.waitFor();
    await input.fill('데콘');
    assert.equal(await list.count(),2);
    await first.press('Enter');
    assert.match(await page.locator('.cc-context').innerText(),/같은 주소/);
    await shot('expanded');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.cc-context').count(),0);
    assert.equal(await first.evaluate(e=>e===document.activeElement),true);
    await select('kind').selectOption('오피스');
    assert.equal(await list.count(),0);
    await page.getByText('검색 결과가 없습니다.').waitFor();
    await input.fill('관수동');
    await byId('office-4').click();
    assert.match(await page.locator('.cc-context').innerText(),/16,486.67억원/);
    await select('year').selectOption('2026');
    assert.equal(await list.count(),1);
    await select('price').selectOption('없음');
    assert.equal(await list.count(),0);
    await page.getByText('검색조건 초기화',{exact:true}).click();
    assert.equal(await list.count(),105);
    assert.equal(await input.inputValue(),'');
    await page.locator('button[data-sort=rate]').click();
    assert.equal(await first.getAttribute('data-case'),'logistics-70');
    await page.locator('button[data-sort=rate]').click();
    assert.equal(await first.getAttribute('data-case'),'logistics-8');
    await select('price').selectOption('없음');
    assert.equal(await list.count(),17);
    assert.equal(await byId('logistics-7').locator('.cc-rate').textContent(),'평당 (만원)—');
    await page.getByText('검색조건 초기화',{exact:true}).click();
    for(const width of [1440,1280,1120,1024,880,768,390,320]){
      await page.setViewportSize({width,height:860});
      const sidebar=page.locator('#sidebar [data-action="sidebar-toggle"]');
      if(width===390 && await sidebar.isVisible())await sidebar.click();
      await page.waitForTimeout(320);
      if(width===320)assert.equal(await page.locator('#project-select').evaluate(el=>getComputedStyle(el).whiteSpace),'nowrap');
      if(width===390||width===1024||width===1280||width===320)await shot('layout-'+width);
      const issues=await page.locator('.cc-panel,.cc-filters,.cc-line,.cc-head>button,.cc-entry>span,.cc-project>small').evaluateAll(els=>els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.innerText.slice(0,30)]));
      assert.deepEqual(issues,[],width+'px '+JSON.stringify(issues.slice(0,3)));
    }
    await select('sort').selectOption('amount:-1');
    assert.equal(await first.getAttribute('data-case'),'office-15');
    await first.click();
    await shot('narrow-open');
    await page.getByRole('button',{name:'유형별 공사비',exact:true}).click();
    await page.locator('#cr-toggle-office').waitFor();
    assert.deepEqual(errors,[]);
    console.log('사례 탭·새로고침·뒤로 가기·복합 검색·정렬·예외·키보드·320~1440px 통과');
  } finally {
    await browser?.close();
    server?.close();
    await rm(directory,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
