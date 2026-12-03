const assert=require('node:assert/strict');
const {chromium}=require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
// LOCAL-UI-273: isolated browser, in-memory permits only; all server writes blocked.
const checks=[];
async function check(name,fn){try{await fn();checks.push({name,pass:true});}catch(error){checks.push({name,pass:false,error:error.message});}}
const close=(actual,expected,label,tolerance=1)=>assert(Math.abs(actual-expected)<=tolerance,`${label}: ${actual}, expected ${expected}`);
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const context=await browser.newContext({viewport:{width:1440,height:1100}}),page=await context.newPage(),writes=[];
 page.setDefaultTimeout(7000);
 await context.route('**/*',route=>{if(!['GET','HEAD'].includes(route.request().method())){writes.push(route.request().method()+' '+route.request().url());return route.abort();}return route.continue();});
 try{
  await page.goto((process.env.LOCAL_PREVIEW_URL||'http://127.0.0.1:4178/')+'?screen=permits');
  await page.locator('[data-action="permit-layout"][data-layout="map"]').waitFor();
  const storedBefore=await page.evaluate(async()=>JSON.stringify(await (await fetch('/api/workspace')).json()));
  const fixtureBefore=await page.evaluate(()=>{
   const p=App.current(),base=structuredClone(p.permits.find(row=>!row.deletedAt)||{});
   p.permits=Array.from({length:16},(_,i)=>({...structuredClone(base),id:'QA273-'+i,name:'QA273 일정 '+i,deletedAt:null,active:true,stage:'완료',plannedApplication:'2026-01-05',expected:'2026-01-12',application:'2026-01-07',approval:'2026-01-20',supplement:'',predecessorId:'',predecessorIds:[],deemedBy:'',amendsId:'',integratedWith:[],rounds:[{id:'QA273-round-'+i,kind:'review',date:'2026-01-10',note:'QA273 심의 원문',sourcePath:'QA273/round.pdf'}],actionItems:[{id:'QA273-result-'+i,title:'QA273 검토의견 원문',date:'2026-01-11',plansVersion:2,plans:[{id:'QA273-plan-'+i,resultItemId:'QA273-result-'+i,reviewTrackingVersion:1,actionPlan:'QA273 조치계획 원문',authorityReported:false,drawingReflected:true}]}]}));
   const dated=p.permits[1];
   dated.rounds[0].kind='supplement';dated.rounds[0].date='2026-01-12';dated.rounds[0].note='당일 보완 요청 원문';
   dated.actionItems[0].date='2026-01-12';dated.actionItems[0].title='당일 검토 결과 원문';
   App.ui.permitMapWindows={...(App.ui.permitMapWindows||{}),[p.id]:{startMonth:'2026-01',zoom:'week',offset:0}};App.render();return JSON.stringify(App.state);
  });
  await page.locator('[data-action="permit-layout"][data-layout="map"]').click();
  const scroll=page.locator('.permit-timeline-scroll');await scroll.waitFor();
  await page.locator('[data-action="permit-map-zoom"][data-unit="week"]').click();
  const metrics=await scroll.evaluate(el=>{
   const table=el.querySelector('table'),corner=el.querySelector('.permit-timeline-corner'),name=el.querySelector('.permit-timeline-name'),months=el.querySelectorAll('thead tr'),week=[...el.querySelectorAll('.permit-timeline-week')].find(th=>Number(th.colSpan)===7),period=el.querySelector('.permit-timeline-period>span'),symbol=el.querySelector('.permit-timeline-event.planned .permit-timeline-symbol');
   const box=node=>node.getBoundingClientRect(),css=node=>getComputedStyle(node);
   return{label:box(corner).width,header1:box(months[0]).height,header2:box(months[1]).height,header:box(table.tHead).height,week:box(week).width,day:Number(el.dataset.permitDayWidth),bar:parseFloat(css(period).height),diamond:parseFloat(css(symbol).width),diamondHeight:parseFloat(css(symbol).height),maxHeight:parseFloat(css(el).maxHeight),height:box(el).height,overflowX:css(el).overflowX,overflowY:css(el).overflowY,horizontal:el.scrollWidth>el.clientWidth,vertical:el.scrollHeight>el.clientHeight,cornerSticky:css(corner).position,nameSticky:css(name).position};
  });
  await check('IOTA left450/week48/header30+28/bar12/diamond20',()=>{close(metrics.label,450,'fixed name column');close(metrics.week,48,'seven-day week');close(metrics.day,48/7,'daily coordinate scale',0.00001);close(metrics.header1,30,'month header');close(metrics.header2,28,'week header');close(metrics.header,58,'combined header');close(metrics.bar,12,'period thickness',0.1);close(metrics.diamond,20,'diamond width',0.1);close(metrics.diamondHeight,20,'diamond height',0.1);});
  await check('viewport height grows beyond560 and both scroll axes remain usable',()=>{close(metrics.maxHeight,850,'1100px viewport minus250');assert(metrics.height>560,'old 560px cap must be removed');assert(metrics.horizontal&&metrics.vertical,'both axes must overflow');assert.equal(metrics.overflowX,'auto');assert.equal(metrics.overflowY,'auto');});
  await check('each actual date retains exact daily coordinates rather than week snapping',async()=>{
   const points=await page.locator('[data-permit-timeline-row="QA273-0"] .permit-timeline-event').evaluateAll(nodes=>nodes.map(node=>{const symbol=node.querySelector('.permit-timeline-symbol').getBoundingClientRect(),track=node.closest('.permit-timeline-track').getBoundingClientRect();return{date:node.dataset.permitEventDate,x:(symbol.left+symbol.right)/2-track.left};}));
   assert(points.length>=6,'all planned, actual, round and result dates');
   for(const point of points){const day=(Date.parse(point.date+'T00:00:00Z')-Date.UTC(2026,0,1))/86400000;close(point.x,(day+.5)*48/7,point.date+' point center',0.7);}
  });
  await check('same-date records use one exact marker, one preview and individual details',async()=>{
   const row=page.locator('[data-permit-timeline-row="QA273-1"]');
   const sameDate=row.locator('.permit-timeline-event[data-permit-event-date="2026-01-12"]');
   assert.equal(await sameDate.count(),1);
   assert.equal(await sameDate.locator('.permit-timeline-event-count').textContent(),'3');
   assert.equal(await page.evaluate(()=>{const viewer=App.isSampleViewer;try{App.isSampleViewer=()=>true;return App.canUseAction('permit-timeline-date');}finally{App.isSampleViewer=viewer;}}),true);
   const markerX=await sameDate.evaluate(el=>{const r=el.firstElementChild.getBoundingClientRect();return(r.left+r.right)/2-el.closest('.permit-timeline-track').getBoundingClientRect().left;});
   close(markerX,11.5*48/7,'grouped point center',0.7);
   await sameDate.hover();
   const tip=page.getByRole('tooltip');
   await tip.waitFor();
   const entries=tip.locator('.studio-chart-tip-records li');
   assert.equal(await entries.count(),3);
   assert.deepEqual(await entries.locator('strong').allTextContents(),['목표 완료','보완 요청','검토 결과']);
   assert.match(await entries.nth(1).innerText(),/당일 보완 요청 원문/);
   assert.match(await entries.nth(2).innerText(),/당일 검토 결과 원문/);
   assert.doesNotMatch(await tip.innerText(),/실제/);
   await sameDate.focus();await page.keyboard.press('Enter');
   const detail=page.locator('#app-dialog[open] .permit-timeline-date-records');
   await detail.waitFor();
   assert.equal(await detail.locator('details').count(),3);
   await detail.locator('summary').filter({hasText:'보완 요청'}).click();
   await detail.getByText('당일 보완 요청 원문',{exact:true}).waitFor();
   await detail.locator('summary').filter({hasText:'당일 검토 결과 원문'}).click();
   await detail.getByText('QA273 조치계획 원문',{exact:true}).waitFor();
   await page.keyboard.press('Escape');
   assert.equal(await sameDate.evaluate(el=>el===document.activeElement),true);
  });
  await check('left labels and two-row header remain sticky while scrolling',async()=>{
   const before=await scroll.evaluate(el=>{el.scrollLeft=0;el.scrollTop=0;return{left:el.querySelector('.permit-timeline-corner').getBoundingClientRect().left,top:el.querySelector('.permit-timeline-corner').getBoundingClientRect().top};});
   await scroll.evaluate(el=>{el.scrollLeft=300;el.scrollTop=240;});
   await page.waitForTimeout(80);
   const after=await scroll.evaluate(el=>{const c=el.querySelector('.permit-timeline-corner').getBoundingClientRect(),n=el.querySelector('.permit-timeline-name').getBoundingClientRect();return{left:c.left,nameLeft:n.left,top:c.top,x:el.scrollLeft,y:el.scrollTop};});
   assert(after.x>0&&after.y>0);assert.equal(metrics.cornerSticky,'sticky');assert.equal(metrics.nameSticky,'sticky');close(after.left,before.left,'corner left');close(after.nameLeft,before.left,'name left');close(after.top,before.top,'corner top');
   await scroll.evaluate(el=>{el.scrollLeft=0;el.scrollTop=0;});
  });
  await check('period and round graph buttons retain existing detail modal and record data',async()=>{
   const row=page.locator('[data-permit-timeline-row="QA273-0"]');
   // Normal click at a period end avoids the overlapping date hit target.
   const period=row.locator('.permit-timeline-period.planned');await period.click({position:{x:28,y:12}});
   await page.locator('#app-dialog[open] [data-permit-detail-id="QA273-0"]').waitFor();
   await page.keyboard.press('Escape');
   const round=row.locator('[data-permit-event-source="round"]');assert.equal(await round.getAttribute('data-action'),'permit-record-detail');assert.equal(await round.getAttribute('data-tab'),'rounds');assert.equal(await round.getAttribute('data-permit-event-id'),'QA273-round-0');await round.click();
   const panel=page.locator('#app-dialog[open] [data-permit-detail-panel="rounds"]');await panel.waitFor();assert((await panel.innerText()).includes('QA273 심의 원문'));await page.keyboard.press('Escape');
   const result=row.locator('[data-permit-event-source="result"]');assert.equal(await result.getAttribute('data-action'),'permit-record-detail');assert.equal(await result.getAttribute('data-tab'),'results');assert.equal(await result.getAttribute('data-permit-event-id'),'QA273-result-0');
   // Preserve the current native route: result events use the common detail action;
   // the existing results route opens the review/actions page, not a new modal.
   await result.click();await page.waitForFunction(()=>App.ui.permitLayout==='actions');assert((await page.locator('#content').innerText()).includes('QA273 검토의견 원문'));await page.locator('[data-action="permit-layout"][data-layout="map"]').click();await scroll.waitFor();
   assert.deepEqual(await page.evaluate(()=>{const p=App.current().permits[0];return{note:p.rounds[0].note,title:p.actionItems[0].title,plan:p.actionItems[0].plans[0].actionPlan,reported:p.actionItems[0].plans[0].authorityReported};}),{note:'QA273 심의 원문',title:'QA273 검토의견 원문',plan:'QA273 조치계획 원문',reported:false});
  });
  await check('900px viewport uses650px height without rewriting stored records',async()=>{await page.setViewportSize({width:1440,height:900});close(await scroll.evaluate(el=>parseFloat(getComputedStyle(el).maxHeight)),650,'900px viewport minus250');assert.equal(await page.evaluate(()=>JSON.stringify(App.state)),fixtureBefore,'in-memory source unchanged');assert.equal(await page.evaluate(async()=>JSON.stringify(await (await fetch('/api/workspace')).json())),storedBefore,'server workspace unchanged');assert.equal(writes.length,0,'no writes attempted');});
  await check('wheel scrolls inside timeline then continues to page at boundary',async()=>{
   await page.evaluate(()=>{document.querySelector('.main-scroll').scrollTop=0;const s=document.querySelector('.permit-timeline-scroll');s.scrollTop=0;s.scrollLeft=0;});
   const box=await scroll.boundingBox();await page.mouse.move(box.x+box.width-50,Math.min(800,box.y+100));await page.mouse.wheel(0,160);await page.waitForFunction(()=>document.querySelector('.permit-timeline-scroll').scrollTop>0);
   await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);const before=await page.locator('.main-scroll').evaluate(el=>el.scrollTop);await page.mouse.wheel(0,180);await page.waitForFunction(top=>document.querySelector('.main-scroll').scrollTop>top,before);
  });
  await page.reload();await page.locator('[data-action="permit-layout"][data-layout="map"]').click();await scroll.waitFor();
  console.log(JSON.stringify({suite:'LOCAL-UI-273',metrics,checks,writes},null,2));
  if(checks.some(c=>!c.pass))process.exitCode=1;
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
