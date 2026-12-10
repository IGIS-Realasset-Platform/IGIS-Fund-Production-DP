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
    const authorizations = [];
    page.on('response', response => { if (/oapi\.map\.naver\.com\/v3\/auth\?/.test(response.url())) authorizations.push(response.status()); });
    await page.goto(base + '/projects/');
    const sidebar = page.locator('#sidebar');
    const marketButton = sidebar.getByRole('button',{name:'시장정보',exact:true});
    await marketButton.click();
    await page.waitForURL('**/market/**');
    const host = page.locator('.workplace-market-host');
    const frame = page.locator('iframe[title="Workplace Seoul 시장정보"]');
    await frame.waitFor({timeout:5000});
    const inside = frame.contentFrame();
    const status = inside.getByRole('button',{name:/^건물 상태:/});
    await inside.getByRole('button',{name:'건물 상태: 실물+개발'}).waitFor();
    assert.equal(new URL(await frame.getAttribute('src')).origin,'https://this8369.github.io');
    await status.click();
    await inside.getByRole('menuitemradio',{name:'개발중',exact:true}).click();
    const navLevels = await sidebar.locator('[data-view]').evaluateAll(items =>
      ['market','company','law'].map(view => items.find(el => el.dataset.view===view)?.parentElement?.getAttribute('class')));
    assert.ok(navLevels[0] && navLevels.every(level => level===navLevels[0]),'독립 메뉴의 깊이가 다릅니다');
    assert.equal(await sidebar.getByRole('group',{name:'시장정보',exact:true}).count(),0);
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
    const search = inside.getByRole('textbox',{name:'건물 검색'});
    await search.fill('파크원');
    const office = cards.filter({hasText:'파크원'}).first();
    await office.locator('.card-main').click();
    await inside.getByRole('button',{name:'상세 닫기',exact:true}).first().waitFor();
    await inside.locator('body').press('Escape');
    await sidebar.locator('[data-action="sidebar-toggle"]').click();
    assert.equal(await search.inputValue({timeout:4500}),'파크원');
    const renderedTiles = await tilesLoaded;
    await page.setViewportSize({width:390,height:844});
    await page.locator('.workplace-market-host[data-layout="mobile"]').waitFor();
    await inside.locator('aside.is-collapsed').waitFor({state:'attached'});
    await inside.locator('.building-card').first().waitFor({state:'attached',timeout:30000});
    const mobileDocument = await (await frame.elementHandle()).contentFrame();
    await mobileDocument.waitForFunction(() => [...document.querySelectorAll('.map-canvas img')].some(image =>
      image.complete && image.naturalWidth >=128 && !image.src.includes('auth_fail')));
    await checkBounds();
    await page.locator('#topbar [data-action="sidebar-toggle"]').click();
    await sidebar.getByRole('button',{name:'홈',exact:true}).click();
    await page.waitForURL('**/home/**');
    assert.equal(await frame.count(),0);
    await page.goBack();
    await frame.waitFor();
    assert.ok(authorizations.includes(200) && !authorizations.includes(401),'네이버 지도 인증 '+authorizations);
    assert.ok(renderedTiles,'실제 바탕지도 타일 로딩 실패');
    const phone = await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    await phone.goto(base+'/market/');
    const phoneMenu = phone.locator('#sidebar [data-action="sidebar-toggle"]');
    if(await phoneMenu.isVisible()) await phoneMenu.tap();
    const phoneMarket = phone.frameLocator('.workplace-market-frame');
    const list = phoneMarket.getByRole('button',{name:'목록 보기',exact:true});
    await phoneMarket.locator('.building-card').first().waitFor({state:'attached'});
    await list.tap();
    await phoneMarket.locator('.building-card').first().waitFor();
    await phoneMarket.locator('.mobile-list-handle').tap();
    await list.waitFor();
    console.log('시장정보 원본 지도 · 개발/실물 · 검색 · 상세 · 모바일 · 메뉴 복귀 통과');
  } finally {
    await browser?.close();
    if(server) await new Promise(resolve=>server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
