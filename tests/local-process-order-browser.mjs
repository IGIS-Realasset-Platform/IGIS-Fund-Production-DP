import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {startPreview} from '../scripts/local-preview/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const directory=await mkdtemp(join(tmpdir(),'idm-process-order-'));
const project='TEST-20261016-A';
let browser,server;
try{
 const fixture=JSON.parse(await readFile(process.env.PROCESS_MAP_FIXTURE||'deployment/review-data/workspace.json','utf8'));
 const workProject=fixture.projects.find(row=>row.id===project);
 workProject.construction.plannedStart='2027-03-31';
 const constructionFixture=[
  {id:'order-estimate',name:'견적 및 공사비 산출',plannedStart:'2027-02-15'},
  {id:'order-undated',name:'일정 미정 공사',plannedStart:''},
  {id:'order-earlier',name:'세부 순서를 유지할 공사',plannedStart:'2027-02-20'},
  {id:'order-start-day',name:'착공 당일 공사',plannedStart:'2027-03-31'}
 ].map(row=>({...row,group:'construction',status:'예정'}));
 workProject.processScheduleItems=[
  ...workProject.processScheduleItems.filter(row=>row.group!=='construction'),...constructionFixture
 ];
 // A pre-existing detail order does not contain the official map-only row.
 workProject.processScheduleOrder={...workProject.processScheduleOrder,construction:constructionFixture.map(row=>row.id)};
 await writeFile(join(directory,'original-workspace.json'),JSON.stringify(fixture));
 server=await startPreview({port:0,directory});
 const origin='http://127.0.0.1:'+server.address().port;
 const read=async()=>await(await fetch(origin+'/api/workspace')).json();
 const initial=await read();
 const savedProject=state=>state.projects.find(row=>row.id===project);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const page=await browser.newPage({viewport:{width:1800,height:1050}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(8000);
 await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const map=page.locator('[data-order-surface="map"]');
 const rows=(surface,group)=>page.locator(`[data-order-surface="${surface}"] tbody [data-order-row^="${group}:"]`);
 const ids=(surface,group)=>rows(surface,group).evaluateAll(items=>items.map(row=>row.dataset.orderRow.split(':').slice(1).join(':')));
 const button=(surface,group,id,step)=>page.locator(`[data-order-surface="${surface}"] button[data-action="process-order-move"][data-group="${group}"][data-id="${id}"][data-step="${step}"]`);
 const toggle=group=>map.locator(`[data-process-group="${group}"] .process-group-toggle`);
 async function expand(group){if(await toggle(group).getAttribute('aria-expanded')!=='true')await toggle(group).click();}
 async function moved(surface,group,list){
  await page.waitForFunction(({surface,group,list})=>{
   const rows=document.querySelectorAll(`[data-order-surface="${surface}"] tbody [data-order-row^="${group}:"]`);
   return JSON.stringify([...rows].map(row=>row.dataset.orderRow.slice(group.length+1)))===JSON.stringify(list);
  },{surface,group,list});
 }
 async function railOutside(control){
  await control.waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const geometry=await control.evaluate(async button=>{
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const surface=button.closest('[data-order-surface]');
   const scroll=surface.querySelector('.process-timeline-scroll,.table-wrap');
   const key=button.closest('[data-order-for]').dataset.orderFor;
   const row=[...scroll.querySelectorAll('[data-order-row]')].find(item=>item.dataset.orderRow===key);
   const boxes=[...button.parentElement.children].map(control=>control.getBoundingClientRect());
   const [b]=boxes,r=row.getBoundingClientRect();
   const frame=surface.closest('[data-permit-workspace]')||surface.closest('.panel');
   return {outside:b.left-frame.getBoundingClientRect().right,offset:Math.abs((b.top+b.bottom-r.top-r.bottom)/2),sizes:boxes.map(({width,height})=>[width,height])};
  });
  assert.ok(Math.abs(geometry.outside-12)<1 && geometry.offset<1,JSON.stringify(geometry));
  assert.deepEqual(geometry.sizes,[[22,22],[22,22]]);
  if(await control.evaluate(button=>Boolean(button.closest('.process-order-table')))){
   await control.scrollIntoViewIfNeeded();
   await control.click({trial:true,position:{x:20,y:11}});
  }
 }
 await page.goto(origin+'/process/?project='+project);
 await page.locator('[data-tab="design-construction"]').click();
 // Loading older records fills missing optional fields before the first move.
 const loadedPermits=await page.evaluate(()=>App.current().permits);
 const originalPermits=savedProject(initial.state).permits;
 assert.deepEqual(loadedPermits.map(record=>record.id),originalPermits.map(record=>record.id));
 for(const [index,original] of originalPermits.entries()){
  for(const [key,value] of Object.entries(original))assert.deepEqual(loadedPermits[index][key],value);
 }
 await expand('design');
 const design=await ids('map','design');
 assert.deepEqual(await ids('design','design'),design);
 assert.equal(await button('map','design',design[0],-1).isEnabled(),false);
 assert.equal(await button('design','design',design.at(-1),1).isEnabled(),false);
 await railOutside(button('map','design',design[0],1));
 await railOutside(button('design','design',design[0],1));
 const arrowLayouts=await map.evaluate(panel=>{
  const heading=document.createRange();
  heading.selectNodeContents(panel.querySelector('.permit-timeline-corner'));
  const left=heading.getBoundingClientRect().left;
  return [...panel.querySelectorAll('.process-chevron')].map(arrow=>{
   const box=arrow.getBoundingClientRect();
   return {offset:box.left-left,width:box.width,height:box.height};
  });
 });
 assert.equal(arrowLayouts.length,2);
 for(const layout of arrowLayouts){
  assert.ok(Math.abs(layout.offset)<1,JSON.stringify(layout));
  assert.deepEqual([layout.width,layout.height],[14,14]);
 }
 await button('map','design',design[0],1).focus();
 await page.keyboard.press('Enter');
 const swapped=[design[1],design[0],...design.slice(2)];
 await moved('map','design',swapped);
 await moved('design','design',swapped);
 assert.equal(await button('map','design',design[0],1).evaluate(el=>el===document.activeElement),true);
 await page.locator('[data-action="process-map-zoom"][data-unit="week"]').click();
 const scroll=map.locator('.process-timeline-scroll');
 await page.waitForFunction(()=>{
  const timeline=document.querySelector('.process-timeline-scroll');
  const scale=parseFloat(timeline.style.getPropertyValue('--process-day-width'));
  return Math.abs(scale-App.processMap.axisForGroups(App.processMap.groups(App.current(),'design-construction'),'week').dayWidth)<1e-8;
 });
 await scroll.evaluate(el=>{el.scrollLeft=440;});
 assert.equal(await scroll.evaluate(el=>el.scrollLeft),440);
 await railOutside(button('map','design',design[0],-1));
 await button('design','design',design[0],-1).click();
 await moved('design','design',design);
 await moved('map','design',design);

 await expand('construction');
 const work=await ids('construction','construction');
 const official='project-construction';
 const mapOrder=()=>ids('map','construction');
 const estimate=work[0],preparation=work[1],next=work[2],rest=work.slice(3);
 const records=savedProject(initial.state).processScheduleItems;
 assert.equal(records.find(row=>row.id===estimate).name,'견적 및 공사비 산출');
 assert.ok(records.find(row=>row.id===estimate).plannedStart<savedProject(initial.state).construction.plannedStart);
 assert.deepEqual(await mapOrder(),[estimate,official,preparation,next,...rest]);
 assert.equal(await button('construction','construction',official,1).count(),0);
 await railOutside(button('map','construction',official,1));
 await button('map','construction',official,1).click();
 await moved('map','construction',[estimate,preparation,official,next,...rest]);
 assert.deepEqual(await ids('construction','construction'),work);
 await railOutside(button('construction','construction',preparation,1));
 await button('construction','construction',preparation,1).click();
 await moved('construction','construction',[estimate,next,preparation,...rest]);
 const movedOfficial=[estimate,next,official,preparation,...rest];
 await moved('map','construction',movedOfficial);
 await page.locator('[data-tab="construction"]').click();
 await expand('construction');
 await moved('map','construction',movedOfficial);
 await page.reload();
 await expand('construction');
 await moved('map','construction',movedOfficial);
 await page.locator('[data-tab="design-construction"]').click();
 await expand('construction');
 await moved('map','construction',movedOfficial);
 await button('map','construction',official,-1).click();
 const orderedConstruction=[estimate,official,next,preparation,...rest];
 await moved('map','construction',orderedConstruction);
 await page.locator('[data-tab="permits"]').click();
 const permits=await ids('permits','permits');
 const completeFilter=page.locator('[data-action="permit-status-filter"][data-key="complete"]');
 await completeFilter.click();
 const complete=await ids('permits','permits');
 assert.equal(complete.length,2);
 await railOutside(button('permits','permits',complete[0],1));
 await button('permits','permits',complete[0],1).click();
 await moved('permits','permits',complete.toReversed());
 const changedPermits=permits.map(idInOrder=>idInOrder===complete[0]?complete[1]:idInOrder===complete[1]?complete[0]:idInOrder);
 await page.locator('[data-tab="construction"]').click();
 await expand('permits');
 await moved('map','permits',changedPermits);
 await expand('construction');
 await moved('map','construction',orderedConstruction);
 assert.equal(await map.locator('[data-action="process-order-move"]').count(),0);
 await page.reload();
 await expand('construction');
 await moved('map','construction',orderedConstruction);
 await expand('permits');
 await moved('map','permits',changedPermits);
 await page.locator('[data-tab="permits"]').click();
 await page.locator('[data-action="permit-status-filter"][data-key="all"]').click();
 await moved('permits','permits',changedPermits);
 const after=await read();
 assert.equal(after.revision,initial.revision+6);
 assert.deepEqual(savedProject(after.state).processScheduleOrder.construction,orderedConstruction);
 assert.deepEqual(savedProject(after.state).processScheduleItems,savedProject(initial.state).processScheduleItems);
 assert.deepEqual(savedProject(after.state).permits,loadedPermits);
 assert.deepEqual(after.state.projects.filter(row=>row.id!==project),initial.state.projects.filter(row=>row.id!==project));
 await page.locator('[data-action="sidebar-toggle"]').first().click();
 await page.setViewportSize({width:760,height:950});
 await railOutside(button('permits','permits',changedPermits[0],1));
 await page.locator('[data-tab="design-construction"]').click();
 await expand('design');
 const narrowMapButton=button('map','design',design[0],1);
 await narrowMapButton.click({trial:true});
 await railOutside(narrowMapButton);
 await railOutside(button('design','design',design[0],1));
 await moved('map','construction',orderedConstruction);
 await railOutside(button('construction','construction',next,-1));
 await page.evaluate(()=>{App.isSampleViewer=()=>true;App.render();});
 assert.equal(await page.locator('.process-order-rail').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS row controls, alignment, monthly/weekly, filtered permits, both directions, persistence, readonly');
}finally{
 await browser?.close();
 if(server)await new Promise(ok=>server.close(ok));
 await rm(directory,{recursive:true,force:true});
}
