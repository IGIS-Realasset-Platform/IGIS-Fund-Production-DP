const assert = require('node:assert/strict');
const {mkdtemp, readFile, writeFile, rm} = require('node:fs/promises');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
 const {startPreview} = await import('../scripts/local-preview/server.mjs');
 const directory = await mkdtemp(join(tmpdir(), 'idm-document-library-'));
 let server, browser;
 try {
  const seed = JSON.parse(await readFile('deployment/review-data/workspace.json', 'utf8'));
  const project = seed.projects[0], versions = [1, 2].map(revision => ({
   id:'doc-dialog-flow-'+revision, title:'이력 검수 문서 '+revision+'판', date:'2023-04-0'+revision,
   number:'D-'+revision, revision:String(revision), versionGroup:'document-dialog-flow', isCurrent:revision===2,
   category:'공문', status:'확정', issuer:'검수 발신처', recipient:'검수 수신처', related:'도면 검토', location:'프로젝트/설계/기술검토/'+('공동심의자료_'.repeat(20))+revision+'.pdf'
  }));
  project.documents.push(...versions);
  await writeFile(join(directory,'original-workspace.json'),JSON.stringify(seed));
  server = await startPreview({port:0,directory});
  const origin = 'http://127.0.0.1:'+server.address().port;
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page = await browser.newPage({viewport:{width:1440,height:780},reducedMotion:'reduce'});
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copiedPath=value;}}}));
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/') ? r.continue() : r.abort());
  page.setDefaultTimeout(5000);
  await page.goto(origin+'/documents/?project='+project.id);
  const table=page.locator('.library-table'), wrap=page.locator('.document-list > .table-wrap'), dialog=page.locator('#app-dialog[open]');
  const title=id=>table.locator('button[data-action="document-select"][data-id="'+id+'"]');
  const originTitle=title(versions[1].id);
  await originTitle.waitFor();
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const violations=[];
  for(const width of [1280,1440,1920]){
   await page.setViewportSize({width,height:780});
   await settle();
   const box=await wrap.evaluate(el=>{
    const last=el.querySelector('tbody tr').lastElementChild;
    return {scroll:el.scrollWidth-el.clientWidth,last:last.getBoundingClientRect().right-el.getBoundingClientRect().left-el.clientWidth};
   });
   if(box.scroll>0 || box.last>1)violations.push({width,...box});
  }
  await page.setViewportSize({width:1440,height:780});
  const originRow=table.locator('tr[data-library-id="'+versions[1].id+'"]');
  assert.ok((await originRow.innerText()).includes(versions[1].location));
  await originRow.locator('[data-action="document-copy"]').click();
  assert.equal(await page.evaluate(()=>window.copiedPath),versions[1].location);
  await originTitle.scrollIntoViewIfNeeded();
  await originTitle.focus();
  await settle();
  const position=()=>wrap.evaluate(el=>({top:el.scrollTop,left:el.scrollLeft,page:document.scrollingElement.scrollTop,main:document.getElementById('content').scrollTop}));
  const start=await position();
  assert.ok(start.top+start.page+start.main>0,'목록 아래쪽에 있는 실제 행으로 스크롤');
  await originTitle.press('Enter');
  await settle();
  const modalOpened=await dialog.isVisible();
  assert.deepEqual({violations,modalOpened},{violations:[],modalOpened:true},'데스크톱 표 마지막 열 안착 및 공통 모달에서 문서 열기');
  const documentEdit=()=>dialog.locator('[data-action="document-edit"]');
  async function record(id,versionCount=2){
   await dialog.locator('[data-action="document-edit"][data-id="'+id+'"]').waitFor();
   assert.equal(await dialog.locator('[data-action="document-select"][data-version="true"]').count(),versionCount);
  }
  async function returned(){
   await dialog.waitFor({state:'hidden'});
   await settle();
   assert.deepEqual(await position(),start,'목록의 실제 스크롤 위치 복원');
   assert.ok(await originTitle.evaluate(el=>el===document.activeElement),'최초 문서 제목으로 키보드 포커스 복원');
  }
  await record(versions[1].id);
  await dialog.locator('[data-action="modal-close"]').first().click();
  await returned();
  await originTitle.click();
  await dialog.locator('[data-action="document-select"][data-id="'+versions[0].id+'"]').click();
  await record(versions[0].id);
  assert.ok((await dialog.innerText()).includes(versions[0].number));
  await dialog.locator('[data-action="document-new-version"]').click();
  await dialog.locator('[name=revision]').waitFor();
  await page.keyboard.press('Escape');
  await record(versions[0].id);
  await documentEdit().click();
  await dialog.locator('[name=title]').waitFor();
  await page.keyboard.press('Escape');
  await record(versions[0].id);
  await documentEdit().click();
  const editedTitle='이력 검수 정정본';
  await dialog.locator('[name=title]').fill(editedTitle);
  const saved=page.waitForResponse(r=>r.url()===origin+'/api/workspace' && r.request().method()==='PUT');
  await dialog.locator('[type=submit]').click();
  assert.ok((await saved).ok());
  await record(versions[0].id);
  assert.ok((await dialog.innerText()).includes(editedTitle));
  await page.keyboard.press('Escape');
  await returned();
  assert.equal(await title(versions[0].id).textContent(),editedTitle);
  assert.equal(await originTitle.textContent(),versions[1].title);
  const db=(await (await fetch(origin+'/api/workspace')).json()).state.projects.find(p=>p.id===project.id);
  assert.equal(db.documents.find(d=>d.id===versions[0].id).title,editedTitle);
  assert.deepEqual(db.documents.find(d=>d.id===versions[1].id),versions[1]);
  async function submit(){
   const saved=page.waitForResponse(r=>r.url()===origin+'/api/workspace' && r.request().method()==='PUT');
   await dialog.locator('[type=submit]').click();
   assert.ok((await saved).ok());
  }
  await originTitle.click();
  await dialog.locator('[data-action="document-select"][data-id="'+versions[0].id+'"]').click();
  await dialog.locator('[data-action="document-new-version"]').click();
  assert.equal(await dialog.locator('[name=revision]').inputValue(),'3','이전 판본에서 추가해도 그룹 내 새 번호 사용');
  await submit();
  const group=async()=>((await (await fetch(origin+'/api/workspace')).json()).state.projects.find(p=>p.id===project.id).documents.filter(d=>d.versionGroup===versions[0].versionGroup));
  const savedVersions=await group();
  const third=savedVersions.find(d=>d.revision==='3');
  assert.ok(third?.id && !versions.some(d=>d.id===third.id));
  assert.equal(third.title,editedTitle);
  assert.deepEqual(savedVersions.filter(d=>d.isCurrent).map(d=>d.id),[third.id]);
  assert.deepEqual(savedVersions.find(d=>d.id===versions[1].id),{...versions[1],isCurrent:false});
  assert.equal(savedVersions.find(d=>d.id===versions[0].id).title,editedTitle);
  await record(third.id,3);
  await dialog.locator('[data-action="document-delete"]').click();
  await dialog.locator('.dp-confirm-delete').waitFor();
  await page.keyboard.press('Escape');
  await record(third.id,3);
  assert.ok(!(await group()).find(d=>d.id===third.id).deletedAt);
  await dialog.locator('[data-action="document-delete"]').click();
  await submit();
  await returned();
  assert.ok((await group()).find(d=>d.id===third.id).deletedAt);
  assert.equal(await title(third.id).count(),0);
  assert.equal(await title(versions[0].id).textContent(),editedTitle);
  await page.setViewportSize({width:390,height:844});
  const closeMenu=page.locator('#sidebar [data-action="sidebar-toggle"]');
  if(await closeMenu.isVisible())await closeMenu.click();
  await page.locator('#libraryKind').selectOption('document');
  await page.locator('#librarySearch').fill('이력 검수');
  await page.waitForFunction(()=>document.querySelectorAll('.library-table tbody tr[data-library-id]').length===2);
  await originTitle.click();
  await record(versions[1].id);
  const bounds=await dialog.boundingBox();
  assert.ok(bounds.x>=0 && bounds.x+bounds.width<=391);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await settle();
  assert.equal(await page.locator('#librarySearch').inputValue(),'이력 검수');
  assert.equal(await page.locator('#libraryKind').inputValue(),'document');
  assert.ok(await originTitle.evaluate(el=>el===document.activeElement));
  assert.deepEqual(errors,[]);
  console.log('계약·문서 표 3개 데스크톱 폭, 상세 열기·닫기·판본·수정 취소/저장·스크롤/포커스 복원 통과');
 } finally {
  await browser?.close();
  if(server)await new Promise(done=>server.close(done));
  await rm(directory,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
