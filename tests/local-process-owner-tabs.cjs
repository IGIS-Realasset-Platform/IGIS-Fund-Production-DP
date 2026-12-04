const assert = require('node:assert/strict');
const {mkdtemp, readFile, writeFile, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {PNG} = require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/pngjs');
const {chromium} = require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
 const {startPreview} = await import('../scripts/local-preview/server.mjs');
 const directory = await mkdtemp(join(tmpdir(),'idm-process-tabs-'));
 let server, browser;
 try {
  const seed=JSON.parse(await readFile('deployment/review-data/workspace.json','utf8'));
  const project=seed.projects.find(p=>p.id==='TEST-20261016-A');
  for(const group of ['design','construction']){
   project.processScheduleItems.push({id:'overdue-'+group,name:'검수용 지연 일정',group,status:'진행 중',
    plannedStart:'2025-09-01',plannedEnd:'2025-09-30',actualStart:'2025-09-02',actualEnd:'',detail:'기존 진행 내용',
    progressRecords:[
     {id:'old-info',date:'2025-10-05',content:'이전 진행 기록',actions:[{id:'done',content:'완료한 조치',completed:true}]},
     {id:'latest-info',date:'2025-10-10',content:'최신 검토 결과 '.repeat(12).trim(),actions:group==='design'?[{id:'todo',content:'검토 필요',completed:false}]:[]}
    ]});
  }
  await writeFile(join(directory,'original-workspace.json'),JSON.stringify(seed));
  server = await startPreview({port:0,directory});
  const origin = 'http://127.0.0.1:'+server.address().port;
  browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page = await browser.newPage({viewport:{width:1600,height:1000},reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => route.request().url().startsWith(origin+'/') ? route.continue() : route.abort());
  const badgeStyle=el=>{
   const style=getComputedStyle(el),tail=getComputedStyle(el,'::after');
   return [style.backgroundColor,style.color,style.borderRadius,style.padding,style.fontSize,style.fontWeight,style.lineHeight,tail.content,tail.width,tail.height,tail.transform];
  };
  await page.goto(origin+'/?screen=overview');
  const overviewStyle=await page.locator('.studio-timeline-current').evaluate(badgeStyle);
  await page.goto(origin+'/process/?project=TEST-20261016-A');
  await page.waitForFunction(() => typeof App!=='undefined' && App.processMap);
  await page.evaluate(() => App.go('permit','construction',App.current().id));
  const tab = key => page.locator('.subtabs [data-tab="'+key+'"]');
  const groups = () => page.locator('[data-process-map] [data-process-group]').evaluateAll(rows => rows.map(row => row.dataset.processGroup));
  const dialog = page.locator('#app-dialog[open]');
  const map = page.locator('[data-process-map]');
  const openGroup = async key => {
   const button = map.locator('[data-process-group="'+key+'"] .process-group-toggle');
   if (await button.getAttribute('aria-expanded') === 'false') await button.click();
  };
  assert.deepEqual(await page.locator('.subtabs [data-tab]').allTextContents(),
   ['전체공정','부지·토지계약','인허가·심의','설계·시공','분양·매각','개발업 등록']);
  assert.deepEqual(await groups(), ['permits','design','construction']);
  await tab('design-construction').click();
  const topCards=page.locator('[data-design-construction-workspace] > .panel > .panel-header h2');
  assert.deepEqual((await topCards.allTextContents()).slice(0,4),['공정 MAP','착공·준공 일정','설계 일정','시공 일정']);
  assert.equal(await page.locator('[data-construction-schedule]').count(),1);
  const dateWeights=()=>page.locator('.construction-schedule-table td:is([data-label="예정일"],[data-label="실제일"]) [data-construction-field]').evaluateAll(fields=>fields.map(field=>{
   const value=field.querySelector('.cell-editable')||field;
   return {date:value.textContent.trim(),weight:getComputedStyle(value).fontWeight};
  }));
  const checkDateWeights=async()=>{
   const entries=await dateWeights();
   assert.equal(entries.length,4);
   for(const {date,weight} of entries){
    if(/^\d{4}[-.]\d{2}[-.]\d{2}$/.test(date))assert.equal(weight,'700',date);
    else assert.ok(Number(weight)<700,date);
   }
  };
  await checkDateWeights();
  for(const group of ['design','construction']){
   const table=page.locator('[data-process-schedule="'+group+'"]');
   const row=table.locator('[data-process-record="overdue-'+group+'"]');
   const cells=row.locator('td');
   const actions=row.locator('.process-row-actions');
   await row.waitFor({state:'visible'});
   const layout=await page.evaluate(group=>{
    const tr=document.querySelector('[data-process-record="overdue-'+group+'"]');
    const tableWidth=tr.closest('table').getBoundingClientRect().width;
    return {
     fractions:[...tr.cells].map(td=>td.getBoundingClientRect().width/tableWidth),
     buttons:[...tr.querySelectorAll('.process-row-actions button')].map(el=>[getComputedStyle(el).fontSize,el.offsetHeight])
    };
   },group);
   assert.deepEqual(await table.locator('thead th').allTextContents(),['일정명','상태','시작 일정','완료 일정','담당자','진행내용','']);
   const dates=await row.locator('.process-schedule-dates > div').evaluateAll(lines=>lines.map(line=>[line.querySelector('dt').textContent,line.querySelector('dd').textContent.trim()]));
   assert.deepEqual(dates,[['계획시작일','25.09.01'],['실제시작일','25.09.02▲ 1일'],['계획완료일','25.09.30'],['실제완료일','—']]);
   assert.equal(await row.locator('.lp-date-delta.is-late').getAttribute('aria-label'),'계획보다 1일 늦음');
   assert.equal(await cells.nth(0).getByRole('button').getAttribute('data-action'),'process-item-open');
   assert.equal(await cells.nth(5).getByRole('button').getAttribute('data-action'),'process-item-open');
   assert.deepEqual(await actions.getByRole('button').allTextContents(),['삭제']);
   const fields=row.locator('[data-inline-entity="processScheduleField"]');
   assert.deepEqual(await fields.evaluateAll(cells=>cells.map(cell=>cell.dataset.inlineField)),['status','plannedStart','actualStart','plannedEnd','actualEnd','owner']);
   const latest=row.locator('.process-note-latest');
   assert.equal(await latest.innerText(),'최신 검토 결과 '.repeat(12).trim());
   assert.ok(await latest.evaluate(el=>el.scrollWidth>el.clientWidth&&getComputedStyle(el).textOverflow==='ellipsis'));
   assert.deepEqual(await row.locator('.process-note-count').allInnerTexts(),group==='design'?['미완료 조치 1건']:[]);
   await row.locator('.process-note-open').click();
   await dialog.locator('[data-process-record-detail="overdue-'+group+'"]').waitFor();
   await page.keyboard.press('Escape');
   await dialog.waitFor({state:'hidden'});
   assert.ok(layout.fractions[2]<0.18 && layout.fractions[3]<0.18 && layout.fractions[5]>0.25,JSON.stringify(layout));
   assert.deepEqual(layout.buttons,[['12px',26]]);
   const planned=row.locator('[data-inline-field="plannedStart"]');
   await planned.getByRole('button',{description:'계획시작일 수정'}).click();
   assert.equal(await planned.locator('input').inputValue(),'2025-09-01');
   await planned.locator('input').fill('2025-09-04');
   await page.keyboard.press('Escape');
   assert.equal(await planned.innerText(),'25.09.01');
   await planned.getByRole('button',{description:'계획시작일 수정'}).click();
   await planned.locator('input').fill('2025-09-02');
   await page.locator('[data-inline-command="save"]:visible').click();
   await page.waitForFunction(id=>App.current().processScheduleItems.find(row=>row.id===id).plannedStart==='2025-09-02','overdue-'+group);
   assert.equal(await row.locator('.lp-date-delta.is-same').innerText(),'계획대로');
  }
  await tab('construction').click();
  const counts=page.getByRole('region',{name:'인허가 진행중'}).locator('.construction-progress-values > div');
  for(const [label,color] of [['신청 후미승인','rgb(227, 36, 54)'],['미신청','rgb(103, 113, 129)']]){
   const value=counts.filter({hasText:label}).locator('.construction-metric-value');
   assert.equal(await value.evaluate(el=>getComputedStyle(el).color),color);
  }
  assert.equal(await page.locator('[data-process-schedule]').count(), 0);
  assert.equal(await map.locator('[data-action="process-order-move"]').count(), 0);
  for (const [key, scopedGroups] of [
   ['construction',['permits','design','construction']], ['permits',['permits']], ['design-construction',['design','construction']]
  ]) {
   await tab(key).click();
   assert.deepEqual(await groups(), scopedGroups);
   if(key==='permits')assert.deepEqual(await page.locator('[data-permit-workspace] [data-action="permit-layout"]').allTextContents(),['목록','검토의견 및 조치계획']);
   assert.equal(await map.getByRole('heading',{name:'공정 MAP',exact:true}).count(),1);
   for(const mode of ['month','week']){
    await map.locator('[data-action="process-map-zoom"][data-unit="'+mode+'"]').click();
    await map.getByRole('button',{name:'오늘',exact:true}).click();
    for(const group of scopedGroups.filter(group=>group!=='permits')){
     const overdue=map.locator('[data-process-item="overdue-'+group+'"]');
     assert.equal(await overdue.locator('.process-item-status.delayed').count(),1);
     assert.equal(await overdue.locator('.permit-timeline-period.planned.process-due-overrun').count(),1,group+' 지연 계획 막대');
    }
    const bars=await map.locator('.permit-timeline-period').evaluateAll(elements=>elements.map(bar=>{
     const fill=getComputedStyle(bar.firstElementChild),row=bar.closest('tr');
     return {
      shouldWarn:bar.classList.contains('planned')&&Boolean(row.querySelector('.process-item-status.delayed')),
      marked:bar.classList.contains('process-due-overrun'),outline:fill.outlineStyle,
      outlineColor:fill.outlineColor,shadow:fill.boxShadow
     };
    }));
    for(const bar of bars){
     assert.equal(bar.marked,bar.shouldWarn);
     if(bar.shouldWarn){
      assert.equal(bar.outline,'solid');
      assert.equal(bar.outlineColor,'rgb(181, 34, 53)');
      assert.match(bar.shadow,/rgba\(181, 34, 53, /);
     }else assert.doesNotMatch(bar.shadow,/rgba?\(181, 34, 53/);
    }
    const badge=map.locator('.process-today-head > span');
    await badge.waitFor({state:'visible'});
    assert.equal(await badge.textContent(),await page.evaluate(()=>'현재 · '+App.today.slice(5).replace('-','.')));
    assert.deepEqual(await badge.evaluate(badgeStyle),overviewStyle);
    const marker=await badge.evaluate(el=>{
     const panel=el.closest('[data-process-map]'),tag=el.getBoundingClientRect();
     const header=panel.querySelector('.process-axis-strip .permit-timeline-unit').getBoundingClientRect();
     const lines=[el.nextElementSibling,panel.querySelector('.process-today-line')];
     return {
      verticalOffset:tag.top+tag.height/2-header.top-header.height/2,
      color:getComputedStyle(el).backgroundColor,
      lines:lines.map(line=>{
       const rect=line.getBoundingClientRect();
       return {offset:rect.left+rect.width/2-tag.left-tag.width/2,width:rect.width,color:getComputedStyle(line).backgroundColor};
      })
     };
    });
    assert.ok(Math.abs(marker.verticalOffset)<0.6,JSON.stringify(marker));
    for(const line of marker.lines){
     assert.ok(Math.abs(line.offset)<0.6);
     assert.equal(line.width,3);
     assert.equal(line.color,marker.color);
    }
    // Sample just the line at the sticky header boundary, including both adjacent rows of pixels.
    await map.scrollIntoViewIfNeeded();
    const clip=await map.evaluate(panel=>{
     const line=panel.querySelector('.process-today-head > i').getBoundingClientRect();
     const header=panel.querySelector('thead tr:nth-child(2) .process-axis-cell').getBoundingClientRect();
     return {x:Math.floor(line.left+line.width/2),y:Math.floor(header.bottom)-3,width:1,height:7};
    });
    const strip=PNG.sync.read(await page.screenshot({clip}));
    const rgb=marker.color.match(/\d+/g).map(Number);
    for(let y=0;y<strip.height;y++){
     assert.deepEqual([...strip.data.subarray(y*4,y*4+3)],rgb,key+' '+mode+' 오늘선 머리글 경계 '+y);
    }
   }
   await map.locator('[data-action="process-map-zoom"][data-unit="month"]').click();
   const corner=map.locator('.permit-timeline-corner');
   assert.equal(await corner.innerText(),'공정단계 / 주제');
   assert.equal(await corner.evaluate(el=>getComputedStyle(el).color),'rgb(98, 107, 122)');
   assert.equal(await map.locator('.process-group-toggle[aria-expanded="true"]').count(),scopedGroups.length);
   assert.equal(await map.getByRole('button',{name:'줄여보기'}).count(),1);
  }
  await map.locator('[data-action="process-map-all"]').click();
  await tab('construction').click();
  assert.equal(await map.locator('.process-group-toggle[aria-expanded="true"]').count(),3);
  await tab('design-construction').click();
  assert.equal(await map.locator('[data-process-item]').count(),0);
  await map.locator('[data-action="process-map-all"]').click();
  const projectId = await page.evaluate(() => App.current().id);
  for (const [group, owner] of [['permits','permits'],['design','design-construction'],['construction','design-construction']]) {
   await tab('construction').click();
   await openGroup(group);
   const row = map.locator('[data-process-item-group="'+group+'"]:not([data-process-item="project-construction"])').first();
   const title = await row.locator('.process-item-title').innerText();
   await row.locator('.permit-timeline-period').first().click();
   await dialog.waitFor();
   assert.equal(await page.evaluate(() => App.ui.tabs.permit), owner);
   assert.equal(await page.evaluate(() => App.current().id), projectId);
   if (group === 'permits') assert.ok((await dialog.innerText()).includes(title));
   else assert.ok((await dialog.innerText()).includes(title));
   await page.keyboard.press('Escape');
   await dialog.waitFor({state:'hidden'});
   assert.deepEqual(await groups(), group === 'permits' ? ['permits'] : ['design','construction']);
  }
  const workUrl = page.url();
  assert.match(new URL(workUrl).pathname,/\/process\/design-construction\/$/);
  const tables = page.locator('[data-process-schedule]');
  assert.deepEqual(await tables.evaluateAll(nodes => nodes.map(el=>el.dataset.processSchedule)), ['design','construction']);
  assert.ok(await map.evaluate(el => !!(el.compareDocumentPosition(document.querySelector('[data-process-schedule]')) & Node.DOCUMENT_POSITION_FOLLOWING)));
  await page.reload();
  await map.waitFor();
  assert.deepEqual(await groups(), ['design','construction']);
  await page.locator('[data-action="process-item-add"][data-group="design"]').click();
  await dialog.locator('[name="name"]').fill('검수용 설계 일정');
  await dialog.locator('[name="plannedStart"]').fill('2027-04-01');
  await dialog.locator('[name="plannedEnd"]').fill('2027-05-01');
  await dialog.locator('button[type="submit"]').click();
  await dialog.waitFor({state:'hidden'});
  await openGroup('design');
  const added = map.getByRole('button',{name:'검수용 설계 일정',exact:true});
  assert.equal(await added.count(),1);
  const rowId = await added.getAttribute('data-id');
  await tab('construction').click();
  await openGroup('design');
  assert.equal(await added.getAttribute('data-id'),rowId);
  await added.click();
  assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'design-construction');
  assert.ok((await dialog.innerText()).includes('검수용 설계 일정'));
  const nameField=dialog.locator('[data-inline-field="name"]');
  await nameField.getByRole('button',{description:'일정명 수정'}).click();
  await nameField.locator('input').fill('검수용 설계 일정 수정');
  await page.locator('[data-inline-command="save"]:visible').click();
  await dialog.locator('[data-inline-field="name"][data-inline-value="검수용 설계 일정 수정"] [data-inline-command="edit"]').waitFor();
  await nameField.locator('input').waitFor({state:'detached'});
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.match(await tables.first().innerText(),/검수용 설계 일정 수정/);
  await tab('construction').click();
  await openGroup('design');
  assert.equal(await map.getByRole('button',{name:'검수용 설계 일정 수정',exact:true}).getAttribute('data-id'),rowId);
  await page.reload();
  await map.waitFor();
  assert.equal(await map.getByRole('button',{name:'검수용 설계 일정 수정',exact:true}).getAttribute('data-id'),rowId);
  // Save the official dates in the box; the overdue fixture starts before these dates.
  await tab('design-construction').click();
  const editOfficial=page.locator('.panel:has(> .panel-body > [data-construction-schedule]) [data-action="construction-input-open"]');
  await editOfficial.click();
  for(const [key,value] of Object.entries({plannedStart:'2026-01-10',plannedCompletion:'2029-02-01',revisedCompletion:'2031-05-16',actualStart:'2026-01-12',actualCompletion:''})){
   await dialog.locator('[name="construction__'+key+'"]').fill(value);
  }
  await dialog.locator('button[type="submit"]').click();
  await dialog.waitFor({state:'hidden'});
  const parent=map.locator('[data-process-group="construction"]');
  const persisted=await (await page.request.get(origin+'/api/workspace')).json();
  const persistedProject=persisted.state.projects.find(row=>row.id===project.id);
  const children=persistedProject.processScheduleItems.filter(row=>row.group==='construction'&&!row.deletedAt&&row.active!==false);
  const childCount=children.length;
  const official=map.locator('[data-process-item="project-construction"]');
  const expectedBounds=(keys,officialDates)=>{
   const dates=[...officialDates,...children.flatMap(row=>keys.map(key=>row[key]))].filter(Boolean).sort();
   return [dates[0],dates.at(-1)];
  };
  const [planFirst,planLast]=expectedBounds(['plannedStart','plannedEnd'],['2026-01-10','2031-05-16']);
  const [actualFirst,actualLast]=expectedBounds(['actualStart','actualEnd'],['2026-01-12']);
  const planPair=['착공','2026-01-10','2026-01-12'],endPair=['준공','2031-05-16',''];
  const comparison=async locator=>JSON.parse(await locator.getAttribute('data-process-tip')).comparison;
  for(const owner of ['construction','design-construction']){
   await tab(owner).click();
   await openGroup('construction');
   const mapChildren=map.locator('[data-process-item-group="construction"]');
   assert.equal(await mapChildren.count(),childCount+1);
   const visibleIds=await mapChildren.evaluateAll(rows=>rows.map(row=>row.dataset.processItem));
   const storedOrder=persistedProject.processScheduleOrder?.construction||[];
   const manualIndex=storedOrder.filter(id=>id==='project-construction'||children.some(row=>row.id===id)).indexOf('project-construction');
   const detailIds=visibleIds.filter(id=>id!=='project-construction');
   const boundary=detailIds.findIndex(id=>{
    const start=children.find(row=>row.id===id)?.plannedStart;
    return !start||start>='2026-01-10';
   });
   assert.equal(visibleIds.indexOf('project-construction'),manualIndex>=0?manualIndex:boundary>=0?boundary:detailIds.length);
   assert.equal(await official.locator('.process-item-title').innerText(),'착공 ~ 준공');
   assert.equal(await parent.locator('.process-label-secondary').innerText(),'일정 '+(childCount+1)+'건');
   assert.deepEqual(await comparison(official),[planPair,endPair]);
   assert.deepEqual(await comparison(parent),[['시작',planFirst,actualFirst],['종료',planLast,actualLast]]);
   assert.equal(await parent.locator('.permit-timeline-period.planned:not([data-action])').count(),1);
   assert.equal(await parent.locator('.permit-timeline-period.actual:not([data-action])').count(),1);
   assert.equal(await official.locator('.permit-timeline-event.actual').count(),1);
   if(owner==='construction'){
    const summary=page.locator('.process-summary-table tbody tr').filter({has:page.getByRole('rowheader',{name:'시공',exact:true})});
    assert.match(await summary.locator('td').first().innerText(),new RegExp('/'+childCount+' 완료$'));
   }
   await official.locator('.permit-timeline-event.actual').click();
   assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'design-construction');
   assert.equal(await dialog.locator('[name="construction__actualStart"]').inputValue(),'2026-01-12');
   await page.keyboard.press('Escape');
   await dialog.waitFor({state:'hidden'});
   assert.equal(await map.locator('.process-month-tick').last().getAttribute('data-process-month'),'2031-05');
  }
  await editOfficial.click();
  await dialog.locator('[name="construction__actualCompletion"]').fill('2026-12-01');
  await dialog.locator('button[type="submit"]').click();
  await dialog.waitFor({state:'hidden'});
  await page.reload();
  await parent.waitFor();
  await checkDateWeights();
  assert.match(await official.locator('.permit-timeline-period.actual').getAttribute('aria-label'),/2026[.]01[.]12.*2026[.]12[.]01/);
  // Isolate each kind within the same group: one planned end and one actual start.
  await page.evaluate(()=>{
   const p=App.current();
   p.processScheduleItems=p.processScheduleItems.filter(row=>row.group!=='construction');
   Object.assign(p.construction,{plannedStart:'',plannedCompletion:'2032-05-06',revisedCompletion:'',actualStart:'2026-01-12',actualCompletion:''});
   App.render();
  });
  for(const unit of ['month','week']){
   await map.locator('[data-action="process-map-zoom"][data-unit="'+unit+'"]').click();
   for(const [kind,date] of [['planned','2032-05-06'],['actual','2026-01-12']]){
    assert.equal(await parent.locator('.permit-timeline-period.'+kind).count(),0);
    const single=parent.locator('.permit-timeline-event.'+kind+'[role="img"]:not([data-action])');
    assert.equal(await single.count(),1);
    assert.ok((await single.getAttribute('aria-label')).includes(date.replaceAll('-','.')));
   }
  }
  assert.deepEqual(errors, []);
  console.log('PASS 전체공정과 담당 탭, 세 그룹 상세 연결, 직접 주소 복원, 일정 등록과 수정 동기화');
 } finally {
  await browser?.close();
  if(server) await new Promise(resolve=>server.close(resolve));
  await rm(directory,{recursive:true,force:true});
 }
})().catch(error => {console.error(error);process.exitCode=1;});
