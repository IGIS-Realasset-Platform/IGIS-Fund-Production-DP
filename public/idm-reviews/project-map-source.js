import { isProjectAssetId } from './page-routes.js';

// Only these previously published review projects can appear in the embedded map.
// Record IDs, not a matching title or the current sidebar selection, identify each source.
const projectLinks = new Map([
  ['TEST-20261016-A', ['cjtjz9rn', '9r0zksn4', 'oqgsym4s', '7mkn9yhq', 'qps7ix53']],
  ['TEST-20261016-B', ['h44xca45', 'sdybc4ie', 'kt4hatur', '7x0spnsf', '7xeh0xve']],
  ['TEST-20261016-C', ['dvnlg2wi', 'rkl17zup', '3ss0y379', 'ez06kord', 'dlqgpdt7']],
]);
// The approved examples are the only registrations in the current environment.
// A future provider resolves a project into a public asset ID, confirmed site and source row IDs.
const reviewSites = {
  'TEST-20261016-A': {
    address: '서울특별시 중구 을지로2가 100-1',
    latitude: 37.566,
    longitude: 126.9857,
    region: 'CBD',
    asset_category: 'office',
  },
  'TEST-20261016-B': {
    address: '경기도 용인시 처인구 백암면 백봉리 210-2',
    latitude: 37.1751,
    longitude: 127.3478,
    region: 'Others',
    asset_category: 'logistics',
  },
  'TEST-20261016-C': {
    address: '서울특별시 용산구 한강로3가 65-3',
    latitude: 37.5267,
    longitude: 126.9631,
    region: 'Others',
    asset_category: 'mixed',
  },
};
function reviewRegistration(p) {
  const links = projectLinks.get(p.id);
  if (!links || p.testData?.batchId !== '20261016-abc' || p.testData.kind !== 'user-approved-html-fixture')
    return null;
  const [design, build, ...milestones] = links;
  return { assetId: p.id, site: reviewSites[p.id], design, build, milestones };
}

function confirmedSite(site) {
  if (!site) return null;
  const { address, latitude, longitude, region, asset_category } = site;
  if (
    typeof address !== 'string' ||
    !address.trim() ||
    typeof region !== 'string' ||
    !region.trim() ||
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180 ||
    !['office', 'hotel', 'logistics', 'data_center', 'retail', 'residential', 'mixed', 'other'].includes(
      asset_category,
    )
  )
    return null;
  return { address: address.trim(), latitude, longitude, region, asset_category };
}

const live = (rows) => (rows || []).filter((r) => !r.deletedAt && r.active !== false);
const unique = (rows, id) =>
  id && rows.filter((r) => r.id === id).length === 1 ? rows.find((r) => r.id === id) : null;
const pick = (row, keys) => Object.fromEntries(keys.map((key) => [key, row?.[key] ?? '']));
const numbers = (row, keys) =>
  Object.fromEntries(keys.map((key) => [key, Number.isFinite(row?.[key]) ? row[key] : null]));
const basicFields = {
  name: 'name',
  stage: 'stage',
  type: 'type',
  operator: 'basic.operator',
  method: 'basic.method',
  mainUse: 'building.mainUse',
  zone: 'building.zone',
  floorsAbove: 'building.floorsAbove',
  floorsBelow: 'building.floorsBelow',
  far: 'building.far',
  bcr: 'building.bcr',
};

function projectView(app, p, links) {
  const { assetId, site, design, build, milestones: stages = [] } = links;
  const contracts = live(p.contracts);
  const designer = unique(contracts, design),
    contractor = unique(contracts, build);
  const basic = p.basic || {},
    building = p.building || {},
    area = app.areas.current(p);
  const phase = app.domain.underwriting(p);
  const nodes = app.companyCostProfile.screenNodes(p);
  const costs = nodes
    .filter((n) => n.companyProfileRoot)
    .flatMap((root) => {
      const children = nodes.filter(
        (n) => n.parentId === root.id && ['direct', 'indirect'].includes(n.companyProfileKey),
      );
      return children.length === 2 ? children : [root];
    })
    .map((n) => ({
      name: n.name,
      key: n.companyProfileKey,
      initial: phase ? app.domain.modeValue(p, n.id, phase, 'amount') : null,
      current: app.domain.modeValue(p, n.id, null, 'amount'),
    }));
  const loans = live(p.loans),
    equities = live(p.equities);
  const milestones = [...new Set(stages)].map((id) => unique(live(p.milestones), id)).filter(Boolean);
  const permits = live(p.permits),
    issues = live(p.issues).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const targets = new Map();
  if (app.canEditProject(p.id)) {
    for (const [key, path] of Object.entries(basicFields))
      targets.set(key, { action: 'overview-basic-edit', path });
    for (const key of ['siteArea', 'gfaTotal']) targets.set(key, { action: 'area-edit', focus: key });
    if (designer) targets.set('designer', { action: 'contract-edit', id: design, focus: 'counterparty' });
    if (contractor) targets.set('contractor', { action: 'contract-edit', id: build, focus: 'counterparty' });
    targets.set('finance', { action: 'finance-stage-info', id: 'current' });
    targets.set('construction', { action: 'construction-input-open' });
    for (const [key, rows, action] of [
      ['loan', loans, 'loan-edit'],
      ['issue', issues, 'issue-edit'],
      ['permit', permits, 'permit-record-detail'],
      ['milestone', milestones, 'milestone-edit'],
    ]) {
      for (const row of rows)
        if (unique(rows, row.id)) targets.set(key + ':' + row.id, { action, id: row.id });
    }
  }
  const record = {
    schemaVersion: 1,
    id: assetId,
    site,
    ...pick(p, ['name', 'stage', 'location', 'type', 'asOf']),
    ...pick(basic, ['operator', 'method']),
    ...pick(building, ['mainUse', 'zone']),
    ...numbers(building, ['floorsBelow', 'floorsAbove', 'far', 'bcr']),
    ...numbers(area, ['siteArea', 'gfaTotal']),
    designer: designer?.counterparty || '',
    contractor: contractor?.counterparty || '',
    uw: phase?.date || '',
    costs,
    totals: [app.total(p, 'initial'), app.total(p)],
    finance: pick(p.financeCurrentStage, ['name', 'date']),
    equity:
      equities.length && equities.every((x) => Number.isFinite(x.amount))
        ? equities.reduce((n, x) => n + x.amount, 0)
        : null,
    loans: loans.map((x) => ({
      ...pick(x, ['id', 'rank', 'type', 'maturity']),
      ...numbers(x, ['commitment', 'executed', 'balance', 'rate']),
    })),
    construction: {
      ...pick(p.construction, [
        'plannedStart',
        'actualStart',
        'plannedCompletion',
        'revisedCompletion',
        'actualCompletion',
      ]),
      ...numbers(p.construction, ['plannedProgress', 'actualProgress']),
    },
    milestones: milestones.map((x) => pick(x, ['id', 'name', 'planned', 'actual'])),
    permits: permits.map((x) => pick(x, ['id', 'name', 'expected', 'approval'])),
    issues: issues.map((x) => ({
      ...pick(x, ['id', 'date', 'title', 'scheduleImpact']),
      ...numbers(x, ['costImpact']),
    })),
    editable: [...targets.keys()],
  };
  return { projectId: p.id, record, targets };
}

export function mapProjects(app, registrationFor = reviewRegistration) {
  const views = new Map();
  if (!app.canUseView('market')) return views;
  const access = app.cloudPersistence;
  const restricted = access?.enabled() && !access.capabilities().manageAccess;
  const roles = restricted ? access.projectRoles() : {};
  const candidates = new Map();
  const seen = new Set(),
    duplicates = new Set();
  for (const p of app.state.projects) {
    if (seen.has(p.id)) duplicates.add(p.id);
    seen.add(p.id);
  }
  for (const p of app.state.projects) {
    if (!p.id || duplicates.has(p.id) || p.deletedAt || p.active === false || !p.name?.trim()) continue;
    if (restricted && (!Object.hasOwn(roles, p.id) || !roles[p.id])) continue;
    const registration = registrationFor(p);
    const id = registration?.assetId;
    if (!isProjectAssetId(id)) continue;
    if (projectLinks.has(id) && reviewRegistration(p)?.assetId !== id) continue;
    candidates.set(id, candidates.has(id) ? null : { p, registration });
  }
  for (const [id, candidate] of candidates) {
    if (!candidate) continue;
    const site = confirmedSite(candidate.registration.site);
    if (site) views.set(id, projectView(app, candidate.p, { ...candidate.registration, site }));
  }
  return views;
}

// Keep source IDs and actions on the host. Only the public projection leaves this module.
export function createProjectMapSource(app, registrationFor = reviewRegistration) {
  const read = () => mapProjects(app, registrationFor);
  let displayed = new Map();
  return {
    list() {
      displayed = read();
      return Array.from(displayed.values(), (view) => view.record);
    },
    has(id) {
      return read().has(id);
    },
    edit(id, key, host) {
      const before = displayed.get(id);
      if (!before?.targets.has(key)) return;
      const current = read().get(id);
      if (
        !current ||
        before.projectId !== current.projectId ||
        JSON.stringify(current.record) !== JSON.stringify(before.record) ||
        JSON.stringify(current.targets.get(key)) !== JSON.stringify(before.targets.get(key))
      ) {
        app.toast('사업 정보가 바뀌었습니다. 다시 선택해주세요.');
        return false;
      }
      openSource(app, current.projectId, current.targets.get(key), host);
    },
  };
}

function openSource(app, id, target, host) {
  if (!app.hasAction(target.action) || !app.canEditProject(id)) return;
  if (app.ui.projectId !== id) app.go('market', '', id);
  if (app.ui.view !== 'market' || app.current()?.id !== id || !app.canEditProject(id)) return;
  if (target.action === 'milestone-edit') {
    // The overview's original plan is fixed. Only completion and status can change here.
    const row = unique(live(app.current().milestones), target.id);
    if (!row) return;
    const initial = { actual: row.actual || '', status: row.status || '예정' };
    const fields =
      app.field('status', '상태', initial.status, 'select', ['예정', '진행', '완료', '보류']) +
      app.field('actual', '실제 완료일', initial.actual, 'date');
    return app.form(
      row.name + ' 일정',
      fields,
      (values) =>
        app.commitInline({
          projectId: id,
          entity: 'milestoneCompletion',
          id: target.id,
          field: 'completion',
          capabilityBasis: initial,
          value: { status: values.status, actual: values.actual },
        }),
      '변경사항 저장',
      { initialValues: initial, baselineValues: initial, draftContext: 'market:' + id + ':' + target.id },
    );
  }
  if (target.path) {
    const project = app.current(),
      editor = app.overviewBasic;
    const [, label, type] = editor.fields.find(([key]) => key === target.path);
    const key = target.path.replaceAll('.', '__');
    const value = target.path.split('.').reduce((owner, name) => owner?.[name], project) ?? '';
    const initial = { [key]: value },
      opened = editor.source(project);
    const types = [
      '복합개발사업',
      '오피스',
      '리테일',
      '호텔',
      '물류',
      '데이터센터',
      '시니어리빙',
      '임대주택',
      '분양주택',
    ];
    const field =
      target.path === 'type'
        ? app.field(key, label, value, 'select', [...new Set([...types, value].filter(Boolean))])
        : app.field(key, label, value, type);
    const form = app.form(
      label + ' 수정',
      field,
      (values) => editor.save(id, opened, initial, { [key]: values[key] }),
      '변경사항 저장',
      {
        initialValues: initial,
        baselineValues: initial,
        draftContext: 'market:' + id + ':' + key,
      },
    );
    requestAnimationFrame(() => document.querySelector('#app-dialog[open] [name="' + key + '"]')?.focus());
    return form;
  }
  // Dispatch only a locally resolved native action. The frame cannot supply values or a save action.
  const button = document.createElement('button');
  button.type = 'button';
  button.hidden = true;
  Object.assign(button.dataset, { action: target.action, projectId: id, id: target.id || '' });
  host.append(button);
  try {
    button.click();
  } finally {
    button.remove();
  }
  if (target.focus)
    requestAnimationFrame(() => {
      const input = document.querySelector('#app-dialog[open] [name="' + target.focus + '"]');
      input?.focus({ preventScroll: true });
      input?.scrollIntoView({ block: 'center' });
    });
}
