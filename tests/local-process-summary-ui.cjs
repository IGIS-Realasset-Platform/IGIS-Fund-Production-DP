const assert=require('node:assert/strict');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1440,height:1000}}),writes=[],errors=[];try{
await page.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().url());return r.abort()}return r.continue()});page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:4178/?screen=permits');await page.waitForFunction(()=>typeof App!=='undefined'&&App.processMap);await page.evaluate(()=>App.go('permit'));
assert.equal(await page.locator('.process-summary-table tbody tr').count(),3);
assert.match(await page.locator('.construction-progress-notice').innerText(),/실무책임자의 판단에 따라 직접 기록/);
assert.match(await page.locator('.process-summary-heading').innerText(),/\d{4}\.\d{2}\.\d{2} 기준/);
assert.equal(await page.locator('.process-summary-next span').count()>0,true);
const before=await page.evaluate(()=>JSON.stringify(App.current()));
const target=page.locator('[data-action="process-summary-show"][data-kind="complete"]').first();const group=await target.getAttribute('data-group');const expected=Number((await target.innerText()).split('/')[0]);await target.focus();await page.keyboard.press('Enter');assert.equal(await page.locator('.process-summary-match').count(),expected);assert.equal(await page.locator('.process-summary-match').first().getAttribute('data-process-item-group'),group);
await page.locator('[data-action="process-summary-clear"]').click();assert.equal(await page.locator('.process-summary-match').count(),0);
await page.locator('.process-summary-next').first().click();assert.equal(await page.locator('.process-summary-match').count(),1);await page.locator('.process-summary-match .process-item-title').click();await page.locator('#app-dialog[open]').waitFor();await page.keyboard.press('Escape');assert.equal(await page.locator('.process-summary-match').count(),1);
await page.locator('[data-action="progress-record-add"]').first().click();await page.locator('#app-dialog[open]').waitFor();await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>JSON.stringify(App.current())),before);
// Isolated in-memory fixture: source edits recompute counts, not manual progress.
const changes=await page.evaluate(()=>{const p=App.current(),row=p.processScheduleItems.find(r=>r.group==='design'&&r.status!=='완료'),manual=JSON.stringify(p.construction),first=App.processMap.summary(p).groups[1].complete.length;row.status='완료';App.render();return{before:first,after:App.processMap.summary(p).groups[1].complete.length,manual:manual===JSON.stringify(p.construction)}});assert.equal(changes.after,changes.before+1);assert.equal(changes.manual,true);
const ids=await page.evaluate(()=>App.state.projects.filter(p=>!p.deletedAt&&p.active!==false).map(p=>p.id));await page.selectOption('#project-select',ids[1]);assert.equal(await page.locator('.process-summary-table tbody tr').count(),3);assert.equal(await page.locator('.process-summary-match').count(),0);await page.selectOption('#project-select',ids[0]);
await page.locator('[data-action="process-summary-clear"]').click();await page.locator('.construction-stage-group').screenshot({path:'/private/tmp/process278-final.png'});assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log(JSON.stringify({pass:true,keyboard:true,highlight:true,cancelPreserves:true,projectIsolation:true,recompute:changes,writes}));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
