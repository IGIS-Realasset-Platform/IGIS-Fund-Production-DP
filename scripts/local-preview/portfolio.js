import {scheduleDateDelta} from './permits.js';

// Decorate the real portfolio rows. The application's search handler replaces only
// tbody's children; observing that boundary keeps the filters and their focus intact.
const observed = new WeakMap();
const observedCharts = new WeakSet();
const chartTips = new WeakMap();
let chartGridObserver;

export function formatDisplayLabels(text) {
  return typeof text === 'string' ? text.replaceAll('최초 언더라이팅', '최초UW') : text;
}

export function formatDisplayDates(text) {
  if (typeof text !== 'string') return text;
  return text.replace(/(?:https?|file):\/\/[^\s<>"']+|(?<![\w./\\-])\d{4}-\d{2}-\d{2}(?=T\d{2}:\d{2}|$|[^\w./\\-]|\.(?!\w))/g, token => {
    if (token.includes('://')) return token;
    const date = new Date(token + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === token
      ? token.replaceAll('-', '.') : token;
  });
}

function node(tag, cls, value) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (value != null) el.textContent = value;
  return el;
}

export function registerChartTooltip(owner, data) {
  chartTips.set(owner, data);
}

export function positionLocalTooltip(tip, rect, {alignStart = false} = {}) {
  const dialog = tip.closest('dialog')?.getBoundingClientRect();
  const inset = 8;
  const gap = 5;
  const leftEdge = Math.max(0, dialog?.left ?? 0) + inset;
  const rightEdge = Math.min(window.innerWidth, dialog?.right ?? window.innerWidth) - inset;
  const topEdge = Math.max(0, dialog?.top ?? 0) + inset;
  const bottomEdge = Math.min(window.innerHeight, dialog?.bottom ?? window.innerHeight) - inset;
  tip.style.maxWidth = Math.min(360, rightEdge - leftEdge) + 'px';
  const {width, height} = tip.getBoundingClientRect();
  const center = rect.left + rect.width / 2;
  const desiredLeft = alignStart ? rect.left : center - width / 2;
  const left = Math.max(leftEdge, Math.min(desiredLeft, rightEdge - width));
  const above = rect.top - height - gap;
  const below = rect.bottom + gap;
  const opensBelow = above < topEdge && (below + height <= bottomEdge || bottomEdge - below > rect.top - topEdge);
  const desiredTop = opensBelow ? below : above;
  const top = Math.max(topEdge, Math.min(desiredTop, bottomEdge - height));
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
  if (top === desiredTop) {
    tip.style.setProperty('--tooltip-pointer-x', Math.max(16, Math.min(center - left, width - 16)) - tip.clientLeft + 'px');
    tip.dataset.pointer = opensBelow ? 'top' : 'bottom';
  } else {
    delete tip.dataset.pointer;
  }
}

const typeTagTones={
 '오피스·복합개발':'blue','오피스':'blue','물류센터':'cyan','물류':'cyan',
 '대형복합개발':'violet','복합개발사업':'violet','리테일':'sand','호텔':'rose',
 '데이터센터':'indigo','시니어리빙':'sage','임대주택':'slate','분양주택':'clay'
};
const stageTagTones={'사업성 검토':'sand','검토':'sand','인허가':'violet','공사':'blue'};
export function portfolioTagTone(kind,value){
 const known=(kind==='type'?typeTagTones:stageTagTones)[value];
 if(known)return known;
 const tones=['blue','cyan','violet','sand','rose','indigo','sage','slate','clay'];
 const hash=[...value].reduce((n,char)=>(n*31+char.codePointAt(0))>>>0,0);
 return tones[hash%tones.length];
}

function portfolioMoney(A, value) {
  if(value == null || value === '' || !Number.isFinite(Number(value)))return A.money(value);
  const amount=Math.abs(Number(value)),precision=amount>=1e8?1e7:amount>=10000?1000:1;
  return A.money(Math.sign(Number(value))*Math.round(amount/precision)*precision);
}

function updateRows(A, table) {
  const projects = new Map(A.state.projects.map(p => [p.id, p]));
  const labels = [...table.tHead.rows[0].cells].map(cell => cell.dataset.pfLabel);
  for (const tr of table.tBodies[0].rows) {
    const p = projects.get(tr.querySelector('[data-project-id]')?.dataset.projectId);
    if (!p || tr.cells.length !== labels.length) continue;
    const cells = [...tr.cells];
    for (const [index, cell] of cells.entries()) cell.dataset.pfLabel = labels[index];
    for(const [label,kind,value] of [['사업유형','type',p.type],['현재단계','stage',p.stage]]){
      const cell=cells[labels.indexOf(label)],text=String(value||'');
      if(!cell)continue;
      if(!text.trim()){cell.textContent=text;continue;}
      const tag=node('span','pf-name-tag pf-tag-'+portfolioTagTone(kind,text)+' pf-tag-'+kind,text);
      cell.replaceChildren(tag);
    }
    const dateCell = cells[labels.indexOf('다음 일정')];
    if (!dateCell) continue;
    // Use the schedule displayed by the product, including its legacy fallback.
    const schedule = dateCell.dataset.pfSchedule ?? dateCell.textContent.trim();
    dateCell.dataset.pfSchedule = schedule;
    const match = schedule.match(/(?:^|\s)(\d{4}(?:[-.]\d{2}){2})$/);
    if (match && !dateCell.querySelector('time')) {
      const time = node('time', 'pf-date', formatDisplayDates(match[1]));
      time.dateTime = match[1].replaceAll('.', '-');
      dateCell.replaceChildren(node('span','pf-schedule',schedule.slice(0,match.index).trim()), time);
    }
    const initial = A.total(p,'initial'), current = A.total(p);
    const missing = [initial == null && '최초', current == null && '현재'].filter(Boolean);
    const deltaCell = cells[labels.indexOf('최초 대비')];
    const initialCell=cells[labels.indexOf('최초UW')],currentAmount=cells[labels.indexOf('현재 사업비')]?.querySelector('.num');
    if(initialCell)initialCell.textContent=portfolioMoney(A,initial);
    if(currentAmount)currentAmount.textContent=portfolioMoney(A,current);
    if(!missing.length&&deltaCell){
      const difference=current-initial;
      deltaCell.replaceChildren(node('span',difference>0?'increase':difference<0?'decrease':'',
        (difference>0?'▲ ':difference<0?'▼ ':'')+portfolioMoney(A,Math.abs(difference))));
    }
    if (missing.length && deltaCell && !deltaCell.querySelector('.pf-missing')) {
      deltaCell.replaceChildren(node('span','pf-missing',missing.join('·') + ' 금액 미확보'));
    }
  }
}

function addChartGridlines(chart) {
  const list = chart.querySelector('.portfolio-cost-list');
  if (!list || list.querySelector('.pf-cost-gridlines')) return;
  const grid = node('div', 'pf-cost-gridlines');
  grid.setAttribute('aria-hidden', 'true');
  const track = node('div', 'pf-cost-gridline-track');
  for (const tick of chart.querySelectorAll('.portfolio-axis-ticks > span')) {
    const line = node('span', 'pf-cost-gridline');
    line.style.left = tick.style.left;
    track.append(line);
  }
  grid.append(track);
  list.append(grid);
}

export function formatPortfolioTick(eok) {
  if (eok === 0) return '0';
  const n = Math.abs(eok);
  const format = value => new Intl.NumberFormat('ko-KR', {maximumFractionDigits:2}).format(value);
  return (eok < 0 ? '−' : '') + (n >= 10000 ? format(n / 10000) + '조' : n >= 1000 ? format(n / 1000) + '천억' : format(n) + '억');
}

function decorateChart(A, chart) {
  addChartGridlines(chart);
  for (const tick of chart.querySelectorAll('.portfolio-axis-ticks > span')) {
    const raw = tick.dataset.pfTickValue ?? tick.textContent.replaceAll(',', '').trim();
    tick.dataset.pfTickValue = raw;
    const value = Number(raw);
    if (Number.isFinite(value)) tick.textContent = formatPortfolioTick(value);
  }
  const legend = chart.querySelector(':scope > .legend');
  if (legend) {
    const keys = [['initial', '최초UW'], ['current', '현재 사업비'], ['increase', '상승'], ['decrease', '하락']];
    legend.classList.add('pf-cost-legend');
    legend.replaceChildren(...keys.map(([kind, label]) => {
      const item = node('span');
      const symbol = node('i');
      symbol.dataset.pfSymbol = kind;
      symbol.setAttribute('aria-hidden', 'true');
      item.append(symbol, label);
      return item;
    }));
    const unit = chart.querySelector('.portfolio-cost-axis > span:first-child');
    unit?.remove();
  }
  const projects = new Map(A.state.projects.map(project => [project.id, project]));
  for (const row of chart.querySelectorAll('.portfolio-cost-row')) {
    const track = row.querySelector('.portfolio-cost-track');
    const project = projects.get(track?.dataset.id);
    if (!project) continue;
    const segments = [...track.querySelectorAll('.portfolio-initial-base, .portfolio-cost-change')];
    if (segments.length) {
      // Use one silhouette so even a very narrow change meets the baseline flush.
      const rightEdge = Math.max(...segments.map(segment =>
        parseFloat(segment.style.left) + parseFloat(segment.style.width)));
      const fill = node('span', 'pf-cost-fill');
      fill.style.setProperty('--pf-unfilled', `${Math.max(0, 100 - rightEdge)}%`);
      fill.setAttribute('aria-hidden', 'true');
      fill.append(...segments);
      track.prepend(fill);
    }
    const [current, perPyeong] = row.querySelectorAll(':scope > .num');
    const initialValue = A.total(project, 'initial');
    const currentValue = A.total(project);
    current.textContent = portfolioMoney(A, currentValue);
    const amounts = [
      ['최초UW', portfolioMoney(A, initialValue)],
      ['현재 사업비', current.textContent],
      ['평당 총사업비', perPyeong.textContent]
    ];
    const description = [project.name, ...amounts.map(([label, value]) => `${label} ${value}`)].join('\n');
    const tooltip = {title: project.name, amounts, anchor: track};
    for (const owner of [row, track, row.querySelector('.table-link')]) {
      owner.dataset.tip = description;
      registerChartTooltip(owner, tooltip);
    }

    const difference = initialValue == null || currentValue == null ? null : currentValue - initialValue;
    const direction = difference > 0 ? 'increase' : difference < 0 ? 'decrease' : '';
    const change = node('span', 'pf-cost-delta', difference == null ? '비교 불가' : '변동 없음');
    change.title = '최초UW 대비';
    if (direction) {
      track.querySelector('.portfolio-current-marker').dataset.pfSymbol = direction;
      change.classList.add(direction);
      change.textContent = (difference > 0 ? '+' : '−') + portfolioMoney(A, Math.abs(difference));
    }
    current.append(change);
  }
}

function processTooltipAnchor(owner, target, pointerX) {
  if (!owner.matches('tr')) return owner.firstElementChild.getBoundingClientRect();
  const rect = owner.getBoundingClientRect();
  const viewport = owner.closest('.process-timeline-scroll').getBoundingClientRect();
  const focused = target.getBoundingClientRect();
  const x = pointerX ?? (focused.left + focused.width / 2);
  return {
    left: Math.max(viewport.left, 0, Math.min(x, viewport.right, window.innerWidth)),
    width: 0, top: rect.top, bottom: rect.bottom
  };
}

function processComparisonTable(comparison) {
  const table = node('table', 'process-tip-comparison');
  const header = table.createTHead().insertRow();
  header.append(node('td', ''));
  for (const label of ['계획', '실제', '계획 대비']) {
    const heading = node('th', '', label);
    heading.scope = 'col';
    header.append(heading);
  }
  const body = table.createTBody();
  for (const [name, planned, actual] of comparison) {
    const row = body.insertRow();
    const heading = node('th', '', name);
    heading.scope = 'row';
    const difference = node('td', '');
    const delta = scheduleDateDelta(planned, actual);
    if (delta) difference.append(delta);
    row.append(heading, node('td', '', formatDisplayDates(planned) || '—'), node('td', '', formatDisplayDates(actual) || '—'), difference);
  }
  return table;
}

function decorateActiveTooltip(target, pointerX) {
  const owner = target?.closest?.('[aria-describedby~="dp-chart-tooltip"]');
  if (!owner) return;
  const tip = document.getElementById('dp-chart-tooltip');
  if (!tip || tip.hidden) return;
  const processTip = owner.dataset.processTip;
  const data = chartTips.get(owner) || (processTip ? JSON.parse(processTip) : null);
  if (data && !tip.querySelector('.studio-tooltip-title')) {
    tip.replaceChildren(node('div', 'studio-tooltip-title', formatDisplayDates(data.title)));
    if (data.comparison) tip.append(processComparisonTable(data.comparison));
    if (data.amounts.length) {
      const details = node('dl', 'studio-chart-tip-details');
      for (const [label, value] of data.amounts) details.append(node('dt', '', label), node('dd', '', formatDisplayDates(value)));
      tip.append(details);
    }
    if (data.records?.length) {
      const records = node('ul', 'studio-chart-tip-records');
      for (const [title, detail] of data.records) {
        const entry = node('li', '');
        entry.append(node('strong', '', title));
        if (detail) entry.append(node('span', '', formatDisplayDates(detail)));
        records.append(entry);
      }
      tip.append(records);
    }
    if (data.note) {
      const note = node('div', 'studio-chart-tip-note');
      if (data.noteLabel) note.append(node('strong', '', data.noteLabel));
      note.append(node('div', '', formatDisplayDates(data.note)));
      tip.append(note);
    }
  } else if (!data && !tip.querySelector('.studio-tooltip-title')) {
    const text = formatDisplayDates(tip.textContent);
    const [title, ...lines] = text.trim().split('\n');
    if (lines.length) {
      tip.replaceChildren(node('div', 'studio-tooltip-title', title), node('div', '', lines.join('\n').trimStart()));
    } else if (text !== tip.textContent) tip.textContent = text;
  }
  const pointerRect = data?.pointerTarget?.getBoundingClientRect();
  const pointsToBar = pointerRect?.bottom > 0 && pointerRect.top < window.innerHeight;
  const rect = processTip ? processTooltipAnchor(owner,target,pointerX) : pointsToBar ? pointerRect : (data?.anchor || owner).getBoundingClientRect();
  positionLocalTooltip(tip, rect, {alignStart: Boolean(data?.anchor)});
}

function alignChartGrid(table, chart) {
  const typeHeading = table.tHead.querySelector('[data-pf-label="사업유형"]');
  if (!typeHeading) return;
  chartGridObserver?.disconnect();
  const align = () => {
    if (!chart.isConnected) {
      observer.disconnect();
      return;
    }
    const axis = chart.querySelector('.portfolio-cost-axis');
    if (!axis) return;
    const headingInset = parseFloat(getComputedStyle(typeHeading).paddingInlineStart);
    const axisStyle = getComputedStyle(axis);
    const axisInset = parseFloat(axisStyle.paddingInlineStart) + parseFloat(axisStyle.columnGap);
    // Measure from the table edge so table-only scrolling leaves the chart in place.
    const headingStart = typeHeading.getBoundingClientRect().left - table.getBoundingClientRect().left + headingInset;
    chart.style.setProperty('--pf-chart-name-width', `${Math.max(0, headingStart - axisInset)}px`);
  };
  const observer = new ResizeObserver(align);
  chartGridObserver = observer;
  observer.observe(typeHeading.previousElementSibling);
  observer.observe(chart);
  align();
}

// The shared tooltip sets its text and handles pointer/keyboard dismissal first.
document.addEventListener('pointerover', event => decorateActiveTooltip(event.target,event.clientX));
document.addEventListener('focusin', event => decorateActiveTooltip(event.target));
document.addEventListener('scroll', () => decorateActiveTooltip(document.activeElement), true);

function decorateSortHeaders(A, table) {
  const sorts={'최초UW':['initial','최초UW 금액'], '현재 사업비':['unit','현재 사업비 평당가'], '최초 대비':['delta','최초 대비 증감액']};
  for(const cell of table.tHead.rows[0].cells){
    const spec=sorts[cell.dataset.pfLabel];if(!spec)continue;
    const [key,label]=spec,active=A.ui.portfolioSort===key,ascending=active&&A.ui.portfolioSortDirection==='asc';
    cell.setAttribute('aria-sort',active?(ascending?'ascending':'descending'):'none');
    if(cell.querySelector('[data-action="portfolio-sort"]'))continue;
    const button=node('button','pf-sort-button');button.type='button';
    button.dataset.action='portfolio-sort';button.dataset.key=key;
    button.setAttribute('aria-label',label+' '+(ascending?'내림차순':'오름차순')+' 정렬');
    if(!active)button.setAttribute('aria-label',label+' 내림차순 정렬');
    button.append(node('span','',cell.dataset.pfLabel));
    const arrow=node('span','pf-sort-arrow',active?(ascending?'↑':'↓'):'↕');arrow.setAttribute('aria-hidden','true');
    button.append(arrow);cell.replaceChildren(button);
  }
}

export function decoratePortfolio(A, content) {
  const table = content.querySelector('table.portfolio-table');
  if (!table?.tBodies[0]) return;
  const panel = table.closest('.panel');
  panel.classList.add('pf-list-card');
  panel.querySelector('.panel-title h2').textContent = '프로젝트 목록';
  panel.querySelector('[data-action="portfolio-reset"]').textContent = '검색조건 초기화';
  for (const cell of table.tHead.rows[0].cells) cell.dataset.pfLabel ||= formatDisplayLabels(cell.textContent.trim());
  decorateSortHeaders(A, table);
  updateRows(A, table);
  if (!observed.has(table)) {
    const observer = new MutationObserver(() => {
      if (table.isConnected) updateRows(A, table);
    });
    observer.observe(table.tBodies[0], {childList:true});
    observed.set(table, observer);
  }
  const chart = content.querySelector('[data-portfolio-chart] .panel-body');
  if (chart && !observedCharts.has(chart)) {
    decorateChart(A, chart);
    alignChartGrid(table, chart);
    new MutationObserver(() => {
      A.hideTooltip?.();
      decorateChart(A, chart);
    }).observe(chart, {childList:true});
    observedCharts.add(chart);
  }
}
