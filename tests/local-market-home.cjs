const assert = require('node:assert/strict');
const {mkdtemp, copyFile, rm} = require('node:fs/promises');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const {startPreview} = await import('../scripts/local-preview/server.mjs');
  const directory = await mkdtemp(join(tmpdir(), 'market-home-'));
  let server, browser;
  try {
    await copyFile('deployment/review-data/workspace.json',join(directory,'original-workspace.json'));
    server = await startPreview({port:0,directory});
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    const base = process.env.MARKET_TEST_BASE || origin;
    assert.equal((await page.request.get(base + '/project-map-preview.mjs')).status(),404,'프로젝트 데이터를 MAP으로 보내는 모듈은 제공하지 않음');
    const authorizations = [];
    page.on('response', response => { if (/oapi\.map\.naver\.com\/v3\/auth\?/.test(response.url())) authorizations.push(response.status()); });
    await page.goto(base + '/projects/');
    const sidebar = page.locator('#sidebar');
    const marketGroup = sidebar.getByRole('group',{name:'시장 & 섹터',exact:true});
    const marketButton = marketGroup.getByRole('button',{name:'Project MAP',exact:true});
    await marketButton.click();
    await page.waitForURL('**/market/**');
    const host = page.locator('.workplace-market-host');
    const frame = page.locator('iframe[title="Workplace Seoul 시장정보"]');
    await frame.waitFor({timeout:5000});
    const inside = frame.contentFrame();
    const status = inside.getByRole('button',{name:/^건물 상태:/});
    async function checkInitialFilter() {
      await status.waitFor();
      assert.equal(await status.getAttribute('aria-label'),'건물 상태: 개발중','Project MAP 첫 화면에서 개발중이어야 합니다.');
      const document = await (await frame.elementHandle()).contentFrame();
      const source = new URL(document.url());
      assert(['http://127.0.0.1:5173/','https://this8369.github.io/workplace-seoul/'].includes(source.origin+source.pathname));
      assert.equal(source.searchParams.get('status'),'development');
      assert.equal(source.searchParams.get('embed'),'project-map');
      return source;
    }
    const sourceAddress=await checkInitialFilter();
    let phoneMarketRef;
    async function checkTopPhoto(detail, layerScope) {
      const summary=detail.locator('.asset-summary').first();
      await summary.waitFor({timeout:15000});
      const photo=summary.locator(':scope > .asset-photo');
      assert.equal(await photo.count(),1,'사진은 개요의 접힌 영역이 아닌 제목 바로 아래에 있어야 합니다.');
      assert.equal(await detail.locator('.dev-media').count(),0);
      assert(await photo.isVisible());
      assert(await summary.evaluate(el=>{
        const [title,media,metrics]=['.asset-hero','.asset-photo','.asset-metrics'].map(selector=>el.querySelector(selector).getBoundingClientRect());
        return media.height>0 && title.bottom<=media.top+1 && media.bottom<=metrics.top+1;
      }),'제목·주소 → 사진 → 주요 지표 순서');
      const modes=photo.locator('.asset-media-kinds button');
      assert.equal(await modes.first().getAttribute('aria-pressed'),'true');
      if(!layerScope) return;
      await modes.last().click();
      assert.equal(await modes.last().getAttribute('aria-pressed'),'true');
      await photo.locator('.asset-media-expand').click();
      const close=layerScope.getByRole('button',{name:'확대 보기 닫기'});
      await close.waitFor({timeout:3500});
      await close.press('Escape');
      await close.waitFor({state:'hidden'});
      await modes.first().click();
      assert.equal(await modes.first().getAttribute('aria-pressed'),'true');
    }
    async function checkSample(scope) {
      const card=scope.locator('.building-card:has(.igis-badge)').first();
      await card.waitFor();
      const development=await card.evaluate(el=>el.classList.contains('is-development'));
      await card.locator('.card-main').click({timeout:15000});
      await scope.locator('.igis-detail-trigger').first().waitFor({timeout:15000});
      const currentTower=scope.locator('.complex-tabs [aria-selected="true"]');
      const tower=await currentTower.count() ? await currentTower.getAttribute('aria-controls') : null;
      const detail=tower ? scope.locator('#'+tower) : scope;
      await checkTopPhoto(detail);
      const trigger=detail.locator('.igis-detail-trigger').first();
      const panel=scope.locator('.igis-side-panel');
      if(!await panel.isVisible()) await trigger.click();
      await scope.locator('.igis-side-panel, dialog.igis-login[open]').first().waitFor();
      assert.equal(await scope.locator('dialog.igis-login[open], .igis-panel-locked').count(),0,'가상 펀드 조회는 로그인 불필요');
      const summary=panel.locator(development?'.development-summary':'.igis-sample-summary');
      await summary.waitFor({timeout:5000});
      if(tower) {
        assert.equal(await currentTower.getAttribute('aria-controls'),tower);
        assert(await scope.locator('.asset-detail-layout').evaluate(el=>el.querySelector('.asset-detail-main').clientWidth<=el.clientWidth),'모바일 이지스 패널이 동별 상세의 폭을 늘리지 않아야 함');
      }
      if(development){
        assert(await panel.locator('.igis-sample-metrics dd').evaluateAll(values=>values.length===4 && values.every(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().height<30)));
        assert.equal(await panel.locator('.igis-sample').count(),0);
        if (scope===phoneMarketRef) {
          const bounds=await panel.boundingBox();
          assert(bounds.x>=-1 && bounds.x+bounds.width<=391,'모바일 상세 왼쪽 잘림 '+JSON.stringify(bounds));
        }
        for(const [project,cost,price] of [['용인','3,244.8','2,681'],['용산','10,857','2,691'],['중구','5,167.3','2,690']]){
          await panel.getByRole('button',{name:/^가상 프로젝트:/}).click();
          await panel.getByRole('menuitemradio',{name:new RegExp(project)}).click();
          assert((await summary.innerText()).includes(cost));
          assert((await summary.innerText()).includes(price));
        }
        await panel.locator('.igis-panel-unit').click();
        assert.match(await summary.innerText(),/만원\/m²/);
        await panel.locator('.igis-panel-unit').click();
      }
      for(const name of development?['사업비','파이낸싱','공정·현안','사업개요']:['투자·대출','임대·운영','평가·이력','펀드 개요']){
        const tab=panel.getByRole('button',{name,exact:true});
        await tab.click();
        if (scope===phoneMarketRef && process.env.MAP_SHOTS && name==='사업비') await phone.screenshot({path:'/private/tmp/406phone.png'});
        if (development && process.env.MAP_SHOTS && scope!==phoneMarketRef) await panel.screenshot({path:'/private/tmp/406-'+name+'-'+(await panel.evaluate(el=>innerWidth))+'.png'});
        assert.equal(await tab.getAttribute('aria-pressed'),'true');
        assert(await panel.locator('.igis-panel-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      }
      await panel.locator('.igis-panel-close').press('Escape');
      await panel.waitFor({state:'hidden'});
      if(tower) assert.equal(await currentTower.getAttribute('aria-controls'),tower);
      await trigger.click();
      await summary.waitFor();
      assert.equal(await scope.locator('dialog.igis-login[open]').count(),0);
      await panel.locator('.igis-panel-close').click();
      await detail.getByRole('button',{name:'상세 닫기',exact:true}).first().click();
    }
    async function checkAssetCategory(scope, openList) {
      const toggle = scope.getByRole('button',{name:'이지스 자산 보기',exact:true});
      await toggle.click();
      if(openList) await openList();
      const heading = scope.locator('.results-heading');
      const type = heading.getByRole('button',{name:'이지스 자산 유형: 전체',exact:true});
      await type.waitFor({timeout:5000});
      assert.equal(await type.count(),1,'이지스 유형은 오피스 목록 상단의 기존 유형 선택 자리에 표시');
      assert.equal(await scope.locator('.toolbar').getByRole('button',{name:/^이지스 자산 유형:/}).count(),0,'지도 우측에는 유형 선택기가 중복되지 않음');
      await type.click();
      const option = scope.getByRole('menuitemradio',{name:'오피스',exact:true});
      await option.click();
      await heading.getByRole('button',{name:'이지스 자산 유형: 오피스',exact:true}).waitFor();
      await checkSample(scope);
      await toggle.click();
      const office = heading.getByRole('button',{name:'자산 유형: OFFICE',exact:true});
      await office.click();
      const dc = heading.getByRole('menuitemradio',{name:'DC 준비중',exact:true});
      assert.equal(await dc.count(),1,'데이터센터의 표시 이름은 DC');
      assert(await dc.isDisabled());
      const sameLine = await dc.evaluate(row=>{
        const [label,badge] = [...row.children].map(item=>item.getBoundingClientRect());
        return label.right<=badge.left && Math.abs((label.top+label.bottom)-(badge.top+badge.bottom))<=2
          && badge.right<=row.getBoundingClientRect().right;
      });
      assert(sameLine,'DC와 준비중은 같은 줄에 들어가야 함');
      await office.press('Escape');
    }
    await checkAssetCategory(inside);
    async function checkCompetition(scope) {
      const other=scope.locator('.building-card.is-development:not(:has(.igis-badge))').first();
      await other.locator('.card-main').click();
      const detail=scope.locator('.asset-popup[data-development]:visible').first();
      await detail.locator('.asset-summary').waitFor({timeout:15000});
      if(process.env.MAP_SHOTS && scope===phoneMarketRef) {
        const img=detail.locator('.asset-summary .asset-photo img').first();
        await img.waitFor({state:'visible',timeout:12000});
        await img.evaluate(el=>el.decode());
        await phone.screenshot({path:'/private/tmp/407phone.png'});
      }
      await checkTopPhoto(detail,scope);
      const nav=detail.locator('.asset-tabs');
      await nav.getByRole('button',{name:'사업개요',exact:true}).waitFor({timeout:5000});
      assert.doesNotMatch(await detail.innerText(),/시장 임대|임차기업|기준층 전용면적|자산 기록|최근 거래/);
      assert.equal(await detail.locator('.igis-detail-trigger').count(),0);
      if (process.env.MAP_SHOTS && scope!==phoneMarketRef) await detail.screenshot({path:'/private/tmp/407market.png'});
      await detail.getByText('조사 정보 입력',{exact:true}).click();
      const area=detail.locator('input[name=office]');
      await area.fill('999999999');
      await detail.getByText('임시 적용',{exact:true}).click();
      await detail.getByRole('alert').waitFor({timeout:2500});
      await area.fill('1200');
      await detail.locator('select').first().selectOption('일부 사옥');
      await detail.locator('input[name=tenant]').fill('비교용');
      await detail.getByText('임시 적용',{exact:true}).click();
      assert.match(await detail.locator('.asset-metrics').innerText(),/1,200평/);
      await nav.getByRole('button',{name:'인허가·공정'}).click();
      await detail.locator('.supply-steps').first().waitFor({timeout:3500});
      await nav.getByRole('button',{name:'사업비',exact:true}).click();
      await detail.getByText('사업비 입력',{exact:true}).click();
      if(process.env.MAP_SHOTS && scope===phoneMarketRef) await phone.screenshot({path:'/private/tmp/406input.png'});
      await detail.locator('input[name=direct]').fill('27.4');
      await detail.locator('input[name=land]').fill('0');
      await detail.locator('input[name=total]').fill('26');
      await detail.getByText('임시 적용',{exact:true}).click();
      await detail.getByRole('alert').waitFor({timeout:2000});
      await detail.locator('input[name=total]').fill('');
      await detail.getByText('임시 적용',{exact:true}).click();
      const rows=detail.locator('.survey-row');
      assert.equal(await rows.nth(1).locator('strong').first().innerText(),'—');
      assert.equal(await rows.nth(2).locator('strong').first().innerText(),'0');
      assert.equal(await rows.nth(3).locator('strong').first().innerText(),'27.4');
      if(process.env.MAP_SHOTS && scope!==phoneMarketRef) await detail.screenshot({path:'/private/tmp/406cost.png'});
      await rows.nth(3).click();
      await detail.locator('input[name=direct]').fill('89');
      await detail.locator('input[name=direct]').press('Escape');
      assert.equal(await rows.nth(3).locator('strong').first().innerText(),'27.4');
      assert(await detail.locator('.asset-page').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await detail.getByRole('button',{name:'상세 닫기'}).first().click();
    }
    await checkCompetition(inside);

    assert.deepEqual(await marketGroup.getByRole('button').evaluateAll(items=>items.map(item=>item.dataset.view)),
      ['market','company','law']);
    assert.equal(await sidebar.locator('.studio-market-nav + [data-view="feed"]').count(),1);
    async function checkBounds() {
      const bounds = await host.boundingBox();
      const sourceRail = await inside.locator('aside.sidebar').boundingBox();
      assert.ok(sourceRail.x+sourceRail.width<=bounds.x+1,'원본 메뉴가 지도에 노출됨');
      const viewport = page.viewportSize();
      const sidebarWidth = await sidebar.evaluate(el => el.getBoundingClientRect().right);
      assert.ok(Math.abs(bounds.x-Math.max(0,sidebarWidth))<=2,'좌측 여백 '+JSON.stringify(bounds));
      assert.ok(Math.abs(bounds.x+bounds.width-viewport.width)<=2,'우측 여백');
      assert.ok(Math.abs(bounds.y+bounds.height-viewport.height)<=2,'하단 여백');
      return bounds;
    }
    assert.ok((await checkBounds()).y<=1,'지도 상단 여백');
    const cards = inside.locator('.building-card');
    await cards.first().waitFor({timeout:45000});
    assert.equal(await inside.locator('.building-card:not(.is-development)').count(),0);
    await inside.getByRole('group',{name:'지도 조작'}).waitFor();
    const mapDocument = await (await frame.elementHandle()).contentFrame();
    const tilesLoaded = mapDocument.waitForFunction(() => [...document.querySelectorAll('.map-canvas img')].some(image =>
      image.complete && image.naturalWidth >= 128 && !image.src.includes('auth_fail')), null, {timeout:20000}).then(() => true, () => false);
    await status.click();
    await inside.getByRole('menuitemradio',{name:'실물',exact:true}).click();
    await inside.getByRole('button',{name:'건물 상태: 실물',exact:true}).waitFor();
    await inside.getByRole('button',{name:'권역: 권역 전체',exact:true}).click();
    await inside.getByRole('menuitemradio',{name:'YBD',exact:true}).click();
    await inside.getByRole('button',{name:'권역: YBD',exact:true}).waitFor();
    const search = inside.getByRole('textbox',{name:'건물 검색'});
    await search.fill('파크원');
    const office = cards.filter({hasText:'파크원'}).first();
    await office.locator('.card-main').click();
    await inside.getByRole('button',{name:'상세 닫기',exact:true}).first().waitFor();
    const editable=inside.locator('button.review-value:visible').first();
    const readOnly=inside.locator('.overview-fact dd:not(:has(button,a,input)):visible').first();
    await readOnly.hover();
    assert.doesNotMatch(await readOnly.evaluate(value=>getComputedStyle(value).cursor),/url\(/,'조회 전용 값에는 펜 커서 없음');
    await editable.hover();
    const mapEditCursor=await editable.evaluate(button=>decodeURIComponent(getComputedStyle(button).cursor));
    assert.match(mapEditCursor,/url\(.*\) 3 21,\s*pointer$/,'편집 텍스트의 연필 펜촉 좌표');
    assert.match(mapEditCursor,/width=['"]24['"] height=['"]24['"]/);
    assert.match(mapEditCursor,/stroke=['"]#253985['"]/);
    const pencil=editable.locator('.review-pencil');
    assert.equal(await pencil.evaluate(icon=>Number(getComputedStyle(icon).opacity)),0,'마우스 hover에 중복된 우측 연필');
    async function dismissEditEntry(scope){
      const dialog=scope.locator('dialog.igis-login[open], dialog.data-review-dialog[open]');
      await dialog.waitFor();
      await dialog.getByRole('button',{name:/^(로그인 닫기|정보 관리 닫기)$/}).click();
      await dialog.waitFor({state:'hidden'});
    }
    await editable.click();
    await dismissEditEntry(inside);
    await editable.focus();
    await editable.press('Tab');
    await inside.locator('body').press('Shift+Tab');
    assert(await editable.evaluate(button=>button===document.activeElement&&button.matches(':focus-visible')),'편집 가능 값의 키보드 포커스');
    assert.equal(await pencil.evaluate(icon=>Number(getComputedStyle(icon).opacity)),1,'키보드 포커스의 편집 단서');
    await editable.press('Enter');
    await dismissEditEntry(inside);
    await inside.locator('body').press('Escape');
    await sidebar.locator('[data-action="sidebar-toggle"]').click();
    assert.equal(await search.inputValue({timeout:4500}),'파크원');
    const renderedTiles = await tilesLoaded;
    await sidebar.getByRole('button',{name:'IGIS 프로젝트',exact:true}).click();
    await page.waitForURL('**/projects/**');
    assert.equal(await frame.count(),0);
    await marketButton.click();
    await checkInitialFilter();
    assert.equal(await search.inputValue(),'');
    await inside.getByRole('button',{name:'권역: 권역 전체',exact:true}).waitFor();
    await page.setViewportSize({width:390,height:844});
    await page.locator('.workplace-market-host[data-layout="mobile"]').waitFor();
    await inside.locator('aside.is-collapsed').waitFor({state:'attached'});
    await inside.locator('.building-card').first().waitFor({state:'attached',timeout:30000});
    const mobileDocument = await (await frame.elementHandle()).contentFrame();
    await mobileDocument.waitForFunction(() => [...document.querySelectorAll('.map-canvas img')].some(image =>
      image.complete && image.naturalWidth >=128 && !image.src.includes('auth_fail')));
    await checkBounds();
    await page.locator('#topbar [data-action="sidebar-toggle"]').click();
    await sidebar.getByRole('button',{name:'IGIS 프로젝트',exact:true}).click();
    await page.waitForURL('**/projects/**');
    assert.equal(await frame.count(),0);
    await page.goBack();
    await frame.waitFor();
    assert.ok(authorizations.includes(200) && !authorizations.includes(401),'네이버 지도 인증 '+authorizations);
    assert.ok(renderedTiles,'실제 바탕지도 타일 로딩 실패');
    const phone = await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    await phone.goto(base+'/market/');
    const phoneMenu = phone.locator('#sidebar [data-action="sidebar-toggle"]');
    if(await phoneMenu.isVisible()) await phoneMenu.tap();
    const phoneMarket = phoneMarketRef = phone.frameLocator('.workplace-market-frame');
    const list = phoneMarket.getByRole('button',{name:'목록 보기',exact:true});
    await phoneMarket.locator('.building-card').first().waitFor({state:'attached'});
    await checkAssetCategory(phoneMarket, () => list.tap());
    await phoneMarket.locator('.building-card').first().waitFor();
    assert.equal(await phoneMarket.locator('.building-card:not(.is-development)').count(),0);
    await checkCompetition(phoneMarket);
    const phoneCard=phoneMarket.locator('.building-card').first();
    await phoneCard.locator('.card-main').tap();
    const touchEdit=phoneMarket.locator('button.review-value:visible').first();
    await touchEdit.waitFor();
    assert.doesNotMatch(await touchEdit.evaluate(button=>getComputedStyle(button).cursor),/url\(/);
    await touchEdit.tap();
    await dismissEditEntry(phoneMarket);
    await phoneMarket.getByRole('button',{name:'상세 닫기',exact:true}).first().tap();
    await phoneMarket.locator('.mobile-list-handle').tap();
    await list.waitFor();
    const direct=await browser.newPage();
    sourceAddress.search='';
    await direct.goto(sourceAddress.href);
    await direct.getByRole('button',{name:/^건물 상태:/}).click();
    await direct.getByRole('menuitemradio',{name:'개발중',exact:true}).click();
    await checkCompetition(direct);
    await direct.getByRole('button',{name:/^건물 상태:/}).click();
    await direct.getByRole('menuitemradio',{name:'실물',exact:true}).click();
    await checkAssetCategory(direct);
    await direct.getByRole('textbox',{name:'건물 검색'}).fill('파크원');
    await direct.locator('.building-card').filter({hasText:'파크원'}).first().locator('.card-main').click();
    const originalValue=direct.locator('button.review-value:visible').first();
    await originalValue.hover();
    assert.equal(await originalValue.evaluate(button=>decodeURIComponent(getComputedStyle(button).cursor)),mapEditCursor);
    assert.equal(await originalValue.locator('.review-pencil').evaluate(icon=>Number(getComputedStyle(icon).opacity)),0);
    const directPhone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    await directPhone.goto(sourceAddress.href);
    await directPhone.locator('.building-card').first().waitFor({state:'attached'});
    await checkAssetCategory(directPhone,()=>directPhone.getByRole('button',{name:'목록 보기',exact:true}).tap());
    console.log('두 지도 PC·모바일 이지스 가상 정보 비로그인 조회와 유형 선택, 지도 복귀, 편집값 펜 커서·키보드·터치 확인');
  } finally {
    await browser?.close();
    if(server) await new Promise(resolve=>server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
