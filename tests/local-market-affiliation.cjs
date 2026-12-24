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
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(24000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const north = '0829a86f-4426-5e4d-8c13-ff3dfa14b0c1',
      south = '087fa899-e7bf-5160-b28a-e15e720fdea0';
    const button = (scope, name) => scope.getByRole('button', { name, exact: true });
    for (const embedded of [true, false]) {
      const base = embedded ? origin + '/market/' : 'http://127.0.0.1:5173/';
      await page.goto(base);
      const map = embedded ? page.frameLocator('.workplace-market-frame') : page;
      const search = map.getByRole('textbox', { name: '건물 검색' });
      await search.fill('서리풀');
      const card = map.locator('.building-card').filter({ hasText: '서리풀' });
      await card.getByText('서리풀', { exact: true }).first().waitFor({ timeout: 30000 });
      assert.deepEqual(await card.locator('.card-building-name').allTextContents(), ['서리풀']);
      assert.equal(await card.locator('.igis-badge').count(), 1, '서리풀 지도 카드에 이지스 표시');
      await button(map, '이지스 자산 보기').click();
      assert.deepEqual(await card.locator('.card-building-name').allTextContents(), ['서리풀']);
      await button(map, '리스트 보기').click();
      const scope = (name) =>
        map.getByRole('group', { name: '자산 구분' }).getByRole('button', { name: new RegExp('^' + name) });
      const rows = map.locator('.asset-table tbody tr');
      await rows.first().waitFor();
      assert.equal(await rows.count(), 1);
      assert.equal(await scope('이지스').getAttribute('aria-pressed'), 'true');
      await scope('경쟁').click();
      assert.equal(await rows.count(), 0);
      await scope('전체').click();
      assert.equal(await rows.count(), 1);
      assert([north, south].includes(await rows.first().getAttribute('data-asset')));
      await rows.first().getByRole('button').click();
      const dialog = map.locator('.complex-workspace');
      await dialog.locator('.asset-summary').nth(1).waitFor({ timeout: 25000 });
      const visible = await dialog.innerText();
      assert(visible.includes('North Office') && visible.includes('South Office'), visible.slice(0, 300));
      const triggers = dialog.locator('.igis-detail-trigger');
      assert.deepEqual((await triggers.evaluateAll((els) => els.map((e) => e.dataset.igisBuilding))).sort(), [
        north,
        south,
      ]);
      if (process.env.MAP_SHOTS) await page.screenshot({ path: '/private/tmp/419-' + embedded + '.png' });
      await dialog.locator('.igis-detail-trigger').first().click();
      await map.locator('.igis-side-panel').waitFor();
      await button(map, '펀드정보 닫기').click();
      await dialog.locator('.igis-detail-trigger:focus').waitFor();
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      await rows.first().waitFor();
      await page.waitForURL((u) => !u.searchParams.has('asset'));
      await page.setViewportSize({ width: 390, height: 840 });
      await page.goto(base + '?asset=' + north);
      console.log('desktop pass', base);
      const tabs = dialog.getByRole('tablist', { name: '동 선택' });
      const menu = page.locator('#sidebar [data-action="sidebar-toggle"]');
      if (embedded && (await menu.isVisible())) await menu.click();
      await tabs.waitFor({ timeout: 35000 }).catch(async (e) => {
        console.log(page.url(), errors, (await map.locator('body').innerText()).slice(0, 300));
        throw e;
      });
      assert.equal(await tabs.getByRole('tab').count(), 2);
      await tabs.getByRole('tab', { name: /남측/ }).click();
      await page.waitForURL((u) => u.searchParams.get('asset') === south);
      await page.reload();
      await tabs.getByRole('tab', { name: /남측/, selected: true }).waitFor({ timeout: 30000 });
      assert.match(await tabs.locator('[aria-selected=true]').innerText(), /남측/);
      await button(dialog, '단지 상세 닫기').click();
      await page.waitForURL((u) => !u.searchParams.has('asset'));
      await page.setViewportSize({ width: 1440, height: 900 });
      console.log('PASS', base, '서리풀 카드, 필터, 두 동 상세, 펀드, 모바일 동별 주소와 복귀');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server?.close();
    await rm(directory, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
