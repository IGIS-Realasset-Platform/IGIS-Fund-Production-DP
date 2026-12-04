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
const inlineField=(surface,key)=>surface.locator('[data-inline-entity="processScheduleField"][data-inline-field="'+key+'"]');
const beginEdit=async(surface,key)=>{
 const field=inlineField(surface,key);
 await field.locator('[data-inline-command="edit"]').click();
 return field.locator('[data-inline-control]');
};
const dateLabels=['계획시작일','실제시작일','계획완료일','실제완료일'];
const dateFields=['plannedStart','actualStart','plannedEnd','actualEnd'];
async function checkValueText(row,editable){
 const detail=dialog.locator('[data-process-record-detail]');
 const display=editable?'[data-inline-command="edit"]':'.readonly-value';
 const broken=[];
 for(const key of ['status',...dateFields]){
  const container=key==='status'?detail.locator('.process-record-identity>div').filter({has:page.getByText('상태',{exact:true})}):detail.locator('.process-record-dates td').nth(dateFields.indexOf(key));
  const value=container.locator(display);
  const expected=(key==='status'?row.status:row[key]?.replaceAll('-','.'))||'—';
  assert.equal(await value.innerText(),expected);
  const measured=await value.evaluate(element=>{
   const text=document.createRange();
   text.selectNodeContents(element);
   const lines=[...text.getClientRects()].filter(rect=>rect.width&&rect.height);
   const bounds=element.getBoundingClientRect(),cell=element.closest('dd').getBoundingClientRect();
   return {lines:new Set(lines.map(line=>Math.round(line.top))).size,
    fits:lines.length>0&&lines.every(line=>line.left>=Math.max(bounds.left,cell.left)-1&&line.right<=Math.min(bounds.right,cell.right)+1&&line.top>=bounds.top-1&&line.bottom<=bounds.bottom+1)};
  });
  if(measured.lines!==1||!measured.fits)broken.push({key,value:expected,...measured});
 }
 assert.deepEqual(broken,[],'한 줄 표시 및 글자 경계 '+page.viewportSize().width+'px '+JSON.stringify(broken));
}
async function checkEditingHints(editable){
 const fields=dialog.locator(editable?'[data-process-record-detail] [data-inline-command="edit"]':'[data-process-record-detail] .readonly-value');
 const hints=await fields.evaluateAll(elements=>elements.map(el=>{
  const field=el.closest('[data-inline-field]')?.dataset.inlineField||el.getAttribute('aria-label');
  const css=getComputedStyle(el);
  return {field,icon:css.backgroundImage!=='none',border:parseFloat(css.borderTopWidth),font:css.fontSize,weight:css.fontWeight};
 }));
 assert.ok(hints.length>=8);
 for(const hint of hints){
  const title=['일정명','name'].includes(hint.field);
  assert.equal(hint.font,title?'20px':'14px',hint.field);
  if(title)assert.equal(hint.weight,'700');
  if(editable){
   if(['name','group','status'].includes(hint.field))assert.equal(hint.icon,true,hint.field+' 편집 아이콘');
   if(!title)assert.ok(hint.border>=1,hint.field+' 편집 테두리');
  }else{
   assert.equal(hint.icon,false,hint.field+' 읽기 전용');
   if(hint.field!=='기존 진행내용')assert.equal(hint.border,0);
  }
 }
}
const checkComparison=async row=>{
 const dates=dialog.locator('.process-item-dates');
 await dates.waitFor();
 assert.deepEqual(await dates.locator('dt').allTextContents(),dateLabels);
 assert.deepEqual(await dates.locator('dd [data-inline-field]').evaluateAll(fields=>fields.map(f=>f.dataset.inlineField)),
  ['plannedStart','actualStart','plannedEnd','actualEnd']);
 for(const field of ['name','status','plannedStart','plannedEnd','actualStart','actualEnd'])
  assert.equal(await inlineField(dialog,field).getAttribute('data-inline-value'),row[field]||'');
 const layout=await dates.evaluate(table=>{
  const rect=table.getBoundingClientRect(),body=table.closest('.dialog-body').getBoundingClientRect();
  const cells=[...table.querySelectorAll('td')].map(cell=>cell.getBoundingClientRect());
  return {fits:rect.left>=body.left-1&&rect.right<=body.right+1,
   compares:Math.abs(cells[0].top-cells[1].top)<1&&Math.abs(cells[2].top-cells[3].top)<1&&cells[0].left<cells[1].left&&cells[2].left<cells[3].left};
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
 assert.equal(await dialog.locator('[data-action="process-item-edit"]').count(),0);
 await checkComparison(row);
 await checkValueText(row,true);
 await page.mouse.move(1,1);
 await checkEditingHints(true);
 for(const key of ['group','status',...dateFields]){
  const field=inlineField(dialog,key);
  const trigger=field.locator('[data-inline-command="edit"]');
  await trigger.focus();
  await trigger.press('Enter');
  const control=field.locator('[data-inline-control]');
  assert.equal(await control.inputValue(),row[key]||'');
  assert.ok(await control.evaluate(el=>el===document.activeElement));
  await control.press('Escape');
  assert.ok(await trigger.isVisible());
 }
 const name=await beginEdit(dialog,'name');
 assert.equal(await name.inputValue(),row.name);
 await name.press('Escape');
 assert.equal(await inlineField(dialog,'name').innerText(),row.name);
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
assert.deepEqual(await dialog.locator('.process-item-dates dt').allTextContents(),dateLabels);
assert.deepEqual(await dialog.locator('.process-item-dates dd').allTextContents(),
 [readOnly.plannedStart,readOnly.actualStart,readOnly.plannedEnd,readOnly.actualEnd].map(shownDate));
assert.equal(await dialog.locator('[data-inline-command="edit"]').count(),0);
await checkValueText(readOnly,false);
await checkEditingHints(false);
for(const value of [readOnly.name,readOnly.status,readOnly.detail].filter(Boolean))assert.ok((await dialog.innerText()).includes(value));
assert.equal(await dialog.locator('[data-action="process-item-edit"]').count(),0);
assert.equal(await dialog.locator('input,select,textarea').count(),0);
await page.keyboard.press('Escape');
await dialog.waitFor({state:'hidden'});
await page.evaluate(()=>{App.permitViews.canEdit=window.processCanEdit;delete window.processCanEdit;App.render();});
const row=page.locator('[data-process-schedule="design"] [data-process-record]').first();
const id=await row.getAttribute('data-process-record');
assert.equal(await row.locator('[data-action="process-item-edit"]').count(),0);
const original=workRows.find(item=>item.id===id);
const status=await beginEdit(row,'status');
assert.equal(await status.inputValue(),original.status||'');
await status.press('Escape');
assert.equal(await page.locator('[data-process-item]').count(),scopedTotal);
// Isolated browser-only writes: retain save and render behavior without writing workspace.
await page.evaluate(()=>{App.transaction=fn=>fn();App.audit=()=>{};});
await row.getByRole('button',{name:original.name,exact:true}).click();
const name=await beginEdit(dialog,'name');
await name.fill('QA 설계 일정 변경');
await name.press('Enter');
assert.equal(await inlineField(dialog,'name').innerText(),'QA 설계 일정 변경');
await page.keyboard.press('Escape');
await dialog.waitFor({state:'hidden'});
const end=await beginEdit(row,'plannedEnd');
await end.fill('2027-12-01');
await end.press('Enter');
assert.equal(await page.locator(`[data-process-item="${id}"] .process-item-preview`).count(),0);
assert((await page.locator('[data-process-record="'+id+'"]').innerText()).includes('QA 설계 일정 변경'));assert((await page.locator('[data-process-item="'+id+'"]').innerText()).includes('QA 설계 일정 변경'));assert((await page.locator('[data-process-item="'+id+'"] .permit-timeline-period.planned').getAttribute('aria-label')).includes('2027.12.01'));
await page.locator('[data-action="process-item-add"][data-group="design"]').click();
const complete={name:'QA 추가 일정 현장 여건에 따른 외부공간 조경 변경 협의 및 지하 출입구 보행 동선 상세 검토',status:'완료',plannedStart:'2027-12-02',plannedEnd:'2027-12-10',actualStart:'2027-12-04',actualEnd:'2027-12-11'};
for(const field of ['name',...dateFields])await dialog.locator('input[name="'+field+'"]').fill(complete[field]);
await dialog.locator('select[name="status"]').selectOption(complete.status);
await dialog.locator('button[type="submit"]').click();
await dialog.waitFor({state:'hidden'});
assert.equal(await page.locator('[data-process-schedule="design"] [data-process-record]').count(),totals[1]+1);
assert.equal(await page.locator('[data-process-item]').count(),scopedTotal+1);
assert.equal(await page.locator('[data-process-item]').filter({has:page.getByRole('button',{name:complete.name,exact:true})}).locator('.process-item-preview').count(),0);
const added=page.locator('[data-process-record]').filter({hasText:complete.name});
await added.getByRole('button',{name:complete.name,exact:true}).click();
for(const width of [390,1900]){
 await page.setViewportSize({width,height:900});
 await checkValueText(complete,true);
 const title=inlineField(dialog,'name').locator('[data-inline-command="edit"]');
 const textGeometry=await title.evaluate(el=>{
  const range=document.createRange();range.selectNodeContents(el);
  const lines=[...range.getClientRects()],bounds=el.getBoundingClientRect();
  return {lines:lines.length,fits:lines.every(rect=>rect.left>=bounds.left-1&&rect.right<=bounds.right+1&&rect.top>=bounds.top-1&&rect.bottom<=bounds.bottom+1),withinDialog:bounds.right<=el.closest('dialog').getBoundingClientRect().right};
 });
 if(width===390)assert.ok(textGeometry.lines>1,'모바일 장문 일정명 줄바꿈');
 assert.ok(textGeometry.fits&&textGeometry.withinDialog,'일정명 전체 표시');
 await title.focus();
 await title.press('Enter');
 const input=inlineField(dialog,'name').locator('[data-inline-control]');
 assert.equal(await input.inputValue(),complete.name);
 assert.ok(await input.evaluate(el=>el===document.activeElement));
 await input.press('Escape');
}
await page.keyboard.press('Escape');
await dialog.waitFor({state:'hidden'});
await added.locator('[data-action="process-item-delete"]').click();await page.locator('#app-dialog button[type="submit"]').click();await page.locator('#app-dialog').waitFor({state:'hidden'});assert.equal(await page.locator('[data-process-item]').count(),scopedTotal);
await page.locator('[data-action="process-map-all"]').click();assert.equal(await page.locator('[data-process-item]').count(),0);await page.locator('[data-process-group="design"] button').first().click();assert.equal(await page.locator('[data-process-item]').count(),totals[1]);
await page.locator('[data-process-map]').scrollIntoViewIfNeeded();assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log('PASS initial expansion, group counts, full width/header, expand, existing values/cancel, edit/add/delete table↔graph, zero server writes');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
