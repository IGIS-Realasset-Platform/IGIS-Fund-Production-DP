import { periods, types } from './cost-ranges-data.js';

// Amounts remain in the source units. The two axes have different denominators.
const format = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 3 });
const groups = [...new Set(Object.values(types).map(([group]) => group))];
const state = { period: periods.at(-1), group: '', open: '' };
const unit = key => key === 'dc' ? '억원/MW' : '만원/평';
function amount(n, key) {
  return format.format(n / (key === 'dc' ? 100 : 10));
}
function interval(key, [lo, hi]) {
  return amount(lo, key) + ' ~ ' + amount(hi, key);
}
function scale(max) {
  const step = [50, 100, 250, 500, 1000, 2500, 5000].find(n => n * 5 >= max);
  return step * 5;
}
function bar([lo, hi], max) {
  return `<span class="cr-track" aria-hidden="true"><i style="left:${lo / max * 100}%;width:${(hi - lo) / max * 100}%"></i></span>`;
}
function history(key) {
  const max = Math.max(...periods.map(p => p.costs[key]?.[1][1] ?? 0));
  return periods.map(p => {
    const values = p.costs[key]?.[1];
    return `<div class="cr-detail-row${p === state.period ? ' cr-current' : ''}">
      <span>${p.label}</span>${values ? bar(values, max) : '<span></span>'}
      <b>${values ? interval(key, values) : '—'}</b></div>`;
  }).join('');
}
function detail(key) {
  const { period } = state;
  const [, values, note] = period.costs[key];
  const max = Math.max(...values.slice(2));
  const trades = period.trades.map((label, i) => {
    const [lo, hi] = values.slice(2 + i * 2);
    // Keep reversed endpoints as printed, without inventing a corrected range.
    const valid = lo <= hi;
    return `<div class="cr-detail-row"><span>${label}</span>
      ${valid ? bar([lo, hi], max) : '<span></span>'}
      <b>${valid ? interval(key, [lo, hi]) : '하한 ' + amount(lo, key) + ' · 상한 ' + amount(hi, key)}</b></div>`;
  }).join('');
  const conditions = note.replace(/\s*\(단위.*\)/,'').replace('GFA ', '연면적 ').replace(' Py', '평').replace(/\n/g, ' · ').replace('FF&E','가구·집기·장비');
  return `<div class="cr-detail" id="cr-${key}" role="region" aria-labelledby="cr-toggle-${key}">
    <section><h3>시점별 공사비 <small>${unit(key)}</small></h3>${history(key)}</section>
    <section><h3>공종별 공사비 <small>${unit(key)}</small></h3>${trades}
      ${conditions ? `<p>${conditions}</p>` : ''}</section>
    </div>`;
}
function rangeTable(keys) {
  if (!keys.length) return '';
  const { costs } = state.period;
  const max = scale(Math.max(...keys.map(k => costs[k][1][1])));
  const axis = Array.from({ length: 6 }, (_, i) => `<span>${amount(max * i / 5, keys[0])}</span>`).join('');
  return `<div class="cr-table">
    <div class="cr-line cr-axis"><span>시설 유형</span><span>세부 유형</span>
      <span class="cr-ticks" aria-hidden="true">${axis}</span><span>공사비 (${unit(keys[0])})</span></div>
    ${keys.map(key => {
      const [group, type] = types[key];
      const values = costs[key][1];
      const expanded = state.open === key;
      const name = key === 'residence' && ['2020년','2023년','2024년'].includes(state.period.label) ? '오피스텔'
        : key === 'apt' && state.period.label === '2020년' ? '일반아파트' : type;
      return `<button type="button" class="cr-line cr-row" id="cr-toggle-${key}" data-cost-type="${key}"
         aria-expanded="${expanded}" ${expanded ? `aria-controls="cr-${key}"` : ''}>
         <span>${group}</span><strong>${name}</strong>${bar(values,max)}
         <b>${interval(key, values)}<span class="cr-unit">${unit(key)}</span></b>
         <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"/></svg>
       </button>${expanded ? detail(key) : ''}`;
    }).join('')}</div>`;
}
function results() {
  const { period, group } = state;
  const keys = Object.keys(types).filter(k => period.costs[k] && (!group || types[k][0] === group));
  const ranges = rangeTable(keys.filter(k => k !== 'dc')) + rangeTable(keys.filter(k => k === 'dc'));
  return (ranges || '<p class="cr-empty">해당 시점의 공사비 자료가 없습니다.</p>') +
    `<footer><span>범CM · ${period.date} 기준</span><span>간접비 포함 · 부가세 제외${periods.indexOf(period) >= 6 ? ' · 설계비 등 용역비 제외' : ''}</span></footer>`;
}
function options(items, selected) {
  return items.map(item => `<option${item === selected ? ' selected' : ''}>${item}</option>`).join('');
}
export function renderCostRanges() {
  return `<section class="panel cr-panel">
    <div class="panel-header"><h2>유형별 공사비</h2>
      <div class="cr-filters">
       <select aria-label="시설 유형"><option value="">전체 시설</option>${options(groups, state.group)}</select>
       <select aria-label="기준 시점">${options(periods.map(p => p.label).reverse(), state.period.label)}</select>
      </div>
    </div>
    <div class="panel-body">${results()}</div>
  </section>`;
}
export function bindCostRanges(app, content) {
  const panel = content.querySelector('.cr-panel');
  if (!panel) return;
  const body = panel.querySelector('.panel-body');
  const [facility, period] = panel.querySelectorAll('select');
  panel.addEventListener('change', () => {
    state.group = facility.value;
    state.period = periods.find(p => p.label === period.value);
    if (!state.period.costs[state.open] || (state.group && types[state.open][0] !== state.group)) state.open = '';
    body.innerHTML = results();
  });
  function toggle(key) {
    state.open = state.open === key ? '' : key;
    body.innerHTML = results();
    const button = body.querySelector('#cr-toggle-' + key);
    button.focus({preventScroll:true});
    const target = state.open ? button.nextElementSibling : button;
    const viewport = content.closest('.main-scroll');
    const height = viewport.clientHeight;
    if (target.getBoundingClientRect().bottom > viewport.getBoundingClientRect().bottom ||
        button.getBoundingClientRect().top < viewport.getBoundingClientRect().top) {
      if (button.getBoundingClientRect().top < viewport.getBoundingClientRect().top ||
          button.offsetHeight + target.offsetHeight + 40 > height || target === button) button.scrollIntoView({block:'start'});
      else target.scrollIntoView({block:'nearest'});
    }
  }
  body.addEventListener('click', event => {
    const button = event.target.closest('[data-cost-type]');
    if (button) toggle(button.dataset.costType);
  });
  body.addEventListener('keydown', event => {
    if (event.key === 'Escape' && state.open) {
      event.stopPropagation();
      toggle(state.open);
    }
  });
}
