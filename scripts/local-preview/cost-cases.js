import { cases } from './cost-cases-data.js';

import { picks, usePickedCases, integer as number, scopeText } from './cost-comparison.js';

const defaults = {q:'',kind:'',year:'',price:'',key:'date',dir:-1,open:''};
const state = {...defaults};
const years = [...new Set(cases.map(c=>c.date?.slice(0,4)).filter(Boolean))].sort().reverse();
const columns = {date:'계약일',area:'연면적',amount:'도급공사비',rate:'평당 공사비'};
const date = value=>value?.replaceAll('-','.') || '—';
const normalize = text=>text.normalize('NFC').toLowerCase().replace(/\s/g,'');
export function selectCases(rows,{q,kind,year,price,key='date',dir=-1}) {
  const terms=(q||'').trim().split(/\s+/).map(normalize);
  return rows.filter(c=>{
    if(kind && c.kind!==kind)return false;
    if(year && (c.date?.slice(0,4)??'미상')!==year)return false;
    if(price && (price==='있음')!==(c.rate!=null))return false;
    const haystack=normalize([c.name,c.address,c.contractor].join(' '));
    return terms.every(term=>haystack.includes(term));
  }).sort((a,b)=>{
    const x=a[key],y=b[key];
    if(x==null || y==null)return Number(x==null)-Number(y==null);
    return x===y?0:x<y?-dir:dir;
  });
}
function context(c,esc) {
  const fields = [
    [c.start?.includes('건축허가')?'건축허가일':'착공일',date(c.start?.replace(' 건축허가',''))],
    [c.kind==='물류'?'준공(예정)일':'준공예정일',date(c.end)],
    ['층수',c.floors || '—'],
    ['원자료',c.kind+' 공사비 '+c.row+'행']
  ];
  const notes=[];
  if(c.storage)notes.push(c.storage);
  if(c.scope)notes.push(scopeText(c.scope));
  if(c.reported!=null)notes.push('원본 도급공사비 '+number(c.reported)+'억원과 연면적 × 평당 공사비가 일치하지 않습니다.');
  if(cases.some(r=>r!==c && r.address===c.address))notes.push('같은 주소에 계약일과 금액이 다른 기록이 있습니다.');
  return '<div class="cc-context" id="cc-info-'+c.id+'"><dl>'+
    fields.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+
    '</dl>'+(notes.length?'<p>'+esc(notes.join(' · '))+'</p>':'')+'</div>';
}
export function caseRow(c,esc,open){
  const title=esc(c.name||c.address);
  const amount=c.reported!=null?'<span class="cc-check">확인 필요</span>':number(c.amount);
  return `<div class="cc-case"><label class="cc-pick"><input type="checkbox" aria-label="${title} ${date(c.date)} 비교 선택" value="${c.id}"></label>
    <button class="cc-line cc-entry" type="button" data-case="${c.id}"
    aria-expanded="${open}" ${open?'aria-controls="cc-info-'+c.id+'"':''}>
    <span class="cc-kind">${c.kind}</span>
    <span class="cc-project"><strong>${title}</strong>${c.name?'<small>'+esc(c.address)+'</small>':''}</span>
    <span class="cc-company">${esc(c.contractor||'—')}</span>
    <span class="cc-date"><small>계약일 </small>${date(c.date)}</span>
    <span class="cc-num"><small>연면적 (평)</small>${number(c.area)}</span>
    <span class="cc-num"><small>도급공사비 (억원)</small>${amount}</span>
    <span class="cc-num cc-rate"><small>평당 (만원)</small>${number(c.rate)}</span>
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"/></svg>
  </button>${open?context(c,esc):''}</div>`;
}
function options(items,selected){
  return items.map(([value,label])=>'<option value="'+value+'"'+(selected===value?' selected':'')+'>'+label+'</option>').join('');
}
function sortOptions(){
  return Object.entries(columns).flatMap(([key,label])=>[-1,1].map(dir=>[key+':'+dir,label+' '+(dir===1?'↑':'↓')]));
}
export const caseActions=`<div class="cc-actions" hidden>
      <span aria-live="polite"></span>
      <button type="button" class="btn secondary" data-reset-picks>선택 해제</button>
      <button type="button" class="btn primary" data-compare>선택 비교</button>
    </div>`;

export function bindCaseSelection(app,root,body,search){
  const actions=root.querySelector('.cc-actions');
  const compare=actions.querySelector('[data-compare]');
  function updateSelection(){
    actions.hidden=!picks.size;
    actions.querySelector('span').textContent=picks.size+' / 3건 선택';
    compare.disabled=picks.size<2;
    for(const box of body.querySelectorAll('input[type=checkbox]')){
      box.checked=picks.has(box.value);
      box.disabled=!box.checked && picks.size>=3;
    }
  }
  body.addEventListener('change',e=>{
    const box=e.target;
    if(!box.matches('input[type=checkbox]'))return;
    if(!box.checked)picks.delete(box.value);
    else if(picks.size<3)picks.add(box.value);
    usePickedCases();
    updateSelection();
  });
  actions.querySelector('[data-reset-picks]').addEventListener('click',()=>{
    picks.clear();
    updateSelection();
    search.focus();
  });
  compare.addEventListener('click',()=>{usePickedCases();app.go('cost-ranges','compare')});
  return updateSelection;
}

export function renderCases(app) {
  return `<section class="panel cc-panel">
   <div class="panel-header"><h2>공사비 사례</h2><span class="cc-count" aria-live="polite"></span></div>
   <div class="panel-body">
    <div class="cc-filters">
      <input type="search" aria-label="사례 검색" placeholder="프로젝트명, 주소, 시공사 검색" value="${app.esc(state.q)}">
      <select name="kind" aria-label="시설 유형">${options([['','전체 시설'],['오피스','오피스'],['물류','물류']],state.kind)}</select>
      <select name="year" aria-label="계약 연도">${options([['','계약 연도'],...years.map(y=>[y,y+'년']),['미상','계약일 미상']],state.year)}</select>
      <select name="price" aria-label="단가 유무">${options([['','단가 전체'],['있음','단가 있음'],['없음','단가 없음']],state.price)}</select>
      <select name="sort" aria-label="정렬">${options(sortOptions(),state.key+':'+state.dir)}</select>
      <button type="button" class="btn secondary" data-clear>검색조건 초기화</button>
    </div>
    <div class="cc-table">
      <div class="cc-line cc-head"><small>비교</small><span>시설</span><span>프로젝트</span><span>시공사</span>
        ${Object.entries(columns).map(([k,label],i)=>'<button type="button" data-sort="'+k+'">'+label+['',' (평)',' (억원)',' (만원)'][i]+' <span></span></button>').join('')}
      </div>
      <div class="cc-rows"></div>
    </div>
    ${caseActions}
   </div>
  </section>`;
}
export function bindCases(app,content){
  const root=content.querySelector('.cc-panel');
  if(!root)return;
  const search=root.querySelector('input');
  const body=root.querySelector('.cc-rows');
  const controls=root.querySelectorAll('select');
  const updateSelection=bindCaseSelection(app,root,body,search);
  function refresh(){
    const rows=selectCases(cases,state);
    root.querySelector('.cc-count').textContent=rows.length+'건';
    for(const b of root.querySelectorAll('[data-sort]')){
      const active=b.dataset.sort===state.key;
      b.querySelector('span').textContent=active?(state.dir===1?'↑':'↓'):'↕';
      b.classList.toggle('cc-active',active);
    }
    for(const control of controls) control.value=control.name==='sort'?state.key+':'+state.dir:state[control.name];
    body.innerHTML=rows.map(c=>caseRow(c,app.esc,state.open===c.id)).join('')||'<div class="cc-empty">검색 결과가 없습니다.</div>';
    updateSelection();
  }
  function filter(){
    state.open='';
    refresh();
  }
  function toggle(id){
    state.open=state.open===id?'':id;
    refresh();
    const button=body.querySelector('[data-case="'+id+'"]');
    button.focus({preventScroll:true});
    const panel=state.open?button.nextElementSibling:button;
    const viewport=content.closest('.main-scroll');
    if(button.getBoundingClientRect().top<viewport.getBoundingClientRect().top ||
      (state.open && button.offsetHeight+panel.offsetHeight>viewport.clientHeight))button.scrollIntoView({block:'start'});
    else panel.scrollIntoView({block:'nearest'});
  }
  search.addEventListener('input',()=>{state.q=search.value;filter()});
  for(const ctl of controls) ctl.addEventListener('change',()=>{
    if(ctl.name==='sort'){
      const [key,dir]=ctl.value.split(':');
      Object.assign(state,{key,dir:Number(dir)});
    }else state[ctl.name]=ctl.value;
    filter();
  });
  root.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const {sort,case:id}=button.dataset;
    if(id)toggle(id);
    else if(sort){
      state.dir=sort===state.key?-state.dir:-1;
      state.key=sort;
      filter();
    }else if(button.hasAttribute('data-clear')){
      Object.assign(state,defaults);
      search.value='';
      refresh();
      search.focus();
    }
  });
  body.addEventListener('keydown',e=>{
    if(e.key==='Escape' && state.open){e.stopPropagation();toggle(state.open)}
  });
  refresh();
}
