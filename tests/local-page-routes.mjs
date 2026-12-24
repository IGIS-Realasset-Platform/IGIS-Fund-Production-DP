import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const {pageAt,pageFor}=await import('../scripts/local-preview/page-routes.js');
const base=new URL('https://example.test/idm-reviews/');
for(const entry of ['', 'home/', 'home/index.html', '?page=home', '?screen=home']){
  const page=pageAt(new URL(entry,base),base);
  assert.equal(page?.route,pageFor('portfolio'),entry+' 첫 화면은 프로젝트 목록');
}

const expected = ['home', 'projects', 'overview', 'cost', 'cost/detail', 'cost/benchmark', 'financing',
  'process', 'process/land', 'process/permits', 'process/permits/map', 'process/permits/actions',
  'process/design-construction', 'process/sales', 'process/registration', 'documents', 'reports', 'market/overview', 'market', 'market/benchmark', 'market/benchmark/cases', 'market/benchmark/compare', 'market/benchmark/trends', 'market/benchmark/contractors', 'partners', 'laws',
  'laws/catalog', 'laws/search', 'feed', 'spec', 'spec/menus', 'spec/handoff', 'spec/history',
  'access', 'access/organizations', 'access/projects'];
const directory = new URL('../dist/review/', import.meta.url);
for (const path of expected) {
  const html = await readFile(new URL(path + '/index.html', directory), 'utf8').catch(() => '');
  assert.match(html, /location\.replace\(/, path + ' 직접 주소에 정적 진입점 필요');
}

const {reviewDirectory}=await import('../scripts/review/review-directories.mjs');
assert.equal(reviewDirectory,'public/idm-reviews','푸시 대상은 public/idm-reviews여야 합니다.');

const uuid='e4193541-3dd9-50d8-9a8f-0969b6b3853a';
for(const path of ['market/','?page=market']){
 const url=new URL(path,base);
 for(const [value,id] of [['TEST-20261016-C','TEST-20261016-C'],[uuid.toUpperCase(),uuid],['TEST-20261016-F',null],['https://example.org',null]]){
  url.searchParams.set('asset',value);
  assert.equal(pageAt(url,base).assetId,id);
 }
}
assert.equal(pageAt(new URL('projects/?asset='+uuid,base),base).assetId,undefined);
