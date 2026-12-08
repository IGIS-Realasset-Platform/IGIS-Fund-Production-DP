const assert=require('node:assert/strict');
const {mkdtemp,copyFile,rm}=require('node:fs/promises');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async()=>{
 const {startPreview}=await import('../scripts/local-preview/server.mjs');
 const {pageRoutes}=await import('../scripts/local-preview/page-routes.js');
 const dir=await mkdtemp(join(tmpdir(),'idm-edit-controls-'));
 let server,browser;
 try{
  await copyFile('deployment/review-data/workspace.json',join(dir,'original-workspace.json'));
  server=await startPreview({port:0,directory:dir});
  const origin='http://127.0.0.1:'+server.address().port;
  const project='TEST-20261016-A';
  const shell=await (await fetch(origin+'/projects/')).text();
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page=await browser.newPage({viewport:{width:1600,height:960},reducedMotion:'reduce'});
  page.setDefaultTimeout(7000);
  const errors=[],writes=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==origin)return route.abort();
   if(!['GET','HEAD'].includes(req.method())){writes.push(u.pathname);return route.abort();}
   if(req.resourceType()==='document'&&pageRoutes.some(item=>u.pathname==='/'+item.path+'/'))return route.fulfill({contentType:'text/html; charset=utf-8',body:shell});
   return route.continue();
  });
  async function visit(path){
   const target=pageRoutes.find(row=>row.path===path);
   await page.goto(origin+'/'+path+'/'+(target.project?'?project='+project:''));
   await page.waitForFunction(({view,tab,layout})=>typeof App!=='undefined'&&App.state.projects.some(p=>p.id==='TEST-20261016-A')&&App.current()?.id==='TEST-20261016-A'&&App.ui.view===view&&(!tab||App.ui.tabs[view]===tab)&&(!layout||(App.ui.permitLayout||'list')===layout)&&!!document.querySelector('#content h1'),target);
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  }
  const content=page.locator('#content'),dialog=page.locator('#app-dialog[open]');
  const action=(root,id)=>root.locator('[data-action="'+id+'"]');
  const selector='tbody button';
  async function detached(root){
   return root.locator(selector).evaluateAll(items=>items.filter(el=>el.getClientRects().length&&/^(?:(?:확정조건|기록|조치|이름|분류) )?수정$/.test(el.textContent.trim())).map(el=>[el.dataset.action||el.dataset.inlineCommand,el.textContent.trim()]));
  }
  async function close(){await page.keyboard.press('Escape');}
  async function valueForm(root,selector){
   const trigger=root.locator(selector).first();
   assert.ok(await trigger.isVisible(),selector);
   const label=(await trigger.innerText()).trim();
   assert.ok(label&&!/(^수정$| 수정$)/.test(label),selector+' 값 자체로 편집: '+label);
   await trigger.focus();await trigger.press('Enter');
   await dialog.locator('input:not([type=hidden]),select,textarea').first().waitFor({state:'attached'});
   await close();
  }
  // Every registered URL is rendered with the same immutable local workspace.
  const violations=[];
  for(const route of pageRoutes){
   await visit(route.path);
   const found=await detached(content);
   if(found.length)violations.push([route.path,found]);
  }
  assert.equal(pageRoutes.length,28);
  assert.deepEqual(violations,[],'기본 화면의 항목별 독립 수정');
  await visit('documents');
  for(const type of ['contract','document']){
   const row=content.locator('[data-library-kind="'+type+'"]').first();
   const id=await row.getAttribute('data-library-id');
   await valueForm(row,'[data-action="'+type+'-edit"]');
   assert.equal(await row.getAttribute('data-library-id'),id);
   await action(row,type==='contract'?'contract-detail':'document-select').click();
   if(type==='contract'){
    await dialog.locator('.dp-contract-modal').waitFor();
    assert.deepEqual(await detached(dialog),[]);
    await close();
   }else{
    await dialog.locator('[data-action="document-edit"][data-id="'+id+'"]').waitFor();
    await action(dialog,'modal-close').first().click();
   }
  }
  const paidContractId=await page.evaluate(()=>App.current().contracts.find(c=>c.payments?.length&&c.certifications?.length&&c.obligations?.length)?.id);
  assert.ok(paidContractId,'지급·기성·확정조건이 있는 계약 검사 자료');
  await content.locator('[data-action="contract-detail"][data-id="'+paidContractId+'"]').click();
  await dialog.locator('[data-action="contract-detail-tab"][data-tab="payment"]').click();
  assert.deepEqual(await detached(dialog),[]);
  for(const key of ['payment-edit','certification-edit','confirmed-payment-edit']){
   await valueForm(dialog,'tbody [data-action="'+key+'"]');
   await dialog.locator('.dp-contract-modal').waitFor();
  }
  await close();
  await visit('overview');
  const issue=content.locator('.studio-issues .issue-summary').first();
  await valueForm(issue,'[data-action="issue-edit"]');
  assert.equal(await issue.getAttribute('aria-expanded'),'false');
  await issue.locator('td.issue-progress').click();
  assert.equal(await issue.getAttribute('aria-expanded'),'true');
  await action(content,'report-participant-input-open').click();
  await dialog.locator('[data-report-input-workspace]').waitFor();
  assert.deepEqual(await detached(dialog),[]);
  await valueForm(dialog,'[data-action="report-participant-edit"]');
  await dialog.locator('[data-report-input-workspace]').waitFor();
  await close();
  await visit('cost/detail');
  const cbs=content.locator('[data-inline-entity^="cbs"]:has([data-inline-command="edit"])').first();
  const identity=await cbs.evaluate(cell=>[cell.dataset.inlineEntity,cell.dataset.inlineId,cell.dataset.inlineField,cell.dataset.inlineValue]);
  const sameCell=content.locator('[data-inline-entity="'+identity[0]+'"][data-inline-id="'+identity[1]+'"][data-inline-field="'+identity[2]+'"]').first();
  await sameCell.locator('.cell-value-trigger').click();
  const amount=sameCell.locator('[data-inline-control]');
  await amount.waitFor();
  await amount.fill('12345');
  await amount.press('Escape');
  assert.equal(await sameCell.getAttribute('data-inline-value'),identity[3]);
  await visit('cost/benchmark');
  await valueForm(content,'tbody [data-action="benchmark-edit"]');
  await visit('financing');
  await valueForm(content,'tbody [data-action="financial-other-edit"]');
  await content.locator('[data-stage-action="details"]').click();
  const stage=content.locator('[data-stage-inline-edit]').first();
  assert.ok(!(await stage.innerText()).includes('수정'));
  await stage.click();
  await content.locator('[data-stage-editor] [data-stage-input="name"]').waitFor();
  await content.locator('[data-stage-cancel]').click();
  await visit('process/land');
  assert.equal(await content.getByRole('button',{name:'부지확보 수정',exact:true}).count(),1);
  await valueForm(content,'tbody [data-action="legal-edit"][data-type="parcel"]');
  await action(content,'studio-land-payments').click();
  await dialog.locator('.lp-payment-dialog').waitFor();
  assert.deepEqual(await detached(dialog),[]);
  await valueForm(dialog,'[data-action="studio-land-payment-edit"]');
  await dialog.locator('.lp-payment-dialog').waitFor();
  await close();
  await visit('process/sales');
  await valueForm(content,'tbody [data-action="legal-edit"][data-type="sale"]');
  await visit('process/design-construction');
  await valueForm(content,'tbody [data-action="construction-section-edit"]');
  await visit('process/registration');
  assert.equal(await content.getByRole('button',{name:'등록정보 수정',exact:true}).count(),1);
  await visit('reports');
  await content.getByRole('button',{name:'보고서 내용 수정',exact:true}).first().click();
  await content.locator('[data-report-editor-visible="true"]').waitFor();
  assert.deepEqual(await detached(content),[]);
  await valueForm(content,'tbody [data-action="report-progress-edit"]');
  // Read-only workspace retains access to details without offering mutation triggers.
  await page.route(origin+'/api/workspace',async route=>{
   const response=await route.fetch(),envelope=await response.json();
   envelope.capabilities={...envelope.capabilities,manageAccess:false};
   envelope.projectRoles=Object.fromEntries(Object.keys(envelope.projectRoles).map(id=>[id,'viewer']));
   await route.fulfill({response,json:envelope});
  });
  await visit('documents');
  assert.equal(await page.evaluate(()=>App.canEditProject(App.current().id)),false);
  assert.equal(await content.locator('tbody [data-action="contract-edit"],tbody [data-action="document-edit"]').count(),0);
  await action(content,'contract-detail').first().click();
  await dialog.locator('.dp-contract-modal').waitFor();
  assert.equal(await dialog.locator('[data-inline-command="edit"]').count(),0);
  await close();
  await content.locator('.library-title-text button[data-action="document-select"]').first().click();
  await dialog.locator('.document-version-row').first().waitFor();
  assert.equal(await dialog.locator('[data-action="document-edit"],[data-action="document-new-version"],[data-action="document-delete"]').count(),0);
  await close();
  await visit('overview');
  assert.equal(await action(content,'issue-edit').count(),0);
  await content.locator('.issue-summary .issue-progress').first().click();
  assert.equal(await content.locator('.issue-summary').first().getAttribute('aria-expanded'),'true');
  console.log('PASS 28개 기본 주소, 항목 값·상세·섹션 편집·취소·읽기 전용');
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
 }finally{
  await browser?.close();
  if(server)await new Promise(done=>server.close(done));
  await rm(dir,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1});
