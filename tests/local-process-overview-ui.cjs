const assert=require('node:assert/strict');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1440,height:1000}}),writes=[],errors=[];try{
await page.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().url());return r.abort()}return r.continue()});page.on('pageerror',e=>errors.push(e.message));
await page.goto(process.env.PROCESS_MAP_TEST_URL||'http://127.0.0.1:4178/?screen=permits');await page.waitForFunction(()=>typeof App!=='undefined'&&App.processMap);await page.evaluate(()=>App.go('permit'));
const progressPanel=page.locator('.panel').filter({has:page.getByRole('heading',{name:'공정 현황',exact:true})}).first();
const seed=await page.evaluate(()=>{
 const project=App.current(),snapshot=App.clone(project);
 window.approvalTestClock=App.businessDate;
 App.businessDate=()=> '2026-12-03';
 project.construction.actualStart='';
 project.construction.plannedStart='2027-03-31';
 project.progressHistory=[{id:'before-start-progress',date:'2020-05-03',planned:32,actual:21,reason:'기존 기록 보존'}];
 App.render();
 return snapshot;
});
const approvalBox=progressPanel.getByRole('region',{name:'인허가 진행중',exact:true});
const metrics=approvalBox.locator('.construction-progress-values .construction-metric-value');
assert.equal(await approvalBox.getByRole('heading',{name:'인허가 진행중',exact:true}).count(),1);
const startLine=approvalBox.locator('.construction-progress-date');
assert.equal(await startLine.textContent(),'착공예정일 2027.03.31 D-118');
for(const [date,display] of [
 ['2026-12-04','2026.12.04 D-01'],['2026-12-03','2026.12.03 D-day'],
 ['2026-12-02','2026.12.02 D+01'],['','—'],['2026-02-30','—']
]){
 await page.evaluate(value=>{App.current().construction.plannedStart=value;App.render()},date);
 assert.equal(await startLine.textContent(),'착공예정일 '+display);
 const labelGap=await startLine.evaluate(el=>
  el.lastElementChild.getBoundingClientRect().left-el.firstElementChild.getBoundingClientRect().right
 );
 assert.ok(Math.abs(labelGap-10)<0.1,'착공예정일 항목명 간격 '+labelGap);
 const marker=startLine.locator('.construction-countdown');
 if(display==='—')assert.equal(await marker.count(),0);
 else{
  const gap=await marker.evaluate(el=>{
   const date=el.previousElementSibling.getBoundingClientRect();
   const markerBox=el.getBoundingClientRect();
   return Math.abs(date.top-markerBox.top)<1?markerBox.left-date.right:NaN;
  });
  assert.ok(Math.abs(gap-8)<0.1,'날짜와 D 표기 간격: '+gap+'px');
  const color=display.includes('D-01')?'rgb(0, 107, 230)':display.includes('D-day')?'rgb(36, 121, 90)':'rgb(194, 45, 62)';
  assert.equal(await marker.evaluate(el=>getComputedStyle(el).color),color);
 }
}
await page.evaluate(()=>{App.current().construction.plannedStart='2027-03-31';App.render()});
assert.equal(await progressPanel.locator('[data-action="progress-record-add"],[data-action="progress-current-edit"]').count(),0);
assert.deepEqual(await metrics.allTextContents(),['2 / 6건','2건','2건']);
const ratioTextSizes=await metrics.first().evaluate(root=>{
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),sizes=[];
 while(walker.nextNode())if(walker.currentNode.textContent.trim())sizes.push(getComputedStyle(walker.currentNode.parentElement).fontSize);
 return sizes;
});
assert.deepEqual([...new Set(ratioTextSizes)],['32px']);
const metricNames=await approvalBox.locator('.construction-progress-label').allInnerTexts();
assert.deepEqual(metricNames.map(text=>text.replace(/\s/g,'')),['승인완료','신청후미승인','미신청']);
await page.evaluate(()=>{
 const project=App.current();
 const base=project.permits[0],original=project.permits,clock=App.businessDate;
 window.restoreApprovalFixture=()=>{project.permits=original;App.businessDate=clock;App.render();};
 App.businessDate=()=> '2026-12-03';
 const fields=[
  {expected:'2026-12-03',approval:'2026-12-03'},
  {expected:'2026-12-02',application:'2026-12-01',approval:'2026-12-02'},
  {expected:'2026-12-01',stage:'완료'},
  {expected:'2026-12-04',application:'2026-12-03',approval:'2026-12-04'},
  {expected:'2026-12-03',application:'2026-12-02'},
  {expected:'2026-12-01',application:'2026-12-04'},
  ...[{active:false},{deletedAt:'2026-11-01'},{handling:'해당 없음'},{stage:'해당 없음'}]
   .map(skip=>({...skip,expected:'2026-12-02',approval:'2026-12-02'}))
 ];
 project.permits=fields.map((overrides,index)=>({...base,id:'approval-'+index,name:'인허가 '+index,
  active:true,deletedAt:null,handling:'일반',stage:'신청',expected:'',application:'',approval:'',...overrides}));
 App.render();
});
try{
 assert.deepEqual(await metrics.allTextContents(),['2 / 6건','2건','2건']);
 await page.setViewportSize({width:500,height:900});
 const fits=await metrics.evaluateAll(nodes=>{
  const boxes=nodes.map(node=>node.getBoundingClientRect()),column=nodes[0].closest('section').getBoundingClientRect();
  const labels=nodes.map(node=>node.previousElementSibling.getBoundingClientRect());
  return labels[0].left>=column.left && boxes.at(-1).right<=column.right && boxes.every((box,i)=>
   Math.abs((box.top+box.bottom-boxes[0].top-boxes[0].bottom)/2)<=1 &&
   labels[i].right<=box.left && (!i||labels[i].left>boxes[i-1].right));
 });
 assert.ok(fits,'최소폭에서 승인 건수 세 값이 서로 겹치지 않고 한 줄에 표시');
 await page.setViewportSize({width:1440,height:1000});
 await page.evaluate(()=>{
  for(const record of App.current().permits)record.expected='2040-01-01';
  App.render();
 });
 assert.deepEqual(await metrics.allTextContents(),['2 / 6건','2건','2건']);
 await page.evaluate(()=>{App.current().permits[5].application='2026-12-03';App.render()});
 assert.deepEqual(await metrics.allTextContents(),['2 / 6건','3건','1건']);
 await page.evaluate(()=>{App.current().permits[3].approval='2026-12-03';App.render()});
 assert.deepEqual(await metrics.allTextContents(),['3 / 6건','2건','1건']);
 await page.evaluate(()=>{App.current().permits[2].approval='2026-12-03';App.render()});
 assert.deepEqual(await metrics.allTextContents(),['4 / 6건','2건','0건']);
 await page.evaluate(()=>{App.businessDate=()=> '2025-01-01';App.render()});
 assert.deepEqual(await metrics.allTextContents(),['0 / 6건','0건','6건']);
 await page.evaluate(()=>{App.current().permits=[];App.render()});
 assert.deepEqual(await metrics.allTextContents(),['0 / 0건','0건','0건']);
}finally{
 await page.evaluate(()=>{window.restoreApprovalFixture();delete window.restoreApprovalFixture});
}
await progressPanel.getByRole('button',{name:'공정 이력',exact:true}).click();
const history=page.locator('#app-dialog[open]');
assert.match(await history.innerText(),/기존 기록 보존/);
assert.equal(await history.locator('[data-action="progress-record-add"]').count(),0);
await page.keyboard.press('Escape');
const beforeStartupEdits=await page.evaluate(()=>JSON.stringify(App.current()));
await progressPanel.getByRole('button',{name:'수정',exact:true}).click();
const preStartForm=page.locator('#app-form');
assert.equal(await preStartForm.locator('[name="construction__actualStart"]').count(),1);
assert.equal(await preStartForm.locator('[name="construction__actualProgress"],[name="construction__plannedProgress"],[data-progress-elapsed]').count(),0);
await page.keyboard.press('Escape');
await page.locator('[data-tab="design-construction"]').click();
await page.locator('[data-action="construction-input-open"]').click();
assert.equal(await preStartForm.locator('[name="construction__actualProgress"],[name="construction__plannedProgress"],[data-progress-elapsed]').count(),0);
await page.keyboard.press('Escape');
await page.locator('[data-tab="construction"]').click();
assert.equal(await page.evaluate(()=>JSON.stringify(App.current())),beforeStartupEdits);
await page.evaluate(()=>{App.current().construction.actualStart='2099-01-10';App.render()});
assert.equal(await startLine.textContent(),'착공예정일 2027.03.31 D-118');
assert.equal(await metrics.count(),3);
for(const width of [500,1440,1900]){
 await page.setViewportSize({width,height:1000});
 const setStarted=started=>page.evaluate(value=>{
  App.current().construction.actualStart=value?App.businessDate():'';
  App.render();
 },started);
 await setStarted(false);
 const permitHeight=(await progressPanel.boundingBox()).height;
 await setStarted(true);
 const workHeight=(await progressPanel.boundingBox()).height;
 assert.ok(Math.abs(workHeight-permitHeight)<1,JSON.stringify({width,permitHeight,workHeight}));
 const notice=progressPanel.locator('.construction-progress-notice');
 assert.ok(await notice.isVisible());
 assert.ok(await notice.evaluate(el=>el.getBoundingClientRect().bottom<=el.parentElement.getBoundingClientRect().bottom+1));
}
await page.setViewportSize({width:1440,height:1000});
await page.evaluate(()=>{
 App.current().construction.actualStart=App.businessDate?.()||App.today;
 App.render();
});
assert.equal(await progressPanel.getByRole('heading',{name:'공사 진행중',exact:true}).count(),1);
assert.equal(await progressPanel.locator('[data-action="progress-record-add"]').count(),1);
await page.evaluate(snapshot=>{
 const project=App.current();
 App.businessDate=window.approvalTestClock;
 delete window.approvalTestClock;
 if(!Object.hasOwn(snapshot,'progressHistory'))delete project.progressHistory;
 Object.assign(project,snapshot);
 project.construction.actualStart='2020-05-10';
 App.render();
},seed);
const savedWorkHeight=(await progressPanel.boundingBox()).height;
await page.evaluate(()=>{App.current().construction.actualStart='';App.render()});
const savedPermitHeight=(await progressPanel.boundingBox()).height;
assert.ok(Math.abs(savedWorkHeight-savedPermitHeight)<1,JSON.stringify({savedWorkHeight,savedPermitHeight}));
await page.evaluate(()=>{App.current().construction.actualStart='2020-05-10';App.render()});

assert.equal(await page.locator('.process-summary-table tbody tr').count(),3);
const summarySection=page.locator('.process-summary');
const summarySpacing=await summarySection.evaluate(section=>{
 const table=section.querySelector('table');
 const padding=[...table.tBodies[0].querySelectorAll('th,td')].map(cell=>{
  const style=getComputedStyle(cell);
  return [style.paddingTop,style.paddingBottom];
 });
 const centerOffset=()=>{
  const box=section.getBoundingClientRect(),bounds=table.getBoundingClientRect();
  return Math.abs((bounds.top-box.top)-(box.bottom-bounds.bottom));
 };
 const normal=centerOffset();
 // A taller progress column leaves spare height in the adjacent schedule column.
 const progress=section.previousElementSibling;
 progress.style.minHeight=section.offsetHeight+64+'px';
 const taller=centerOffset();
 progress.style.removeProperty('min-height');
 return {padding,normal,taller};
});
assert.equal(summarySpacing.padding.length,15);
for(const sides of summarySpacing.padding)assert.deepEqual(sides,['9px','9px']);
assert.ok(summarySpacing.normal<=1&&summarySpacing.taller<=1,JSON.stringify(summarySpacing));
assert.equal(await page.locator('.construction-overview-grid').count(),1);
assert.equal(await page.locator('.construction-manual-progress h3').innerText(),'공사 진행중');
assert.deepEqual(await page.locator('.construction-progress-values .construction-progress-label').allInnerTexts(), ['실제\n공정률','계획\n공정률','계획\n대비']);
assert.deepEqual(await page.locator('.process-summary-table thead th').allTextContents(),['공정','완료','주의사항','다음 일정','날짜·내용']);
assert.equal(await page.locator('.process-summary-table').innerText().then(t=>t.includes('0건')),false);
assert.equal(await page.locator('.construction-progress-values > *').count(),3);
const gaps = await page.locator('.construction-progress-values').evaluate(row => {
 const bounds = [...row.children].map(metric => metric.getBoundingClientRect());
 return [bounds[0].left - row.getBoundingClientRect().left, bounds[1].left - bounds[0].right, bounds[2].left - bounds[1].right];
});
assert.deepEqual(gaps, [0, 50, 50]);
const metricLayout = await page.locator('.construction-progress-values > div').evaluateAll(rows => rows.map(row => {
 const [label, number] = row.children;
 const labelBox = label.getBoundingClientRect();
 const numberBox = number.getBoundingClientRect();
 return {
  rightOfLabel: numberBox.left > labelBox.right,
  centerDifference: Math.abs((labelBox.top + labelBox.bottom) - (numberBox.top + numberBox.bottom)) / 2,
  size: getComputedStyle(number.firstElementChild || number).fontSize
 };
}));
assert.ok(metricLayout.every(metric => metric.rightOfLabel && metric.centerDifference < 2), 'numbers sit to the right of their labels');
assert.deepEqual(metricLayout.map(metric => metric.size), ['32px', '32px', '32px']);
assert.equal(await page.locator('.process-summary thead time').count(),0);
assert.equal(await page.locator('.process-summary h3').count(),0);
assert.equal(await page.locator('.process-summary-next span').count()>0,true);
const summaryLayout=await page.locator('.process-summary').evaluate(section=>{
 const labels=[...section.querySelectorAll('thead th')].slice(0,3);
 const rows=[...section.querySelectorAll('tbody tr')];
 const first=section.querySelector('tbody tr');
 return {
  headingInset:labels[0].getBoundingClientRect().top-section.querySelector('table').getBoundingClientRect().top,
  separateColumns:rows.every(row=>row.cells.length===5 && row.cells[3].querySelector('.process-summary-next-name') && row.cells[4].querySelector('time') && row.cells[4].getBoundingClientRect().left>=row.cells[3].getBoundingClientRect().right-1),
  sizes:[...first.querySelectorAll('th,.complete,.delayed,.process-summary-next-name')].map(element=>getComputedStyle(element).fontSize)
 };
});
assert.equal(summaryLayout.headingInset,0);
assert.ok(summaryLayout.separateColumns,'다음 일정의 제목과 날짜는 서로 인접한 열에 표시');
assert.deepEqual(summaryLayout.sizes,['14px','14px','14px','14px']);
const liveNext=await page.evaluate(()=>App.processMap.summary(App.current(),'2026-12-03').groups.map(g=>[g.next?.name,g.next?.date,g.next?.event]));
assert.deepEqual(liveNext,[
 ['건축허가','2027-01-31','승인 목표'],
 ['로비·공용부 인테리어 설계','2026-12-31','시작 예정'],
 ['기존 시설 철거·가설공사','2027-03-31','시작 예정']
]);
const wrap=await page.evaluate(()=>{
 const p=App.current(),permit=p.permits.find(row=>row.name==='건축허가'),short=permit.name;
 permit.name+=' 확정 일정 및 신청 과정과 주요 조건에 대한 검토가 필요한 세부 인허가 등록 항목입니다';
 App.render();
 const name=document.querySelector('.process-summary-next-name');
 const range=document.createRange();range.selectNodeContents(name);
 const geometry={lines:range.getClientRects().length,overflow:name.scrollWidth-name.clientWidth,truncated:getComputedStyle(name).textOverflow==='ellipsis'};
 permit.name=short;App.render();return geometry;
});
assert.ok(wrap.lines>1&&!wrap.truncated&&wrap.overflow<=1,'long names wrap inside the schedule column');

const layout=await page.locator('.construction-overview-grid').evaluate(el=>{const box=el.getBoundingClientRect(),left=el.firstElementChild.getBoundingClientRect(),right=el.lastElementChild.getBoundingClientRect(),panel=el.closest('.panel').getBoundingClientRect(),number=el.querySelector('.construction-progress-actual [data-construction-field]');return {left:left.x,right:right.x,topDelta:Math.abs(left.y-right.y),height:panel.height,font:getComputedStyle(number).fontSize,width:box.width}});
console.log('layout',layout);assert.equal(layout.topDelta,0);assert.ok(layout.right>layout.left);assert.ok(layout.height<=280,'compact overview height');assert.equal(layout.font,'32px');
const dateWeights = await page.locator('.construction-progress-date').evaluate(row =>
 Array.from(row.querySelectorAll(':scope > span:first-child, button'), elem => getComputedStyle(elem).fontWeight));
assert.deepEqual(dateWeights, ['700', '700']);

for (const field of ['construction.actualProgress','construction.plannedProgress','project.progressAsOf']) {
 const button = page.locator(`[data-construction-field="${field}"] button`);
 await button.scrollIntoViewIfNeeded();
 const initialBox = await button.boundingBox();
 await button.hover();
 await page.waitForFunction(field => {
  const hovered = document.querySelector(`[data-construction-field="${field}"] button:hover`);
  return hovered && getComputedStyle(hovered).backgroundColor !== 'rgba(0, 0, 0, 0)';
 }, field);
 assert.deepEqual(await button.boundingBox(), initialBox);
 assert.equal(await button.evaluate(el => {
  const text = document.createRange();
  text.selectNodeContents(el);
  const glyphs = text.getBoundingClientRect();
  const box = el.getBoundingClientRect();
  return box.top <= glyphs.top && box.bottom >= glyphs.bottom
   && box.left < glyphs.left && box.right > glyphs.right;
 }), true, `${field} hover background contains text`);
}
const progressNotice=page.locator('.construction-progress-notice');
const originalNotice='실무책임자의 판단에 따라 직접 기록한 값이며, 하단 공정맵의 개별 일정과 자동 연동되지 않습니다.';
assert.equal(await progressNotice.innerText(),originalNotice);
assert.equal(await page.locator('.construction-progress-date').evaluate(el=>getComputedStyle(el).fontSize),'16px');
await page.locator('[data-action="construction-detail"]').first().click();await page.locator('#app-dialog[open]').waitFor();assert.match(await page.locator('#app-dialog').innerText(),/공정 이력/);await page.keyboard.press('Escape');
await page.locator('[data-construction-field="construction.actualProgress"] button').click();await page.locator('#app-dialog[open]').waitFor();assert.ok(await page.locator('#app-dialog input').count()>0);await page.keyboard.press('Escape');
const before=await page.evaluate(()=>JSON.stringify(App.current()));
const delayCases=[
 {group:'permits',name:'교통영향평가 보완',end:'2026-04-01',asOf:'2026-04-05',missingApplication:true},
 {group:'permits',name:'교통영향평가 보완',end:'2026-08-19',asOf:'2026-11-27'},
 {group:'design',name:'기본설계·업무시설 평면 검토',end:'2026-01-31',asOf:'2026-11-27'},
 {group:'construction',name:'기존 시설 철거·가설공사',end:'2027-06-27',asOf:'2027-06-28'},
 {group:'permits',name:'교통영향평가 보완',end:'2026-08-19',asOf:'2026-11-27',endOnly:true}
];
await page.emulateMedia({reducedMotion:'reduce'});
for(const unit of ['month','week']){
 await page.locator(`[data-action="process-map-zoom"][data-unit="${unit}"]`).click();
 for(const fixture of delayCases){
  const {group,name,end,endOnly}=fixture;
  const linkedId=await page.evaluate(({group,name,asOf,endOnly,missingApplication})=>{
   const p=App.current();
   const row=(group==='permits'?p.permits:p.processScheduleItems).find(item=>item.name===name);
   const snapshot=App.clone(row),businessDate=App.businessDate;
   const statusKey=group==='permits'?'stage':'status';
   window.completeDelayFixture=()=>{row[statusKey]='완료';App.render();};
   window.restoreDelayFixture=()=>{
    Object.assign(row,snapshot);
    App.businessDate=businessDate;
    delete App.ui.processSummaryHighlight?.[p.id];
    App.render();
   };
   App.businessDate=()=>asOf;
   if(endOnly)row.plannedApplication='';
   if(missingApplication){row.application='';row.stage='미신청';}
   App.ui.processMapGroups={...App.ui.processMapGroups,[p.id]:[]};
   App.render();
   document.querySelector('.process-timeline-scroll').scrollLeft=0;
   return row.id;
  },fixture);
  const delayedButton=page.locator(`[popovertarget="process-delay-${group}"]`);
  const popover=page.locator(`#process-delay-${group}:popover-open`);
  const toggle=page.locator(`[data-process-group="${group}"] .process-group-toggle`);
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.equal(await delayedButton.innerText(),'지연 1');
  await delayedButton.click();
  await popover.waitFor();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false','opening the list does not jump to the map');
  const anchor=await delayedButton.boundingBox(),layer=await popover.boundingBox();
  assert.ok(Math.abs(layer.y-anchor.y-anchor.height-6)<1,'delay list opens under its trigger');
  const item=popover.getByRole('button',{name:new RegExp(name)});
  assert.equal(await item.locator('time').getAttribute('datetime'),end);
  const days=(Date.parse(fixture.asOf)-Date.parse(end))/86400000;
  assert.match(await item.innerText(),new RegExp(days+'일 지연'));
  await page.keyboard.press('Escape');
  assert.equal(await popover.count(),0);
  await delayedButton.focus();
  await page.keyboard.press('Enter');
  await popover.waitFor();
  await page.keyboard.press('Tab');
  assert.ok(await item.evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Enter');
  assert.equal(await popover.count(),0);
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  const marked=page.locator(`.process-summary-match[data-process-item-group="${group}"]`);
  assert.equal(await marked.count(),1);
  assert.equal(await marked.getAttribute('data-process-item'),linkedId);
  assert.equal(await marked.locator('.process-item-title').innerText(),name);
  const milestone=fixture.missingApplication?'신청':'승인';
  assert.equal(await marked.locator('.process-item-status.delayed').innerText(),'지연');
  const titleBox=await marked.locator('.process-item-title').boundingBox();
  // Moving the pointer onto the sticky title must not scroll the date axis.
  await page.mouse.move(titleBox.x+titleBox.width/2,titleBox.y+titleBox.height/2);
  const tip=page.getByRole('tooltip');
  await tip.waitFor();
  const explanation=await tip.innerText();
  assert.ok(explanation.includes(days+'일 경과'),explanation);
  assert.ok(explanation.includes((group==='permits'?milestone:'완료')+' 지연'),explanation);
  await page.keyboard.press('Escape');
  const endpoint=endOnly?marked.locator(`[data-permit-event-date="${end}"].planned`):marked.locator('.permit-timeline-period.planned');
  assert.equal(await endpoint.count(),1);
  assert.ok((await endpoint.getAttribute('aria-label')).includes(end.replaceAll('-','.')),name+' displays the expected deadline');
  const geometry=await endpoint.evaluate((marker,{endOnly,missingApplication})=>{
   const scroll=marker.closest('.process-timeline-scroll');
   const row=marker.closest('tr'),markerBox=marker.getBoundingClientRect(),windowBox=scroll.getBoundingClientRect();
   const x=endOnly?(markerBox.left+markerBox.right)/2:missingApplication?markerBox.left:markerBox.right;
   return {left:scroll.scrollLeft,x,from:row.firstElementChild.getBoundingClientRect().right,to:windowBox.right,visible:x>row.firstElementChild.getBoundingClientRect().right&&x<=windowBox.right};
  },{endOnly,missingApplication:fixture.missingApplication});
  assert.ok(geometry.visible,name+' deadline is visible after clicking '+JSON.stringify(geometry));
  await page.evaluate(()=>window.completeDelayFixture());
  assert.equal(await delayedButton.count(),0);
  assert.equal(await marked.count(),0);
  assert.equal(await page.locator(`[data-process-item-group="${group}"] .process-item-status.delayed`).count(),0);
  await page.evaluate(()=>{
   window.restoreDelayFixture();
   delete window.completeDelayFixture;
   delete window.restoreDelayFixture;
  });
 }
}
await page.locator('[data-action="process-map-zoom"][data-unit="month"]').click();
const secondDelay=await page.evaluate(()=>{
 const p=App.current(),row=p.processScheduleItems.find(item=>item.group==='design');
 const original=App.businessDate,originalViewer=App.isSampleViewer;
 App.businessDate=()=> '2026-12-03';
 App.isSampleViewer=()=>true;
 const extra={...row,id:'design-delay-2',name:'추가 검토 일정',plannedEnd:'2026-11-30'};
 p.processScheduleItems.push(extra);
 window.clearExtraDelay=()=>{
  p.processScheduleItems.pop();
  App.businessDate=original;
  App.isSampleViewer=originalViewer;
  delete App.ui.processSummaryHighlight?.[p.id];
  App.render();
 };
 App.render();
 return extra.id;
});
const multiDelay=page.locator('[popovertarget="process-delay-design"]');
assert.equal(await multiDelay.innerText(),'지연 2');
await multiDelay.click();
assert.equal(await page.locator('#process-delay-design:popover-open li').count(),2);
await page.locator('.process-summary-table thead th').first().click();
assert.equal(await page.locator('#process-delay-design:popover-open').count(),0);
await multiDelay.click();
await page.getByRole('button',{name:/추가 검토 일정/}).click();
assert.deepEqual(await page.locator('.process-summary-match').evaluateAll(rows=>rows.map(row=>row.dataset.processItem)),[secondDelay]);
await page.evaluate(()=>{window.clearExtraDelay();delete window.clearExtraDelay;});
console.log('PASS delay navigation: permit, design, construction and permit deadline marker');
const target=page.locator('[data-action="process-summary-show"][data-kind="complete"]').first();const group=await target.getAttribute('data-group');const expected=Number((await target.innerText()).split('/')[0]);await target.focus();await page.keyboard.press('Enter');assert.equal(await page.locator('.process-summary-match').count(),expected);assert.equal(await page.locator('.process-summary-match').first().getAttribute('data-process-item-group'),group);
await page.locator('[data-action="process-summary-clear"]').click();assert.equal(await page.locator('.process-summary-match').count(),0);
await page.locator('.process-summary-next').first().click();assert.equal(await page.locator('.process-summary-match').count(),1);await page.locator('.process-summary-match .process-item-title').click();await page.locator('#app-dialog[open]').waitFor();await page.keyboard.press('Escape');await page.locator('[data-tab="construction"]').click();assert.equal(await page.locator('.process-summary-match').count(),1);
await page.locator('[data-action="progress-record-add"]').first().click();await page.locator('#app-dialog[open]').waitFor();await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>JSON.stringify(App.current())),before);
// Isolated progress values: zero, missing, advance and delay are distinct; 100% stays beside plan.
const progressCases=await page.evaluate(()=>{
 const p=App.current(),original=App.clone(p),results=[];
 p.permits=[{id:'metrics-permit',name:'인허가',stage:'미신청',plannedApplication:'2024-01-01'}];
 p.construction.revisedCompletion='';
 p.construction.plannedCompletion='2024-04-10';
 for(const [days,actual] of [[95,100],[25,12],[null,null],[30,30.4],[0,0],[100,null],[0,100],[100,0]]){
  p.construction.plannedProgress=days;
  p.construction.actualProgress=actual;
  p.progressHistory=[];
  p.progressAsOf=new Date(Date.UTC(2024,0,1+(days??0))).toISOString().slice(0,10);
  App.render();
  const actualBox=document.querySelector('.construction-progress-actual').getBoundingClientRect();
  const planBox=document.querySelector('.construction-progress-planned').getBoundingClientRect();
  const gap=document.querySelector('.construction-progress-gap'),deltaBox=gap.getBoundingClientRect();
  const boundary=document.querySelector('.construction-manual-progress').getBoundingClientRect();
  results.push({fits:deltaBox.right<=boundary.right-28&&actualBox.right<=planBox.left&&planBox.right<=deltaBox.left,
   text:gap.textContent,cls:gap.className,sameLine:Math.abs(actualBox.bottom-planBox.bottom)<4});
 }
 p.construction.plannedCompletion='';
 App.render();
 const plan=()=>document.querySelector('[data-construction-field="construction.plannedProgress"]').textContent;
 const difference=()=>document.querySelector('.construction-progress-gap').textContent;
 results.push({text:plan(),gap:difference()});
 p.construction.plannedProgress=null;
 App.render();
 results.push({text:plan(),gap:difference()});
 Object.assign(p,original);App.render();return results;
});
assert.match(progressCases[0].text,/^\+5%p$/);
assert.ok(progressCases[0].cls.includes('ahead'));
assert.match(progressCases[1].text,/^-13%p$/);
assert.ok(progressCases[1].cls.includes('behind'));
assert.equal(progressCases[2].text,'—');
assert.deepEqual(progressCases.slice(3,8).map(entry=>entry.text),['+0.4%p','0%p','—','+100%p','-100%p']);
assert.ok(progressCases.slice(0,8).every(row=>row.fits&&row.sameLine),'all three indicators fit on one row');
assert.deepEqual(progressCases[8],{text:'100%',gap:'-100%p'},'stored plan works without schedule dates');
assert.deepEqual(progressCases[9],{text:'미입력',gap:'—'});
// Isolated in-memory fixture: source edits recompute counts, not manual progress.
const changes=await page.evaluate(()=>{const p=App.current(),row=p.processScheduleItems.find(r=>r.group==='design'&&r.status!=='완료'),manual=JSON.stringify(p.construction),first=App.processMap.summary(p).groups[1].complete.length;row.status='완료';App.render();return{before:first,after:App.processMap.summary(p).groups[1].complete.length,manual:manual===JSON.stringify(p.construction)}});assert.equal(changes.after,changes.before+1);assert.equal(changes.manual,true);
const ids=await page.evaluate(()=>App.state.projects.filter(p=>!p.deletedAt&&p.active!==false).map(p=>p.id));await page.selectOption('#project-select',ids[1]);assert.equal(await page.locator('.process-summary-table tbody tr').count(),3);assert.equal(await page.locator('.process-summary-match').count(),0);await page.selectOption('#project-select',ids[0]);
const projectBeforeProgress=await page.evaluate(()=>{
 const p=App.current(),snapshot=App.clone(p);
 p.permits=[{id:'elapsed-permit',name:'건축 심의',plannedApplication:'2024-02-28',stage:'완료'}];
 p.construction.plannedCompletion='2024-03-03';
 p.construction.revisedCompletion='';
 p.progressAsOf='2024-03-01';
 p.progressHistory=[{id:'recorded-manual',date:'2024-03-01',planned:24.6,actual:12.4,reason:'현장 검측'}];
 App.render();
 return snapshot;
});
const overview=page.locator('#content [data-progress-elapsed]');
assert.equal(await overview.count(),0);
const form=page.locator('#app-form');
await page.locator('[data-tab="design-construction"]').click();
await page.locator('[data-action="construction-input-open"]').click();
const batchPlan=form.locator('[name="construction__plannedProgress"]');
async function checkPlanAppearance(input){
 const appearance=await input.evaluate(el=>[getComputedStyle(el).color,getComputedStyle(el).fontWeight]);
 assert.deepEqual(appearance,['rgb(103, 113, 129)','700']);
}
await checkPlanAppearance(batchPlan);
async function checkActualGuide(input){
 const guide=form.locator('#progress-actual-guide');
 assert.equal(await guide.count(),1);
 assert.equal(await input.getAttribute('aria-describedby'),await guide.getAttribute('id'));
 const reason=form.getByRole('textbox',{name:'판단 근거'});
 const reasonGuide=form.locator('#progress-reason-guide');
 assert.equal(await reasonGuide.count(),1);
 assert.equal(await reasonGuide.innerText(),'공정률 판단 근거를 간략하게 입력해주세요.');
 assert.equal(await reason.getAttribute('aria-describedby'),await reasonGuide.getAttribute('id'));
 const typography=el=>{const style=getComputedStyle(el);return [style.fontSize,style.lineHeight,style.fontWeight,style.color];};
 assert.deepEqual(await guide.evaluate(typography),await reasonGuide.evaluate(typography),'both guides use the same computed typography');
 assert.equal(await guide.innerText(),'공사의 실제 진행 상황을 종합해 책임자가 판단한 공정률을 입력해주세요.');
 const fieldBox=await input.boundingBox(),guideBox=await guide.boundingBox(),reasonBox=await reason.boundingBox();
 assert.equal(await reason.getAttribute('rows'),'1');
 assert.equal(await reason.evaluate(el=>getComputedStyle(el).resize),'vertical');
 assert.ok(reasonBox.width>fieldBox.width,'judgment entry is wider than the rate');
 assert.ok(Math.abs(reasonBox.height-fieldBox.height)<2,'the two inputs begin with a one-line height');
 const reasonGuideBox=await reasonGuide.boundingBox();
 const leftGap=guideBox.y-fieldBox.y-fieldBox.height,rightGap=reasonGuideBox.y-reasonBox.y-reasonBox.height;
 assert.ok(leftGap>=0&&Math.abs(leftGap-rightGap)<1,'both guides use the same gap below the input');
 if(page.viewportSize().width>=1000)assert.ok(Math.abs(guideBox.y-reasonGuideBox.y)<1,
  'desktop guides start at the same height '+JSON.stringify({fieldBox,reasonBox,guideBox,reasonGuideBox}));
 const lineWidths=await guide.evaluate(el=>{
  const range=document.createRange();
  range.selectNodeContents(el);
  return [...range.getClientRects()].map(rect=>rect.width);
 });
 if(lineWidths.length>1)assert.ok(lineWidths.at(-1)>=Math.max(...lineWidths)*0.45,'the last line is not an orphaned fragment');
 assert.ok(reasonBox.x>fieldBox.x+fieldBox.width,'judgment entry sits to the right of the rate');
 assert.ok(reasonBox.x+reasonBox.width<=page.viewportSize().width,'reason stays inside the viewport');
 assert.ok(guideBox.y>=fieldBox.y+fieldBox.height,'the guidance sits below the rate');
}
const batchActual=form.locator('[name="construction__actualProgress"]');
await checkActualGuide(batchActual);
await page.setViewportSize({width:500,height:900});
await checkActualGuide(batchActual);
await page.setViewportSize({width:1440,height:1000});
assert.equal(await batchPlan.inputValue(),'24.6');
async function checkManualForm(){
 assert.equal(await form.locator('[data-progress-elapsed],[data-elapsed-detail],[data-elapsed-rate]').count(),0);
 assert.doesNotMatch(await form.innerText(),/자동 계산 근거|일정 경과율/);
}
await checkManualForm();
const completion=form.locator('[name="construction__plannedCompletion"]');
const savedBatchPlan=await batchPlan.inputValue();
await batchPlan.fill('31.8');
await completion.fill('2024-03-05');
assert.equal(await batchPlan.inputValue(),'31.8');
await completion.fill('');
assert.equal(await batchPlan.inputValue(),'31.8');
await completion.fill('2024-03-03');
await batchPlan.fill(savedBatchPlan);
await page.keyboard.press('Escape');
await page.locator('#app-dialog[open]').waitFor({state:'hidden'});
const originalPlanned=await page.evaluate(()=>App.current().construction.plannedProgress);
assert.equal(originalPlanned,projectBeforeProgress.construction.plannedProgress);
await page.locator('[data-tab="design-construction"]').click();
await page.locator('[data-action="construction-input-open"]').click();
await checkManualForm();
assert.equal(await batchPlan.inputValue(),'24.6');
await page.keyboard.press('Escape');
await page.locator('#app-dialog[open]').waitFor({state:'hidden'});

await page.locator('[data-tab="construction"]').click();
await page.locator('[data-action="progress-record-add"]').first().click();
const date=form.locator('[name="date"]');
const planned=form.locator('[name="planned"]');
const actual=form.locator('[name="actual"]');
await checkPlanAppearance(planned);
await checkManualForm();
async function checkHistoryRule(){
 const aligned=await form.locator('.progress-history-disclosure').evaluate(el=>{
  const body=el.closest('.dialog-body'),rule=el.getBoundingClientRect(),inner=body.getBoundingClientRect();
  const summary=el.querySelector('summary').getBoundingClientRect(),form=el.closest('form').getBoundingClientRect();
  return Math.abs(rule.left-inner.left-body.clientLeft)<1&&Math.abs(rule.right-inner.left-body.clientLeft-body.clientWidth)<1
   &&Math.abs(summary.left-form.left)<1&&getComputedStyle(el).borderTopWidth==='1px';
 });
 assert.equal(aligned,true,'rule reaches dialog edges and heading remains on the form rail');
}
await checkHistoryRule();
await checkActualGuide(actual);
const compactReason=form.getByRole('textbox',{name:'판단 근거'});
const handle=await compactReason.boundingBox();
await page.mouse.move(handle.x+handle.width-4,handle.y+handle.height-4);
await page.mouse.down();
await page.mouse.move(handle.x+handle.width-4,handle.y+handle.height+31);
await page.mouse.up();
assert.ok((await compactReason.boundingBox()).height>handle.height+20,'the user can drag the field taller');
await compactReason.evaluate(el=>el.style.removeProperty('height'));
await page.setViewportSize({width:500,height:900});
await checkActualGuide(actual);
await checkHistoryRule();
await checkManualForm();
await page.setViewportSize({width:1440,height:1000});
const initialDate=await date.inputValue(),initialActual=await actual.inputValue();
assert.equal(await planned.inputValue(),'');
await actual.pressSequentially('21.5');
assert.equal(await actual.evaluate(el=>getComputedStyle(el).fontWeight),'700');
await date.fill('2024-03-02');
assert.equal(await actual.inputValue(),'21.5');
assert.equal(await planned.inputValue(),'');
await planned.fill('42.5');
await date.fill('2024-03-01');
assert.equal(await planned.inputValue(),'42.5');
await date.fill('');
assert.equal(await planned.inputValue(),'42.5');
await date.fill(initialDate);
await actual.fill(initialActual);
await planned.fill('');
await page.keyboard.press('Escape');
await page.locator('#app-dialog[open]').waitFor({state:'hidden'});
assert.equal(await overview.count(),0);
assert.equal(await page.evaluate(()=>App.current().construction.plannedProgress),originalPlanned);
await page.evaluate(()=>{
 const p=App.current();
 window.savedBusinessDate=App.businessDate;
 App.businessDate=()=> '2024-03-02';
 Object.assign(p,{progressAsOf:'',asOf:'2024-02-28',progressHistory:[]});
 Object.assign(p.construction,{plannedProgress:0,actualProgress:0});
 App.render();
});
const mainPlan=page.locator('#content [data-construction-field="construction.plannedProgress"]');
const mainActual=page.locator('#content [data-construction-field="construction.actualProgress"]');
assert.equal(await mainPlan.innerText(),'미입력');
assert.equal(await progressNotice.innerText(),originalNotice);
assert.equal(await mainActual.innerText(),'미입력');
assert.equal(await mainActual.locator('button').evaluate(el=>getComputedStyle(el).color),'rgb(139, 144, 153)');
assert.equal(await page.locator('.construction-progress-gap').evaluate(el=>getComputedStyle(el).color),'rgb(139, 144, 153)');
assert.match(await page.locator('.construction-progress-date').innerText(),/기록일.*미입력/s);
assert.equal(await page.locator('.construction-manual-progress').getByText('계획 일정 경과 기준',{exact:false}).count(),0);
assert.equal(await mainPlan.locator('button').count(),1);
assert.equal(await page.locator('.construction-progress-gap').innerText(),'—');
assert.equal(await page.evaluate(()=>App.current().progressHistory.length),0);
await mainPlan.locator('button').click();
assert.equal(await date.inputValue(),'2024-03-02');
await checkManualForm();
assert.equal(await planned.inputValue(),'');
assert.equal(await actual.inputValue(),'');
await page.keyboard.press('Escape');
await page.locator('#app-dialog[open]').waitFor({state:'hidden'});
await page.locator('[data-tab="design-construction"]').click();
await page.locator('[data-action="construction-input-open"]').click();
assert.equal(await form.locator('[name="progressAsOf"]').inputValue(),'2024-03-02');
await checkManualForm();
assert.equal(await batchPlan.inputValue(),'');
await batchPlan.fill('42.5');
assert.equal(await batchActual.inputValue(),'');
await page.evaluate(()=>{
 const {transaction,audit}=App,events=App.state.auditEvents;
 window.restoreProgressTestPersistence=()=>{
  App.transaction=transaction;
  App.audit=audit;
  App.state.auditEvents=events;
 };
 App.transaction=callback=>callback();
 App.state.auditEvents=[];
 App.audit=(action,entity,id,before,after,title,target)=>{
  App.state.auditEvents.unshift({action,entity,idRef:id,projectId:target.projectId,
   at:'2024-03-03T00:00:00Z',before:App.clone(before),after:App.clone(after)});
 };
});
await form.locator('button[type="submit"]').click();
await page.locator('#app-dialog[open]').waitFor({state:'hidden'});
await page.locator('[data-tab="construction"]').click();
assert.equal(await mainActual.innerText(),'미입력');
assert.equal(await page.locator('.construction-progress-gap').innerText(),'—');
assert.deepEqual(await page.evaluate(()=>App.current().progressHistory.map(row=>[row.planned,row.actual])),[[42.5,null]]);
await mainActual.locator('button').click();
assert.equal(await actual.inputValue(),'');
await planned.fill('0');
await actual.fill('0');
const reason=form.getByRole('textbox',{name:'판단 근거'});
const initialReason='현장 착수 전 확인 결과\n검토용 기록';
await reason.fill(initialReason);
await form.locator('button[type="submit"]').click();
await page.locator('#app-dialog[open]').waitFor({state:'hidden'});
await page.evaluate(()=>{
 App.businessDate=()=> '2024-03-03';
 App.render();
});
assert.equal(await mainActual.innerText(),'0%');
assert.equal(await progressNotice.innerText(),originalNotice);
assert.equal(await mainPlan.innerText(),'0%');
assert.match(await page.locator('.construction-progress-date').innerText(),/기록일.*2024\.03\.02/s);
assert.equal(await page.locator('.construction-progress-gap').innerText(),'0%p');
assert.deepEqual(await page.evaluate(()=>App.current().progressHistory.map(row=>[row.planned,row.actual,row.reason])),[[0,0,initialReason]]);
await progressPanel.getByRole('button',{name:'공정 이력',exact:true}).click();
await history.locator('table [data-action="progress-record-edit"]').first().click();
await checkManualForm();
assert.equal(await planned.inputValue(),'0');
assert.equal(await actual.inputValue(),'0');
await page.keyboard.press('Escape');
await page.locator('#app-dialog[open]').getByRole('heading',{name:'공정 이력',exact:true}).waitFor();
await page.keyboard.press('Escape');
await mainActual.locator('button').click();
assert.equal(await actual.inputValue(),'0');
assert.equal(await planned.inputValue(),'0','editing an old record preserves the stored plan');
assert.equal(await reason.inputValue(),initialReason);
const historyToggle=form.locator('.progress-history-disclosure summary');
assert.equal(await historyToggle.innerText(),'변경 기록');
assert.ok(await historyToggle.boundingBox().then(box=>box.y).then(async y=>y>(await reason.boundingBox()).y));
assert.equal(await form.locator('.progress-history-disclosure[open]').count(),0);
await historyToggle.focus();
await page.keyboard.press('Enter');
assert.match(await form.locator('.progress-history-disclosure').innerText(),/현장 착수 전 확인 결과/);
const updatedReason='공정 점검 결과 현장 진행을 확인함';
await actual.fill('30');
await reason.fill(updatedReason);
await form.locator('button[type="submit"]').click();
await page.locator('#app-dialog[open]').waitFor({state:'hidden'});
assert.equal(await mainActual.innerText(),'30%');
assert.equal(await mainPlan.innerText(),'0%');
assert.equal(await page.locator('.construction-progress-gap').innerText(),'+30%p');
await mainActual.locator('button').click();
await historyToggle.click();
assert.match(await form.locator('.progress-history-disclosure').innerText(),/변경 전.*변경 후/s);
assert.match(await form.locator('.progress-history-disclosure').innerText(),/현장 착수 전 확인 결과/);
assert.match(await form.locator('.progress-history-disclosure').innerText(),/공정 점검 결과 현장 진행을 확인함/);
await page.keyboard.press('Escape');
await page.locator('#app-dialog[open]').waitFor({state:'hidden'});
await page.locator('[data-tab="design-construction"]').click();
await page.locator('[data-action="construction-input-open"]').click();
assert.equal(await form.getByRole('textbox',{name:'판단 근거'}).inputValue(),updatedReason);
await form.getByRole('textbox',{name:'판단 근거'}).fill('수정창에서 근거 보완');
await form.locator('button[type="submit"]').click();
await page.locator('#app-dialog[open]').waitFor({state:'hidden'});
assert.deepEqual(await page.evaluate(()=>App.current().progressHistory.map(row=>[row.planned,row.actual,row.reason])),[[0,30,'수정창에서 근거 보완']]);
await page.evaluate(snapshot=>{
 window.restoreProgressTestPersistence();
 delete window.restoreProgressTestPersistence;
 Object.assign(App.current(),snapshot);
 App.businessDate=window.savedBusinessDate;
 delete window.savedBusinessDate;
 App.render();
},projectBeforeProgress);
assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log(JSON.stringify({pass:true,keyboard:true,highlight:true,cancelPreserves:true,projectIsolation:true,recompute:changes,writes}));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
