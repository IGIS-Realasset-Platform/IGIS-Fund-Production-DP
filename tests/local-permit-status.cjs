const assert=require('node:assert/strict');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),writes=[];
 await context.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().url());return r.abort()}return r.continue()});
 try{
  await page.goto('http://127.0.0.1:4178/?screen=permits');
  await page.locator('.permit-core-table [data-lp-permit-status]').first().waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('.permit-core-table [data-lp-permit-status]')].every(cell=>{const tag=cell.querySelector('.cell-value-trigger,.lp-status-tag'),filter=document.querySelector('[data-action="permit-status-filter"][data-key="'+cell.dataset.lpPermitStatus+'"]');return getComputedStyle(tag).backgroundColor===getComputedStyle(filter).backgroundColor}));
  const colors=await page.locator('.permit-core-table [data-lp-permit-status]').evaluateAll(cells=>cells.map(cell=>{
   const key=cell.dataset.lpPermitStatus,tag=cell.querySelector('.cell-value-trigger,.lp-status-tag'),filter=document.querySelector('[data-action="permit-status-filter"][data-key="'+key+'"]');
   const a=getComputedStyle(tag),b=getComputedStyle(filter);return {key,bg:a.backgroundColor,fg:a.color,filterBg:b.backgroundColor,filterFg:b.color};
  }));
  for(const c of colors){assert.notEqual(c.bg,'rgba(0, 0, 0, 0)','상태 태그 배경 필요');assert.equal(c.bg,c.filterBg,c.key+' 배경');assert.equal(c.fg,c.filterFg,c.key+' 글자');}
  assert.equal(new Set(colors.map(c=>c.bg)).size,new Set(colors.map(c=>c.key)).size,'서로 다른 상태색');
  const edit=page.locator('[data-lp-permit-status] .cell-value-trigger').first();await edit.focus();await edit.press('Enter');
  await page.locator('[data-lp-permit-status] select').first().press('Escape');
  assert.equal(await page.locator('[data-lp-permit-status] select').count(),0,'취소');
  for(const key of ['complete','supplement','inProgress','notStarted','excluded','all']){
   await page.locator('[data-action="permit-status-filter"][data-key="'+key+'"]').click();
   assert.equal(await page.locator('[data-action="permit-status-filter"][data-key="'+key+'"]').getAttribute('aria-pressed'),'true');
   const keys=await page.locator('.permit-core-table [data-lp-permit-status]').evaluateAll(c=>c.map(x=>x.dataset.lpPermitStatus));
   if(key==='excluded')assert.equal(keys.length,0);
   else if(key==='all')assert.equal(keys.length,colors.length);
   else assert(keys.length>0&&keys.every(k=>k===key),key+' 필터');
  }
  await page.mouse.move(0,0);
  await page.waitForFunction(()=>{const tag=document.querySelector('.permit-core-table [data-lp-permit-status="complete"] .cell-value-trigger');return tag&&getComputedStyle(tag).backgroundColor==='rgb(228, 240, 233)'});
  await page.screenshot({path:'/private/tmp/idm268-permits.png',fullPage:true});
  assert.equal(writes.length,0);console.log('상태별 색상·필터 색상 일치·필터/빈결과/복귀·키보드 편집취소·서버쓰기0 통과');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
