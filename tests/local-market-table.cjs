const assert = require('node:assert/strict');
const { mkdtemp, copyFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE ||
    '/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright',
);

(async () => {
  const { startPreview } = await import('../scripts/local-preview/server.mjs');
  const directory = await mkdtemp(join(tmpdir(), 'market-projects-'));
  let server, browser;
  try {
    await copyFile('deployment/review-data/workspace.json', join(directory, 'original-workspace.json'));
    server = await startPreview({ directory, port: 0 });
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({
      executablePath:
        process.env.CHROMIUM_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(9000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const bounds = async el => el.evaluate(b=>{ const r=b.getBoundingClientRect(); return [r.left,r.width,r.top,r.height].map(Math.round); });
    const widths=[1680,1440,1280,1024,768,390];
    const baseline={};
    await page.goto(origin+'/projects/');
    const panel=page.locator('.pf-list-card').first();
    await panel.waitFor();
    for (const width of widths){
      await page.setViewportSize({width,height:880});
      await page.waitForTimeout(270);
      baseline[width]=[await bounds(panel),await bounds(page.locator('.portfolio-table').first())];
    }
    console.log('Projects',JSON.stringify(baseline));
    await page.setViewportSize({width:1440,height:880});
    await page.goto(origin+'/market/');
    const map=page.frameLocator('.workplace-market-frame');
    await map.locator('.building-card').first().waitFor({state:'attached',timeout:20000});
    const byName=(scope,name)=>scope.getByRole('button',{name,exact:true});
    const shot=async label=>{if(process.env.MAP_SHOTS)await page.screenshot({path:'/private/tmp/417-'+label+'.png'});};
    const checkTools=async context=>{
      const igis=byName(context,'이지스 자산 보기');
      const list=byName(context,'리스트 보기');
      const [a,b]=await Promise.all([igis.boundingBox(),list.boundingBox()]);
      assert(a.y < b.y-5 || (a.x+a.width <= b.x && Math.abs(a.y-b.y)<5),'이지스자산 다음에 리스트 보기');
      assert.equal(await list.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(37, 57, 133)');
    };
    await checkTools(map);
    await shot('map');
    await byName(map,'리스트 보기').click({timeout:3500});
    const grid=map.getByRole('table',{name:'자산 목록'});
    await grid.waitFor();
    await grid.locator('tr[data-asset="TEST-20261016-B"]').waitFor();
    await grid.locator('tr').filter({hasText:'이오타 서울'}).first().waitFor();
    const headers=async table=>table.locator('th').allTextContents();
    assert.deepEqual(await headers(grid),['권역','자산명','상태','사업주체','시공사','연면적','준공 예정']);
    assert(await grid.locator('th.at-party').first().evaluate(el=>el.offsetWidth < el.closest('table').offsetWidth*0.14));
    const unit=(context,to)=>byName(context,'연면적 '+to+'로 전환');
    const yongin=table=>table.locator('tr[data-asset="TEST-20261016-B"] td.at-number').first();
    assert.equal(await yongin(grid).innerText(),'12,102평');
    const order=()=>grid.locator('tbody tr').evaluateAll(items=>items.map(tr=>tr.dataset.asset));
    const original=await order();
    await unit(map,'m²').click();
    assert.equal(await yongin(grid).innerText(),'40,005m²');
    assert.deepEqual(await order(),original);
    await shot('area');
    await unit(map,'평').click();
    assert.equal(await yongin(grid).innerText(),'12,102평');
    await shot('list');
    console.log('Rows',await grid.locator('tbody tr').count());
    const search=map.getByRole('textbox',{name:'건물 검색'});
    const rows=grid.locator('tbody tr');
    const ids=async grid=>grid.locator('tbody tr').evaluateAll(items=>items.map(tr=>tr.dataset.asset).sort());
    const expected=await ids(grid);
    const total=expected.length;
    const scope=name=>map.getByRole('group',{name:'자산 구분'}).getByRole('button',{name:new RegExp('^'+name)});
    assert(total>3);
    assert.equal(await rows.locator('.at-status').filter({hasText:'실물'}).count(),0);
    assert.equal(await rows.filter({hasText:'용인 스마트허브'}).count(),1);
    await scope('경쟁').click();
    const others=await rows.count();
    assert(others>0 && others<total);
    console.log('경쟁',others,'이지스',total-others);
    assert.equal(await rows.filter({hasText:'용인 스마트허브'}).count(),0);
    assert.equal(await rows.locator('.at-owner').count(),0);
    const competitor=rows.nth(Math.min(others-1,16));
    const key=await competitor.getAttribute('data-asset');
    await competitor.evaluate(el=>el.scrollIntoView({block:'center'}));
    const scroll=()=>map.locator('.asset-table-scroll').evaluate(el=>el.scrollTop);
    const position=await scroll();
    assert(position>0);
    await unit(map,'m²').click();
    await competitor.locator('td.at-region').click();
    await page.waitForURL('**/market/?asset='+key);
    await map.locator('.asset-hero').first().waitFor();
    await page.goBack();
    await grid.waitFor();
    assert.equal(await scroll(),position);
    await unit(map,'평').click();
    assert.equal(await scope('경쟁').getAttribute('aria-pressed'),'true');
    await scope('이지스').click();
    assert.equal(await rows.count(),total-others);
    assert.equal(await rows.locator('.at-owner').count(),0);
    assert.equal(await rows.filter({hasText:'용인 스마트허브'}).count(),1);
    await scope('전체').click();
    await byName(map,'연면적').click();
    const areas=await rows.locator('td.at-number:nth-last-child(2)').allTextContents();
    const numbers=areas.map(v=>Number(v.replace(/[^0-9]/g,''))).filter(Boolean);
    assert.deepEqual(numbers,[...numbers].sort((a,b)=>a-b));
    await byName(map,'준공 예정').click();
    await search.fill('zzzznotfound');
    await map.getByText('검색 결과가 없습니다.',{exact:true}).waitFor();
    await byName(map,'검색조건 초기화').click();
    await search.fill('용인 스마트허브');
    await rows.first().getByRole('button').press('Enter');
    await page.waitForURL('**/market/?asset=TEST-20261016-B');
    const close=map.locator('.project-detail .igis-panel-close').first();
    await close.waitFor();
    await shot('detail');
    await close.click();
    await grid.waitFor();
    assert.equal(await search.inputValue(),'용인 스마트허브');
    await byName(map,'지도 보기').click();
    await map.locator('.building-card[data-building-id="TEST-20261016-B"]').waitFor();
    await byName(map,'리스트 보기').click();
    assert.equal(await search.inputValue(),'용인 스마트허브');
    await byName(map,'검색조건 초기화').click();
    await map.getByRole('button',{name:/^건물 상태:/}).click();
    await map.getByRole('menuitemradio',{name:'실물',exact:true}).click();
    await byName(map,'준공년도').waitFor();
    await shot('operating');
    assert.equal(await rows.locator('.at-status').filter({hasText:'개발중'}).count(),0);
    await byName(map,'검색조건 초기화').click();
    console.log('Scope, sort, search, empty, IGIS detail and map return PASS');
    for(const width of [1440,1680,1280,1024,768,390]){
      await page.setViewportSize({width,height:880});
      await page.waitForTimeout(650);
      if(width===390){
        const menu=page.locator('#sidebar [data-action="sidebar-toggle"]');
        if(await menu.isVisible())await menu.click();
      }
      await grid.waitFor({timeout:3500});
      await grid.locator('tbody tr').first().waitFor();
      await shot(width);
      const box=await map.locator('.asset-table-panel').boundingBox();
      assert.deepEqual([Math.round(box.x),Math.round(box.width)],baseline[width][0].slice(0,2),'프로젝트 좌우 여백 '+width);
      assert(await grid.evaluate(g=>g.scrollWidth<=g.parentElement.clientWidth+1),'가로 넘침 '+width);
      const tabs=await map.locator('.asset-scope').boundingBox();
      assert(tabs.y+tabs.height <= (await search.boundingBox()).y,'검색창 겹침 '+width);
      console.log(width,box.x,box.width);
    }
    await byName(map,'지도 보기').click();
    await byName(map,'지도 내 목록 보기').waitFor();
    await checkTools(map);
    await shot('mobile-map');
    await byName(map,'리스트 보기').click();
    await grid.waitFor();
    await scope('이지스').click();
    await unit(map,'m²').click();
    assert.equal(await yongin(grid).innerText(),'40,005m²');
    await shot('mobile-igis');
    await search.fill('센트럴오피스');
    await rows.first().getByRole('button').click();
    await close.waitFor();
    await close.click();
    await grid.waitFor();
    const direct=await browser.newPage({viewport:{width:1440,height:880}});
    await direct.goto('http://127.0.0.1:5173/');
    await byName(direct,'리스트 보기').click();
    await unit(direct,'m²').click();
    const standalone=direct.getByRole('table',{name:'자산 목록'});
    await standalone.getByText('용인 스마트허브 물류센터 개발사업',{exact:true}).waitFor();
    await direct.getByRole('button',{name:/^건물 상태:/}).click();
    await direct.getByRole('menuitemradio',{name:'개발중',exact:true}).click();
    await standalone.locator('tr').filter({hasText:'이오타 서울'}).first().waitFor();
    // The first catalog response may precede the grouping of multi-building complexes.
    await direct.waitForFunction(count=>document.querySelectorAll('.asset-table tbody tr').length===count,total);
    assert.deepEqual(await ids(standalone),expected);
    assert.equal(await yongin(standalone).innerText(),'40,005m²');
    await standalone.locator('tr').filter({hasText:'용인 스마트허브'}).getByRole('button').click();
    await direct.waitForURL(url=>url.searchParams.get('asset')==='TEST-20261016-B');
    await direct.locator('.project-detail .igis-panel-close').first().click();
    await byName(direct,'지도 보기').click();
    await direct.locator('.map-shell').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS standalone + embedded: width, scroll, mobile, URL, map return');
  } finally {
    await browser?.close();
    server?.close();
    await rm(directory,{recursive:true,force:true});
  }
})().catch(e=>{ console.error(e); process.exitCode=1; });
