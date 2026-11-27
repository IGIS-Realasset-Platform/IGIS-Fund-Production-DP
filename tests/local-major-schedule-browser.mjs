import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';

const directory=resolve(process.argv[2]||'dist/review'),prefix='/idm-review/';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const mime={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2'};
const server=http.createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(!path.startsWith(prefix)||req.method!=='GET'){res.writeHead(404).end();return;}
 const relative=decodeURIComponent(path.slice(prefix.length));
 if(relative.includes('..')){res.writeHead(404).end();return;}
 const file=join(directory,relative,path.endsWith('/')?'index.html':'');
 try{const data=await readFile(file);res.writeHead(200,{'content-type':mime[file.split('.').at(-1)]||'application/octet-stream'}).end(data);}
 catch{res.writeHead(404).end();}
});
let browser;
try{
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port+prefix;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const context=await browser.newContext({viewport:{width:1440,height:1050}}),page=await context.newPage(),errors=[],unexpected=[];
 await context.route('**/*',route=>{
  if(!route.request().url().startsWith(base)||route.request().method()!=='GET'){unexpected.push(route.request().url());return route.abort();}
  return route.continue();
 });
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base+'?screen=overview');
 const panel=page.locator('.dp-overview-row').locator('.panel').first();
 await panel.getByText('사업 주요 일정',{exact:true}).waitFor();
 const selected=await page.evaluate(()=>App.current().id);
 assert.equal(selected,'TEST-20261016-A');
 const step=name=>panel.locator('.dp-timeline-step').filter({has:page.getByText(name,{exact:true})});
 const dialog=page.locator('#app-dialog'),editor=page.locator('#milestone-editor'),choice=editor.locator('[name=sourceKey]');
 const sourceId=(name)=>step(name).getByRole('button',{name:name+' 담당 메뉴 상세 보기',exact:true});
 const workspace=()=>page.evaluate(async()=>await(await fetch('/api/workspace')).json());
 const original=await workspace();
 assert.match(await step('인허가').innerText(),/2026\.12\.20/);
 assert.equal(await sourceId('인허가').count(),0);
 await sourceId('착공').focus();
 await page.keyboard.press('Enter');
 await dialog.getByRole('heading',{name:'착공',exact:true}).waitFor();
 assert.match(await dialog.innerText(),/2027\.03\.31/);
 assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'construction');
 await page.keyboard.press('Escape');
 await page.locator('#sidebar [data-view="overview"]').click();
 await step('인허가').getByRole('button',{name:'인허가 일정 수정'}).click();
 await editor.getByRole('button',{name:'기존 일정 연결'}).click();
 const permit=await choice.locator('option').filter({hasText:'건축허가 승인'}).getAttribute('value');
 await choice.selectOption(permit);
 assert.match(await editor.locator('[data-source-comparison]').innerText(),/2026\.12\.20[\s\S]*2027\.01\.31/);
 assert.equal(await editor.locator('[name=expected]').count(),0);
 await editor.getByRole('button',{name:'취소',exact:true}).click();
 assert.deepEqual(await workspace(),original);
 assert.equal(await step('인허가').getByRole('button',{name:'인허가 일정 수정'}).evaluate(el=>document.activeElement===el),true);

 await step('인허가').getByRole('button',{name:'인허가 일정 수정'}).click();
 await editor.getByRole('button',{name:'기존 일정 연결'}).click();
 await choice.selectOption(permit);
 await editor.getByRole('button',{name:'저장',exact:true}).click();
 await editor.waitFor({state:'hidden'});
 assert.match(await step('인허가').innerText(),/2027\.01\.31/);
 await sourceId('인허가').click();
 await dialog.getByRole('heading',{name:'건축허가',exact:true}).waitFor();
 await page.keyboard.press('Escape');
 await page.locator('#sidebar [data-view="overview"]').click();

 await sourceId('부지').click();
 await dialog.getByRole('heading',{name:'토지매입 잔금',exact:true}).waitFor();
 assert.match(await dialog.innerText(),/2025\.06\.26/);
 assert.equal(await page.evaluate(()=>App.ui.tabs.permit),'land');
 await page.keyboard.press('Escape');
 await page.locator('#sidebar [data-view="overview"]').click();
 await panel.getByRole('button',{name:'+ 일정 추가',exact:true}).click();
 await choice.waitFor();
 assert.equal(await choice.locator('option').filter({hasText:/토지매입 잔금|본PF 약정/}).count(),0);
 assert.equal(await choice.locator('option').filter({hasText:/^토지매입 계약 ·/}).count(),1);
 await editor.getByRole('button',{name:'본PF 일정에서 연결',exact:true}).click();
 assert.match(await editor.locator('[data-source-comparison]').innerText(),/2027\.01\.31[\s\S]*2026\.11\.12/);
 assert.equal(await choice.inputValue(),'');
 assert.equal(await choice.locator('option').filter({hasText:'본PF 약정'}).count(),2);
 await editor.getByRole('button',{name:'취소',exact:true}).click();
 assert.match(await step('본PF').innerText(),/2027\.01\.31/);
 await step('본PF').getByRole('button',{name:'본PF 일정 연결'}).click();
 await choice.selectOption(await choice.locator('option').filter({hasText:'엔에이치농협캐피탈'}).getAttribute('value'));
 await editor.getByRole('button',{name:'저장',exact:true}).click();
 await editor.waitFor({state:'hidden'});
 assert.match(await step('본PF').innerText(),/2026\.11\.12/);
 await sourceId('본PF').click();
 await dialog.getByText('엔에이치농협캐피탈').first().waitFor();
 assert.equal(await page.evaluate(()=>App.ui.view),'finance');
 await page.keyboard.press('Escape');
 await page.locator('#sidebar [data-view="overview"]').click();
 await panel.getByRole('button',{name:'+ 일정 추가',exact:true}).click();
 await editor.getByRole('button',{name:'저장',exact:true}).click();
 await editor.getByText('연결할 담당 메뉴 일정을 선택해 주세요.',{exact:true}).waitFor();
 await editor.getByRole('button',{name:'직접 입력'}).click();
 await editor.locator('[name=name]').fill('본PF 약정');
 await editor.getByRole('button',{name:'저장',exact:true}).click();
 await editor.getByText('이미 있는 ‘본PF’ 일정에서 연결하거나 수정해 주세요.',{exact:true}).waitFor();
 await editor.locator('[name=name]').fill('투자심의');
 await editor.locator('[name=expected]').fill('2026-12-10');
 await editor.getByRole('button',{name:'저장',exact:true}).click();
 await editor.waitFor({state:'hidden'});

 await page.reload();
 await panel.getByText('사업 주요 일정',{exact:true}).waitFor();
 assert.match(await step('인허가').innerText(),/2027\.01\.31/);
 assert.match(await step('투자심의').innerText(),/2026\.12\.10/);
 const saved=await workspace(),before=original.state.projects.find(p=>p.id===selected),after=saved.state.projects.find(p=>p.id===selected);
 for(const key of ['permits','landContracts','landPaymentSchedule','loans','construction','reportingRules'])assert.deepEqual(after[key],before[key],key);
 assert.equal(after.milestones.find(x=>x.name==='인허가').expected,'2026-12-20');
 assert.deepEqual(after.milestones.slice(0,before.milestones.length).map(x=>x.id),before.milestones.map(x=>x.id));
 assert.equal(after.milestones.find(x=>x.name==='본PF').expected,'2027-01-31');
 assert.deepEqual(saved.state.projects.filter(p=>p.id!==selected),original.state.projects.filter(p=>p.id!==selected));
 await sourceId('인허가').click();
 await dialog.getByRole('button',{name:'인허가 정보 수정'}).click();
 const permitForm=dialog.locator('#app-form');
 await permitForm.locator('[name=expected]').fill('2026-12-05');
 await permitForm.getByRole('button',{name:'변경사항 저장'}).click();
 await dialog.getByRole('heading',{name:'건축허가',exact:true}).waitFor();
 await page.keyboard.press('Escape');
 await page.locator('#sidebar [data-view="portfolio"]').click();
 const projectRow=page.locator('.portfolio-table tbody tr').filter({has:page.locator('[data-project-id="'+selected+'"][data-view=overview]')});
 assert.match(await projectRow.locator('[data-pf-label="다음 일정"]').innerText(),/인허가\s+2026\.12\.05/);
 await projectRow.locator('[data-view=overview]').click();
 assert.match(await step('인허가').innerText(),/2026\.12\.05/);
 await step('부지').getByRole('button',{name:'부지 일정 수정'}).click();
 await editor.getByRole('button',{name:'개요에서 제거'}).click();
 await dialog.getByRole('button',{name:'개요에서 제거',exact:true}).click();
 await step('부지').waitFor({state:'hidden'});
 assert.deepEqual((await workspace()).state.projects.find(p=>p.id===selected).landPaymentSchedule,before.landPaymentSchedule);
 await page.setViewportSize({width:440,height:900});
 assert(await panel.locator('.dp-timeline').evaluate(el=>el.scrollWidth>el.clientWidth));
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log(JSON.stringify({overview:true,comparedDates:true,detailLinks:4,directEntry:true,saveAndReload:true,sourceEditAndPortfolio:true,removeWithoutDeletingSource:true,externalWrites:0}));
}finally{await browser?.close();if(server.listening)await new Promise(resolve=>server.close(resolve));}
