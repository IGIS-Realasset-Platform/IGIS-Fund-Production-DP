import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const expected = ['home', 'projects', 'overview', 'cost', 'cost/detail', 'cost/benchmark', 'financing',
  'process', 'process/land', 'process/permits', 'process/permits/map', 'process/permits/actions',
  'process/design-construction', 'process/sales', 'process/registration', 'documents', 'reports', 'market/overview', 'market', 'partners', 'laws',
  'laws/catalog', 'laws/search', 'feed', 'spec', 'spec/menus', 'spec/handoff', 'spec/history',
  'access', 'access/organizations', 'access/projects'];
const directory = new URL('../dist/review/', import.meta.url);
for (const path of expected) {
  const html = await readFile(new URL(path + '/index.html', directory), 'utf8').catch(() => '');
  assert.match(html, /location\.replace\(/, path + ' 직접 주소에 정적 진입점 필요');
}
