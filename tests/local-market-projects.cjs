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
    page.on('pageerror', (e) => console.error(e.message));
    await page.goto(origin + '/market/');
    const map = page.frameLocator('.workplace-market-frame');
    const asset = 'TEST-20261016-B';
    const detail = map.locator('.asset-detail-main .project-detail');
    async function open() {
      const search = map.getByRole('textbox', { name: '건물 검색' });
      await search.fill('용인 스마트허브');
      await map.locator('[data-building-id="' + asset + '"] .card-main').click();
      await detail.waitFor();
    }
    await open();
    const dialog = page.locator('#app-dialog[open]');
    const field = (key) => detail.locator('[data-project-field="' + key + '"]').first();
    const click = async (key) => {
      await field(key).click();
      await dialog.waitFor();
    };
    const tab = (name) => detail.getByRole('button', { name, exact: true }).click();
    const read = async () => (await page.request.get(origin + '/api/workspace')).json();
    const base = await read();
    const project = (data, id = asset) => data.state.projects.find((p) => p.id === id);
    const before = project(base);
    await field('operator').waitFor();
    assert.equal(await field('operator').innerText(), before.basic.operator);
    await tab('사업비');
    assert.match(await detail.locator('.dev-budget').innerText(), /직접공사비\s+1,739.1\s+1,746.5/);
    await tab('사업개요');
    await click('operator');
    assert.equal(await page.evaluate(() => App.ui.projectId), asset);
    assert.equal(await dialog.locator('[name=basic__operator]').inputValue(), before.basic.operator);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal((await read()).revision, base.revision);
    await click('operator');
    const changed = '원본 연동 확인 시행사';
    await dialog.locator('[name=basic__operator]').fill(changed);
    const saved = page.waitForResponse(
      (r) => r.url() === origin + '/api/workspace' && r.request().method() === 'PUT',
    );
    await dialog.getByRole('button', { name: '변경사항 저장', exact: true }).click();
    assert.ok((await saved).ok());
    await dialog.waitFor({ state: 'hidden' });
    await detail.getByText(changed, { exact: true }).waitFor();
    const after = await read();
    assert.equal(project(after).basic.operator, changed);
    assert.equal(
      project(after, 'TEST-20261016-A').basic.operator,
      project(base, 'TEST-20261016-A').basic.operator,
    );
    await page.reload();
    await open();
    await detail.getByText(changed, { exact: true }).waitFor();
    console.log('saved and reloaded');
    for (const [section, key] of [
      ['사업개요', 'siteArea'],
      ['사업개요', 'designer'],
      ['파이낸싱', 'finance'],
      ['파이낸싱', 'loan:' + before.loans[0].id],
      ['공정·현안', 'milestone:' + before.milestones[0].id],
      ['공정·현안', 'construction'],
      ['공정·현안', 'permit:' + before.permits[0].id],
      ['공정·현안', 'issue:' + before.issues[0].id],
    ]) {
      await tab(section);
      await click(key);
      const titles = {
        siteArea: '개발 면적',
        designer: '계약 수정',
        finance: '단계 정보',
        loan: '대출 정보',
        milestone: '부지 일정',
        construction: '착공·공사·준공',
        permit: before.permits[0].name,
        issue: '현안 수정',
      };
      assert.ok((await dialog.innerText()).includes(titles[key.split(':')[0]]), key);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
    }
    assert.equal((await read()).revision, after.revision);
    await click('milestone:' + before.milestones[0].id);
    const actual = dialog.locator('[name=actual]');
    await actual.fill('2025-06-25');
    await dialog.getByRole('button', { name: '변경사항 저장', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    await detail.getByText('2025.06.25', { exact: true }).first().waitFor();
    assert.equal(project(await read()).milestones[0].actual, '2025-06-25');
    assert.equal(project(await read()).milestones[0].planned, before.milestones[0].planned);
    await page.evaluate(() => App.go('overview', '', 'TEST-20261016-B'));
    const info = page.locator('details:has(.dp-project-facts)').first();
    if (!(await info.evaluate((el) => el.open))) await info.locator('summary').click();
    await page.locator('#content').getByText(changed, { exact: true }).first().waitFor();
    await page.locator('[data-action=overview-basic-edit]').first().click();
    await dialog.waitFor();
    await dialog.locator('[name=basic__operator]').fill('개요에서 수정한 사업주체');
    await dialog.getByRole('button', { name: '변경사항 저장', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.goto(origin + '/market/');
    await open();
    await detail.getByText('개요에서 수정한 사업주체', { exact: true }).waitFor();
    if (process.env.MAP_SHOTS) await detail.screenshot({ path: '/private/tmp/412desktop.png' });
    console.log('bidirectional PASS');
    await page.setViewportSize({ width: 390, height: 844 });
    const toggle = page.locator('#sidebar [data-action="sidebar-toggle"]');
    if (await toggle.isVisible()) await toggle.click();
    // Switching to the mobile map now restores the selected asset from the address.
    await map.locator('.mobile-list-handle').waitFor({ state: 'attached' });
    await detail.getByText('개요에서 수정한 사업주체', { exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('asset'), asset);
    await detail.locator('.igis-panel-close').click();
    await page.waitForURL(url => !url.searchParams.has('asset'), { waitUntil: 'commit' });
    await map.getByRole('button', { name: '지도 내 목록 보기', exact: true }).waitFor();
    const search = map.getByRole('textbox', { name: '건물 검색' });
    await search.fill('용인 스마트허브');
    await search.press('Enter');
    await map.locator('[data-building-id="' + asset + '"] .card-main').click();
    await field('operator').waitFor();
    await map
      .locator('.results')
      .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))));
    await page.waitForTimeout(350);
    if (process.env.MAP_SHOTS) await page.screenshot({ path: '/private/tmp/412mobile.png' });
    const stage = field('stage');
    assert.ok(await stage.evaluate((el) => el.getBoundingClientRect().height < 26), '단계명 줄바꿈');
    await click('operator');
    assert.equal(await dialog.locator('[name=basic__operator]').inputValue(), '개요에서 수정한 사업주체');
    const snapshot = await read();
    await dialog.locator('[name=basic__operator]').fill('권한 해제 후 미저장');
    await page.evaluate(() => {
      App.canEditProject = () => false;
    });
    await dialog.getByRole('button', { name: '변경사항 저장', exact: true }).click();
    await dialog
      .getByText(/사업 정보나 수정 권한이 변경/)
      .first()
      .waitFor();
    assert.equal(await dialog.locator('[name=basic__operator]').inputValue(), '권한 해제 후 미저장');
    assert.equal((await read()).revision, snapshot.revision);
    await page.reload();
    await map.locator('.building-card').first().waitFor({ state: 'attached' });
    await search.fill('용인 스마트허브');
    await search.press('Enter');
    await map.locator('[data-building-id="' + asset + '"] .card-main').click();
    await field('operator').waitFor();
    await page.evaluate(() => {
      App.canEditProject = () => false;
      App.render();
    });
    await field('operator').waitFor({ state: 'detached' });
    assert.equal(await detail.locator('[data-project-field]').count(), 0);
    assert.equal((await read()).revision, snapshot.revision);
    console.log('mobile and read-only PASS');
    const boundaries = await page.evaluate(async () => {
      const { mapProjects } = await import('/market.js');
      const p = App.current();
      const test = (projects, role) =>
        mapProjects({
          ...App,
          state: { projects },
          cloudPersistence: {
            enabled: () => true,
            capabilities: () => ({}),
            projectRoles: () => (role ? { [p.id]: role } : {}),
          },
          canEditProject: () => false,
        }).size;
      return [
        test([p], 'viewer'),
        test([p, p], 'viewer'),
        test([{ ...p, deletedAt: 'deleted' }], 'viewer'),
        test([{ ...p, testData: null }], 'viewer'),
        test([p], null),
      ];
    });
    assert.deepEqual(boundaries, [1, 0, 0, 0, 0]);
  } finally {
    await browser?.close();
    server?.close();
    await rm(directory, { recursive: true, force: true });
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
