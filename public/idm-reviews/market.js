import { marketAssetId } from './page-routes.js';
export const workplace = 'https://this8369.github.io/workplace-seoul/';

// The source has a 190px desktop navigation rail and a 56px mobile rail.
// Its mobile layout starts at an iframe viewport of 760px (704px of visible content).
const mobileContentWidth = 760 - 56;

export function renderMarket(app, content, rememberPage) {
  const workspace = content.parentElement;
  if (app.ui.view !== 'market') return;
  const existing = workspace.querySelector('.workplace-market-host');
  if (existing) return sessions.get(existing)?.();
  const host = document.createElement('div');
  host.className = 'workplace-market-host';
  workspace.append(host);

  const frame = document.createElement('iframe');
  frame.className = 'workplace-market-frame';
  frame.title = 'Workplace Seoul 시장정보';
  // Workplace isolates its rail and login in embed mode. Keep browser storage for financing history.
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  const entry = new URL(document.documentElement.dataset.workplaceMap || workplace, document.baseURI);
  entry.searchParams.set('status', 'development');
  entry.searchParams.set('embed', 'project-map');

  function mount(mobile) {
    host.dataset.layout = mobile ? 'mobile' : 'desktop';
    frame.src = entry.href;
  }

  connectMap(app, host, frame, rememberPage);
  mount(host.clientWidth <= mobileContentWidth);
  host.append(frame);
  const observer = new ResizeObserver(() => {
    if (!host.isConnected) {
      observer.disconnect();
      return;
    }
    const mobile = host.clientWidth <= mobileContentWidth;
    // Workplace chooses the rail's initial expanded state on first render.
    if (mobile !== (host.dataset.layout === 'mobile')) mount(mobile);
  });
  observer.observe(host);
}

// Only these previously published review projects can appear in the embedded map.
// Record IDs, not a matching title or the current sidebar selection, identify each source.
const projectLinks = new Map([
  ['TEST-20261016-A', ['cjtjz9rn', '9r0zksn4', 'oqgsym4s', '7mkn9yhq', 'qps7ix53']],
  ['TEST-20261016-B', ['h44xca45', 'sdybc4ie', 'kt4hatur', '7x0spnsf', '7xeh0xve']],
  ['TEST-20261016-C', ['dvnlg2wi', 'rkl17zup', '3ss0y379', 'ez06kord', 'dlqgpdt7']],
]);
const live = (rows) => (rows || []).filter((r) => !r.deletedAt && r.active !== false);
const unique = (rows, id) =>
  id && rows.filter((r) => r.id === id).length === 1 ? rows.find((r) => r.id === id) : null;
const pick = (row, keys) => Object.fromEntries(keys.map((key) => [key, row?.[key] ?? '']));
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
  const [design, build, ...stages] = links;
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
      initial: phase ? app.domain.modeValue(p, n.id, phase, 'amount') : null,
      current: app.domain.modeValue(p, n.id, null, 'amount'),
    }));
  const loans = live(p.loans),
    equities = live(p.equities);
  const milestones = stages.map((id) => unique(live(p.milestones), id)).filter(Boolean);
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
    ...pick(p, ['id', 'name', 'stage', 'location', 'type', 'asOf']),
    ...pick(basic, ['operator', 'method']),
    ...pick(building, ['mainUse', 'zone', 'floorsBelow', 'floorsAbove', 'far', 'bcr']),
    siteArea: area.siteArea ?? null,
    gfaTotal: area.gfaTotal ?? null,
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
    loans: loans.map((x) =>
      pick(x, ['id', 'rank', 'type', 'commitment', 'executed', 'balance', 'rate', 'maturity']),
    ),
    construction: pick(p.construction, [
      'plannedStart',
      'actualStart',
      'plannedCompletion',
      'revisedCompletion',
      'actualCompletion',
      'plannedProgress',
      'actualProgress',
    ]),
    milestones: milestones.map((x) => pick(x, ['id', 'name', 'planned', 'actual'])),
    permits: permits.map((x) => pick(x, ['id', 'name', 'expected', 'approval'])),
    issues: issues.map((x) => pick(x, ['id', 'date', 'title', 'costImpact', 'scheduleImpact'])),
    editable: [...targets.keys()],
  };
  return { record, targets };
}

export function mapProjects(app) {
  const views = new Map();
  if (!app.canUseView('market')) return views;
  const access = app.cloudPersistence;
  const restricted = access?.enabled() && !access.capabilities().manageAccess;
  const roles = restricted ? access.projectRoles() : {};
  for (const [id, links] of projectLinks) {
    if (restricted && !roles[id]) continue;
    const p = unique(app.state.projects, id);
    if (
      !p ||
      p.deletedAt ||
      p.active === false ||
      p.testData?.batchId !== '20261016-abc' ||
      p.testData.kind !== 'user-approved-html-fixture'
    )
      continue;
    views.set(id, projectView(app, p, links));
  }
  return views;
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

const sessions = new WeakMap();
function connectMap(app, host, frame, rememberPage) {
  let port,
    previous = '';
  const allowed = new Set([new URL(workplace).origin]);
  if (location.hostname === '127.0.0.1') allowed.add('http://127.0.0.1:5173');
  function restoreAsset() {
    if (!port || !host.isConnected || app.ui.view !== 'market') return;
    const id = marketAssetId(new URL(location.href).searchParams.get('asset'));
    const allowed = !projectLinks.has(id) || mapProjects(app).has(id);
    if (!allowed) rememberPage({ id: null, replace: true });
    port.postMessage({ type: 'restore-asset', id: allowed ? id : null, path: location.pathname });
  }
  host.addEventListener('restore-asset', restoreAsset);
  function refresh() {
    if (!port || !host.isConnected || app.ui.view !== 'market') return;
    const records = Array.from(mapProjects(app).values(), (x) => x.record);
    const next = JSON.stringify(records);
    if (next !== previous) {
      previous = next;
      port.postMessage(records);
    }
  }
  function ready(event) {
    if (
      !host.isConnected ||
      event.source !== frame.contentWindow ||
      !allowed.has(event.origin) ||
      event.data !== 'workplace:project-map:ready'
    )
      return;
    port?.close();
    const channel = new MessageChannel();
    port = channel.port1;
    event.source.postMessage('idm:project-map:connect', event.origin, [channel.port2]);
    previous = '';
    channel.port1.onmessage = ({ data }) => {
      if (port !== channel.port1) return;
      if (!host.isConnected || app.ui.view !== 'market' || document.querySelector('dialog[open]')) return;
      if (data?.type === 'select-asset') {
        const id = marketAssetId(data.id);
        if (data.id !== null && !id) return;
        if (projectLinks.has(id) && !mapProjects(app).has(id)) return;
        rememberPage({ id, replace: data.replace === true });
        return;
      }
      const projects = mapProjects(app);
      const view = projects.get(data?.id);
      const target = view?.targets.get(data?.key);
      if (JSON.stringify(Array.from(projects.values(), (x) => x.record)) !== previous) {
        refresh();
        app.toast('사업 정보가 바뀌었습니다. 다시 선택해주세요.');
        return;
      }
      if (target) openSource(app, data.id, target, host);
    };
    refresh();
    restoreAsset();
  }
  window.addEventListener('message', ready);
  sessions.set(host, refresh);
  const observer = new MutationObserver(() => {
    if (host.isConnected) return;
    window.removeEventListener('message', ready);
    port?.close();
    observer.disconnect();
  });
  observer.observe(host.parentElement, { childList: true });
}
