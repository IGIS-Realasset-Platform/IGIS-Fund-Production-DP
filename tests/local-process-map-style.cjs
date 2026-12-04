const assert=require('node:assert/strict');
const{chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),p=await b.newPage({viewport:{width:1900,height:1000}}),writes=[];p.setDefaultTimeout(6000);await p.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().url());return r.abort()}return r.continue()});try{await p.goto(process.env.PROCESS_MAP_TEST_URL||'http://127.0.0.1:4178/?screen=permits');await p.waitForFunction(()=>typeof App!=='undefined'&&App.processMap);await p.evaluate(()=>App.go('permit','construction',App.current().id));
const panel=p.locator('[data-process-map]');
const month=p.locator('[data-action="process-map-zoom"][data-unit="month"]');
const week=p.locator('[data-action="process-map-zoom"][data-unit="week"]');
const today=p.locator('[data-action="process-map-jump"][data-position="today"]');
const expand=p.locator('[data-action="process-map-all"]');
const permitGroup=panel.locator('[data-process-group="permits"]');
async function checkParentBars(groupOpen){
 for(const key of ['permits','design','construction']){
  const group=panel.locator(`[data-process-group="${key}"]`);
  const toggle=group.locator('.process-label-main [data-action="process-group-toggle"]');
  const count=await panel.locator(`[data-process-item-group="${key}"]`).count();
  for(const bar of await group.locator('.permit-timeline-period').all()){
   await bar.click();
   assert.equal(await toggle.getAttribute('aria-expanded'),String(groupOpen),`${key} 부모 막대를 눌러도 그룹 상태가 유지되어야 합니다.`);
   await bar.press('Enter');
   assert.equal(await toggle.getAttribute('aria-expanded'),String(groupOpen));
   assert.equal(await panel.locator(`[data-process-item-group="${key}"]`).count(),count);
   await bar.press('Escape');
  }
 }
}
const tooltip=p.getByRole('tooltip');
async function checkGroupControls(){
 for(const key of ['permits','design','construction']){
  const group=panel.locator(`[data-process-group="${key}"]`);
  const toggle=group.locator('.process-label-main [data-action="process-group-toggle"]');
  await group.locator('.process-group-title').click();
  assert.equal(await toggle.getAttribute('aria-expanded'),'true',`${key} 그룹명을 눌러 펼칠 수 있어야 합니다.`);
  assert(await toggle.evaluate(el=>el===document.activeElement));
  await group.locator('.process-chevron').click();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 }
}
async function checkWrappedText(label){
 const metrics=await label.evaluate(el=>{
  const text=document.createRange();
  text.selectNodeContents(el);
  const lines=[...text.getClientRects()],box=el.getBoundingClientRect();
  return {lines:lines.length,visible:lines.every(line=>line.top>=box.top-1&&line.bottom<=box.bottom+1&&line.right<=box.right+1)};
 });
 assert.ok(metrics.lines>=2&&metrics.visible,JSON.stringify(metrics));
}
async function checkMapTip(mark,title,comparison,{keyboard=false,wrappedTitle=false}={}){
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 if(keyboard)await mark.focus();else{
  await mark.scrollIntoViewIfNeeded();
  await p.mouse.move(0,0);
  await p.evaluate(()=>new Promise(requestAnimationFrame));
  await mark.hover();
 }
 await tooltip.waitFor();
 assert.equal(await tooltip.count(),1);
 assert.equal(await tooltip.locator('.studio-tooltip-title').textContent(),title);
 if(wrappedTitle)await checkWrappedText(tooltip.locator('.studio-tooltip-title'));
 const table=tooltip.locator('table.process-tip-comparison');
 assert.deepEqual(await table.locator('thead th').allTextContents(),['계획','실제','계획 대비']);
 const rows=await table.locator('tbody tr').evaluateAll(items=>items.map(tr=>{
  const badge=tr.cells[3]?.querySelector('.lp-date-delta');
  return {
   cells:[...tr.cells].map(cell=>cell.textContent),
   direction:badge ? [...badge.classList].find(name=>name.startsWith('is-')) : null,
   color:badge ? getComputedStyle(badge).color : null
  };
 }));
 const colors={'is-late':'rgb(225, 36, 54)','is-early':'rgb(6, 114, 229)','is-same':'rgb(98, 108, 125)'};
 const utc=value=>Date.parse(value.replaceAll('.','-')+'T00:00:00Z');
 const expected=comparison.map(([label,plan,actual])=>{
  const days=plan==='—'||actual==='—'?null:(utc(actual)-utc(plan))/86400000;
  const direction=days===null?null:days>0?'is-late':days<0?'is-early':'is-same';
  const delta=days===null?'':days>0?'▲ '+days+'일':days<0?'▼ '+(-days)+'일':'계획대로';
  return {cells:[label,plan,actual,delta],direction,color:colors[direction]||null};
 });
 assert.deepEqual(rows,expected);
 assert.doesNotMatch(await tooltip.innerText(),/\d+일 (늦음|빠름)/);
 const style=await tooltip.evaluate(el=>{
  const css=getComputedStyle(el);
  return [css.backgroundColor,css.borderTopWidth,css.borderTopColor,Boolean(el.dataset.pointer)];
 });
 assert.deepEqual(style,['rgb(255, 255, 255)','4px','rgb(37, 57, 133)',true]);
 assert.equal(await mark.getAttribute('title'),null);
 await p.keyboard.press('Escape');
 await tooltip.waitFor({state:'hidden'});
}
assert.equal(await permitGroup.locator('.permit-timeline-period.planned').count(),1);
assert.equal(await permitGroup.locator('.permit-timeline-period.actual').count(),0,'인허가 요약에서 개별 기록을 실제 기간 막대로 합치지 않습니다.');
assert.equal(await expand.innerText(),'줄여보기');
assert.equal(await panel.locator('.process-group-toggle[aria-expanded="true"]').count(),3);
const expectedRows=await p.evaluate(()=>{
 const current=App.current();
 return [
  'construction:project-construction',
  ...current.permits.filter(row=>!row.deletedAt).map(row=>'permits:'+row.id),
  ...current.processScheduleItems.filter(row=>!row.deletedAt&&row.active!==false&&['design','construction'].includes(row.group)).map(row=>row.group+':'+row.id)
 ].sort();
});
const checkAllRows=async()=>assert.deepEqual(await panel.locator('[data-process-item]').evaluateAll(rows=>rows.map(row=>row.dataset.orderRow).sort()),expectedRows);
await checkAllRows();
await expand.click();
assert.equal(await panel.locator('[data-process-item]').count(),0);
await checkGroupControls();
await checkParentBars(false);
async function checkTrackStyles(){
 const tracks=await panel.evaluate(map=>{
  const bounds=el=>el.getBoundingClientRect();
  const fill=el=>getComputedStyle(el).backgroundColor;
  const permits=[...map.querySelectorAll('[data-process-item-group="permits"]')];
  const row=permits.find(item=>item.querySelector('.permit-timeline-period.planned')&&item.querySelector('.permit-timeline-period.actual'));
  const track=bounds(row.querySelector('.permit-timeline-track'));
  const plan=row.querySelector('.permit-timeline-period.planned > span');
  const actual=row.querySelector('.permit-timeline-period.actual > span');
  const cell=row.querySelector('.permit-timeline-canvas'),cellBox=bounds(cell),cellStyle=getComputedStyle(cell);
  const cellCenter=(cellBox.top+parseFloat(cellStyle.borderTopWidth)+cellBox.bottom-parseFloat(cellStyle.borderBottomWidth))/2;
  const actualPoint=map.querySelector('[data-process-item-group="permits"] .permit-timeline-event.actual');
  const header=map.querySelector('.panel-header'),legend=header.querySelector('.permit-timeline-legend');
  const planIcon=legend.querySelector('.planned i'),iconBox=bounds(planIcon);
  return {
   gaps:[bounds(plan).top-track.top,bounds(actual).top-bounds(plan).bottom,track.bottom-bounds(actual).bottom],
   centerOffset:Math.abs((bounds(plan).top+bounds(actual).bottom)/2-cellCenter),
   fills:[fill(plan),fill(actual)],legend:[fill(map.querySelector('.permit-timeline-legend .planned i')),fill(map.querySelector('.permit-timeline-legend .actual i'))],
   legendGeometry:[...legend.querySelectorAll('i')].map(icon=>{
    const css=getComputedStyle(icon),rect=bounds(icon);
    return {width:rect.width,height:rect.height,radius:css.borderRadius,transform:css.transform};
   }),
   actualPointColor:getComputedStyle(actualPoint.querySelector('.permit-timeline-symbol')).color,
   headingGap:(iconBox.left+iconBox.right-planIcon.offsetWidth)/2-bounds(header.querySelector('h2')).right,
   leftHeading:getComputedStyle(map.querySelector('.permit-timeline-corner')).fontSize
  };
 });
 assert.deepEqual(tracks.gaps,[6,6,6]);
 assert(tracks.centerOffset<0.1,'공정 막대 묶음은 셀 높이의 중앙에 배치해야 합니다. 편차 '+tracks.centerOffset+'px');
 assert.deepEqual(tracks.fills,['rgb(104, 169, 203)','rgb(41, 57, 130)']);
 assert.deepEqual(tracks.legend,tracks.fills);
 for(const icon of tracks.legendGeometry){
  assert.equal(icon.transform,'none','범례 원형에는 회전이 없어야 합니다.');
  assert.equal(icon.width,icon.height);
  assert.ok(icon.width>0&&(icon.radius==='50%'||parseFloat(icon.radius)>=icon.width/2),'원형 범례 '+JSON.stringify(icon));
 }
 assert.equal(tracks.actualPointColor,tracks.fills[1]);
 assert.equal(tracks.headingGap,20);
 assert.equal(tracks.leftHeading,'13px');
}
async function checkTodayStyle(){
 const result=await panel.evaluate(map=>{
  const tag=map.querySelector('.process-today-head > span');
  const head=map.querySelector('.process-today-head > i');
  const body=map.querySelector('.process-today-line');
  const middle=element=>{
   const box=element.getBoundingClientRect();
   return (box.left+box.right)/2;
  };
  return {
   fills:[tag,head,body].map(element=>getComputedStyle(element).backgroundColor),
   border:[getComputedStyle(tag).borderTopWidth,getComputedStyle(tag).borderLeftWidth],
   tail:getComputedStyle(tag,'::after').backgroundColor,
   widths:[head,body].map(element=>getComputedStyle(element).width),
   alignment:[Math.abs(middle(tag)-middle(head)),Math.abs(middle(head)-middle(body))]
  };
 });
 assert.deepEqual(result.fills,[result.tail,result.tail,result.tail]);
 assert.deepEqual(result.border,['0px','0px']);
 assert.deepEqual(result.widths,['3px','3px']);
 assert.ok(result.alignment.every(offset=>offset<0.1));
}
assert.equal(await month.getAttribute('aria-pressed'),'true');
assert.equal(await panel.getAttribute('data-process-zoom'),'month');
assert.deepEqual(await p.locator('.process-map-controls button').allInnerTexts(),['월간','주간','오늘','펼쳐보기']);
assert.ok((await p.locator('.process-year-unit').allInnerTexts()).every(text=>/^\d{4}년$/.test(text)));
const samples=await p.locator('.process-month-tick').allInnerTexts();
assert.ok(samples.includes('1')&&samples.includes('12'));
assert.ok(samples.every(text=>/^(?:[1-9]|1[0-2])$/.test(text)));
async function checkMonthLines(){
 await checkVerticalLines('[data-process-month-line]');
 const measurements=await p.locator('.process-timeline-scroll').evaluate(scroll=>{
  const months=[...scroll.querySelectorAll('.process-month-tick')];
  const rows=[...scroll.querySelectorAll('tbody tr')];
  const linesFor=row=>new Map([...row.querySelectorAll('[data-process-month-line]')].map(line=>[line.dataset.processMonthLine,line]));
  const lines=linesFor(rows[0]);
  const years=[...scroll.querySelectorAll('[data-process-year]')].slice(1);
  const x=element=>element.getBoundingClientRect().left;
  const border=element=>getComputedStyle(element).borderLeftColor;
  return {
   monthOffsets:rows.flatMap(row=>{
    const boundaries=linesFor(row);
    return months.slice(1).map(month=>Math.abs(x(month)-x(boundaries.get(month.dataset.processMonth))));
   }),
   yearOffsets:years.map(year=>Math.abs(x(year)-x(lines.get(year.dataset.processYear+'-01')))),
   rightGap:scroll.getBoundingClientRect().right-months.at(-1).getBoundingClientRect().right,
   endBorders:rows.map(row=>getComputedStyle(row.cells[1]).borderRightWidth),
   monthColors:months.slice(1).map(month=>{
    const header=getComputedStyle(month,'::before'),body=lines.get(month.dataset.processMonth);
    return [month.dataset.processMonth,header.backgroundColor,getComputedStyle(body).backgroundColor,header.width,body.getBoundingClientRect().width];
   }),
   yearColors:years.map(border),
   rowColors:rows.flatMap(row=>[...row.cells].map(cell=>getComputedStyle(cell).borderBottomColor))
  };
 });
 const monthColor='rgba(0, 0, 0, 0.14)',yearColor='rgba(0, 0, 0, 0.21)';
 assert.ok(measurements.monthOffsets.every(dx=>dx<=0.02),JSON.stringify(measurements.monthOffsets));
 assert.ok(measurements.yearOffsets.every(dx=>dx<=0.02),JSON.stringify(measurements.yearOffsets));
 assert.ok(Math.abs(measurements.rightGap)<0.1,'마지막 달 끝 여백: '+measurements.rightGap);
 assert.ok(measurements.endBorders.every(width=>width==='0px'));
 for(const [month,header,body,headWidth,bodyWidth] of measurements.monthColors){
  const expected=month.endsWith('-01')?yearColor:monthColor;
  const width=month.endsWith('-01')?1:0.5;
  assert.equal(headWidth,width+'px');
  assert.equal(bodyWidth,width);
  assert.equal(header,expected,month+' header');
  assert.equal(body,expected,month+' body');
 }
 assert.ok(measurements.yearColors.every(color=>color===yearColor));
 assert.ok(measurements.rowColors.every(color=>color==='rgba(0, 0, 0, 0.12)'));
}
async function checkVerticalLines(selector){
 const gaps=await panel.evaluate((map,selector)=>[...map.querySelectorAll('.permit-timeline-canvas')].flatMap(cell=>{
  const cellBox=cell.getBoundingClientRect(),style=getComputedStyle(cell);
  return [...cell.querySelectorAll(selector)].map(line=>{
   const lineBox=line.getBoundingClientRect();
   return [lineBox.top-cellBox.top-parseFloat(style.borderTopWidth),cellBox.bottom-parseFloat(style.borderBottomWidth)-lineBox.bottom];
  });
 }),selector);
 assert(gaps.length>0);
 const maxGap=Math.max(...gaps.flat().map(Math.abs));
 assert(maxGap<=0.05,'가로 경계와 세로 눈금 사이의 최대 틈: '+maxGap+'px');
}
const initialFit=await p.locator('.process-timeline-scroll').evaluate(scroll=>{
 const end=scroll.querySelector('.process-month-tick:last-child').getBoundingClientRect().right;
 return {scroll:scroll.scrollWidth,client:scroll.clientWidth,end,visible:scroll.getBoundingClientRect().right};
});
assert.ok(initialFit.scroll<=initialFit.client+1);
assert.ok(initialFit.end<=initialFit.visible+1);
await checkMonthLines();
const largestMonthLabel=await p.locator('.process-month-tick').evaluateAll(cells=>Math.max(...cells.map(cell=>cell.firstElementChild.getBoundingClientRect().width-cell.clientWidth)));
assert.ok(largestMonthLabel<=0,'month labels fit their cells');
// Try a round trip at the minimum card width, where the monthly map has room to scroll.
await p.setViewportSize({width:1440,height:1000});
await p.waitForFunction(()=>document.querySelector('[data-process-map]').offsetWidth===1182);
assert.equal(await p.locator('.process-month-tick').last().getAttribute('data-process-month'),'2030-03');
const compactFit=await p.locator('.process-timeline-scroll').evaluate(scroll=>({
 scroll:scroll.scrollWidth,client:scroll.clientWidth,scheduleEnd:scroll.querySelector('.process-month-tick:last-child').getBoundingClientRect().right
}));
assert.ok(compactFit.scroll<=compactFit.client+1);
assert.ok(compactFit.scheduleEnd<=1440);
await checkMonthLines();
const zoomRoundTrip=await p.evaluate(async()=>{
 const current=()=>document.querySelector('.process-timeline-scroll');
 const width=()=>current().querySelector('table').getBoundingClientRect().width;
 const scale=()=>parseFloat(current().style.getPropertyValue('--process-day-width'));
 const center=start=>{
  const scroll=current(),label=scroll.querySelector('.permit-timeline-corner').offsetWidth;
  return Date.parse(start+'T00:00:00Z')/86400000+(scroll.scrollLeft+(scroll.clientWidth-label)/2)/scale();
 };
 const startMonth=current().querySelector('[data-process-month]').dataset.processMonth+'-01';
 current().scrollLeft=0;
 const before=width(),anchor=center(startMonth);
 const sample=async unit=>{
  document.querySelector(`[data-action="process-map-zoom"][data-unit="${unit}"]`).click();
  const widths=[];
  const began=performance.now();
  while(performance.now()-began<330){
   await new Promise(requestAnimationFrame);
   widths.push(width());
  }
  return widths;
 };
 const growing=await sample('week'),weekly=width();
 const weekStartOffset=current().scrollLeft;
 const shrinking=await sample('month');
 return {before,weekly,width:width(),growing,shrinking,initial:anchor,weekStartOffset,final:center(startMonth),monthScroll:current().scrollLeft};
});
assert.ok(zoomRoundTrip.weekly>zoomRoundTrip.before*4,'the weekly timeline is wider');
assert.ok(zoomRoundTrip.growing.some(w=>w>zoomRoundTrip.before+16&&w<zoomRoundTrip.weekly-16));
assert.ok(zoomRoundTrip.shrinking.some(w=>w>zoomRoundTrip.before+16&&w<zoomRoundTrip.weekly-16));
assert.ok(Math.abs(zoomRoundTrip.width-zoomRoundTrip.before)<1);
assert.equal(zoomRoundTrip.weekStartOffset,0);
assert.equal(zoomRoundTrip.monthScroll,0);
assert.ok(Math.abs(zoomRoundTrip.final-zoomRoundTrip.initial)<2);
await p.emulateMedia({reducedMotion:'reduce'});
await p.setViewportSize({width:1000,height:1000});
await p.waitForFunction(()=>document.querySelector('[data-process-map]').offsetWidth===742);
const narrowFit=await p.locator('.process-timeline-scroll').evaluate(scroll=>{
 const end=scroll.querySelector('.process-month-tick:last-child').getBoundingClientRect().right;
 return {end,scrollWidth:scroll.scrollWidth,clientWidth:scroll.clientWidth};
});
assert.ok(narrowFit.end<1000&&narrowFit.scrollWidth<=narrowFit.clientWidth+1);
await checkMonthLines();
await p.setViewportSize({width:500,height:900});
await p.waitForFunction(()=>{
 const scroll=document.querySelector('.process-timeline-scroll');
 return scroll.scrollWidth<=scroll.clientWidth+1
  &&scroll.querySelector('.process-month-tick:last-child').getBoundingClientRect().right<=innerWidth;
});
await p.setViewportSize({width:1440,height:1000});
await p.waitForFunction(()=>document.querySelector('[data-process-map]').offsetWidth===1182);

await today.click();
await p.waitForFunction(()=>getComputedStyle(document.querySelector('.process-today-head')).visibility==='visible');
await checkTodayStyle();
await expand.click();assert.equal(await expand.innerText(),'줄여보기');
await checkAllRows();
await checkParentBars(true);
await checkTrackStyles();
const permits=await p.evaluate(()=>App.current().permits.filter(row=>!row.deletedAt&&row.active!==false));
const rowFor=permit=>panel.locator(`[data-process-item="${permit.id}"]`);
async function checkDateSymbols(startDay,records){
 const samples=await panel.locator('tbody .permit-timeline-event').evaluateAll((points,firstDay)=>points.map(point=>{
  const symbol=point.querySelector('.permit-timeline-symbol'),css=getComputedStyle(symbol);
  const track=point.closest('.permit-timeline-track').getBoundingClientRect(),circle=symbol.getBoundingClientRect();
  const count=Number(point.closest('.process-timeline-scroll').dataset.processDays);
  const date=point.dataset.permitEventDate||point.getAttribute('aria-label').match(/\d{4}\.\d{2}\.\d{2}/)?.[0].replaceAll('.','-');
  const day=Date.parse(date+'T00:00:00Z')/86400000;
  const tail=getComputedStyle(point,'::before'),hit=point.getBoundingClientRect();
  return {
   id:point.dataset.id,group:point.closest('tr').dataset.processItemGroup,actual:point.classList.contains('actual'),
   awaiting:point.classList.contains('process-awaiting-approval'),name:point.getAttribute('aria-label'),
   shape:[css.borderRadius,circle.width,circle.height],fill:css.backgroundColor,border:css.borderTopStyle,
   hit:[hit.width,hit.height],centerError:Math.abs(circle.left+circle.width/2-track.left-(day-firstDay+0.5)*track.width/count),
   overflow:[css.overflowX,getComputedStyle(point).overflowX],tail:[tail.content,tail.width,tail.backgroundImage,tail.pointerEvents,hit.left+parseFloat(tail.left)-circle.left,tail.height,hit.top+parseFloat(tail.top)-circle.top,tail.borderTopLeftRadius]
  };
 }),startDay);
 assert.ok(samples.length);
 for(const sample of samples){
  const permit=sample.group==='permits'&&records.find(record=>record.id===sample.id);
  const awaiting=Boolean(permit&&permit.application&&!permit.approval&&sample.actual);
  assert.equal(sample.awaiting,awaiting,sample.name);
  assert.equal(sample.name.includes('승인 대기'),awaiting);
  assert.deepEqual(sample.shape,['50%',14,14]);
  assert.deepEqual(sample.hit,[24,24]);
  assert.ok(sample.centerError<0.1,'날짜 점 중심 오차 '+sample.centerError+'px');
  if(awaiting){
   assert.equal(sample.border,'dashed');
   assert.deepEqual(sample.overflow,['visible','visible'],'승인 대기 꼬리가 원이나 버튼 경계에서 잘리면 안 됩니다.');
   assert.equal(sample.tail[1],'30px');
   assert.match(sample.tail[2],/linear-gradient\(to right, rgba\(41, 57, 130, 0.18\) 14px, rgba\(0, 0, 0, 0\)\)/);
   assert.equal(sample.tail[3],'none');
   assert.ok(Math.abs(sample.tail[4])<0.02);
   assert.deepEqual(sample.tail.slice(5),['14px',0,'7px']);
  }else{
   assert.equal(sample.fill,sample.actual?'rgb(41, 57, 130)':'rgb(104, 169, 203)');
   assert.equal(sample.tail[0],'none');
  }
 }
}
async function checkPermitDates(unit){
 const startDay=await panel.locator('.process-timeline-scroll').evaluate(scroll=>{
  const project=App.current(),groups=App.processMap.groups(project);
  return App.processMap.axisForGroups(groups,scroll.dataset.permitTimeAxis).startDay;
 });
 const label=value=>{
  if(unit==='month')return value.slice(2,7).replace('-','.');
  const day=Date.parse(value+'T00:00:00Z')/86400000;
  return (Math.floor((day-startDay)/7)+1)+'W';
 };
 for(const permit of permits){
  const row=rowFor(permit),dates=[];
  for(const [kind,start,end] of [['planned',permit.plannedApplication,permit.expected],['actual',permit.application,permit.approval]]){
   const entered=[start,end].filter(Boolean);
   dates.push(...entered);
   const hasSpan=entered.length===2&&start<=end;
   assert.equal(await row.locator('.permit-timeline-period.'+kind).count(),Number(hasSpan),permit.name+' '+kind);
   const points=await row.locator('.permit-timeline-event.'+kind).evaluateAll(nodes=>nodes.map(node=>node.dataset.permitEventDate));
   assert.deepEqual(points,hasSpan?[]:entered,permit.name+' '+kind+' 날짜');
  }
  const limits=dates.sort().map(label);
  const range=limits.length?[...new Set([limits[0],limits.at(-1)])].join(' ~ '):'일정 미입력';
  assert.equal(await row.locator('.process-item-period').textContent(),range,permit.name+' 왼쪽 기간');
 }
 assert.equal(await panel.locator('[data-process-item-group="permits"] [data-permit-event-source="result"],[data-process-item-group="permits"] [data-permit-event-source="round"]').count(),0);
 await checkDateSymbols(startDay,permits);
 // Use an in-memory record to cover legacy approval-only and incomplete planned dates.
 const original=permits.find(record=>record.plannedApplication&&record.expected&&record.application&&!record.approval);
 const row=rowFor(original);
 const setRecord=record=>p.evaluate(value=>{
  const records=App.current().permits;
  records[records.findIndex(item=>item.id===value.id)]=value;
  App.render();
 },record);
 try{
  const approved={...original,approval:original.expected};
  await setRecord(approved);
  assert.equal(await row.locator('.permit-timeline-period.actual').count(),1);
  assert.equal(await row.locator('.permit-timeline-event.actual').count(),0);
  const partial={...approved,expected:'',application:''};
  await setRecord(partial);
  assert.equal(await row.locator('.permit-timeline-event').count(),2);
  await checkDateSymbols(startDay,permits.map(record=>record.id===partial.id?partial:record));
  await setRecord({...original,application:''});
  assert.equal(await row.locator('.permit-timeline-event.actual,.permit-timeline-period.actual').count(),0);
 }finally{await setRecord(original);}
}
await checkPermitDates('month');
const pending=permits.find(row=>row.application&&!row.approval);
assert.ok(pending,'실제 신청만 입력된 인허가');
await rowFor(pending).locator('.permit-timeline-event.actual').click();
await p.locator('#app-dialog[open] [data-permit-detail-id]').waitFor();
await p.keyboard.press('Escape');
await p.locator('[data-tab="construction"]').click();
const schedule=permits.find(row=>row.plannedApplication&&row.expected&&row.application&&row.approval);
assert.ok(schedule,'계획 및 실제 기간이 모두 등록된 인허가');
const dates=keys=>keys.map(key=>schedule[key].replaceAll('-','.'));
const permitRow=panel.locator(`[data-process-item="${schedule.id}"]`);
const [plannedStart,plannedEnd,actualStart,actualEnd]=dates(['plannedApplication','expected','application','approval']);
const comparison=[['신청',plannedStart,actualStart],['승인',plannedEnd,actualEnd]];
assert.equal(await panel.locator('tbody tr[data-process-group],tbody tr[data-process-item]').count(),await panel.locator('tbody tr[data-process-tip][data-tip]').count());
assert.equal(await panel.locator('tbody tr [data-process-tip],tbody tr [data-tip]').count(),0,'행에 하나의 말풍선만 등록');
await checkMapTip(permitRow.locator('.process-item-title'),schedule.name,comparison,{keyboard:true});
await checkMapTip(permitRow.locator('.permit-timeline-period.planned'),schedule.name,comparison);
await checkMapTip(permitRow.locator('.permit-timeline-period.actual'),schedule.name,comparison);
const scheduled=await p.evaluate(()=>App.current().processScheduleItems.filter(row=>!row.deletedAt&&row.active!==false));
const formatted=value=>value?value.replaceAll('-','.'): '—';
async function checkWorkVariances(){
 const design=scheduled.find(record=>record.group==='design');
 const construction=scheduled.find(record=>record.group==='construction');
 const fixture=[
  {...design,plannedStart:'2028-02-29',actualStart:'2028-02-28',plannedEnd:'2028-03-10',actualEnd:'2028-03-12'},
  {...construction,plannedStart:'',actualStart:'2027-04-11',plannedEnd:'2027-05-19',actualEnd:'2027-05-19'}
 ];
 async function show(entries){
  await p.evaluate(entries=>{
   const project=App.current();
   for(const entry of entries){
    const index=project.processScheduleItems.findIndex(item=>item.id===entry.id);
    project.processScheduleItems[index]=entry;
   }
   App.render();
  },entries);
 }
 await show(fixture);
 try{
  await checkMapTip(rowFor(design).locator('.process-item-title'),design.name,[
   ['시작','2028.02.29','2028.02.28'],['완료','2028.03.10','2028.03.12']
  ]);
  await checkMapTip(rowFor(construction).locator('.process-item-title'),construction.name,[
   ['시작','—','2027.04.11'],['완료','2027.05.19','2027.05.19']
  ]);
  const designRows=[fixture[0],...scheduled.filter(record=>record.group==='design'&&record.id!==design.id)];
  const extent=(from,to)=>designRows.flatMap(record=>[record[from],record[to]]).filter(Boolean).sort();
  const plans=extent('plannedStart','plannedEnd'),actuals=extent('actualStart','actualEnd');
  await checkMapTip(panel.locator('[data-process-group="design"] .process-group-toggle'),'설계',[
   ['시작',formatted(plans[0]),formatted(actuals[0])],['종료',formatted(plans.at(-1)),formatted(actuals.at(-1))]
  ]);
 }finally{await show([design,construction]);}
}
await checkWorkVariances();
await checkMapTip(rowFor(pending).locator('.permit-timeline-event.actual'),pending.name,[
 ['신청',formatted(pending.plannedApplication),formatted(pending.application)],['승인',formatted(pending.expected),'—']
]);
for(const group of ['design','construction']){
 const item=scheduled.find(record=>record.group===group);
 const row=panel.locator(`[data-process-item="${item.id}"]`);
 await checkMapTip(row.locator('.permit-timeline-name'),item.name,[
  ['시작',formatted(item.plannedStart),formatted(item.actualStart)],
  ['완료',formatted(item.plannedEnd),formatted(item.actualEnd)]
 ]);
}
// Use an in-memory schedule name longer than the available left column.
const longItem=scheduled.find(record=>record.group==='design');
const longName='기본설계 및 인허가 협의에 따른 업무시설과 공용시설의 층별 평면 검토 및 설계도서 변경사항 확인';
async function renameExample(name){
 await p.evaluate(({id,name})=>{
  App.current().processScheduleItems.find(record=>record.id===id).name=name;
  App.render();
 },{id:longItem.id,name});
}
await renameExample(longName);
try{
 const title=panel.locator(`[data-process-item="${longItem.id}"] .process-item-title`);
 assert.equal(await title.textContent(),longName);
 await checkWrappedText(title);
 await checkMapTip(title,longName,[
  ['시작',formatted(longItem.plannedStart),formatted(longItem.actualStart)],
  ['완료',formatted(longItem.plannedEnd),formatted(longItem.actualEnd)]
 ],{wrappedTitle:true});
}finally{await renameExample(longItem.name);}
const missing=permits.find(record=>!record.application&&!record.approval);
await checkMapTip(rowFor(missing).locator('.permit-timeline-canvas'),missing.name,[
 ['신청',formatted(missing.plannedApplication),'—'],['승인',formatted(missing.expected),'—']
]);
await permitRow.locator('.permit-timeline-period.planned').click();
await p.locator('#app-dialog[open] [data-permit-detail-id]').waitFor();
await p.keyboard.press('Escape');
await p.locator('[data-tab="construction"]').click();
await p.locator('#app-dialog').waitFor({state:'hidden'});
assert.equal(await permitGroup.locator('.process-group-toggle').getAttribute('aria-expanded'),'true');
const permitPlanDates=permits.flatMap(record=>[record.plannedApplication,record.expected]).filter(Boolean).sort();
const groupComparison=[['시작',formatted(permitPlanDates[0]),'—'],['종료',formatted(permitPlanDates.at(-1)),'—']];
await checkMapTip(permitGroup.locator('.permit-timeline-period.planned'),'인허가',groupComparison);
await checkMapTip(permitGroup.locator('.process-group-toggle'),'인허가',groupComparison,{keyboard:true});
assert.ok(await p.locator('.process-timeline-scroll').evaluate(scroll=>scroll.scrollWidth<=scroll.clientWidth+1));
await checkMonthLines();
await week.click();assert.equal(await week.getAttribute('aria-pressed'),'true');
await checkAllRows();
await checkTrackStyles();
await checkPermitDates('week');
await checkVerticalLines('.permit-timeline-line,[data-process-month-line]');
const weekGrid=await panel.evaluate(map=>{
 const cell=map.querySelector('.permit-timeline-canvas');
 const lines=(root,selector)=>[...root.querySelectorAll(selector)].map(el=>{
  const {left,width}=el.getBoundingClientRect();
  return {left,width,color:getComputedStyle(el).backgroundColor};
 });
 return ['.permit-timeline-line','.process-month-rule'].map(selector=>({
  header:lines(map.querySelector('thead tr:nth-child(2)'),selector),body:lines(cell,selector)
 }));
});
for(const [index,{header,body}] of weekGrid.entries()){
 assert.ok(body.length>0);
 assert.equal(header.length,body.length);
 body.forEach((line,i)=>{
  for(const drawn of [line,header[i]]){
   assert.equal(drawn.color,index?'rgba(0, 0, 0, 0.21)':'rgba(0, 0, 0, 0.14)');
   assert.equal(drawn.width,index?1:0.5);
  }
  assert.ok(Math.abs(line.left-header[i].left)<0.1);
 });
}
assert.ok(weekGrid[0].body.every(week=>weekGrid[1].body.every(month=>Math.abs(month.left-week.left)>0.1)));
await checkMapTip(permitRow.locator('.permit-timeline-period.planned'),schedule.name,comparison);
await checkWorkVariances();
await expand.click();assert.equal(await expand.innerText(),'펼쳐보기');
await p.setViewportSize({width:1900,height:1000});
await p.waitForFunction(()=>document.querySelector('[data-process-map]').offsetWidth===1490);
const toggle=p.locator('[data-process-group="design"] .process-group-toggle');await toggle.focus();await p.keyboard.press('Enter');assert.equal(await toggle.getAttribute('aria-expanded'),'true');
const style=await p.evaluate(()=>{const get=e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return{font:c.fontSize,weight:c.fontWeight,line:c.lineHeight,left:r.left,top:r.top,width:r.width,height:r.height}};const g=document.querySelector('[data-process-group="design"]'),i=document.querySelector('[data-process-item]');return{arrow:get(g.querySelector('.process-chevron')),group:get(g.querySelector('.process-group-title')),groupSub:get(g.querySelector('.process-label-secondary')),item:get(i.querySelector('.process-item-title')),dot:get(i.querySelector('.process-item-dot')),arrowBorder:getComputedStyle(g.querySelector('.process-chevron')).borderTopWidth,status:get(i.querySelector('.process-item-status')),period:get(i.querySelector('.process-item-period')),groupIndent:getComputedStyle(g.querySelector('.process-label-content')).paddingLeft,itemIndent:getComputedStyle(i.querySelector('.process-label-content')).paddingLeft};});
const bulletGaps=await panel.locator('.process-item-dot').evaluateAll(dots=>dots.map(dot=>{
 const glyph=document.createRange();
 glyph.selectNodeContents(dot);
 return dot.nextElementSibling.getBoundingClientRect().left-glyph.getBoundingClientRect().right;
}));
assert.ok(bulletGaps.length && bulletGaps.every(gap=>Math.abs(gap-4)<0.1),JSON.stringify(bulletGaps));
assert.equal(style.arrow.font,'8px');assert.equal(style.arrow.width,14);assert.equal(style.arrow.height,14);assert.equal(style.arrowBorder,'1px');assert.equal(style.group.left-style.arrow.left-style.arrow.width,6);assert.equal(style.dot.font,'11px');assert.equal(style.item.left-style.dot.left-style.dot.width,2);assert.equal(style.group.font,'14px');assert.equal(style.group.weight,'700');assert.equal(style.item.font,'14px');assert.equal(style.item.weight,'500');assert.equal(style.groupSub.font,'11px');assert.equal(style.groupSub.line,'16.5px');assert.equal(style.period.width,108);assert.equal(style.period.font,'11px');assert.equal(style.status.font,'10px');assert.equal(style.groupIndent,'0px');assert.equal(style.itemIndent,'18px');assert(Math.abs(style.group.left-(style.groupSub.left+20))<1);assert(Math.abs((style.item.top+style.item.height/2)-(style.status.top+style.status.height/2))<1,JSON.stringify({title:style.item,badge:style.status}));
await p.locator('[data-process-item] .process-item-title').first().click();await p.locator('#app-dialog[open] [data-process-record-detail]').waitFor();await p.keyboard.press('Escape');await p.locator('[data-tab="construction"]').click();
assert.equal(await toggle.getAttribute('aria-expanded'),'true');await p.locator('[data-action="process-map-all"]').click();await checkAllRows();const geometry=await p.evaluate(()=>{const panel=document.querySelector('[data-process-map]'),scroll=panel.querySelector('.process-timeline-scroll'),row=panel.querySelector('[data-process-item]'),c=e=>getComputedStyle(e);return{radius:c(panel).borderRadius,pad:c(panel.querySelector('.panel-body')).padding,scrollRadius:c(scroll).borderRadius,maxHeight:c(scroll).maxHeight,header:[...panel.querySelectorAll('thead tr')].map(e=>e.offsetHeight),label:row.firstElementChild.offsetWidth,bar:c(panel.querySelector('.permit-timeline-period>span')).height,point:c(panel.querySelector('.permit-timeline-symbol')).width,headPad:c(panel.querySelector('.panel-header')).padding,tool:c(panel.querySelector('.process-map-controls > button')).height,bg:[...row.children].map(e=>c(e).backgroundColor)};});
assert.equal(geometry.radius,'32px');assert.equal(geometry.pad,'0px');assert.equal(geometry.scrollRadius,'0px');assert.equal(geometry.maxHeight,'750px');assert.deepEqual(geometry.header,[30,28]);assert.equal(geometry.label,410);assert.equal(geometry.bar,'12px');assert.equal(geometry.point,'14px');assert.equal(geometry.headPad,'10px 18px');assert.equal(geometry.tool,'34px');assert.equal(geometry.bg[0],geometry.bg[1]);
const calendar=await p.evaluate(()=>{const panel=document.querySelector('[data-process-map]'),owner=document.getElementById('content').parentElement,r=panel.getBoundingClientRect(),o=owner.getBoundingClientRect(),months=[...panel.querySelectorAll('[data-process-month]')],lines=[...panel.querySelector('.permit-timeline-canvas').querySelectorAll('[data-process-month-line]')];return{left:r.left-o.left,right:o.right-r.right,head:panel.querySelector('.panel-header').offsetHeight,other:document.querySelector('#content .panel>.panel-header').offsetHeight,labels:months.map(e=>e.textContent),lineCount:lines.length,monthCount:months.length,headerGap:panel.querySelector('.permit-timeline-week').getBoundingClientRect().top-months[0].getBoundingClientRect().bottom,offsets:lines.map((e,i)=>Math.abs(e.getBoundingClientRect().left-months[i+1].getBoundingClientRect().left))};});assert.equal(calendar.left,100);assert.equal(calendar.right,100);assert.equal(calendar.head,calendar.other);assert.equal(calendar.headerGap,0);
const weekCell=await p.locator('.process-map-table .permit-timeline-week').first().evaluate(e=>{const a=e.getBoundingClientRect(),b=e.firstElementChild.getBoundingClientRect();return{width:a.width,center:Math.abs((a.top+a.bottom-b.top-b.bottom)/2)}});assert.equal(weekCell.width,32);assert(weekCell.center<1);
assert(calendar.labels.every(t=>/^\d{4}년 \d{1,2}월$/.test(t)));assert.equal(calendar.lineCount,calendar.monthCount-1);assert(calendar.offsets.every(x=>x<2));
await p.locator('[data-action="process-map-jump"][data-position="today"]').click();await p.waitForFunction(()=>getComputedStyle(document.querySelector('.process-today-head')).visibility==='visible');
await checkTodayStyle();
const marker=await p.locator('.process-today-head').evaluate(e=>({visible:getComputedStyle(e).visibility,height:e.firstElementChild.offsetHeight}));assert.equal(marker.visible,'visible');assert.equal(marker.height,24);
await p.locator('[data-process-group="design"] .process-chevron').scrollIntoViewIfNeeded();
await p.locator('[data-process-item] .process-item-period').last().click();await p.locator('#app-dialog[open]').waitFor();await p.keyboard.press('Escape');
await p.locator('[data-tab="construction"]').click();
await p.locator('[data-action="process-map-all"]').click();assert.equal(await p.locator('[data-process-item]').count(),0);assert.deepEqual(writes,[]);console.log(JSON.stringify({pass:true,style,geometry,writes}));}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
