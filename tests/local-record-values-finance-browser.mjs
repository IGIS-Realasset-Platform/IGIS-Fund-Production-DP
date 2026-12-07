import assert from 'node:assert/strict';
import {copyFile, mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {startPreview} from '../scripts/local-preview/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const directory=await mkdtemp(join(tmpdir(),'idm-record-values-'));
let server,browser;
try{
 const fixture=JSON.parse(await readFile('deployment/review-data/workspace.json','utf8'));
 const companyId='ui383-partner';
 fixture.companies.push({id:companyId,name:'가나다 테스트 건설',category:'시공사',manual:true,sourceMappings:[],aliases:[],
  localNotes:[{id:'memo',date:'2026-12-01',text:'사업지 확인 메모'}]});
 fixture.companyParticipations.push({id:'participation',companyId,mode:'historical',projectName:'과거 사업',role:'공사관리'});
 fixture.companySalesLines.push({id:'line',companyId,connection:'현장 담당',ourName:'김담당',theirName:'이담당'});
 await writeFile(join(directory,'original-workspace.json'),JSON.stringify(fixture));
 await copyFile('deployment/review-data/partners-reference.json',join(directory,'partners-reference.json'));
 server=await startPreview({port:0,directory});
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const page=await browser.newPage({viewport:{width:1600,height:960}});
 const writes=[],errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{
  const {origin:target}=new URL(route.request().url());
  if(target!==origin)return route.abort();
  if(route.request().method()==='PUT')writes.push(route.request().url());
  return route.continue();
 });
 const open=path=>page.goto(origin+'/'+path+'/?project=TEST-20261016-A');
 for(const [path,action] of [['documents','contract-edit'],['documents','document-edit'],['cost/benchmark','benchmark-edit'],['financing','financial-other-edit']]){
  await open(path);
  const row=page.locator('#content tr').filter({has:page.locator('[data-action="'+action+'"]')}).first();
  const target=row.locator('[data-action="'+action+'"]');
  await target.waitFor();
  const displayValue=(await target.innerText()).trim();
  assert.notEqual(displayValue,'수정',path+' uses the existing record value');
  assert.equal(await row.getByRole('button',{name:'수정',exact:true}).count(),0);
  if(path==='documents')assert.equal(await row.locator('[data-action="contract-detail"],[data-action="document-select"]').count(),1);
  await target.focus();await page.keyboard.press('Enter');
  await page.locator('#app-dialog[open] #app-form').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#app-dialog[open]').waitFor({state:'hidden'});
  const rowIndex=await row.evaluate(element=>element.sectionRowIndex);
  const tableIndex=await row.evaluate(element=>[...document.querySelectorAll('#content table')].indexOf(element.closest('table')));
  await page.evaluate(()=>{App.canEditProject=()=>false;App.render();});
  const readonlyRow=page.locator('#content table').nth(tableIndex).locator('tbody tr').nth(rowIndex);
  assert((await readonlyRow.innerText()).includes(displayValue));
  assert.equal(await readonlyRow.locator('[data-action="'+action+'"]').count(),0);
 }
 await open('cost/detail');
 const cell=page.locator('#content [data-inline-entity^="cbs"] .cell-value-trigger').first();
 await cell.waitFor();
 assert.equal(await page.locator('#content [data-inline-entity^="cbs"]').getByRole('button',{name:'수정',exact:true}).count(),0);
 await cell.click();await page.locator('[data-inline-control]').first().waitFor();
 await page.keyboard.press('Escape');
 await open('partners');
 await page.locator('[data-action="partner-group"][data-id="directory"],[data-action="partner-group"][data-group="directory"]').first().click();
 await page.locator('[data-action="partner-open"][data-id="'+companyId+'"]').first().click();
 for(const [tab,action,label] of [['notes','partner-note-edit','사업지 확인 메모'],['participation','partner-participation-edit','공사관리'],['lines','partner-line-edit','현장 담당']]){
  await page.locator('[data-action="partner-detail-tab"][data-tab="'+tab+'"]').click();
  const item=page.locator('[data-action="'+action+'"]').first();
  assert.equal(await item.innerText(),label);
  await item.focus();await page.keyboard.press('Enter');
  await page.locator('#app-dialog[open] #app-form').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#app-dialog[open]').waitFor({state:'hidden'});
 }
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log('PASS contracts, documents, financing, benchmarks, CBS and partner notes, participation and contacts: value activation, keyboard and cancellation');
}finally{
 await browser?.close();if(server)await new Promise(ok=>server.close(ok));await rm(directory,{recursive:true,force:true});
}
