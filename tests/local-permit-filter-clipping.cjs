const assert=require('node:assert/strict');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.route('**/*',r=>['GET','HEAD'].includes(r.request().method())?r.continue():r.abort());
  await page.goto('http://127.0.0.1:4178/?screen=permits');
  await page.waitForFunction(()=>typeof App!=='undefined'&&App.permitViews);
  await page.evaluate(()=>{App.ui.permitLayout='list';App.go('permit','permits',App.current().id);});
  const heading=page.locator('[data-permit-workspace] .permit-workspace-heading h2');
  await page.locator('[data-permit-workspace][data-local-permit-decorated]').waitFor();
  assert.equal(await heading.innerText(),'인허가·심의');
  const button=page.locator('[data-action="permit-status-filter"][data-key="all"]');
  await button.waitFor();
  const result=await button.evaluate(b=>{const r=b.getBoundingClientRect(),p=b.closest('.permit-workspace-list');return {radius:getComputedStyle(p).borderTopLeftRadius,visible:[[4,3],[5,2],[8,1],[1,10]].every(([x,y])=>b.contains(document.elementFromPoint(r.left+x,r.top+y)))};});
  assert.equal(result.radius,'0px','필터를 포함한 내부 패널의 모서리 자르기 제거');
  assert(result.visible,'첫 필터 왼쪽 가장자리가 부모 둥근 모서리에 잘림: '+JSON.stringify(result));
  for(const key of ['complete','all']){
   const b=page.locator('[data-action="permit-status-filter"][data-key="'+key+'"]');
   await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');
  }
  await page.mouse.move(0,0);
  await page.locator('.permit-workspace-list').screenshot({path:'/private/tmp/idm271-filter.png'});
  console.log('첫 필터 왼쪽 가장자리 노출·완료/전체 필터 복귀 통과',result);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
