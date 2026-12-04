const assert = require('node:assert/strict');
const {mkdtemp, readFile, writeFile, rm} = require('node:fs/promises');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {chromium} = require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
 const {startPreview} = await import('../scripts/local-preview/server.mjs');
 const directory = await mkdtemp(join(tmpdir(),'idm-process-records-'));
 let server, browser;
 try {
  const seed = JSON.parse(await readFile('deployment/review-data/workspace.json','utf8'));
  const projectId = 'TEST-20261016-A';
  const project = seed.projects.find(project => project.id === projectId);
  const legacy = {id:'record-check-design',group:'design',name:'조경 실시설계',status:'진행 중',
   plannedStart:'2026-09-01',plannedEnd:'2026-12-31',actualStart:'2026-09-05',actualEnd:'',
   detail:'기존 외부 공간 계획 검토\n보행 동선 확인'};
  const sibling = {...legacy,id:'record-check-site',group:'construction',name:'조경 식재공사',actualStart:'2026-08-30',actualEnd:'2026-12-31',detail:'기존 시공 내용'};
  const unrecorded={id:'record-check-no-legacy',group:'construction',name:'전기 결선',status:'예정'};
  project.processScheduleItems.push(legacy,sibling,unrecorded);
  await writeFile(join(directory,'original-workspace.json'),JSON.stringify(seed));
  server = await startPreview({port:0,directory});
  const origin = 'http://127.0.0.1:'+server.address().port;
  const workspace = async () => (await (await fetch(origin+'/api/workspace')).json()).state;
  const readRow = async id => (await workspace()).projects.find(p=>p.id===projectId).processScheduleItems.find(row=>row.id===id);
  browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page = await browser.newPage({viewport:{width:1600,height:960},reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await page.goto(origin+'/process/design-construction/?project='+projectId);
  const row = page.locator('[data-process-record="'+legacy.id+'"]');
  const dialog = page.locator('#app-dialog[open]');
  const open = () => row.getByRole('button',{name:legacy.name,exact:true}).click();
  await row.waitFor();
  assert.equal(await row.getByRole('button',{name:legacy.name,exact:true}).count(),1,'일정명을 누르면 상세를 열 수 있어야 합니다.');
  const inlineField=(surface,key)=>surface.locator('[data-inline-entity="processScheduleField"][data-inline-field="'+key+'"]');
  const tableFields=['status','plannedStart','actualStart','plannedEnd','actualEnd'];
  for(const key of tableFields)assert.equal(await inlineField(row,key).count(),1,'본표 값 직접 편집 '+key);
  const detail = dialog.locator('[data-process-record-detail]');
  const recordCards = dialog.locator('[data-process-progress-record]');
  const button = (root,name) => root.getByRole('button',{name,exact:true});
  const mapBar = page.locator('[data-process-item="'+legacy.id+'"] .permit-timeline-period.planned');
  const initialBar = await mapBar.getAttribute('aria-label');
  async function save(){
   const response = page.waitForResponse(r=>r.url()===origin+'/api/workspace' && r.request().method()==='PUT');
   await dialog.locator('button[type=submit]').click();
   assert.equal((await response).ok(),true);
   await page.evaluate(()=>App.cloudPersistence.wait());
  }
  async function beginEdit(surface,key){
   const field=inlineField(surface,key);
   await field.locator('[data-inline-command="edit"]').click();
   const control=field.locator('[data-inline-control]');
   await control.waitFor();
   return control;
  }
  async function commitField(control,key='Enter'){
   const response=page.waitForResponse(r=>r.url()===origin+'/api/workspace'&&r.request().method()==='PUT');
   await control.press(key);
   assert.equal((await response).ok(),true);
   await page.evaluate(()=>App.cloudPersistence.wait());
  }
  async function checkBodyBox(element){
   const style=await element.evaluate(el=>{
    const computed=getComputedStyle(el);
    return {font:computed.fontSize,borders:['Top','Right','Bottom','Left'].map(edge=>computed['border'+edge+'Width'])};
   });
   assert.deepEqual(style,{font:'16px',borders:['1px','1px','1px','1px']});
  }
  async function addRecord(date,content){
   await dialog.locator('[data-action="process-record-add"]').click();
   await dialog.locator('[name=date]').fill(date);
   await dialog.locator('[name=content]').fill(content);
   await save();
   await detail.waitFor();
  }
  async function closeDetail(){
   await page.keyboard.press('Escape');
   await dialog.waitFor({state:'hidden'});
  }
  const siteRow=page.locator('[data-process-record="'+sibling.id+'"]');
  const pairs=row.locator('.process-schedule-dates'),siteDates=siteRow.locator('.process-schedule-dates');
  assert.deepEqual(await pairs.locator('dt').allTextContents(),['계획시작일','실제시작일','계획완료일','실제완료일']);
  assert.deepEqual(await pairs.first().locator('time').evaluateAll(nodes=>nodes.map(n=>n.dateTime)),[legacy.plannedStart,legacy.actualStart]);
  assert.match(await pairs.first().locator('.lp-date-delta.is-late').innerText(),/4일/);
  assert.equal(await pairs.last().locator('.lp-date-delta').count(),0);
  assert.match(await siteDates.first().locator('.lp-date-delta.is-early').innerText(),/2일/);
  assert.equal(await siteDates.last().locator('.lp-date-delta.is-same').innerText(),'계획대로');
  await open();
  await detail.waitFor();
  assert.ok((await dialog.innerText()).includes(legacy.detail));
  const legacyBox=detail.locator('.process-record-legacy');
  assert.equal(await inlineField(legacyBox,'detail').count(),1,'기존 진행내용 상자의 본문을 직접 편집');
  const legacyBody=legacyBox.locator('.process-legacy-body');
  const legacyTrigger=legacyBody.locator('[data-inline-command="edit"]');
  await checkBodyBox(legacyTrigger);
  assert.equal(await legacyTrigger.innerText(),legacy.detail);
  const canceledBody=await beginEdit(legacyBox,'detail');
  assert.equal(await canceledBody.evaluate(el=>el.tagName),'TEXTAREA');
  await checkBodyBox(canceledBody);
  assert.equal(await canceledBody.inputValue(),legacy.detail);
  await canceledBody.fill('저장하지 않을 변경');
  await canceledBody.press('Escape');
  assert.equal(await legacyTrigger.innerText(),legacy.detail);
  assert.deepEqual(await readRow(legacy.id),legacy,'조회·취소 뒤 기존 진행내용과 원장이 동일');
  const older = '조경 식재 수량 협의', latest = '배수 상세도 제출\n검토 후 추가 도면 요청';
  await addRecord('2026-12-03',latest);
  await addRecord('2026-12-01',older);
  assert.equal(await recordCards.count(),2,'기록일이 과거인 추가 기록도 보존되어야 합니다.');
  const rowsAfterRecords = await readRow(legacy.id);
  assert.equal(rowsAfterRecords.detail,legacy.detail);
  assert.deepEqual(rowsAfterRecords.progressRecords.map(record=>record.content).sort(),[older,latest].sort());
  assert.ok(rowsAfterRecords.progressRecords.every(record=>!record.actions?.length),'조치 없는 기록 저장');
  await closeDetail();
  assert.equal(await row.locator('.process-note-latest').textContent(),latest);
  assert.equal(await row.locator('.process-note-latest').evaluate(el=>getComputedStyle(el).whiteSpace),'nowrap');
  assert.ok(!(await row.innerText()).includes(older),'본표는 입력 순서와 관계없이 최신 기록일 내용을 표시해야 합니다.');
  assert.doesNotMatch(await row.innerText(),/미완료 조치/);
  await row.locator('.process-note-open').click();
  const recent = recordCards.filter({hasText:latest.split('\n')[0]});
  const task = '배수 레벨 재확인', owner = '검수 담당자', due = '2026-12-15', result = '변경 상세도 확인 완료';
  await recent.locator('[data-action="process-action-add"]').click();
  await dialog.locator('[name=content]').fill(task);
  await dialog.locator('[name=owner]').fill(owner);
  await dialog.locator('[name=dueDate]').fill(due);
  await save();
  await detail.waitFor();
  assert.match(await recent.innerText(),/검수 담당자/);
  assert.ok((await recent.innerText()).replaceAll('-','.').includes('2026.12.15'));
  await closeDetail();
  assert.match(await row.innerText(),/미완료 조치\s*1건/);
  await page.reload();
  await open();
  assert.equal(await recordCards.count(),2);
  assert.ok((await recent.innerText()).includes(task));
  const storedWithTask = await readRow(legacy.id);
  const pendingAction = storedWithTask.progressRecords.find(record=>record.content===latest).actions[0];
  assert.deepEqual([pendingAction.content,pendingAction.owner,pendingAction.dueDate],[task,owner,due]);
  await button(recent,'조치 수정').click();
  await dialog.locator('[name=result]').fill('저장하지 않을 내용');
  await page.keyboard.press('Escape');
  await dialog.locator('[data-action="draft-close"]').click();
  await detail.waitFor();
  assert.deepEqual(await readRow(legacy.id),storedWithTask);
  await button(recent,'조치 수정').click();
  await dialog.locator('[name=result]').fill(result);
  await dialog.locator('[name=completed]').selectOption('yes');
  await save();
  await detail.waitFor();
  assert.ok((await recent.innerText()).includes(result));
  await closeDetail();
  assert.doesNotMatch(await row.innerText(),/미완료 조치/);
  assert.equal(await mapBar.getAttribute('aria-label'),initialBar,'기록·조치는 일정 날짜와 독립적입니다.');
  const stored = await readRow(legacy.id);
  const finished = stored.progressRecords.find(record=>record.content===latest).actions[0];
  assert.equal(finished.result,result);
  assert.equal(finished.completed,true);
  for(const key of ['detail','status','plannedStart','plannedEnd','actualStart','actualEnd'])assert.equal(stored[key],legacy[key]);
  assert.equal(await row.locator('[data-action="process-item-edit"]').count(),0);
  const canceledEnd=await beginEdit(row,'plannedEnd');
  await canceledEnd.fill('2026-08-31');
  await canceledEnd.press('Enter');
  assert.match(await page.locator('#inline-input-error').innerText(),/완료일은 시작일보다 빠를 수 없습니다/);
  assert.equal(await canceledEnd.inputValue(),'2026-08-31');
  assert.deepEqual(await readRow(legacy.id),stored);
  await page.locator('[data-inline-command="cancel"]:visible').click();
  assert.deepEqual(await readRow(legacy.id),stored);
  const actualStart='2026-09-09',plannedEnd='2027-01-15',updatedName='조경 실시설계 검토';
  const start=await beginEdit(row,'actualStart');
  await start.fill(actualStart);
  await commitField(start);
  assert.match(await pairs.first().locator('.lp-date-delta.is-late').innerText(),/8일/);
  await mapBar.click();
  await detail.waitFor();
  assert.equal(await dialog.locator('[data-action="process-item-edit"]').count(),0);
  for(const key of ['name',...tableFields])assert.equal(await inlineField(detail,key).count(),1,'상세 값 직접 편집 '+key);
  const canceledName=await beginEdit(detail,'name');
  await canceledName.fill('취소할 일정명');
  await canceledName.press('Escape');
  assert.equal(await inlineField(detail,'name').innerText(),legacy.name);
  const name=await beginEdit(detail,'name');
  await name.fill(updatedName);
  await commitField(name);
  assert.equal(await inlineField(detail,'name').innerText(),updatedName);
  const end=await beginEdit(detail,'plannedEnd');
  await end.fill(plannedEnd);
  await commitField(end);
  assert.equal(await inlineField(detail,'plannedEnd').getAttribute('data-inline-value'),plannedEnd);
  const status=await beginEdit(detail,'status');
  await status.selectOption('보류');
  await commitField(status);
  assert.equal(await inlineField(detail,'name').innerText(),updatedName);
  assert.equal(await inlineField(detail,'status').innerText(),'보류');
  assert.equal(await recordCards.count(),2);
  assert.ok((await recent.innerText()).includes(result));
  await closeDetail();
  assert.deepEqual(await readRow(legacy.id),{...stored,name:updatedName,status:'보류',actualStart,plannedEnd});
  assert.match(await mapBar.getAttribute('aria-label'),/2027\.01\.15/);
  assert.equal(await inlineField(row,'status').innerText(),'보류');
  assert.deepEqual(await readRow(sibling.id),sibling);

  // A legacy body edit affects the stored body only. New dated entries keep precedence in the table.
  const beforeBody=await readRow(legacy.id),newBody='외부 공간 경계 확정\n보행 동선 수정';
  await button(row,updatedName).click();
  let bodyEditor=await beginEdit(legacyBox,'detail');
  await bodyEditor.fill(newBody);
  await commitField(bodyEditor,'Control+Enter');
  assert.equal(await legacyTrigger.innerText(),newBody);
  assert.deepEqual(await readRow(legacy.id),{...beforeBody,detail:newBody});
  await closeDetail();
  assert.equal(await row.locator('.process-note-latest').textContent(),latest);
  await page.reload();
  await button(row,updatedName).click();
  assert.equal(await legacyTrigger.innerText(),newBody);
  assert.equal(await recordCards.count(),2);
  assert.ok((await recent.innerText()).includes(result));
  await closeDetail();

  // A construction schedule without dated records uses the existing body as its table preview.
  const siteTitle=button(siteRow,sibling.name);
  await siteTitle.click();
  bodyEditor=await beginEdit(legacyBox,'detail');
  assert.equal(await bodyEditor.inputValue(),sibling.detail);
  await bodyEditor.fill('');
  await commitField(bodyEditor,'Control+Enter');
  assert.deepEqual(await readRow(sibling.id),{...sibling,detail:''});
  await closeDetail();
  assert.equal(await siteRow.locator('.process-note-latest').textContent(),'—');
  await page.reload();
  await siteTitle.click();
  bodyEditor=await beginEdit(legacyBox,'detail');
  assert.equal(await bodyEditor.inputValue(),'');
  await bodyEditor.fill('변경된 시공 내용');
  await commitField(bodyEditor,'Control+Enter');
  await closeDetail();
  assert.equal(await siteRow.locator('.process-note-latest').textContent(),'변경된 시공 내용');
  assert.deepEqual(await readRow(sibling.id),{...sibling,detail:'변경된 시공 내용'});
  const unrecordedRow=page.locator('[data-process-record="'+unrecorded.id+'"]');
  await button(unrecordedRow,unrecorded.name).click();
  await detail.waitFor();
  assert.equal(await legacyBox.count(),0);
  await closeDetail();
  assert.deepEqual(await readRow(unrecorded.id),unrecorded);

  // The server issues read-only capabilities for this browser context.
  await page.route(origin+'/api/workspace',async route=>{
   assert.equal(route.request().method(),'GET');
   const response=await route.fetch(), envelope=await response.json();
   envelope.capabilities={...envelope.capabilities,manageAccess:false};
   envelope.projectRoles={...envelope.projectRoles,[projectId]:'viewer'};
   await route.fulfill({response,json:envelope});
  });
  await page.reload();
  await row.waitFor();
  assert.equal(await page.evaluate(()=>App.canEditProject(App.current().id)),false);
  assert.equal(await row.locator('[data-inline-command="edit"]').count(),0);
  await button(row,updatedName).click();
  await detail.waitFor();
  assert.equal(await recordCards.count(),2);
  assert.ok((await recent.innerText()).includes(result));
  const readonlyBody=legacyBody.locator('.readonly-value');
  await checkBodyBox(readonlyBody);
  assert.equal(await readonlyBody.innerText(),newBody);
  assert.equal(await legacyBody.locator('button,textarea').count(),0);
  assert.equal(await dialog.locator('[data-inline-command="edit"]').count(),0);
  assert.equal(await dialog.getByRole('button',{name:/추가|수정|삭제/}).count(),0);
  await closeDetail();
  console.log('PASS 본표·상세 직접 편집, 날짜 오류·취소, 맵 연동, 기록·조치 보존, 새로고침·읽기 전용');
  assert.deepEqual(errors,[]);
 } finally {
  await browser?.close();
  if(server)await new Promise(resolve=>server.close(resolve));
  await rm(directory,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
