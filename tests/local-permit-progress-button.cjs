const assert=require('node:assert/strict');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),writes=[];
 await context.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().url());return r.abort()}return r.continue()});
 try{
  await page.goto('http://127.0.0.1:4178/?screen=permits');
  const section=page.locator('[data-business-progress="permit"]');
  await section.waitFor({state:'attached'});
  const panel=section.locator('xpath=ancestor::details[1]'),summary=panel.locator(':scope > summary');
  assert.equal(await summary.locator('[data-action="report-progress-add"]').count(),1,'추가 버튼은 제목 줄에 배치');
  await summary.click({position:{x:100,y:25}});
  const add=summary.locator('[data-action="report-progress-add"]');
  const box=await summary.boundingBox(),button=await add.boundingBox();
  assert(Math.abs(button.y+button.height/2-box.y-box.height/2)<2,'제목 세로 중앙');
  assert(box.x+box.width-button.x-button.width>=16,'오른쪽 공통 여백');
  await add.click();
  await page.locator('#app-dialog').waitFor({state:'visible'});
  assert.equal(await panel.getAttribute('open'),'','추가 시 접힘 없음');
  await page.keyboard.press('Escape');
  await page.locator('#app-dialog').waitFor({state:'hidden'});
  await page.screenshot({path:'/private/tmp/idm269-permits.png',fullPage:true});
  assert.equal(writes.length,0);console.log('추진경과 추가 제목줄/정렬/추가폼/취소복귀·서버쓰기0 통과');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
