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
 await panel.getByText('사업 일정',{exact:true}).waitFor();
 const selected=await page.evaluate(()=>App.current().id);
 const step=name=>panel.locator('.dp-timeline-step').filter({has:page.getByText(name,{exact:true})});
 const editor=page.locator('#milestone-editor'),workspace=()=>page.evaluate(async()=>await(await fetch('/api/workspace')).json());
 const original=await workspace();
 assert.equal(await panel.locator('[data-action="milestone-source-open"]').count(),0);
 assert.equal(await panel.locator('[data-action="milestone-actual-reference"]').count(),3);
 const reference=name=>step(name).getByRole('button',{name:name+' 실제 기록 보기'});
 const dialog=page.locator('#app-dialog');
 assert.match(await step('부지').locator('time').innerText(),/2025[.-]06[.-]26/);
 assert.match(await step('본PF').locator('time').innerText(),/2027[.-]01[.-]31/);
 await reference('인허가').focus();
 await page.keyboard.press('Enter');
 await dialog.getByRole('heading',{name:'인허가 실제 기록'}).waitFor();
 const permit=dialog.getByRole('row').filter({hasText:'건축허가'});
 assert.deepEqual(await permit.getByRole('cell').allTextContents(),['건축허가','2026.08.25','미입력']);
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 assert.equal(await reference('인허가').evaluate(element=>element===document.activeElement),true);
 await reference('착공').click();
 assert.match(await dialog.innerText(),/실제 착공일[\s\S]*미입력/);
 assert.doesNotMatch(await dialog.innerText(),/2027[.-]03[.-]31/);
 await dialog.getByRole('button',{name:'닫기',exact:true}).click();
 await reference('준공').click();
 assert.match(await dialog.innerText(),/실제 준공일[\s\S]*미입력/);
 await page.keyboard.press('Escape');
 assert.deepEqual(await workspace(),original);

 const editPf=()=>step('본PF').getByRole('button',{name:'본PF 일정 수정'});
 await editPf().click();
 assert.equal(await editor.getByText('기존 일정 연결',{exact:true}).count(),0);
 assert.equal(await editor.locator('[name=sourceKey]').count(),0);
 await editor.locator('[name=expected]').fill('2027-02-12');
 await reference('착공').click();
 await dialog.getByRole('heading',{name:'착공 실제 기록'}).waitFor();
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 assert.equal(await editor.locator('[name=expected]').inputValue(),'2027-02-12');
 await editor.getByRole('button',{name:'취소',exact:true}).click();
 assert.deepEqual(await workspace(),original);
 await editPf().click();
 await editor.locator('[name=expected]').fill('2027-02-12');
 await editor.getByRole('button',{name:'저장',exact:true}).click();
 await editor.waitFor({state:'hidden'});
 assert.match(await step('본PF').locator('time').innerText(),/2027[.-]02[.-]12/);

 await panel.getByRole('button',{name:'+ 일정 추가',exact:true}).click();
 await editor.locator('[name=name]').fill('투자심의');
 await editor.locator('[name=expected]').fill('2026-12-10');
 await editor.getByRole('button',{name:'저장',exact:true}).click();
 await editor.waitFor({state:'hidden'});
 await page.reload();
 await panel.getByText('사업 일정',{exact:true}).waitFor();
 assert.match(await step('본PF').locator('time').innerText(),/2027[.-]02[.-]12/);
 assert.match(await step('투자심의').locator('time').innerText(),/2026[.-]12[.-]10/);

 const saved=await workspace(),before=original.state.projects.find(p=>p.id===selected),after=saved.state.projects.find(p=>p.id===selected);
 for(const key of ['permits','landContracts','landPaymentSchedule','loans','construction','processScheduleItems','reportingRules'])assert.deepEqual(after[key],before[key],key);
 assert.deepEqual(saved.state.projects.filter(p=>p.id!==selected),original.state.projects.filter(p=>p.id!==selected));

 await page.locator('#sidebar [data-view="portfolio"]').click();
 const projectRow=page.locator('.portfolio-table tbody tr').filter({has:page.locator('[data-project-id="'+selected+'"][data-view=overview]')});
 assert.match(await projectRow.locator('[data-pf-label="다음 일정"]').innerText(),/투자심의\s+2026[.-]12[.-]10/);
 await projectRow.locator('[data-view=overview]').click();
 await page.locator('#sidebar [data-view="permit"]').click();
 await page.getByText('공정맵',{exact:true}).first().waitFor();
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log(JSON.stringify({manualOverview:true,actualReferences:3,keyboardAndDraftPreserved:true,cancelAndSaveReload:true,portfolioUsesOverview:true,processMap:true,externalWrites:0}));
}finally{await browser?.close();if(server.listening)await new Promise(resolve=>server.close(resolve));}
