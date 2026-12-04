const assert=require('node:assert/strict');
const{chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1900,height:1000}}),writes=[],errors=[];page.setDefaultTimeout(6000);page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().url());return r.abort();}return r.continue();});try{
await page.goto(process.env.PROCESS_MAP_TEST_URL||'http://127.0.0.1:4178/?screen=permits');await page.waitForFunction(()=>typeof App!=='undefined'&&App.processMap);await page.evaluate(()=>App.go('permit','construction',App.current().id));
const totals=await page.evaluate(()=>{
 const p=App.current(),work=p.processScheduleItems.filter(x=>!x.deletedAt&&x.active!==false);
 return [p.permits.filter(x=>!x.deletedAt).length,work.filter(x=>x.group==='design').length,1+work.filter(x=>x.group==='construction').length];
});
const scopedTotal=totals[1]+totals[2],allTotal=scopedTotal+totals[0];
assert.equal(await page.locator('[data-process-group]').count(),3);assert.equal(await page.locator('[data-process-item]').count(),allTotal);
assert.equal(await page.locator('[data-process-schedule]').count(),0);
const geometry=await page.locator('[data-process-map]').evaluate(e=>({left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right,h:[...e.querySelectorAll('thead tr')].map(x=>x.offsetHeight)}));assert.equal(geometry.right,1800);assert.deepEqual(geometry.h,[30,28]);
await page.locator('[data-action="process-map-all"]').click();assert.equal(await page.locator('[data-process-item]').count(),0);
await page.locator('[data-action="process-map-all"]').click();assert.equal(await page.locator('[data-process-item]').count(),allTotal);
assert.deepEqual(await page.locator('[data-process-group] .process-label-secondary').allTextContents(),totals.map(n=>'일정 '+n+'건'));
const workRows=await page.evaluate(()=>App.current().processScheduleItems.filter(row=>!row.deletedAt&&row.active!==false));
for(const toggle of await page.locator('.process-group-toggle').all()){
 const gap=await toggle.evaluate(el=>el.lastElementChild.getBoundingClientRect().left-el.firstElementChild.getBoundingClientRect().right);
 assert.equal(gap,6);
}
assert.equal(await page.locator('[data-process-item] .process-label-secondary').count(),0);
const delayedDesign=page.locator('[data-process-item-group="design"]').filter({has:page.locator('.process-item-status.delayed')});
assert.ok(await delayedDesign.count()>0);
assert.equal(await delayedDesign.locator('.process-item-status').filter({hasText:/^예정$/}).count(),0);
const dialog=page.locator('#app-dialog');
const checkComparison=async row=>{
 await dialog.locator('.process-item-dates').waitFor();
 assert.deepEqual(await dialog.locator('.process-item-dates th').allTextContents(),['구분','계획','실제']);
 assert.deepEqual(await dialog.locator('.process-item-dates tbody tr').evaluateAll(rows=>rows.map(tr=>[tr.cells[0].textContent,...[...tr.querySelectorAll('input')].map(input=>input.name)])),[
  ['시작일','plannedStart','actualStart'],['완료일','plannedEnd','actualEnd']
 ]);
 for(const field of ['name','status','plannedStart','plannedEnd','actualStart','actualEnd'])assert.equal(await dialog.locator(`[name="${field}"]`).inputValue(),row[field]||'');
 const layout=await dialog.locator('.process-item-fields').evaluate(el=>{
  const rect=el.getBoundingClientRect(),body=el.closest('.dialog-body').getBoundingClientRect();
  const dates=[...el.querySelectorAll('.process-item-dates tbody input')].map(input=>input.getBoundingClientRect());
  return {fits:rect.left>=body.left&&rect.right<=body.right&&rect.top>=body.top-1&&rect.bottom<=body.bottom+1,compares:Math.abs(dates[0].top-dates[1].top)<1&&Math.abs(dates[2].top-dates[3].top)<1&&dates[0].right<dates[1].left&&dates[2].right<dates[3].left};
 });
 assert.deepEqual(layout,{fits:true,compares:true});
};
await checkComparisonOpen('design');
await checkComparisonOpen('construction',{width:390,height:850});
await page.setViewportSize({width:1900,height:1000});
async function checkComparisonOpen(group,viewport){
 const row=workRows.find(item=>item.group===group);
 await page.locator(`[data-process-item="${row.id}"] .process-item-title`).click();
 if(viewport)await page.setViewportSize(viewport);
 await dialog.locator('[data-process-record-detail]').waitFor();
 assert.ok((await dialog.innerText()).includes(row.name));
 if(row.detail)assert.ok((await dialog.innerText()).includes(row.detail));
 await dialog.locator('[data-action="process-item-edit"]').click();
 await checkComparison(row);
 await page.keyboard.press('Escape');
 await dialog.locator('[data-process-record-detail]').waitFor();
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'design-construction');
 if(viewport)await page.setViewportSize({width:1900,height:1000});
 await page.locator('[data-tab="construction"]').click();
}
await page.locator('[data-tab="design-construction"]').click();
assert.equal(await page.locator('[data-process-schedule="design"] [data-process-record]').count(),totals[1]);
assert.equal(await page.locator('[data-process-schedule="construction"] [data-process-record]').count(),totals[2]-1);
for(const group of ['design','construction']){
 const toggle=page.locator(`[data-process-group="${group}"] .process-group-toggle`);
 if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
}
const readOnly=workRows.find(item=>item.group==='construction');
await page.evaluate(()=>{window.processCanEdit=App.permitViews.canEdit;App.permitViews.canEdit=()=>false;});
await page.locator(`[data-process-item="${readOnly.id}"] .process-item-title`).click();
await dialog.locator('.process-item-dates').waitFor();
const shownDate=value=>value?.replaceAll('-','.')||'—';
assert.deepEqual(await dialog.locator('.process-item-dates tbody tr').evaluateAll(rows=>rows.map(tr=>[...tr.cells].map(cell=>cell.textContent))),[
 ['시작일',shownDate(readOnly.plannedStart),shownDate(readOnly.actualStart)],
 ['완료일',shownDate(readOnly.plannedEnd),shownDate(readOnly.actualEnd)]
]);
for(const value of [readOnly.name,readOnly.status,readOnly.detail].filter(Boolean))assert.ok((await dialog.innerText()).includes(value));
assert.equal(await dialog.locator('[data-action="process-item-edit"]').count(),0);
assert.equal(await dialog.locator('input,select,textarea').count(),0);
await page.keyboard.press('Escape');
await dialog.waitFor({state:'hidden'});
await page.evaluate(()=>{App.permitViews.canEdit=window.processCanEdit;delete window.processCanEdit;});
const id=await page.locator('[data-process-schedule="design"] [data-process-record]').first().getAttribute('data-process-record');await page.locator('[data-process-record="'+id+'"] [data-action="process-item-edit"]').click();await page.locator('#app-dialog[open] input[name="name"]').waitFor();assert.equal(await page.locator('#app-dialog select[name="status"]').inputValue(),workRows.find(row=>row.id===id).status||'');await page.keyboard.press('Escape');assert.equal(await page.locator('[data-process-item]').count(),scopedTotal);
// Isolated browser-only writes: same form/save handlers, persistence replaced; never write workspace.
await page.evaluate(()=>{App.transaction=fn=>fn();App.audit=()=>{};});
await page.locator('[data-process-record="'+id+'"] [data-action="process-item-edit"]').click();await page.locator('#app-dialog input[name="name"]').fill('QA 설계 일정 변경');await page.locator('#app-dialog input[name="plannedEnd"]').fill('2027-12-01');assert.equal(await dialog.locator('[name="detail"]').count(),0);await page.locator('#app-dialog button[type="submit"]').click();await page.locator('#app-dialog').waitFor({state:'hidden'});
assert.equal(await page.locator(`[data-process-item="${id}"] .process-item-preview`).count(),0);
assert((await page.locator('[data-process-record="'+id+'"]').innerText()).includes('QA 설계 일정 변경'));assert((await page.locator('[data-process-item="'+id+'"]').innerText()).includes('QA 설계 일정 변경'));assert((await page.locator('[data-process-item="'+id+'"] .permit-timeline-period.planned').getAttribute('aria-label')).includes('2027.12.01'));
await page.locator('[data-action="process-item-add"][data-group="design"]').click();await page.locator('#app-dialog input[name="name"]').fill('QA 추가 일정');await page.locator('#app-dialog input[name="plannedStart"]').fill('2027-12-02');await page.locator('#app-dialog input[name="plannedEnd"]').fill('2027-12-10');await page.locator('#app-dialog button[type="submit"]').click();await page.locator('#app-dialog').waitFor({state:'hidden'});assert.equal(await page.locator('[data-process-schedule="design"] [data-process-record]').count(),totals[1]+1);assert.equal(await page.locator('[data-process-item]').count(),scopedTotal+1);
assert.equal(await page.locator('[data-process-item]').filter({has:page.getByRole('button',{name:'QA 추가 일정',exact:true})}).locator('.process-item-preview').count(),0);
const added=page.locator('[data-process-record]').filter({hasText:'QA 추가 일정'});await added.locator('[data-action="process-item-delete"]').click();await page.locator('#app-dialog button[type="submit"]').click();await page.locator('#app-dialog').waitFor({state:'hidden'});assert.equal(await page.locator('[data-process-item]').count(),scopedTotal);
await page.locator('[data-action="process-map-all"]').click();assert.equal(await page.locator('[data-process-item]').count(),0);await page.locator('[data-process-group="design"] button').first().click();assert.equal(await page.locator('[data-process-item]').count(),totals[1]);
await page.locator('[data-process-map]').scrollIntoViewIfNeeded();assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log('PASS initial expansion, group counts, full width/header, expand, existing values/cancel, edit/add/delete table↔graph, zero server writes');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
