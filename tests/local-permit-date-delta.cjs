const assert=require('node:assert/strict');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),writes=[];
 await context.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().url());return r.abort()}return r.continue()});
 try{
  await page.goto('http://127.0.0.1:4178/?screen=permits');
  await page.locator('.lp-dates').first().waitFor();
  const table=page.locator('.permit-core-table'),row=table.locator('tbody tr').first();
  assert.equal(await row.locator('.lp-date-delta').count(),2,'실제 신청/승인일에 차이 표시');
  assert.deepEqual(await row.locator('.lp-date-delta').allTextContents(),['▲ 13일','계획대로']);
  const sizes=await row.evaluate(r=>({widths:[...r.cells].map(c=>c.getBoundingClientRect().width),border:getComputedStyle(r.cells[4]).borderRightWidth}));
  assert.equal(sizes.border,'1px');assert(sizes.widths[6]<sizes.widths[4],'조치 열보다 일정 열 넓게');
  for(const delta of await row.locator('.lp-date-delta').all()){
   const layout=await delta.evaluate(d=>{const cell=d.closest('td').getBoundingClientRect(),box=d.getBoundingClientRect(),value=d.previousElementSibling?.getBoundingClientRect();return {fits:box.right<=cell.right-8,sameLine:value&&Math.abs(box.top-value.top)<8}});
   assert(layout.fits&&layout.sameLine,'날짜 우측 같은 줄에서 잘림 없음');
  }
  const dates=row.locator('.lp-dates [data-inline-field="permit.application"]');
  await dates.locator('.cell-value-trigger').click();await dates.locator('input').press('Escape');
  assert.deepEqual(await row.locator('.lp-date-delta').allTextContents(),['▲ 13일','계획대로']);
  await page.waitForFunction(()=>{const tag=document.querySelector('[data-lp-permit-status="complete"] .cell-value-trigger');return tag&&getComputedStyle(tag).backgroundColor==='rgb(228, 240, 233)'});
  await page.mouse.click(240,175);
  await page.screenshot({path:'/private/tmp/idm270-permits.png',fullPage:true});
  assert.equal(writes.length,0);console.log('날짜 차이/열너비/구분선/잘림 없음/편집취소·서버쓰기0 통과');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
