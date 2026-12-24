import assert from 'node:assert/strict';
import http from 'node:http';
import {installReview} from '../scripts/review/review-directories.mjs';
import {cp,writeFile,copyFile,mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {startPreview} from '../scripts/local-preview/server.mjs';

const built=resolve('dist/review'),prefix='/idm-reviews/',legacy='/idm-review/';
const checkout=await mkdtemp(join(tmpdir(),'idm-publication-'));
const directory=join(checkout,'public');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const mime={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2'};
const server=http.createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(req.method!=='GET'||(!pathname.startsWith(prefix)&&!pathname.startsWith(legacy))){res.writeHead(404).end();return;}
 const file=join(directory,pathname,pathname.endsWith('/')?'index.html':'');
 try{
  const body=await readFile(file);
  res.writeHead(200,{'content-type':mime[file.split('.').at(-1)]||'application/octet-stream'}).end(body);
 }catch{res.writeHead(404).end();}
});
const id='TEST-20261016-B';
const routes=[
 ['projects','portfolio'],['overview','overview','',true],['cost','cost','overview',true],
 ['cost/detail','cost','detail',true],['cost/benchmark','cost','benchmark',true],
 ['financing','finance','loans',true],['process','permit','construction',true],
 ['process/land','permit','land',true],['process/permits','permit','permits',true,'list'],
 ['process/permits/map','permit','permits',true,'map'],['process/permits/actions','permit','permits',true,'actions'],
 ['process/design-construction','permit','design-construction',true],
 ['process/sales','permit','sales',true],['process/registration','permit','registration',true],
 ['documents','document','contracts',true],['reports','report','generate',true],['market/overview','market-overview'],['market','market'],['market/benchmark','cost-ranges','types'],['market/benchmark/cases','cost-ranges','cases'],['market/benchmark/compare','cost-ranges','compare'],['market/benchmark/trends','cost-ranges','trends'],['market/benchmark/contractors','cost-ranges','contractors'],['partners','company'],
 ['laws','law','recent'],['laws/catalog','law','catalog'],['laws/search','law','search'],['feed','feed'],
 ['spec','spec','design'],['spec/menus','spec','menus'],['spec/handoff','spec','handoff'],['spec/history','spec','history'],
 ['access','settings','people'],['access/organizations','settings','organizations'],['access/projects','settings','projects'],
];
let browser;
try{
 const retired=join(directory,legacy);
 const oldRedirect=`<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="robots" content="noindex,nofollow"><title>IGIS 프로젝트</title>
<script>
const url = new URL(location.href);
url.pathname = '/idm-reviews/' + url.pathname.slice('/idm-review/'.length);
location.replace(url.href);
</script><a href="/idm-reviews/">IGIS 프로젝트</a></html>
`;
 await cp(built,retired,{recursive:true});
 await writeFile(join(directory,'index.html'),'unchanged');
 const both=['public/idm-reviews','public/idm-review'];
 assert.deepEqual(await installReview(built,checkout),both);
 await assert.rejects(readFile(join(retired,'review-data/workspace.json')),{code:'ENOENT'});
 const oldPages=['', 'home/', ...routes.map(([path])=>path+'/')];
 for(const path of oldPages){
  const file=join(retired,path,'index.html');
  assert.doesNotMatch(await readFile(file,'utf8'),/<script|<a\s|refresh|idm-reviews/i,'기존 패키지 자동 이동 잔존 '+path);
  await writeFile(file,oldRedirect);
 }
 await writeFile(join(retired,'index.html'),'unrelated');
 await assert.rejects(installReview(built,checkout),/Unexpected legacy review file/);
 assert.equal(await readFile(join(retired,'index.html'),'utf8'),'unrelated');
 await writeFile(join(retired,'index.html'),oldRedirect);
 assert.deepEqual(await installReview(built,checkout),both,'이미 게시된 연결 파일도 교체');
 assert.deepEqual(await installReview(built,checkout),['public/idm-reviews']);
 assert.equal(await readFile(join(directory,'index.html'),'utf8'),'unchanged');
 for(const path of oldPages) {
  const html=await readFile(join(retired,path,'index.html'),'utf8');
  assert.doesNotMatch(html,/<script|<a\s|refresh|idm-reviews/i,'기존 연결 잔존 '+path);
 }
 await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
 const origin='http://127.0.0.1:'+server.address().port,base=origin+prefix;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const context=await browser.newContext(),page=await context.newPage();
 const errors=[],writes=[];
 page.on('pageerror',error=>errors.push(error.message));
 await context.route('**/*',route=>{
  const request=route.request();
  if(request.method()!=='GET')writes.push(request.url());
  return request.method()==='GET'&&(request.url().startsWith(base)||request.url().startsWith(origin+legacy))?route.continue():route.abort();
 });
 page.setDefaultTimeout(9000);
 async function matches(target,path,view,tab,projectId,layout){
  try{
   await target.waitForFunction(({url,view,tab,projectId,layout})=>{
    const {ui}=typeof App==='undefined'?{}:App;
    return location.href===url&&ui?.view===view&&(!tab||ui.tabs[view]===tab)
     &&(!projectId||App.current()?.id===projectId)&&(!layout||(ui.permitLayout||'list')===layout)
     &&!!document.querySelector('#content h1');
   },{url:base+path,view,tab,projectId,layout});
  }catch(error){throw new Error('주소 복원 실패: '+path+' (현재 '+target.url()+')', {cause:error});}
 }

 for(const suffix of ['', 'index.html', 'cost/detail/?project='+id, '?screen=feed&logId=example#item', 'feed/?commentId=example-comment']){
  const url=origin+legacy+suffix;
  const response=await page.goto(url);
  assert.equal(response.status(),200);
  assert.equal(page.url(),url);
  assert.equal(await page.locator('body').innerText(),'');
  assert.equal(await page.locator('script, a, iframe, meta[http-equiv="refresh"]').count(),0);
 }
 const assetPath='market/?asset=TEST-20261016-A';
 await page.goto(base+assetPath);
 await matches(page,assetPath,'market');
 await page.goto(base);
 await matches(page,'projects/','portfolio');
 const rail=page.locator('#sidebar .nav');
 const projects=rail.getByRole('button',{name:'IGIS 프로젝트',exact:true});
 assert.equal(await rail.getByRole('button',{name:'홈',exact:true}).count(),0);
 assert.equal(await rail.locator('.nav-btn').first().getAttribute('data-view'),'portfolio');
 assert.equal(await projects.getAttribute('aria-current'),'page');
 await page.getByRole('heading',{name:'프로젝트 목록',exact:true}).waitFor();
 const placeholder=page.getByText('구축중',{exact:true});
 async function checkDashboard(){
  await placeholder.waitFor();
  assert.equal((await page.locator('#content').innerText()).trim(),'구축중');
  const layout=await placeholder.evaluate(element=>{
   const marker=element.getBoundingClientRect(),parent=element.closest('.main-scroll');
   const area=parent.getBoundingClientRect();
   return {size:getComputedStyle(element).fontSize,
    x:marker.left+marker.width/2-area.left-parent.clientWidth/2,
    y:marker.top+marker.height/2-area.top-parent.clientHeight/2};
  });
  assert.equal(layout.size,'28px','대시보드 안내 글자 크기');
  assert(Math.abs(layout.x)<=1&&Math.abs(layout.y)<=1,'대시보드 본문 중앙 정렬 '+JSON.stringify(layout));
  assert.equal(await page.locator('iframe.workplace-market-frame').count(),0);
 }
 const marketTitle=rail.getByRole('heading',{name:'시장 & 섹터',exact:true});
 assert.equal(await marketTitle.count(),1,'시장 & 섹터는 메뉴 묶음 제목');
 const groups=rail.locator('.studio-project-nav, .studio-market-nav');
 assert.deepEqual(await groups.evaluateAll(items=>items.map(group=>group.getAttribute('aria-label'))),
  ['IGIS 프로젝트','시장 & 섹터'],'두 대메뉴의 접근성 이름');
 async function checkMenuTextSizes(){
  const rows=await groups.evaluateAll(items=>items.map(group=>
   Array.from(group.querySelectorAll(':scope > .nav-btn .nav-text, :scope > h2'),label=>({
    text:label.textContent,size:getComputedStyle(label).fontSize,width:label.getBoundingClientRect().width,
   }))
  ));
  assert.deepEqual(rows.map(group=>group.length),[7,5]);
  for(const group of rows)for(const label of group){
   assert(label.width>0,label.text+' 메뉴 글자 표시');
   assert.equal(label.size,'14px',label.text+' 메뉴 글자 크기');
  }
 }
 await checkMenuTextSizes();
 await rail.getByRole('button',{name:'IGIS 프로젝트',exact:true}).click();
 await matches(page,'projects/','portfolio');
 await page.getByRole('heading',{name:'IGIS 프로젝트 현황',exact:true}).waitFor();
 assert.deepEqual(await rail.locator('.studio-project-nav [data-view]').evaluateAll(items=>items.map(item=>item.dataset.view)),
  ['portfolio','overview','cost','finance','permit','document','report']);
 const marketGroup=rail.getByRole('group',{name:'시장 & 섹터',exact:true});
 assert.deepEqual(await marketGroup.locator(':scope > [data-view]').evaluateAll(items=>items.map(item=>item.dataset.view)),
  ['market','cost-ranges','company','law']);
 assert.equal(await rail.locator('.studio-market-nav + [data-view="feed"]').count(),1);
 async function checkMarketMenuAlignment(){
  const positions=await marketGroup.locator('.nav-btn').evaluateAll(buttons=>buttons.map(button=>({
   icon:button.querySelector('.local-nav-icon').getBoundingClientRect().left,
   text:button.querySelector('.nav-text').getBoundingClientRect().left,
  })));
  for(const position of positions.slice(1))assert.deepEqual(position,positions[0],'시장 메뉴의 아이콘과 텍스트 시작 위치');
 }
 await checkMarketMenuAlignment();
 assert.equal(await marketTitle.locator('svg,button,a').count(),0);
 assert.equal(await marketTitle.evaluate(el=>el.tabIndex),-1);
 const titleStart=await marketTitle.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);return r.getBoundingClientRect().left});
 const iconStart=await marketGroup.locator('.local-nav-icon').first().evaluate(el=>el.getBoundingClientRect().left);
 assert(Math.abs(titleStart-iconStart)<=1,'제목은 하위 메뉴 아이콘 시작선에 정렬');
 await marketTitle.click();
 await matches(page,'projects/','portfolio');
 await rail.locator('[data-view="report"]').focus();
 await page.keyboard.press('Tab');
 assert.equal(await page.locator(':focus').getAttribute('data-view'),'market');
 await page.goto(base+'market/overview/');
 await matches(page,'market/overview/','market-overview');
 assert.equal(await page.locator('#content h1').textContent(),'시장·섹터 정보');
 await checkDashboard();
 await page.reload();
 await matches(page,'market/overview/','market-overview');
 const originalSize=page.viewportSize();
 await page.setViewportSize({width:390,height:844});
 await checkDashboard();
 const reopen=page.locator('#topbar [data-action="sidebar-toggle"]');
 const wasHidden=await rail.isHidden();
 if(wasHidden)await reopen.click();
 await checkMenuTextSizes();
 if(wasHidden)await page.locator('#sidebar [data-action="sidebar-toggle"]').click();
 await page.setViewportSize(originalSize);
 const mapButton=marketGroup.getByRole('button',{name:'Project MAP',exact:true});
 await mapButton.click();
 await matches(page,'market/','market');
 assert.equal(await mapButton.getAttribute('aria-current'),'page');
 await page.reload();
 await matches(page,'market/','market');
 await page.goBack();
 await matches(page,'market/overview/','market-overview');
 await checkDashboard();
 await page.goBack();
 await matches(page,'projects/','portfolio');

 await page.goto(base+'home/');
 await matches(page,'projects/','portfolio');
 await page.reload();
 await matches(page,'projects/','portfolio');
 await projects.click();
 assert.equal(await projects.getAttribute('aria-current'),'page');

 for(const [path,view,tab,project,layout] of routes){
  const query=project?'?project='+id:view==='feed'?'?screen=feed':'';
  await page.goto(base+path+'/'+query);
  await matches(page,path+'/'+query,view,tab,project?id:'',layout);
  if(tab==='contractors')assert.equal(await page.locator('.cb-company').count(),17);
  if(tab==='trends'){
   await page.locator('.ct-plot').waitFor();
   assert.equal(await page.locator('.ct-filters [name=series]').inputValue(),'비주거용건물');
   assert.equal(await page.locator('.ct-table tbody tr').count(),12);
  }
 }
 await page.goto(base+'?screen=finance&project='+id);
 await matches(page,'financing/?project='+id,'finance','loans',id);
 await page.goto(base+'process/land/?project=UNKNOWN');
 await page.waitForFunction(()=>App.ui.view==='permit'&&App.ui.tabs.permit==='land'&&!location.search.includes('UNKNOWN'));
 await page.goto(base+'overview/?project=TEST-20261016-A');
 await matches(page,'overview/?project=TEST-20261016-A','overview','','TEST-20261016-A');
 await page.goto(base+'projects/');
 await page.locator('#sidebar [data-view="cost"]').click();
 await page.waitForURL(/\/cost\/\?project=/);
 await page.locator('#content [data-tab="detail"]').click();
 await page.waitForURL(/\/cost\/detail\/\?project=/);
 await page.locator('#sidebar-project-select').selectOption(id);
 const detailPath='cost/detail/?project='+id;
 await matches(page,detailPath,'cost','detail',id);
 await page.goBack();
 await matches(page,'cost/detail/?project=TEST-20261016-A','cost','detail','TEST-20261016-A');
 await page.goForward();
 await matches(page,detailPath,'cost','detail',id);
 await page.setViewportSize({width:700,height:900});
 await page.locator('#sidebar [data-action="sidebar-toggle"]').click();
 await page.reload();
 await matches(page,detailPath,'cost','detail',id);
 assert.equal(await page.locator('#sidebar').isHidden(),true);
 const copied=await context.newPage();
 await copied.goto(page.url());
 await matches(copied,detailPath,'cost','detail',id);
 await copied.close();

 await page.goto(base+'process/permits/?project='+id);
 assert.equal(await page.locator('#content [data-action="permit-layout"][data-layout="map"]').count(),0);
 await page.goto(base+'process/permits/map/?project='+id);
 await matches(page,'process/permits/map/?project='+id,'permit','permits',id,'map');
 await page.locator('#content [data-action="permit-layout"][data-layout="actions"]').click();
 await matches(page,'process/permits/actions/?project='+id,'permit','permits',id,'actions');
 await page.goBack();
 await matches(page,'process/permits/map/?project='+id,'permit','permits',id,'map');
 await page.goForward();
 await matches(page,'process/permits/actions/?project='+id,'permit','permits',id,'actions');

 await page.evaluate(()=>App.setDraftGuard({label:'주소 이동 검수',isDirty:()=>true,discard:()=>{}}));
 await page.goBack();
 const alert=page.locator('#app-dialog');
 await alert.getByText('저장하지 않은 변경',{exact:true}).waitFor();
 await matches(page,'process/permits/actions/?project='+id,'permit','permits',id,'actions');
 await alert.getByRole('button',{name:'계속 편집'}).click();
 await matches(page,'process/permits/actions/?project='+id,'permit','permits',id,'actions');
 await page.goBack();
 await alert.getByRole('button',{name:'변경 버리고 이동'}).click();
 await matches(page,'process/permits/map/?project='+id,'permit','permits',id,'map');

 await page.goto(base+'?screen=feed&logId=example&commentId=example-comment',{waitUntil:'domcontentloaded'});
 await matches(page,'feed/?screen=feed&logId=example&commentId=example-comment','feed');
 await page.locator('.studio-feed-host iframe').waitFor();
 assert.deepEqual(errors,[]);
 assert.deepEqual(writes,[]);
 const fixture=await mkdtemp(join(tmpdir(),'idm-route-preview-'));
 let localServer;
 try{
  await copyFile('deployment/review-data/workspace.json',join(fixture,'original-workspace.json'));
  localServer=await startPreview({port:0,directory:fixture});
  const local='http://127.0.0.1:'+localServer.address().port;
  const response=await fetch(local+'/process/permits/map/?project='+id);
  assert.equal(response.status,200);
  assert.match(await response.text(),/src="\/studio\.js"/);
  assert.equal((await fetch(local+'/page-routes.js')).status,200);
  assert.equal((await fetch(local+'/market/overview/')).status,200);
  assert.equal((await fetch(local+'/process/invalid/')).status,404);
 }finally{
  if(localServer)await new Promise(resolve=>localServer.close(resolve));
  await rm(fixture,{recursive:true,force:true});
 }
 console.log(routes.length+'개 정적 주소, 사업·하위 탭 복원, 브라우저 이동·편집 보호, 구 주소 빈 화면·새 주소 Feed 및 로컬 직접 주소 확인');
}finally{
 await browser?.close();
 if(server.listening)await new Promise(resolve=>server.close(resolve));
 await rm(checkout,{recursive:true,force:true});
}
