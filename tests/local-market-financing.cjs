const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/jkjeon2025/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const tabs = ['사업개요','인허가·공정','사업비','파이낸싱','토지'];
const base=process.env.MARKET_TEST_BASE||'http://127.0.0.1:4178';
const map=process.env.WORKPLACE_BASE||'http://127.0.0.1:5173/';
const cards='.building-card.is-development:not(:has(.igis-badge))';
const exact=name=>({name,exact:true});
async function panel(scope){
  const popup=scope.locator('.asset-popup[data-development]:visible').first();
  const nav=popup.locator('.asset-tabs');
  await nav.getByRole('button',exact('파이낸싱')).click();
  assert.deepEqual((await nav.locator('button').allTextContents()).slice(0,5),tabs);
  const box=popup.locator('.funding-panel');
  await box.waitFor();
  return box;
}
async function shot(box,name) {
  await box.page().waitForTimeout(350);
  if(process.env.MAP_SHOTS)await box.page().screenshot({path:'/private/tmp/411-'+name+'.png'});
  assert.equal(await box.evaluate(el=>el.closest('.asset-popup').querySelector('.asset-tabs [aria-current]')?.textContent),'파이낸싱',name);
  assert(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && [...el.querySelectorAll('input,select,textarea,button')].every(x=>x.getBoundingClientRect().right<=el.getBoundingClientRect().right+1)),name);
}
const input=(box,name)=>box.locator('[name="'+name+'"]');
const rows=box=>box.locator('[data-funding-id]');
const add=box=>box.getByRole('button',exact('+ 이력 추가')).click();
const save=box=>box.getByRole('button',exact('저장')).click();
async function fill(box,stage,amount,date){
  await input(box,'stage').selectOption(stage);
  await input(box,'certainty').selectOption(stage==='브릿지론'?'추정':'확인');
  await input(box,'amount').fill(amount);
  await input(box,'funded').fill(date);
  await input(box,'verified').fill('2026-12-12');
  await input(box,'source').fill('대주단 공시');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  context.setDefaultTimeout(13000);
  try{
    const page=await context.newPage();
    const office=await context.newPage();
    await office.goto(map+'?status=development');
    await office.evaluate(()=>localStorage.setItem('workplace-sidebar-collapsed','true'));
    const embed=page.frameLocator('.workplace-market-frame');
    await page.goto(base+'/market/');
    const list=embed.locator(cards);
    await list.nth(1).waitFor();
    const picked=list.filter({hasText:'서리풀'}).first();
    const id=await picked.getAttribute('data-building-id');
    const name=await picked.locator('.card-building-name').textContent();
    const other=await list.first().getAttribute('data-building-id');
    assert.ok(id && other && other!==id);
    await picked.locator('.card-main').click();
    let box=await panel(embed);
    assert.equal(await rows(box).count(),0);
    await add(box);
    await save(box);
    assert(await input(box,'stage').evaluate(el=>!el.checkValidity()));
    await fill(box,'브릿지론','0','2025-05-07');
    await input(box,'maturity').fill('2024-03-02');
    await save(box);
    assert.match(await box.getByRole('alert').innerText(),/만기일/);
    await input(box,'maturity').fill('2026-03-02');
    assert.equal(await box.getByRole('alert').count(),0);
    await shot(box,'form');
    await save(box);
    await rows(box).first().waitFor();
    assert.match(await rows(box).innerText(),/0억원/);
    const link=map+'?status=development&asset=';
    await office.goto(link+id);
    const wp=await panel(office);
    await rows(wp).first().waitFor();
    assert.match(await rows(wp).innerText(),/추정/);
    await add(wp);
    await fill(wp,'본PF','1520.5','2026-03-01');
    for(const [name,value] of Object.entries({rate:'4.25',equity:'120',arranger:'주관 금융사',lenders:'A은행, B은행',issues:'일부 조건 검토 중'}))await input(wp,name).fill(value);
    await save(wp);
    await rows(box).nth(1).waitFor();
    assert.match(await rows(box).first().innerText(),/1,520.5억원/);
    await shot(box,'rows');
    await rows(box).first().click();
    await input(box,'amount').fill('99');
    await input(box,'amount').press('Escape');
    assert.match(await rows(box).first().innerText(),/1,520.5억원/);
    await rows(wp).first().click();
    await rows(box).first().click();
    await input(box,'rate').fill('4.3');
    await save(box);
    await save(wp);
    assert.match(await wp.getByRole('alert').innerText(),/변경/);
    await wp.getByText('취소',{exact:true}).click();
    assert.match(await rows(wp).first().innerText(),/4.3%/);
    await add(wp);
    await fill(wp,'본PF','','2026-08-12');
    await office.evaluate(()=>{
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k.startsWith('workplace:financing:')){
          Storage.prototype.setItem=original;
          throw new DOMException('QuotaExceededError');
        }
        return original.call(this,k,v);
      };
    });
    await save(wp);
    assert.match(await wp.getByRole('alert').innerText(),/저장/);
    assert.equal(await input(wp,'source').inputValue(),'대주단 공시');
    assert.equal(await rows(box).count(),2);
    await save(wp);
    await rows(wp).nth(2).waitFor();
    assert.match(await rows(wp).first().innerText(),/—/);
    await office.goto(link+other);
    assert.equal(await rows(await panel(office)).count(),0);
    await page.reload();
    await embed.locator('[data-building-id="'+id+'"] .card-main').click();
    box=await panel(embed);
    await rows(box).nth(2).waitFor();
    assert.equal(await rows(box).count(),3);
    assert.equal(await office.evaluate(()=>localStorage.getItem('workplace-sidebar-collapsed')),'true');
    console.log('desktop PASS');
    const phone=await context.newPage();
    await phone.setViewportSize({width:390,height:844});
    for(const embedded of [false,true]){
      await phone.goto(embedded?base+'/market/':link+id);
      const scope=embedded?phone.frameLocator('.workplace-market-frame'):phone;
      if(embedded){
        const toggle=phone.locator('#sidebar [data-action="sidebar-toggle"]');
        if(await toggle.isVisible())await toggle.click();
        await scope.locator('.building-card').first().waitFor({state:'attached'});
        const search=scope.getByRole('textbox',{name:'건물 검색'});
        await search.fill(name);
        await search.press('Enter');

        await scope.locator('[data-building-id="'+id+'"] .card-main').click();
      }
      box=await panel(scope);
      await rows(box).nth(2).waitFor();
      await shot(box,'mobile-'+embedded);
      await add(box);
      await shot(box,'mobile-top-'+embedded);
      await fill(box,'리파이낸싱','2000','2026-10-01');
      await shot(box,'mobile-form-'+embedded);
      await box.getByText('취소',{exact:true}).click();
      assert.equal(await rows(box).count(),3);
    }
    await phone.goto(link+other);
    const separate=await panel(phone);
    await add(separate);
    await shot(separate,'mobile-separate');
    await fill(separate,'리파이낸싱','350','2026-11-12');
    await save(separate);
    assert.match(await rows(separate).innerText(),/리파이낸싱/);
    console.log('mobile PASS');
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
