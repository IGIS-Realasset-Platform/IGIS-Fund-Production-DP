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
      if(process.env.MAP_SHOTS)await page.screenshot({path:'/private/tmp/422-'+name+'.png'});
    };
    const col=i=>page.locator('[data-column="'+i+'"]');
    const pick=id=>page.locator('.cc-pick input[value="'+id+'"]');
    const row=name=>page.locator('.cp-table tbody tr').filter({has:page.getByRole('rowheader',{name,exact:true})}).locator('td').allTextContents();
    await page.goto(origin+'/market/benchmark/compare/');
    await col(0).waitFor();
    await page.evaluate(()=>document.fonts.ready);
    await shot('desktop');
    assert.deepEqual(await row('평당 공사비 (만원)'),['1,220','1,298','1,168']);
    assert.deepEqual(await row('소방'),['52','41','0']);
    assert.deepEqual(await row('공사비 (억원)'),['17,151','3,858','—']);
    await col(0).selectOption('initial');
    await col(1).selectOption('contract');
    await col(2).selectOption('eulji');
    assert.equal(await col(0).locator('option[value=contract]').isDisabled(),true);
    assert.deepEqual(await row('소방'),['—','—','—']);
    assert.deepEqual(await row('기준 대비 (만원/평)'),['기준','▼ 79','▼ 101']);
    for(const width of [1440,1280,1024,880,768,390,320]){
      await page.setViewportSize({width,height:860});
      const sidebar=page.locator('#sidebar [data-action="sidebar-toggle"]');
      if(width===390 && await sidebar.isVisible())await sidebar.click();
      await page.waitForTimeout(260);
      await shot('layout-'+width);
      if(width<=390)assert.ok(await page.locator('.cp-key th').first().evaluate(el=>el.clientWidth>=el.parentElement.clientWidth-2));
      const issues=await page.locator('.cp-panel,.cp-grid,.cp-table,.cp-table td,.cp-table th,#content>.subtabs').evaluateAll(els=>els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.innerText.slice(0,30)]));
      assert.deepEqual(issues,[],width+'px');
    }
    await page.setViewportSize({width:1440,height:900});
    await page.getByRole('button',{name:'공사비 사례',exact:true}).click();
    const search=page.getByRole('searchbox',{name:'사례 검색'});
    await search.fill('데콘');
    await pick('logistics-43').press('Space');
    const compare=page.locator('[data-compare]');
    assert.ok(await compare.isDisabled());
    await pick('logistics-44').check();
    await shot('list');
    await compare.click();
    await page.waitForURL('**/market/benchmark/compare/');
    await col(0).waitFor();
    await shot('contracts');
    assert.deepEqual(await row('도급공사비 (억원)'),['1,050','1,062']);
    assert.deepEqual(await row('계약일'),['2022.04.01','2022.02.16']);
    await page.goBack();
    await search.waitFor();
    assert.equal(await search.inputValue(),'데콘');
    await search.fill('');
    await pick('office-4').check();
    assert.ok(await pick('office-5').isDisabled());
    await compare.click();
    await col(2).waitFor();
    assert.deepEqual(await row('도급공사비 (억원)'),['1,050','1,062','확인 필요']);
    assert.match((await row('금액 확인'))[2],/16,487억원/);
    await col(2).selectOption('');
    assert.equal(await col(2).inputValue(),'');
    await col(2).selectOption('logistics-7');
    assert.equal((await row('기준 대비 (만원/평)'))[2],'—');
    await page.locator('[data-mode=trades]').click();
    assert.equal(await col(0).inputValue(),'initial');
    await page.locator('[data-mode=contracts]').click();
    assert.equal(await col(2).inputValue(),'logistics-7');
    await page.getByRole('button',{name:'공사비 사례',exact:true}).click();
    await page.locator('[data-reset-picks]').click();
    assert.equal(await page.locator('.cc-pick input:checked').count(),0);
    assert.equal(await page.locator('.cc-pick input:disabled').count(),0);
    await pick('office-15').check();
    await pick('office-9').check();
    assert.ok(await compare.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
    await compare.click();
    await col(0).waitFor();
    assert.equal(await col(0).inputValue(),'office-15');
    assert.equal(await col(2).inputValue(),'');
    await page.getByRole('button',{name:'공사비 사례',exact:true}).click();
    await page.reload();
    await page.locator('.cc-entry').first().waitFor();
    assert.doesNotMatch((await page.locator('.cc-num').allTextContents()).join(' '),/\d\.\d/);
    assert.deepEqual(errors,[]);
    console.log('사례 비교·선택·해제·전환·검색 복귀·정수 표시·320~1440px 검증 통과');
  } finally {
    await browser?.close();
    server?.close();
    await rm(directory,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
