const assert = require('node:assert/strict');
const {chromium} = require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
 const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 try {
  const page = await browser.newPage({viewport:{width:1900,height:1000}});
  await page.route('**/*', route => ['GET','HEAD'].includes(route.request().method()) ? route.continue() : route.abort());
  await page.goto(process.env.PROCESS_MAP_TEST_URL||'http://127.0.0.1:4178/?screen=permits');
  await page.waitForFunction(() => typeof App !== 'undefined' && App.processMap);
  await page.evaluate(() => App.go('permit'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('[data-action="process-map-zoom"][data-unit="week"]').click();

  const results = [];
  async function check(viewport) {
   await page.setViewportSize({width:viewport,height:1000});
   await page.waitForFunction(() => {
    const content = document.querySelector('#content');
    const frame = content.querySelector('.construction-stage-group');
    return frame.style.width === Math.max(0, content.parentElement.clientWidth - 200) + 'px';
   });
   const layout = await page.evaluate(() => {
    const content = document.querySelector('#content');
    const [overview, map] = content.querySelector('.construction-stage-group').children;
    const box = overview.getBoundingClientRect();
    const timeline = map.getBoundingClientRect();
    const base = content.querySelector('.construction-workspace').getBoundingClientRect();
    const parent = content.parentElement;
    return {
     width:box.width, height:box.height, left:box.left, mapWidth:timeline.width, mapLeft:timeline.left,
     baseWidth:base.width, baseLeft:base.left, ownerWidth:parent.clientWidth, ownerLeft:parent.getBoundingClientRect().left
    };
   });
   const standardWidth = 1232;
   const wideWidth = layout.ownerWidth - 200;
   assert.equal(layout.width, Math.max(standardWidth, wideWidth));
   assert.ok(layout.width >= layout.baseWidth, 'upper cards should never be narrower than the schedule cards');
   assert.equal(layout.width, layout.mapWidth);
   assert.equal(layout.left, layout.mapLeft);
   assert.equal(layout.left, wideWidth < standardWidth ? layout.baseLeft : layout.ownerLeft + 100);
   assert.ok(layout.height <= 280);
   results.push({viewport,width:layout.width});
  }

  for (const windowWidth of [1900,1600,1500,1440,1200,1000]) await check(windowWidth);
  await page.locator('[data-action="construction-detail"]').first().click();
  await page.locator('#app-dialog[open]').waitFor();
  await page.keyboard.press('Escape');
  await check(1900);
  await page.locator('[data-action="sidebar-toggle"]').first().click();
  for (const windowWidth of [1600,1280,1000,1900]) await check(windowWidth);
  console.log(JSON.stringify({pass:true,results,rightActionReachable:true}));
 } finally {
  await browser.close();
 }
})().catch(error => {console.error(error);process.exitCode=1;});
