import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createProjectMapSource } from '../scripts/local-preview/project-map-source.js';
import { mapProjects } from '../scripts/local-preview/market.js';
import { marketAssetId } from '../scripts/local-preview/page-routes.js';

const project = {
  id: 'private-key',
  name: '신규 검증사업',
  type: '오피스',
  basic: { email: 'not-for-map' },
  building: { floorsAbove: 13 },
  loans: [{ id: 'ref', balance: 0 }],
  milestones: [{ id: 'land', name: '부지' }],
};
const site = {
  address: '서울특별시 중구 검증로 1',
  latitude: 37.56,
  longitude: 126.97,
  region: 'CBD',
  asset_category: 'office',
};
const id = 'IGIS-demo-42';
const registration = { assetId: id, site, milestones: ['land'] };
const app = {
  canUseView: () => true,
  canEditProject: () => true,
  state: { projects: [project] },
  areas: { current: () => ({ gfaTotal: 32000 }) },
  domain: { underwriting: () => null },
  companyCostProfile: { screenNodes: () => [] },
  total: () => 0,
};
const read = (entry = registration) => mapProjects(app, () => entry);
assert.equal(mapProjects(app).size, 0, '신규 원본은 기본 공개하지 않음');
const views = read();
assert.equal(views.size, 1, '승인된 위치가 있는 신규 프로젝트를 목록에 추가');
const { record, targets, projectId } = views.get(id);
assert.equal(projectId, project.id);
assert.equal(marketAssetId(id), id);
assert.equal(record.id, id);
assert.equal(record.schemaVersion, 1);
assert.deepEqual(record.site, site);
assert.equal(record.loans[0].commitment, null);
assert.equal(record.loans[0].balance, 0);
assert.equal(record.equity, null);
assert.deepEqual(record.totals, [0, 0]);
assert.equal(targets.get('operator').path, 'basic.operator');
assert.equal(targets.get('milestone:land').id, 'land');
assert.equal(targets.has('costs'), false);
assert.doesNotMatch(JSON.stringify(record), /private-key|not-for-map/);
for (const patch of [
  { latitude: null },
  { longitude: 181 },
  { address: ' ' },
  { asset_category: 'unknown' },
  { latitude: NaN },
])
  assert.equal(read({ ...registration, site: { ...site, ...patch } }).size, 0);
assert.equal(read({ ...registration, assetId: 'TEST-20261016-A' }).size, 0);
assert.equal(read({ ...registration, assetId: 'bad/id' }).size, 0);
app.state.projects = [project, { ...project, id: 'other' }];
assert.equal(read().size, 0, '중복 지도 ID는 두 건 모두 차단');
app.state.projects = [project, project];
assert.equal(read().size, 0);
app.state.projects = [{ ...project, deletedAt: 'removed' }];
assert.equal(read().size, 0);
app.state.projects = [project];
let notices = 0;
app.toast = () => {
  notices++;
};
const source = createProjectMapSource(app, () => registration);
source.list();
assert.equal(source.edit(id, 'totals'), undefined);
app.canEditProject = () => false;
assert.equal(source.edit(id, 'operator'), false);
app.canEditProject = () => true;
app.state.projects = [{ ...project, id: 'replacement' }];
assert.equal(source.edit(id, 'operator'), false);
assert.equal(notices, 2);
app.state.projects = [project];
app.cloudPersistence = { enabled: () => true, capabilities: () => ({}), projectRoles: () => ({}) };
assert.equal(read().size, 0);
app.cloudPersistence.projectRoles = () => ({ 'private-key': 'viewer' });
app.canEditProject = () => false;
assert.deepEqual(read().get(id).record.editable, []);
if (process.argv[2]) {
  const wp = pathToFileURL(resolve(process.argv[2], 'src/lib') + '/');
  const { asProjectBuildings, projectBuildings } = await import(new URL('project-map.ts', wp));
  const { sharedAssetId } = await import(new URL('asset-link.ts', wp));
  const { filterBuildings } = await import(new URL('domain.ts', wp));
  const buildings = asProjectBuildings([JSON.parse(JSON.stringify(record))]);
  assert.equal(sharedAssetId('?asset=' + id), id);
  for (const keyword of ['신규 검증사업', site.address]) {
    assert.equal(filterBuildings(buildings, keyword, '', 'development')[0]?.id, id);
  }
  assert.equal(buildings[0].latitude, 37.56);
  assert.equal(buildings[0].gross_area_m2, 32000);
  assert.equal(asProjectBuildings([record, record]).length, 0);
  assert.equal(asProjectBuildings([{ ...record, schemaVersion: 2 }]).length, 0);
  assert.equal(asProjectBuildings([{ ...record, site: null }]).length, 0);
  for (const b of projectBuildings) {
    app.state.projects = [
      { ...project, id: b.id, testData: { batchId: '20261016-abc', kind: 'user-approved-html-fixture' } },
    ];
    app.cloudPersistence.enabled = () => false;
    const data = mapProjects(app).get(b.id).record;
    for (const key of Object.keys(site)) assert.equal(data.site[key], b[key], key);
  }
  console.log('두 프로젝트의 지도 자료 호환 확인');
}
console.log('지도 신규 등록·조회·권한·중복·빈값 검사 통과');
