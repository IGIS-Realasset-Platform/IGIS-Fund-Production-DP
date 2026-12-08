const assert = require('node:assert/strict');
const {mkdtemp, copyFile, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const {startPreview} = await import('../scripts/local-preview/server.mjs');
  const directory = await mkdtemp(join(tmpdir(), 'report-width-'));
  let server, browser;
  try {
    await copyFile('deployment/review-data/workspace.json', join(directory, 'original-workspace.json'));
    server = await startPreview({port:0, directory});
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page = await browser.newPage({viewport:{width:1600,height:900}});
    await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    await page.goto(origin + '/reports/');
    await page.locator('[data-action="report-editor-toggle"]').click();
    const header = page.locator('.report-workspace-main');
    await page.locator('.report-inline-editor:visible').waitFor();
    for (const width of [1600, 1280, 390]) {
      await page.setViewportSize({width,height:900});
      const result = await header.evaluate(panel => {
        const editor = panel.parentElement.querySelector('.report-inline-editor');
        const top = panel.getBoundingClientRect(), bottom = editor.getBoundingClientRect();
        const fields = panel.querySelector('.report-selectors');
        return {left:top.left-bottom.left, right:top.right-bottom.right, fields:fields.getBoundingClientRect().width, columns:getComputedStyle(fields).gridTemplateColumns.split(' ').length};
      });
      assert.ok(Math.abs(result.left)<1 && Math.abs(result.right)<1, JSON.stringify({width,...result}));
      assert.ok(result.fields<=960);
      if (width===390) assert.equal(result.columns,1);
      console.log(width,result);
    }
  } finally {
    await browser?.close();
    if (server) await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  }
})().catch(error => {console.error(error); process.exitCode=1;});
