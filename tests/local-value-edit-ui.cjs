const assert=require('node:assert/strict');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1440,height:1000}}),writes=[],errors=[],checks=[];try{
page.setDefaultTimeout(12000);
await page.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().url());return r.abort()}return r.continue()});page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:4178/?screen=permits');await page.waitForFunction(()=>typeof App!=='undefined'&&App.processMap);await page.evaluate(()=>App.go('permit','design-construction'));
const original=await page.evaluate(()=>JSON.stringify(App.state));
async function editCancel(selector){const cell=page.locator(selector).first(),trigger=cell.locator('.cell-value-trigger');assert.equal(await cell.locator('.cell-edit-trigger:not(.cell-value-trigger)').count(),0);await trigger.scrollIntoViewIfNeeded();const before=await trigger.boundingBox();await trigger.hover();await page.waitForTimeout(350);const style=await trigger.evaluate(e=>({cursor:getComputedStyle(e).cursor,bg:getComputedStyle(e).backgroundColor}));assert.match(style.cursor,/svg/);assert.equal(style.bg,'rgb(232, 237, 246)');assert.deepEqual(await trigger.boundingBox(),before);await trigger.focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>!!App.inlineEditor.snapshot()),true);await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>!!App.inlineEditor.snapshot()),false);assert.equal(await cell.locator('.cell-value-trigger').count(),1);checks.push(selector)}
await editCancel('[data-inline-field="construction.plannedStart"]');await editCancel('[data-inline-field="construction.actualCompletion"]');await editCancel('[data-inline-entity="reportReason"]');
assert(await page.locator('[data-action="process-item-delete"]').count()>0);assert(await page.locator('[data-action="process-item-open"]').count()>0);
const startedId=await page.evaluate(()=>App.state.projects.find(p=>p.construction?.actualStart)?.id);
assert.ok(startedId,'착공일을 기록한 프로젝트');
await page.evaluate(id=>App.go('permit','construction',id),startedId);
const progress=page.locator('.construction-progress-actual [data-action="progress-current-edit"]');
await progress.click();await page.locator('#app-dialog[open]').waitFor();await page.keyboard.press('Escape');
await page.evaluate(()=>App.go('permit','registration','TEST-20261016-A'));await editCancel('[data-inline-entity="registrationEntity"]');assert(await page.locator('[data-action="legal-entity-edit"]').count()>0);assert(await page.locator('[data-action="legal-professional-retire"]').count()>0);
await page.locator('[data-action="legal-professional-detail"]').first().click();await editCancel('#app-dialog [data-inline-entity="registrationProfessional"]');await page.keyboard.press('Escape');
for(let n=0;n<4&&await page.locator('#app-dialog[open]').count();n++)await page.keyboard.press('Escape');
await page.evaluate(()=>App.go('report','data'));for(let n=0;n<4&&await page.locator('#app-dialog[open]').count();n++)await page.keyboard.press('Escape');const report=page.locator('[data-inline-entity="reportCell"] .cell-value-trigger');assert(await report.count()>0);await editCancel('[data-inline-entity="reportCell"]:has(.cell-value-trigger)');
await page.evaluate(()=>App.go('permit','land'));assert(await page.locator('[data-action="legal-delete"]').count()>0);assert(await page.locator('[data-action="legal-edit"]').count()>0);
await page.evaluate(()=>App.go('cost','detail'));assert.equal(await page.locator('[data-inline-entity^="cbs"] .cell-edit-trigger:not(.cell-value-trigger)').count(),0);assert(await page.locator('[data-inline-entity^="cbs"] .cell-value-trigger').count()>0);
assert.equal(await page.evaluate(()=>JSON.stringify(App.state)),original);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log(JSON.stringify({pass:true,checks,preserved:'delete lists, aggregate editors, all state',writes}));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
