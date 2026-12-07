const assert = require('node:assert/strict');
const {chromium} = require('/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {pathToFileURL} = require('node:url');
const {resolve} = require('node:path');

(async () => {
 const {feedSeed} = await import(pathToFileURL(resolve('.build/local-preview/work-feed-seed.mjs')));
 const own = feedSeed.posts.find(post => post.metadata?.comments?.some(comment => comment.author_email === post.writer_staff_id));
 const comment = own.metadata.comments.find(row => row.author_email === own.writer_staff_id);
 const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 try {
  for (const width of [1440,390]) {
   const page = await browser.newPage({viewport:{width,height:900}});
   await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1' && route.request().method()==='GET'?route.continue():route.abort());
   await page.goto('http://127.0.0.1:4178/work-feed/?logId='+encodeURIComponent(own.log_id));
   const title = page.locator('button[aria-description="게시글 수정"]');
   await title.waitFor();
   assert.equal(await title.innerText(),own.summary);
   assert.equal(await page.getByRole('button',{name:/^수정(하기)?$/}).count(),0);
   await title.focus();
   await title.press('Enter');
   const cancel = page.getByRole('button',{name:'취소',exact:true});
   await cancel.click();
   const stamp = page.locator('button[aria-description="댓글 수정"]').first();
   await stamp.click();
   const input = page.getByRole('textbox',{name:'댓글 수정',exact:true});
   assert.equal(await input.inputValue(),comment.text);
   await input.fill('취소할 댓글');
   await cancel.click();
   await page.locator('p').filter({hasText:comment.text.split('\n')[0]}).first().click();
   assert.equal(await input.inputValue(),comment.text);
   await cancel.click();
   await page.close();
  }
  console.log('PASS Feed 제목·댓글의 값 편집, 키보드·취소, 데스크톱/모바일');
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
