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
  assert((await table.locator('thead').innerText()).includes('신청 일정'),'신청 일정 제목');
  assert((await table.locator('thead').innerText()).includes('승인 일정'),'승인 일정 제목');
  const expected=[['계획신청일','plannedApplication'],['실제신청일','application'],['승인목표일','expected'],['실제승인일','approval']];
  assert.deepEqual(await row.locator('.lp-dates dt').allTextContents(),expected.map(x=>x[0]));
  for(const [label,field] of expected){
   const group=row.locator('.lp-dates > div').filter({has:page.locator('dt',{hasText:label})});
   assert.equal(await group.locator('[data-inline-field="permit.'+field+'"]').count(),1,label+' 필드');
   const sizes=await group.evaluate(g=>{const a=g.querySelector('dt').getBoundingClientRect(),b=g.querySelector('dd').getBoundingClientRect();return {gap:b.left-a.right,dy:Math.abs(a.top-b.top),height:a.height}});
   assert(sizes.gap>=10 && sizes.gap<=18,label+' 간격 '+sizes.gap);
   const trigger=group.locator('.cell-value-trigger');await trigger.focus();await trigger.press('Enter');
   assert.equal(await group.locator('input[type=date]').count(),1,label+' 편집');
   await group.locator('input').press('Escape');
   assert.equal(await group.locator('input').count(),0,label+' 취소');
  }
  await page.screenshot({path:'/private/tmp/idm267-permits.png',fullPage:true});
  assert.equal(writes.length,0);console.log('신청/승인 4개 날짜 매핑·간격·키보드 편집/취소·서버쓰기0 통과');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
