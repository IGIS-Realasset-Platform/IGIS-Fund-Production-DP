const assert=require('node:assert/strict');
const {mkdtemp,readFile,writeFile,rm}=require('node:fs/promises');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async()=>{
 const {startPreview}=await import('../scripts/local-preview/server.mjs');
 const dir=await mkdtemp(join(tmpdir(),'idm-roster-check-'));
 let browser,server;
 try {
  const seed=JSON.parse(await readFile('deployment/review-data/workspace.json','utf8'));
  const project=seed.projects.find(p=>p.id==='TEST-20261016-A');
  const entity=seed.entities.find(e=>e.id===project.entityId);
  const rowFixture=(id,name)=>({id,name,company:'검수 법인',career:'기존 경력',qualification:'검수 자격',employmentStatus:'재직',registrationStatus:'등록 명단 반영',employmentStartDate:'2024-02-01',preEducationDate:'2024-05-10'});
  const old={...rowFixture('roster-old','교육 검수자'),sourceOrganization:'투자1그룹3파트'},recent={...rowFixture('roster-recent','연수 검수자'),recentTrainingDate:'2026-05-10',trainingDueDate:'2027-05-10'};
  const retired={...rowFixture('roster-retired','퇴사 검수자'),employmentStatus:'퇴사',employmentEndDate:'2026-05-30',deletedAt:'2026-05-30T00:00:00Z'};
  entity.professionalRecords=[old,recent,retired];
  await writeFile(join(dir,'original-workspace.json'),JSON.stringify(seed));
  server=await startPreview({port:0,directory:dir});
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  page.setDefaultTimeout(6000);
  await page.goto(origin+'/process/registration/?project='+project.id);
  const table=page.locator('table.registration-professional-table');
  await table.waitFor();
  assert.equal(await table.getByRole('button',{name:'수정',exact:true}).count(),0,'전문인력 표에 반복되는 수정 버튼');
  const history=page.locator('details.registration-professional-history');
  await history.locator('summary').click();
  for(const width of [1920,768,1440]){
   await page.setViewportSize({width,height:900});
   for(const action of ['legal-professional-retire','legal-professional-restore']){
    const button=page.locator('[data-action="'+action+'"]').first();
    const metrics=await button.evaluate(el=>{
     const cell=el.closest('td').getBoundingClientRect(),rect=el.getBoundingClientRect();
     return {extra:cell.width-rect.width,end:cell.right-rect.right};
    });
    assert.ok(metrics.extra<=20&&metrics.end<=10&&metrics.end>=0,action+' '+width+' '+JSON.stringify(metrics));
   }
  }
  await history.locator('summary').click();
  const dialog=page.locator('#app-dialog[open]'),detail=dialog.locator('[data-registration-professional]');
  const recordRow=id=>table.locator('tr').filter({has:page.locator('[data-action="legal-professional-detail"][data-id="'+id+'"]')});
  const field=(root,key)=>root.locator('[data-inline-field="'+key+'"]');
  const load=async()=> (await (await fetch(origin+'/api/workspace')).json()).state;
  const readRoster=async()=> (await load()).entities.find(e=>e.id===entity.id).professionalRecords;
  const readPerson=async id=>(await readRoster()).find(person=>person.id===id);
  const edit=async(root,key,keyboard=false)=>{
   const cell=field(root,key),button=cell.locator('.cell-value-trigger');
   assert.equal(await cell.locator('.cell-edit-trigger:not(.cell-value-trigger)').count(),0,key);
   if(keyboard){await button.focus();await button.press('Enter');}else await button.click();
   return cell.locator('[data-inline-control]');
  };
  const store=async control=>{
   const written=page.waitForResponse(r=>r.url()===origin+'/api/workspace'&&r.request().method()==='PUT');
   await control.press('Enter');
   assert.equal((await written).ok(),true);
   await page.evaluate(()=>App.cloudPersistence.wait());
  };
  const oldRow=recordRow(old.id),recentRow=recordRow(recent.id);
  assert.deepEqual((await table.locator('th').allInnerTexts()).slice(0,3),['이름','소속','소속회사']);
  assert.equal(await oldRow.locator('td').nth(2).innerText(),old.company);
  assert.equal(await oldRow.locator('td').nth(0).innerText(),old.name);
  assert.equal(await oldRow.locator('td').nth(1).innerText(),old.sourceOrganization);
  assert.equal(await recentRow.locator('td').nth(1).innerText(),'—');
  const keysFor=row=>row.locator('[data-inline-field]').evaluateAll(cells=>cells.map(cell=>cell.dataset.inlineField));
  assert.deepEqual(await keysFor(oldRow),['company','preEducationDate','trainingDueDate','employmentStatus']);
  assert.deepEqual(await keysFor(recentRow),['company','recentTrainingDate','trainingDueDate','employmentStatus']);
  assert.equal(await field(oldRow,'trainingDueDate').innerText(),'—');
  assert.equal(await page.locator('[data-action="legal-entity-edit"]').count(),1);
  assert.equal(await table.locator('[data-action="legal-professional-retire"]').count(),2);
  assert.equal(await page.locator('[data-action="legal-professional-restore"]').count(),1);
  assert.equal(await page.locator('[data-action="legal-professional-add"]').count(),1);
  const oldControl=await edit(oldRow,'preEducationDate',true);
  assert.equal(await oldControl.inputValue(),old.preEducationDate);
  await oldControl.fill('2024-06-10');
  await oldControl.press('Escape');
  assert.deepEqual(await readPerson(old.id),old);
  const recentDate=await edit(recentRow,'recentTrainingDate');
  await recentDate.fill('2026-05-13');
  await store(recentDate);
  const due=await edit(oldRow,'trainingDueDate');
  await due.fill('2027-05-13');
  await store(due);
  const status=await edit(oldRow,'employmentStatus');
  await status.selectOption('휴직');
  await store(status);
  await page.reload();
  assert.equal(await field(recentRow,'recentTrainingDate').innerText(),'2026.05.13');
  assert.equal(await field(oldRow,'trainingDueDate').innerText(),'2027.05.13');
  assert.equal(await field(oldRow,'employmentStatus').innerText(),'휴직');
  await oldRow.locator('[data-action="legal-professional-detail"]').click();
  for(const [key,val] of [['name','검수 이름 변경'],['name','검수 이름 재변경'],['company','검수 소속 변경'],['company','검수 소속 재변경']]){
   const input=await edit(detail,key);
   await input.fill(val);
   await store(input);
   assert.equal(await field(detail,key).innerText(),val);
  }
  const cleared=await edit(detail,'trainingDueDate');
  await cleared.fill('');
  await store(cleared);
  await page.keyboard.press('Escape');
  await page.reload();
  const after=await readPerson(old.id);
  assert.equal(after.name,'검수 이름 재변경');
  assert.equal(after.company,'검수 소속 재변경');
  assert.equal(await oldRow.locator('td').nth(2).innerText(),after.company);
  assert.equal(await oldRow.locator('td').nth(1).innerText(),old.sourceOrganization);
  assert.equal(after.trainingDueDate,'');
  assert.equal(after.employmentStatus,'휴직');
  assert.equal(after.preEducationDate,old.preEducationDate);
  assert.equal(await field(oldRow,'trainingDueDate').innerText(),'—');
  assert.equal((await readPerson(recent.id)).recentTrainingDate,'2026-05-13');
  assert.equal((await readPerson(recent.id)).preEducationDate,recent.preEducationDate);
  assert.deepEqual(await readPerson(retired.id),retired);
  assert.equal((await readRoster()).length,3);
  await page.locator('[data-action="legal-entity-edit"]').click();
  await dialog.locator('input[name=office]').waitFor();
  await page.keyboard.press('Escape');
  await page.reload();
  const office=page.locator('[data-inline-entity="registrationEntity"][data-inline-field="office"]');
  const officeBefore=await office.getAttribute('data-inline-value');
  await office.locator('.cell-value-trigger').click();
  await office.locator('[data-inline-control]').fill('등록정보 검수용 사무실');
  await office.locator('[data-inline-control]').press('Escape');
  assert.equal(await office.getAttribute('data-inline-value'),officeBefore);

  await page.route(origin+'/api/workspace',async route=>{
   assert.equal(route.request().method(),'GET');
   const response=await route.fetch(),envelope=await response.json();
   envelope.capabilities={...envelope.capabilities,manageAccess:false};
   envelope.projectRoles={...envelope.projectRoles,[project.id]:'viewer'};
   await route.fulfill({response,json:envelope});
  });
  await page.reload();await table.waitFor();
  assert.equal(await page.evaluate(()=>App.canEditProject(App.current().id)),false);
  assert.equal(await table.locator('th').count(),6);
  assert.equal(await history.locator('th').count(),2);
  assert.equal(await table.locator('[data-inline-command], [data-action="legal-professional-retire"]').count(),0);
  assert.equal(await page.locator('[data-action="legal-entity-edit"],[data-action="legal-professional-restore"]').count(),0);
  await oldRow.locator('[data-action="legal-professional-detail"]').click();
  await detail.waitFor();
  assert.ok((await detail.innerText()).includes(after.name));
  assert.equal(await detail.locator('[data-inline-command],input,select,textarea').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS 개발업 등록 명단 직접 편집, 두 교육일 분기·빈값, 연속 저장·재조회, 일괄 수정과 읽기 전용');
 }finally{
  await browser?.close();
  if(server)await new Promise(resolve=>server.close(resolve));
  await rm(dir,{force:true,recursive:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1});
