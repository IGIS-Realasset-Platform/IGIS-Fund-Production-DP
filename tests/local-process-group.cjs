const assert=require('node:assert/strict');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1900,height:1000}}),writes=[];try{
await page.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().url());return r.abort()}return r.continue()});
const base=new URL(process.env.PROCESS_MAP_TEST_URL||'http://127.0.0.1:4178/').origin;
await page.goto(base+'/?screen=permits');await page.waitForFunction(()=>typeof App!=='undefined'&&App.processMap);
async function measure(){
 return page.evaluate(async()=>{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const edges=selector=>{
   const rect=document.querySelector(selector)?.getBoundingClientRect();
   return rect?[rect.left,rect.right]:null;
  };
  return {
   heading:edges('#content .project-context'),tabs:edges('#content .subtabs'),
   topbar:[edges('#topbar .topbar-left')[0],edges('#topbar .topbar-right')[1]],
   map:edges('[data-process-map]'),summary:edges('.construction-stage-group > .panel:first-child')
  };
 });
}
async function checkAlignment(width){
 await page.setViewportSize({width,height:1000});
 const measured=await measure();
 for(const item of ['heading','tabs','topbar',...(width>=1900?['summary']:[])]){
  assert.ok(measured[item].every((edge,i)=>Math.abs(edge-measured.map[i])<=1),width+'px '+item+' '+JSON.stringify(measured));
 }
 assert.ok(measured.topbar[1]<=width,'우측 상단 조작이 창 안에 표시됩니다.');
 return measured;
}
await page.evaluate(()=>App.go('overview'));
const overviewFrame=await measure();
await page.evaluate(()=>App.go('permit','land'));
const landFrame=await measure();
await page.evaluate(()=>App.go('permit'));assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'construction');
assert.equal(await page.locator('.subtabs button').first().getAttribute('data-tab'),'construction');
const geometry=await page.evaluate(()=>{const group=document.querySelector('.construction-stage-group'),panels=[...group.children],r=panels.map(e=>{const b=e.getBoundingClientRect();return{left:b.left,right:b.right,top:b.top,bottom:b.bottom,header:e.querySelector('.panel-header').offsetHeight}});return{r,gap:getComputedStyle(group).gap,border:getComputedStyle(group,'::before').borderWidth,inset:getComputedStyle(group,'::before').top,owner:document.getElementById('content').parentElement.getBoundingClientRect().left}});
assert.equal(geometry.gap,'6px');assert.equal(geometry.border,'1px');assert.equal(geometry.inset,'-7px');assert.equal(geometry.r.length,2);assert.equal(geometry.r[0].left,geometry.r[1].left);assert.equal(geometry.r[0].right,geometry.r[1].right);assert.equal(geometry.r[0].left-geometry.owner,100);assert.equal(geometry.r[1].top-geometry.r[0].bottom,6);assert.deepEqual(geometry.r.map(x=>x.header),[58,58]);
const wide=await checkAlignment(1900);
assert.ok(wide.map[0]<landFrame.tabs[0]&&wide.map[1]>landFrame.tabs[1]);
await checkAlignment(1440);
await checkAlignment(1000);
await checkAlignment(500);
assert.deepEqual(await checkAlignment(1900),wide);
await page.emulateMedia({reducedMotion:'reduce'});
const sidebarToggle=page.locator('[data-action="sidebar-toggle"]:visible').first();
await sidebarToggle.click();
const compactSidebar=await checkAlignment(1900);
assert.ok(compactSidebar.map[0]<wide.map[0]);
await sidebarToggle.click();
assert.deepEqual(await checkAlignment(1900),wide);
const expectedRows=await page.evaluate(()=>{
 const project=App.current();
 const permits=project.permits.filter(row=>!row.deletedAt).length;
 const work=project.processScheduleItems.filter(row=>!row.deletedAt&&row.active!==false&&['design','construction'].includes(row.group)).length;
 return permits+work+1;
});
assert.equal(await page.locator('[data-process-item]').count(),expectedRows);
await page.locator('[data-process-item] .process-item-title').first().click();await page.locator('#app-dialog[open]').waitFor();await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'permits');await page.locator('[data-tab="construction"]').click();assert.equal(await page.locator('[data-process-item]').count(),expectedRows);
await page.evaluate(()=>App.go('permit','land'));assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'land');
assert.deepEqual(await measure(),landFrame,'다른 공정관리 탭의 기존 프레임 복원');
await page.evaluate(()=>App.go('overview'));
assert.deepEqual(await measure(),overviewFrame,'프로젝트 개요의 기존 프레임 복원');
await page.evaluate(()=>App.go('permit','permits'));assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'permits');
await page.reload();await page.waitForFunction(()=>typeof App!=='undefined'&&App.processMap&&App.ui.tabs.permit==='permits');
await page.evaluate(()=>App.go('permit'));
assert.equal(await page.locator('#sidebar [data-view="permit"]').first().innerText(),'공정관리');
assert.equal(await page.locator('.subtabs button').first().innerText(),'전체공정');
const projectIds=await page.evaluate(()=>App.state.projects.filter(p=>!p.deletedAt&&p.active!==false).map(p=>p.id));
await page.selectOption('#project-select',projectIds[1]);assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'construction');
await page.selectOption('#project-select',projectIds[0]);assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'construction');
await page.goto(base+'/process/?project='+encodeURIComponent(projectIds[0]));
await page.waitForFunction(id=>typeof App!=='undefined'&&App.current()?.id===id&&App.ui.view==='permit'&&App.ui.tabs.permit==='construction',projectIds[0]);
assert.deepEqual(await checkAlignment(1900),wide);
assert.deepEqual(writes,[]);console.log(JSON.stringify({pass:true,geometry,writes}));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
