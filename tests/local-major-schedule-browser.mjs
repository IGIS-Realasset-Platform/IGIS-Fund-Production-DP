import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';

const directory=resolve(process.argv[2]||'dist/review'),prefix='/idm-reviews/';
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
 assert.equal(await panel.locator('.panel-title').textContent(),'주요 사업 일정');
 const overviewTable=panel.locator('.dp-schedule-table');
 const scheduleToggle=panel.locator('[data-action=milestones-all]');
 const scheduleDetails=panel.locator('#overview-schedule-details');
 const assertScheduleOpen=async open=>{
  assert.equal(await scheduleToggle.textContent(),open?'일정 접기':'일정 보기');
  assert.equal(await scheduleToggle.getAttribute('aria-expanded'),String(open));
  const arrow=await scheduleToggle.evaluate(el=>{
   const style=getComputedStyle(el,'::before');
   return {visible:style.content==='""'&&parseFloat(style.width)>0&&parseFloat(style.borderBottomWidth)>0,
    pointsUp:new DOMMatrix(style.transform).b<0};
  });
  assert.deepEqual(arrow,{visible:true,pointsUp:open},'일정 표 상태와 화살표 방향이 일치해야 합니다.');
  await page.waitForFunction(expanded=>{
   const el=document.getElementById('overview-schedule-details');
   return (el.getBoundingClientRect().height>0)===expanded&&el.getAnimations().length===0;
  },open);
  assert.equal(await dialog.evaluate(el=>el.open),false,'일정 목록 팝업은 열리지 않아야 합니다.');
 };
 const dialog=page.locator('#app-dialog');
 await assertScheduleOpen(false);
 for(const open of [true,false]){
  const sizes=await scheduleDetails.evaluate(el=>{
   const button=document.querySelector('[aria-controls="overview-schedule-details"]');
   const from=el.getBoundingClientRect().height;
   button.click();
   getComputedStyle(el).gridTemplateRows;
   const motion=el.getAnimations().find(animation=>animation.transitionProperty==='grid-template-rows');
   if(!motion)return null;
   const duration=motion.effect.getTiming().duration;
   motion.pause();
   motion.currentTime=duration/2;
   const middle=el.getBoundingClientRect().height;
   motion.finish();
   return {from,middle,to:el.getBoundingClientRect().height,duration,inert:el.inert};
  });
  assert(sizes,'일정 표가 즉시 나타나거나 사라지는 대신 높이를 전환해야 합니다.');
  assert.equal(sizes.duration,150);
  assert.equal(sizes.inert,!open);
  assert(open?sizes.from<sizes.middle&&sizes.middle<sizes.to:sizes.to<sizes.middle&&sizes.middle<sizes.from);
  await assertScheduleOpen(open);
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 await scheduleToggle.click();
 assert.equal(await scheduleDetails.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
 await assertScheduleOpen(true);
 await scheduleToggle.click();
 await assertScheduleOpen(false);
 await page.emulateMedia({reducedMotion:'no-preference'});
 const selected=await page.evaluate(()=>App.current().id);
 const step=name=>panel.locator('.dp-timeline-step').filter({has:page.getByText(name,{exact:true})});
 const workspace=()=>page.evaluate(async()=>await(await fetch('/api/workspace')).json());
 const original=await workspace(),before=original.state.projects.find(p=>p.id===selected);
 const overviewPermit=page.locator('[data-overview-permits] .permit-core-table');
 const issuePanel=page.locator('#content [data-action="issue-add"]').locator('xpath=ancestor::section[contains(@class,"panel")][1]');
 assert.equal(await issuePanel.evaluate(el=>!!el.nextElementSibling?.matches('[data-overview-permits]')),true);
 assert.equal(await panel.locator('.dp-timeline-step').count(),8);
 assert(await panel.locator('.dp-timeline').evaluate(el=>el.scrollWidth===el.clientWidth));
 assert.equal(await overviewPermit.locator('tbody tr').count(),before.permits.filter(p=>!p.deletedAt).length);
 const timeline=panel.locator('.dp-timeline');
 const measure=()=>timeline.evaluate(el=>{
  const box=el.getBoundingClientRect(),markers=[...el.querySelectorAll('.dp-timeline-marker')].map(node=>node.getBoundingClientRect());
  return {sameRow:new Set(markers.map(rect=>rect.top)).size===1,fits:el.scrollWidth===el.clientWidth&&markers.every(rect=>rect.left>=box.left-1&&rect.right<=box.right+1)};
 });
 const timelineLines=()=>timeline.evaluate(el=>{
  const textLines=node=>{
   const range=document.createRange();
   range.selectNodeContents(node);
   return [...range.getClientRects()].filter(rect=>rect.width>0&&rect.height>0);
  };
  return [...el.querySelectorAll('.dp-timeline-step')].map(step=>{
   const name=step.querySelector('b .cell-value-trigger')||step.querySelector('b');
   const date=step.querySelector('time');
   const nameRects=textLines(name),dateRects=textLines(date),box=step.getBoundingClientRect();
   return {name:name.textContent,date:date.innerText,storedDate:date.getAttribute('datetime'),nameLines:new Set(nameRects.map(rect=>Math.round(rect.top))).size,
    dateLines:new Set(dateRects.map(rect=>Math.round(rect.top))).size,
    fits:[...nameRects,...dateRects].every(rect=>rect.left>=box.left-1&&rect.right<=box.right+1)};
  });
 });
 for(const width of [1380,620,390]){
  await page.setViewportSize({width,height:1050});
  assert.deepEqual(await measure(),{sameRow:true,fits:true},'일정 8개 한 줄 / '+width);
  for(const item of await timelineLines()){
   assert.equal(item.nameLines,width===1380||!item.name.includes(' ')?1:2,`${width}px ${item.name} 일정명 줄 수`);
   assert.equal(item.dateLines,1,`${width}px ${item.name} 날짜 한 줄`);
   assert.equal(item.date.replaceAll('.','-'),width===390?item.storedDate.slice(2):item.storedDate,`${width}px ${item.name} 날짜 전체 또는 두 자리 연도`);
   assert(item.fits,`${width}px ${item.name} 이름·날짜가 칸 안에 들어와야 합니다.`);
  }
 }
 await page.setViewportSize({width:1440,height:1050});
 const scheduleTip=page.getByRole('tooltip');
 const start=before.milestones.find(row=>row.name==='착공');
 const assertScheduleTip=async()=>{
  await scheduleTip.waitFor();
  assert.deepEqual(await scheduleTip.locator('dt').allTextContents(),['최초 계획','예정','실제']);
  assert.deepEqual(await scheduleTip.locator('dd').allTextContents(),[start.planned,start.expected,start.actual].map(date=>date?.replaceAll('-','.')||'—'));
  const rightEdges=await scheduleTip.locator('dd').evaluateAll(nodes=>nodes.map(node=>{
   const range=document.createRange();
   range.selectNodeContents(node);
   return range.getBoundingClientRect().right;
  }));
  assert(Math.max(...rightEdges)-Math.min(...rightEdges)<1,'말풍선 날짜와 빈값은 같은 오른쪽 끝에 맞아야 합니다.');
 };
 await step('착공').locator('.dp-timeline-dot').hover();
 await assertScheduleTip();
 await page.keyboard.press('Escape');
 await scheduleTip.waitFor({state:'hidden'});
 await step('착공').getByRole('button',{name:'착공',exact:true}).focus();
 await assertScheduleTip();
 await page.keyboard.press('Escape');
 await scheduleTip.waitFor({state:'hidden'});
 const permitProjection=table=>table.evaluate(el=>({
  headers:[...el.tHead.rows[0].cells].map(cell=>cell.textContent.trim()),
  rows:[...el.tBodies[0].rows].map(row=>({id:row.querySelector('[data-action="permit-record-detail"]')?.dataset.id,cells:[...row.cells].map(cell=>cell.textContent.trim())}))
 }));
 const overviewPermitData=await permitProjection(overviewPermit);
 assert(overviewPermitData.headers.includes('신청 일정')&&overviewPermitData.headers.includes('승인 일정'));
 await page.locator('[data-overview-permits] [data-action="go"][data-tab=permits]').click();
 const permitTable=page.locator('#content[data-local-screen=permits] .permit-core-table');
 await permitTable.waitFor();
 assert.deepEqual(await permitProjection(permitTable),overviewPermitData);
 await page.locator('#sidebar [data-view=overview]').click();
 const permitCard=page.locator('[data-overview-permits]');
 await permitCard.locator('[data-action=permit-status-filter][data-key=notStarted]').click();
 assert((await permitProjection(overviewPermit)).rows.length<overviewPermitData.rows.length);
 await permitCard.locator('[data-action=permit-status-filter][data-key=all]').click();
 assert.deepEqual(await permitProjection(overviewPermit),overviewPermitData);
 await overviewPermit.locator('[data-action=permit-record-detail]').first().click();
 await page.locator('#app-dialog [data-permit-detail-id]').waitFor();
 await page.keyboard.press('Escape');
 const rowId=name=>before.milestones.find(row=>row.name===name).id;
 const cell=(scope,id,field)=>scope.locator('[data-inline-id="'+id+'"][data-inline-field="'+field+'"]');
 const pf=rowId('본PF'),land=rowId('부지');
 const expectedHeaders=['단계명','최초 계획일','예정일','실제 완료일','상태','내용',''];
 const assertActionAlignment=async table=>{
  const rows=await table.locator('.dp-schedule-row-actions').evaluateAll(groups=>groups.map(group=>{
   const box=group.getBoundingClientRect();
   const buttons=[...group.querySelectorAll('button')].map(button=>{
    const rect=button.getBoundingClientRect();
    return {action:button.dataset.action,left:rect.left,right:rect.right,centerY:(rect.top+rect.bottom)/2};
   });
   return {boxRight:box.right,buttons};
  }));
  assert(rows.length>=3);
  const addLeft=rows[0].buttons.find(button=>button.action==='milestone-table-add').left;
  for(const {boxRight,buttons} of rows){
   const add=buttons.find(button=>button.action==='milestone-table-add');
   const remove=buttons.find(button=>button.action==='milestone-table-delete');
   assert(Math.abs(add.left-addLeft)<1,'다음 일정 추가 버튼의 가로 위치는 모든 행에서 같아야 합니다.');
   assert(Math.abs(remove.right-boxRight)<1,'삭제 버튼은 행 버튼 영역 오른쪽 끝에 맞춰야 합니다.');
   assert(buttons.every(button=>Math.abs(button.centerY-add.centerY)<1),'행의 버튼은 한 줄에 있어야 합니다.');
  }
 };
 const saveInline=()=>page.locator('.dp-inline-tools [data-inline-command=save]').click();
 const cancelInline=()=>page.locator('.dp-inline-tools [data-inline-command=cancel]').click();
 const edit=async(target,value)=>{
  await target.locator('[data-inline-command=edit]').click();
  await target.locator('[data-inline-control]').fill(value);
  await saveInline();
  await target.locator('[data-inline-command=edit]').waitFor();
 };
 const nav=view=>page.locator('#sidebar [data-view='+view+']').click();
 const date=cell(step('본PF'),pf,'expected');
 assert.match(await date.innerText(),/2027[.-]01[.-]31/);
 await date.locator('button').click();
 assert.equal(await step('본PF').locator('input[data-inline-control]').count(),1);
 assert.equal(await page.locator('#milestone-editor').count(),0);
 await date.locator('input').fill('2027-02-23');
 await cancelInline();
 assert.deepEqual(await workspace(),original);
 await edit(date,'2027-02-12');
 assert.match(await date.innerText(),/2027[.-]02[.-]12/);

 await scheduleToggle.focus();
 await page.keyboard.press('Enter');
 await assertScheduleOpen(true);
 assert(await scheduleToggle.evaluate(el=>el===document.activeElement));
 assert(await overviewTable.evaluate(table=>{
  const timeline=table.closest('.panel-body').querySelector('.dp-timeline');
  return Boolean(timeline && timeline.compareDocumentPosition(table)&Node.DOCUMENT_POSITION_FOLLOWING);
 }));
 assert.deepEqual(await overviewTable.locator('th').allTextContents(),expectedHeaders);
 assert.equal(await overviewTable.locator('tbody tr').count(),before.milestones.length);
 await assertActionAlignment(overviewTable);
 assert.match(await cell(overviewTable,pf,'expected').innerText(),/2027[.-]02[.-]12/);
 const detail=cell(overviewTable,pf,'detail');
 await detail.locator('[data-inline-command=edit]').click();
 await detail.locator('[data-inline-control]').fill('접기를 누르기 전 작성한 내용');
 await scheduleToggle.click();
 await dialog.getByRole('button',{name:'계속 편집',exact:true}).click();
 await assertScheduleOpen(true);
 assert.equal(await detail.locator('[data-inline-control]').inputValue(),'접기를 누르기 전 작성한 내용');
 await cancelInline();
 await edit(detail,'개요 표에서 작성한 내용');
 const status=overviewTable.locator('[data-inline-id="'+pf+'"][data-inline-instance=schedule-status]');
 await status.locator('button').click();
 await status.locator('[data-completion-status]').selectOption('완료');
 await saveInline();
 await page.locator('.dp-inline-tools').getByText('실제 완료일을 입력해 주세요.',{exact:true}).waitFor();
 await status.locator('[data-completion-date]').fill('2026-11-12');
 await saveInline();
 await status.locator('[data-inline-command=edit]').waitFor();
 assert.match(await status.innerText(),/완료/);
 assert.match(await overviewTable.locator('[data-inline-id="'+pf+'"][data-inline-instance=schedule-actual]').innerText(),/2026[.-]11[.-]12/);
 assert.match(await detail.innerText(),/개요 표에서 작성한 내용/);

 const rowButtons=(table,id)=>table.locator('tr').filter({has:page.locator('[data-inline-id="'+id+'"][data-inline-field=name]')});
 await rowButtons(overviewTable,pf).getByRole('button',{name:'+ 다음 일정 추가',exact:true}).click();
 let form=dialog.locator('#app-form');
 await form.locator('[name=name]').fill('투자심의');
 await form.locator('[name=expected]').fill('2026-12-10');
 await form.getByRole('button',{name:'저장',exact:true}).click();
 await dialog.waitFor({state:'hidden'});
 const rowOrder=table=>table.locator('tbody tr [data-inline-field=name]').allTextContents();
 const names=await rowOrder(overviewTable);
 assert.equal(names[names.indexOf('본PF')+1],'투자심의');
 const added=(await workspace()).state.projects.find(p=>p.id===selected).milestones.find(row=>row.name==='투자심의');
 await rowButtons(overviewTable,added.id).getByRole('button',{name:'위로',exact:true}).click();
 await page.waitForFunction(()=>[...document.querySelectorAll('#content .dp-schedule-table [data-inline-field=name]')].map(el=>el.textContent).indexOf('투자심의')===2);
 await scheduleToggle.click();
 await assertScheduleOpen(false);
 assert(await scheduleToggle.evaluate(el=>el===document.activeElement));

 await nav('permit');
 await page.getByRole('heading',{name:'공정 MAP',exact:true}).first().waitFor();
 assert.equal(await page.locator('#content .dp-schedule-table').count(),0);
 assert.equal(await page.locator('#content [data-process-schedule]').count(),0);
 await page.locator('[data-tab="design-construction"]').click();
 assert.deepEqual(await page.locator('#content [data-process-schedule]').evaluateAll(tables=>tables.map(table=>table.dataset.processSchedule)),['design','construction']);
 await nav('overview');
 await assertScheduleOpen(false);
 await scheduleToggle.click();
 await assertScheduleOpen(true);
 assert.match(await detail.innerText(),/개요 표에서 작성한 내용/);
 assert.match(await overviewTable.locator('[data-inline-id="'+pf+'"][data-inline-instance=schedule-actual]').innerText(),/2026[.-]11[.-]12/);
 await edit(cell(overviewTable,added.id,'expected'),'2026-12-08');
 await edit(cell(overviewTable,land,'detail'),'개요 표에서 작성한 내용');
 await rowButtons(overviewTable,pf).getByRole('button',{name:'+ 다음 일정 추가',exact:true}).click();
 await dialog.locator('#app-form').getByRole('button',{name:'저장',exact:true}).click();
 await dialog.getByText('단계명을 입력해 주세요.',{exact:true}).waitFor();
 await dialog.getByRole('button',{name:'취소',exact:true}).click();
 await dialog.waitFor({state:'hidden'});
 assert.match(await step('투자심의').locator('time').innerText(),/2026[.-]12[.-]08/);
 await rowButtons(overviewTable,added.id).getByRole('button',{name:'삭제',exact:true}).click();
 await dialog.getByRole('button',{name:'취소',exact:true}).click();
 await dialog.waitFor({state:'hidden'});
 await assertScheduleOpen(true);
 assert.match(await cell(overviewTable,added.id,'name').innerText(),/투자심의/);

 await page.reload();
 await assertScheduleOpen(false);
 assert.match(await step('본PF').locator('time').innerText(),/2026[.-]11[.-]12/);
 assert.match(await step('투자심의').locator('time').innerText(),/2026[.-]12[.-]08/);
 const saved=await workspace(),after=saved.state.projects.find(p=>p.id===selected);
 for(const key of ['permits','landContracts','landPaymentSchedule','loans','construction','processScheduleItems','reportingRules'])assert.deepEqual(after[key],before[key],key);
 assert.deepEqual(saved.state.projects.filter(p=>p.id!==selected),original.state.projects.filter(p=>p.id!==selected));
 await nav('portfolio');
 const projectRow=page.locator('.portfolio-table tbody tr').filter({has:page.locator('[data-project-id="'+selected+'"][data-view=overview]')});
 assert.match(await projectRow.locator('[data-pf-label="다음 일정"]').innerText(),/투자심의\s+2026[.-]12[.-]08/);
 await projectRow.locator('[data-view=overview]').click();
 await page.setViewportSize({width:620,height:900});
 await scheduleToggle.click();
 await assertScheduleOpen(true);
 assert(await overviewTable.evaluate(el=>el.parentElement.scrollWidth>el.parentElement.clientWidth));
 await assertActionAlignment(overviewTable);
 await rowButtons(overviewTable,added.id).getByRole('button',{name:'삭제',exact:true}).click();
 await dialog.locator('#app-form').getByRole('button',{name:'삭제',exact:true}).click();
 await dialog.waitFor({state:'hidden'});
 assert.equal(await cell(overviewTable,added.id,'name').count(),0);
 await assertScheduleOpen(true);
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log(JSON.stringify({oneRowEight:true,permitParity:true,inlineScheduleToggle:true,keyboardFocus:true,draftProtected:true,completionPair:true,addMoveDeleteCancelReload:true,compactViewport:true,rowActionsAligned:true,processMap:true,externalWrites:0}));
}finally{await browser?.close();if(server.listening)await new Promise(resolve=>server.close(resolve));}
