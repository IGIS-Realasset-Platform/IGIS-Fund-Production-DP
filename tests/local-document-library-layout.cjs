const assert = require('node:assert/strict');
const {mkdtemp, readFile, writeFile, rm} = require('node:fs/promises');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
 const {startPreview} = await import('../scripts/local-preview/server.mjs');
 const directory = await mkdtemp(join(tmpdir(), 'idm-library-layout-'));
 let server, browser;
 try {
  const seed = JSON.parse(await readFile('deployment/review-data/workspace.json', 'utf8'));
  const project = seed.projects[0];
  const document = {id:'library-layout-long', title:'긴 제목과 실제 상세 진입을 유지하는 계약·문서 목록 검수 자료 '.repeat(3), date:'2026-12-08', number:'L-1', revision:'1', versionGroup:'layout-check', isCurrent:true, category:'기술검토', status:'확정', issuer:'긴 발신처 이름 '.repeat(4), recipient:'수신처', location:'공유자료/설계/검토자료/'.repeat(12)+'원문.pdf'};
  project.documents.push(document);
  await writeFile(join(directory,'original-workspace.json'),JSON.stringify(seed));
  server = await startPreview({port:0,directory});
  const origin = 'http://127.0.0.1:'+server.address().port;
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page = await browser.newPage({viewport:{width:1280,height:780},reducedMotion:'reduce'});
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/') ? r.continue() : r.abort());
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__copiedPath=value}}}));
  await page.goto(origin+'/documents/?project='+project.id);
  const wrap=page.locator('.document-library > .table-wrap');
  await wrap.waitFor();
  assert.equal(await page.locator('.document-library > .table-toolbar').evaluate(el=>getComputedStyle(el).borderBottomWidth),'0px','검색 도구와 표 사이 구분선 제거');
  const headers=wrap.locator('thead th');
  const defects=[];
  const headerFonts=await headers.evaluateAll(els=>els.slice(0,6).map(el=>getComputedStyle(el).fontSize));
  assert.equal(new Set(headerFonts).size,1,'상대방·일자 머리글과 나머지 열의 글자 크기');
  if((await headers.nth(2).textContent()).trim()!=='상대방')defects.push('상대방 열 이름');
  const handles=await wrap.locator('[data-table-col-resize]').count();
  if(handles)defects.push('남아 있는 열 조절 손잡이 '+handles+'개');
  for (const kind of ['contract', 'document']) {
   const id = kind === 'document' ? document.id : project.contracts.find(c =>
    !c.deletedAt && !c.payments?.length && !project.fundForecasts?.some(f => f.replacedBy?.contractId === c.id)
   ).id;
   const row = wrap.locator('tr[data-library-kind="'+kind+'"][data-library-id="'+id+'"]');
   const source=kind==='contract'?project.contracts.find(c=>c.id===id):document;
   const date=kind==='contract'?source.revisions.filter(r=>!r.deletedAt).at(-1).date:source.date;
   const party=kind==='contract'?source.counterparty:[source.issuer,source.recipient].filter(Boolean).join(' / ');
   const measurements=await row.evaluate(el=>{
    function field(index){
     const cell=el.cells[index],walker=window.document.createTreeWalker(cell,NodeFilter.SHOW_TEXT);
     let node;
     while(node=walker.nextNode()){
      const text=node.textContent.trim();
      if(!text||node.parentElement.closest('[hidden],.sr-only')||!node.parentElement.getClientRects().length)continue;
      return {text,size:getComputedStyle(node.parentElement).fontSize};
     }
    }
    return [field(2),field(3)];
   });
   assert.equal(await row.locator('time').getAttribute('datetime'),date,'표시용 날짜 축약 후에도 원래 날짜 보존');
   if(measurements[0]?.text!==party.trim() || measurements[0]?.size!=='13px')defects.push([kind,'상대방',measurements[0]]);
   if(measurements[1]?.text!==date.slice(2).replaceAll('-','.') || measurements[1]?.size!=='13px')defects.push([kind,'일자',measurements[1]]);
   for (const label of ['복사','삭제']) {
    const button = row.getByRole('button', {name:label, exact:true});
    await button.click({trial:true});
    const size = await button.evaluate(el => {
     const rect = el.getBoundingClientRect();
     const style=getComputedStyle(el);
     return {height:rect.height,width:rect.width,font:style.fontSize,
      outlined:['Top','Right','Bottom','Left'].every(k=>parseFloat(style['border'+k+'Width'])>0 && !['none','hidden'].includes(style['border'+k+'Style']) && !['transparent','rgba(0, 0, 0, 0)'].includes(style['border'+k+'Color']))};
    });
    if(!size.outlined)defects.push([kind,label,'평상시 테두리']);
    assert.ok(size.height === 24 && size.width <= 40 && size.font === '12px', kind+' '+label+' '+JSON.stringify(size));
   }
   const actions=await row.evaluate(el=>{
    const copy=el.querySelector('[data-action$="copy-path"],[data-action="document-copy"]').getBoundingClientRect();
    const del=el.querySelector('[data-action$="-delete"]').getBoundingClientRect();
    const edge=el.lastElementChild.getBoundingClientRect().right;
    return {shared:!!el.lastElementChild.querySelector('[data-action$="copy-path"],[data-action="document-copy"]'),gap:del.left-copy.right,upper:Math.abs(del.top-copy.top),right:edge-del.right};
   });
   if(!actions.shared || actions.gap!==8 || actions.upper>1 || actions.right>17)defects.push([kind,'우측 버튼 배치',actions]);
   await row.getByRole('button', {name:'삭제', exact:true}).press('Enter');
   const dialog = page.locator('#app-dialog[open]');
   await dialog.getByText('정말 삭제하시겠습니까?').waitFor();
   await page.keyboard.press('Escape');
   await dialog.waitFor({state:'hidden'});
   assert.ok(await row.isVisible());
  }
  assert.deepEqual(defects,[],'계약·문서 제목·열 조절·값·날짜·평상시 테두리·오른쪽 정렬');
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const violations=[];
  for(const width of [1024,1280,1440,1920]) {
   await page.setViewportSize({width,height:780});
   await settle();
   const pathInsets = await wrap.locator('tr > :nth-child(6)').evaluateAll(cells =>
    [...new Set(cells.map(cell => getComputedStyle(cell).paddingInlineStart))]);
   assert.deepEqual(pathInsets, ['16px'], width+'px 원본 경로 머리글과 본문의 시작 여백');
   const metrics=await wrap.evaluate(el=>({overflow:el.scrollWidth-el.clientWidth,tableWidth:el.querySelector('table').getBoundingClientRect().width,available:el.clientWidth,last:el.querySelector('tbody tr').lastElementChild.getBoundingClientRect().right-el.getBoundingClientRect().right,layout:getComputedStyle(el.querySelector('table')).tableLayout}));
   if(metrics.overflow>1||metrics.last>1)violations.push({width,...metrics});
   const insets=await wrap.evaluate(el=>{
    const card=el.parentElement,outer=card.getBoundingClientRect(),inner=el.getBoundingClientRect(),style=getComputedStyle(card);
    return [inner.left-outer.left-parseFloat(style.borderLeftWidth),outer.right-inner.right-parseFloat(style.borderRightWidth),outer.bottom-inner.bottom-parseFloat(style.borderBottomWidth)];
   });
   assert.ok(insets.every(space=>Math.abs(space-18)<=1),width+'px 박스 안쪽의 좌우·아래 여백 '+insets);
   const clipped=await wrap.evaluate(el=>[...el.querySelectorAll('tbody tr')].flatMap(row=>[3,4].flatMap(index=>{
    const cell=row.cells[index];
    if(!cell)return [];
    const bounds=cell.getBoundingClientRect(),walker=document.createTreeWalker(cell,NodeFilter.SHOW_TEXT);
    const result=[];
    let text;
    while(text=walker.nextNode()){
     if(!text.textContent.trim()||text.parentElement.closest('.sr-only, [hidden]'))continue;
     const range=document.createRange();range.selectNodeContents(text);
     for(const box of range.getClientRects())if(box.left<bounds.left-1||box.right>bounds.right+1)result.push({index,text:text.textContent});
    }
    return result;
   })));
   assert.deepEqual(clipped,[],width+'px 일자·계약금액 원문이 셀 안에서 잘리지 않음');
  }
  assert.deepEqual(violations,[],'일반 데스크톱 폭에서 마지막 삭제 열까지 가로스크롤 없이 접근');
  const row=page.locator('[data-library-id="'+document.id+'"]');
  assert.equal(await row.locator('.library-title-text').getAttribute('title'),document.title);
  const path=row.locator('.library-origin-path');
  assert.equal(await path.textContent(),document.location,'원본 경로 전체 원문 보존');
  assert.equal(await path.getAttribute('title'),document.location);
  async function checkTruncation(){
   const box=await path.evaluate(el=>{
    const style=getComputedStyle(el);
    return {whiteSpace:style.whiteSpace,textOverflow:style.textOverflow,overflowX:style.overflowX,
     clipped:el.scrollWidth>el.clientWidth+1,oneLine:el.clientHeight<=Math.ceil(parseFloat(style.lineHeight))+1};
   });
   assert.equal(box.whiteSpace,'nowrap');
   assert.equal(box.textOverflow,'ellipsis');
   assert.ok(['hidden','clip'].includes(box.overflowX));
   assert.ok(box.clipped&&box.oneLine,'긴 경로의 한 줄 말줄임');
  }
  await checkTruncation();
  await path.focus();
  await path.press('End');
  assert.ok(await path.evaluate(el=>el===document.activeElement),'경로에 키보드로 접근');
  await row.locator('[data-action="document-copy"]').click();
  assert.equal(await page.evaluate(()=>window.__copiedPath),document.location,'전체 경로 복사');
  await page.locator('#libraryKind').selectOption('contract');
  assert.equal(await page.locator('[data-library-kind="document"]').count(),0);
  assert.ok(await page.locator('[data-library-kind="contract"]').count()>0);
  await page.locator('#libraryKind').selectOption('document');
  assert.equal(await page.locator('[data-library-kind="contract"]').count(),0);
  assert.ok(await page.locator('[data-library-kind="document"]').count()>0);
  await page.setViewportSize({width:390,height:780});
  await settle();
  const mobile=await wrap.evaluate(el=>({scroll:el.scrollWidth-el.clientWidth,bodyOverflow:document.documentElement.scrollWidth-innerWidth}));
  assert.ok(mobile.scroll>0,'좁은 창은 표 내부 가로스크롤로 모든 열 접근');
  assert.ok(mobile.bodyOverflow<=1,'문서 전체는 화면 밖으로 넘치지 않음');
  await wrap.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
  assert.ok(await row.locator('[data-action="document-delete"]').isVisible());
  await checkTruncation();
  await page.setViewportSize({width:1440,height:780});
  await page.locator('#libraryKind').selectOption('all');
  await settle();
  assert.equal(await wrap.locator('[data-table-col-resize]').count(),0);
  console.log('계약·문서 목록 4개 데스크톱 폭·모바일, 열 조절 제거, 상대방·날짜 13px, 경로 말줄임·복사·우측 버튼 검증 통과');
 } finally {
  await browser?.close();
  if(server)await new Promise(done=>server.close(done));
  await rm(directory,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
