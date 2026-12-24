import {cases} from './cost-cases-data.js';
import {selectCases, caseRow, caseActions, bindCaseSelection} from './cost-cases.js';
import {integer} from './cost-comparison.js';

// 공사비_오피스 물류.xlsx · 국내 시공사 B4:C103, 2025.07.31.
// Map only unambiguous contractor labels. These are not keys to the live partner registry.
const ranks=new Map([
  ['삼성물산',1],['대우건설',3],['DLE&C',4],['GS건설',5],['현대엔지니어링',6],
  ['포스코E&C',7],['SK에코플랜트',9],['DL건설',13],['계룡건설산업',15],['태영건설',19],
  ['KCC건설',20],['우미건설',21],['금호건설',24],['한신공영',26],['효성중공업',27],
  ['동부건설',28],['HLD&I한라',29],['HL디앤아이한라',29],['신세계건설',33],['CJ대한통운',39],
  ['HS화성',47],['성도이엔지',49],['서한',50],['동원건설산업',65],['자이에스앤디',69],
  ['LT삼보',74],['금성백조주택',75],['삼부토건',78],['요진건설산업',90],['신원종합개발',93]
]);
const defaults={q:'',year:'',sort:'count'};
const state={...defaults,kind:'오피스',expanded:new Set(),open:''};
const orders=[['count','사례 많은 순'],['rank','시평 순위순'],['median','중앙값 높은 순'],['low','중앙값 낮은 순'],['latest','최근 계약순']];
const normalize=text=>text.normalize('NFC').replace(/\s/g,'').toUpperCase();
const nameOf=c=>c.contractor?.replace(/\s+/g,' ').trim()||'시공사 미기재';
const compactNames=new Set(['KCC건설','CJ대한통운']);

function order(a,b,sort){
  switch(sort){
    case 'rank':return (a.rank??Infinity)-(b.rank??Infinity);
    case 'median':return (b.median??-Infinity)-(a.median??-Infinity);
    case 'low':return (a.median??Infinity)-(b.median??Infinity);
    case 'latest':return (b.latest||'').localeCompare(a.latest||'');
    default:return b.rows.length-a.rows.length||b.count-a.count;
  }
}
export function contractors(source,{kind,year,q='',sort='count'}){
  const groups=new Map();
  const search=normalize(q);
  for(const c of selectCases(source,{kind,year})){
    const key=normalize(nameOf(c));
    if(!key.includes(search))continue;
    if(!groups.has(key))groups.set(key,{key,name:compactNames.has(key)?key:nameOf(c),rank:ranks.get(key)??null,rows:[]});
    groups.get(key).rows.push(c);
  }
  for(const group of groups.values()){
    const rates=group.rows.map(c=>c.rate).filter(Number.isFinite).sort((a,b)=>a-b);
    const n=rates.length,mid=Math.floor(n/2);
    group.count=n;
    group.low=rates[0]??null;
    group.high=rates.at(-1)??null;
    group.median=n===0?null:n%2?rates[mid]:(rates[mid-1]+rates[mid])/2;
    group.latest=group.rows[0].date;
  }
  return [...groups.values()].sort((a,b)=>Number(!a.rows[0].contractor)-Number(!b.rows[0].contractor)
    ||order(a,b,sort)||a.name.localeCompare(b.name,'ko'));
}

const years=[...new Set(cases.map(c=>c.date?.slice(0,4)).filter(Boolean))].sort().reverse();
export function renderContractors(app){
  return `<section class="panel cb-panel">
    <div class="panel-header"><h2>시공사별 비교</h2>
      <div class="cp-modes"><button type="button" data-kind="오피스">오피스</button><button type="button" data-kind="물류">물류</button></div>
    </div>
    <div class="panel-body">
      <div class="cb-filters">
        <input type="search" aria-label="시공사 검색" placeholder="시공사 검색" value="${app.esc(state.q)}">
        <select name="year" aria-label="계약 연도"><option value="">계약 연도</option>
          ${years.map(y=>'<option value="'+y+'">'+y+'년</option>').join('')}<option value="미상">계약일 미상</option>
        </select>
        <select name="sort" aria-label="시공사 정렬">${orders.map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')}</select>
        <button type="button" class="btn secondary" data-reset>검색조건 초기화</button>
        <span aria-live="polite"></span>
      </div>
      <div class="cb-table">
        <div class="cb-line cb-head"><span>시공사</span><span>시평 순위 (2025)</span><span>사례</span><span>단가 기재</span>
          <span>최저</span><span>평당 공사비 (만원)</span><span>최고</span><span>중앙값</span><span>최근 계약일</span></div>
        <div class="cb-body"></div>
      </div>
      ${caseActions}
    </div></section>`;
}

function companyRow(g,index,maximum,esc){
  const expanded=state.expanded.has(g.key);
  const pct=n=>100*n/maximum;
  const track=g.count?`<i style="left:${pct(g.low)}%;width:${pct(g.high-g.low)}%"></i><b style="left:${pct(g.median)}%"></b>`:'';
  const cell=(label,value,cls='')=>'<span class="'+cls+'"><small>'+label+'</small>'+value+'</span>';
  return `<div class="cb-item"><button type="button" class="cb-line cb-company" data-group="${index}"
    aria-expanded="${expanded}" ${expanded?'aria-controls="cb-contracts-'+index+'"':''}>
    <strong>${esc(g.name)}</strong>
    ${cell('시평 순위 (2025)',g.rank?g.rank+'위':'—','cb-rank')}
    ${cell('사례',g.rows.length+'건','cb-total')}${cell('단가 기재',g.count+'건','cb-count')}
    ${cell('최저',integer(g.low),'cb-low')}<span class="cb-track" aria-hidden="true">${track}</span>
    ${cell('최고',integer(g.high),'cb-high')}${cell('중앙값 (만원/평)',integer(g.median),'cb-median')}
    ${cell('최근 계약일',esc(g.latest?.replaceAll('-','.')||'—'),'cb-latest')}
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"/></svg>
    </button>${expanded?contracts(g,index,esc):''}</div>`;
}
function contracts(g,index,esc){
  return `<div class="cc-table" id="cb-contracts-${index}">
    <div class="cc-line cc-head"><small>비교</small><span>시설</span><span>프로젝트</span><span>시공사</span><span>계약일</span>
      <span>연면적 (평)</span><span>도급공사비 (억원)</span><span>평당 (만원)</span></div>
    ${g.rows.map(c=>caseRow(c,esc,state.open===c.id)).join('')}</div>`;
}
export function bindContractors(app,content){
  const root=content.querySelector('.cb-panel');
  if(!root)return;
  const search=root.querySelector('input');
  const body=root.querySelector('.cb-body');
  const controls=root.querySelectorAll('select');
  const sync=bindCaseSelection(app,root,body,search);
  let groups=[];
  function refresh(){
    groups=contractors(cases,state);
    const total=groups.reduce((n,g)=>n+g.rows.length,0);
    const count=groups.reduce((n,g)=>n+g.count,0);
    root.querySelector('.cb-filters span').textContent='사례 '+total+'건 · 단가 기재 '+count+'건';
    for(const b of root.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===state.kind));
    for(const ctl of controls)ctl.value=state[ctl.name];
    const max=Math.max(1,...groups.map(g=>g.high));
    body.innerHTML=groups.map((g,i)=>companyRow(g,i,max,app.esc)).join('')||'<div class="cc-empty">검색 결과가 없습니다.</div>';
    sync();
  }
  function filter(){
    state.expanded.clear();
    state.open='';
    refresh();
  }
  function toggle(button){
    const {group,case:id}=button.dataset;
    if(id)state.open=state.open===id?'':id;
    else{
      const g=groups[group];
      if(state.expanded.has(g.key)){
        state.expanded.delete(g.key);
        if(g.rows.some(c=>c.id===state.open))state.open='';
      }else state.expanded.add(g.key);
    }
    refresh();
    const next=body.querySelector(id?'[data-case="'+id+'"]':'[data-group="'+group+'"]');
    next.focus({preventScroll:true});
    if(next.getAttribute('aria-expanded')==='true'){
      const target=id?next.nextElementSibling:next.nextElementSibling.querySelector('.cc-entry');
      target.scrollIntoView({block:'nearest'});
    }else next.scrollIntoView({block:'nearest'});
  }
  search.oninput=()=>{state.q=search.value;filter()};
  for(const ctl of controls)ctl.onchange=()=>{state[ctl.name]=ctl.value;ctl.name==='sort'?refresh():filter()};
  for(const b of root.querySelectorAll('[data-kind]'))b.onclick=()=>{
    if(b.dataset.kind!==state.kind){state.kind=b.dataset.kind;filter()}
  };
  root.querySelector('[data-reset]').onclick=()=>{
    Object.assign(state,defaults);
    search.value='';
    filter();
    search.focus();
  };
  body.onclick=e=>{
    const button=e.target.closest('button');
    if(button)toggle(button);
  };
  body.onkeydown=e=>{
    if(e.key!=='Escape')return;
    const item=e.target.closest('.cb-item');
    const active=item?.querySelector('.cc-entry[aria-expanded=true]')||item?.querySelector('.cb-company[aria-expanded=true]');
    if(active){
      e.stopPropagation();
      toggle(active);
    }
  };
  refresh();
}
