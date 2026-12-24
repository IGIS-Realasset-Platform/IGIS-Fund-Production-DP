// Same monthly series as the project benchmark. Do not combine different base years or PDF estimates.
const state={label:'비주거용건물',month:'',span:36};
const monthKey=/^\d{4}-(0[1-9]|1[0-2])$/;
const display=key=>key.replace('-','.');
const format=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2});
const amount=n=>n==null?'—':format.format(n);
const provisional=p=>p.status==='잠정'?' <small class="ct-prelim">잠정</small>':'';
const periods=[[12,'1년'],[36,'3년'],[60,'5년'],[0,'전체']];

export function indexSeries(series){
  return series.filter(s=>['primary','detail'].includes(s.displayRole) && s.frequency==='월'
    && s.baseYear===2020 && s.unit==='지수 · 2020년 평균=100' && Array.isArray(s.points));
}

export function pointsByMonth(series,choose){
  const months=new Map();
  for(const p of series.points){
    if(!monthKey.test(p.period)||!Number.isFinite(p.value)||p.value<=0)continue;
    if(!months.has(p.period))months.set(p.period,p);
    else if(choose)months.set(p.period,choose(series,p.period));
  }
  return new Map([...months].sort(([a],[b])=>a.localeCompare(b)));
}

function shift(key,n){
  const [year,month]=key.split('-').map(Number);
  return new Date(Date.UTC(year,month-1+n,1)).toISOString().slice(0,7);
}
function bases(key){
  return [shift(key,-1),shift(key,-12),(Number(key.slice(0,4))-1)+'-12'];
}
export function changes(map,key){
  const current=map.get(key)?.value;
  return bases(key).map(k=>{
    const base=map.get(k)?.value;
    return current && base?(current/base-1)*100:null;
  });
}
export function windowPoints(map,end,months){
  const oldest=map.keys().next().value;
  if(!oldest)return [];
  const from=months && shift(end,-months)>oldest?shift(end,-months):oldest;
  const points=[];
  for(let key=from;key<=end;key=shift(key,1))points.push(map.get(key)??{period:key,value:null});
  return points;
}
function delta(n){
  if(n==null)return '—';
  if(n===0)return '0%';
  const value=Math.abs(n)<0.005?'&lt;0.01':amount(Math.abs(n));
  return '<span class="'+(n>0?'ct-up':'ct-down')+'">'+(n>0?'▲ ':'▼ ')+value+'%</span>';
}

function graph(points){
  const values=points.map(p=>p.value).filter(v=>v!=null);
  const low=Math.min(...values),high=Math.max(...values);
  const step=[0.1,0.2,0.5,1,2,5,10,20,25,50,100].find(n=>n*4>=high-low)??100;
  const bottom=Math.floor(low/step)*step;
  const count=Math.max(1,Math.ceil((high-bottom)/step));
  const x=i=>points.length===1?50:100*i/(points.length-1);
  const y=v=>100-(v-bottom)*100/(count*step);
  const groups=[];
  let lines='',ticks='';
  for(let j=0;j<=count;j++){
    const value=bottom+j*step;
    lines+='<div class="ct-grid" style="top:'+y(value)+'%"><span>'+amount(value)+'</span></div>';
  }
  points.forEach((p,i)=>{
    if(p.value==null)return;
    if(!i||points[i-1].value==null)groups.push([]);
    groups.at(-1).push([x(i),y(p.value)]);
  });
  const steps=Math.min(6,points.length-1);
  for(let j=0;j<=steps;j++){
    const i=steps?Math.round(j*(points.length-1)/steps):0;
    ticks+='<span class="ct-tick" style="left:'+x(i)+'%">'+display(points[i].period)+'</span>';
  }
  const paths=groups.map(group=>{
    const line='M'+group.map(pair=>pair.join(',')).join(' L');
    return '<path fill="url(#ct-fill)" d="'+line+' V100 H'+group[0][0]+' Z"/>'+
      '<path fill="none" stroke="currentColor" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linejoin="round" d="'+line+'"/>';
  }).join('');
  const dots=groups.flatMap(g=>points.length<=13?g:g.length===1?g:[g.at(-1)])
    .map(([left,top])=>'<i class="ct-dot" style="left:'+left+'%;top:'+top+'%"></i>').join('');
  return '<div class="ct-plot" tabindex="0" role="slider" aria-label="월별 공사비지수" aria-valuemin="1" aria-valuemax="'+points.length+'">'+
    lines+'<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="ct-fill" x2="0" y2="1"><stop stop-color="#637fce" stop-opacity=".24"/><stop offset="1" stop-color="#637fce" stop-opacity=".02"/></linearGradient></defs>'+paths+'</svg>'+
    ticks+dots+'<div class="ct-guide" hidden><output></output></div></div>';
}
function bindGraph(root,points){
  const plot=root.querySelector('.ct-plot');
  const guide=plot.querySelector('.ct-guide');
  let index=points.length-1;
  function inspect(i,show=true){
    index=Math.min(points.length-1,Math.max(0,i));
    const p=points[index],left=points.length===1?50:index*100/(points.length-1);
    const text=display(p.period)+' · '+amount(p.value)+(p.status==='잠정'?' 잠정':'');
    guide.hidden=!show;
    guide.style.left=left+'%';
    guide.querySelector('output').textContent=text;
    guide.style.setProperty('--offset',-left+'%');
    plot.setAttribute('aria-valuenow',index+1);
    plot.setAttribute('aria-valuetext',text);
  }
  function pointer(e){
    const rect=plot.getBoundingClientRect();
    inspect(Math.round((e.clientX-rect.left)*(points.length-1)/rect.width));
  }
  inspect(index,false);
  plot.onpointerdown=plot.onpointermove=pointer;
  plot.onpointerleave=plot.onblur=()=>{guide.hidden=true};
  plot.onfocus=()=>inspect(index);
  plot.onkeydown=e=>{
    const next={ArrowRight:index+1,ArrowLeft:index-1,Home:0,End:points.length-1};
    if(e.key==='Escape')guide.hidden=true;
    if(Object.hasOwn(next,e.key)){e.preventDefault();inspect(next[e.key]);}
  };
}

function report(){
  // 공사비 지수 분석(26.07) 1~2쪽. 유류 하락폭과 노임의 주기 표기는 서로 달라 방향만 사용.
  return `<section class="panel"><div class="panel-header"><h2>주요 자재·인건비 동향</h2><span class="ct-date">2026.07 분석</span></div>
    <div class="panel-body"><dl class="ct-materials">
      <div><dt>일반·고장력철근</dt><dd class="ct-up">1월 이후 상승</dd></div>
      <div><dt>레미콘</dt><dd>4월 이후 보합</dd></div>
      <div><dt>포틀랜드 시멘트</dt><dd>1월 이후 보합</dd></div>
      <div><dt>유류</dt><dd class="ct-down">전월 대비 하락</dd></div>
      <div><dt>보통·특별인부 노임</dt><dd class="ct-up">2021년 상반기 대비 상승</dd></div>
    </dl><div class="ct-source">공사비 지수 분석 · 2026.07 · 1~2쪽</div></div></section>`;
}

export function renderTrends(){
  return '<div class="ct-root"><section class="panel ct-message" role="status">공사비지수를 불러오는 중입니다.</section></div>';
}

export async function bindTrends(app,content){
  const root=content.querySelector('.ct-root');
  if(!root)return;
  function allowed(){
    if(app.canUseGlobalReferences?.()!==false)return true;
    root.textContent='공사비 자료를 조회할 권한이 없습니다.';
    return false;
  }
  async function load(force){
    if(!allowed())return;
    const snapshot=await app.partners.ensureReference(force);
    if(!root.isConnected)return;
    if(!allowed())return;
    const available=(snapshot||!app.cloudMode)?indexSeries(app.partners.marketSeries()):[];
    const series=available.map(s=>({...s,map:pointsByMonth(s,app.partners.chosenPoint)})).filter(s=>s.map.size);
    if(!series.length){
      root.innerHTML='<section class="panel ct-message" role="alert">공사비지수를 불러오지 못했습니다. <button type="button" class="btn secondary">다시 불러오기</button></section>';
      root.querySelector('button').onclick=e=>{e.target.disabled=true;load(true)};
      return;
    }
    mount(root,series,app.esc);
  }
  await load(false);
}

function mount(root,series,esc){
  root.innerHTML=`<section class="panel ct-chart">
    <div class="panel-header"><h2>건설공사비지수</h2>
      <div class="ct-filters"><select aria-label="지수 유형" name="series"></select>
      <select aria-label="조회 연도" name="year"></select><select aria-label="조회 월" name="month"></select></div>
    </div>
    <div class="panel-body">
      <div class="ct-metrics" aria-live="polite"></div>
      <div class="ct-tools"><span>2020년 평균 = 100</span><div class="ct-periods">${periods.map(([n,name])=>'<button type="button" data-span="'+n+'">'+name+'</button>').join('')}</div></div>
      <div class="ct-graph"></div><div class="ct-source"></div>
    </div>
  </section>
  <section class="panel"><div class="panel-header"><h2>월별 지수</h2><span class="ct-date"></span></div>
    <div class="panel-body"><table class="ct-table" aria-label="월별 지수와 증감률">
      <thead><tr><th>기준월</th><th>지수</th><th>전월 대비</th><th>전년 동월 대비</th><th>전년 말 대비</th></tr></thead>
      <tbody></tbody></table></div>
  </section>${report()}`;
  const [kind,year,month]=root.querySelectorAll('select');
  const buttons=root.querySelectorAll('[data-span]');
  let current=series.find(s=>s.label===state.label)??series[0];
  function draw(){
    for(const b of buttons)b.setAttribute('aria-pressed',String(Number(b.dataset.span)===state.span));
    const points=windowPoints(current.map,state.month,state.span);
    root.querySelector('.ct-graph').innerHTML=graph(points);
    bindGraph(root,points);
  }
  function refresh(){
    const {map,label,sourceName}=current;
    state.label=label;
    const keys=[...map.keys()].reverse();
    if(!map.has(state.month))state.month=keys[0];
    const key=state.month;
    const p=map.get(key);
    const options=(list,selected,suffix='')=>list.map(k=>'<option value="'+esc(k)+'"'+(k===selected?' selected':'')+'>'+esc(k+suffix)+'</option>').join('');
    kind.innerHTML=options(series.map(s=>s.label),label);
    year.innerHTML=options([...new Set(keys.map(k=>k.slice(0,4)))],key.slice(0,4),'년');
    month.innerHTML=options(keys.filter(k=>k.startsWith(year.value)).reverse().map(k=>k.slice(5)),key.slice(5),'월');
    const reference=bases(key);
    root.querySelector('.ct-metrics').innerHTML='<div><span>'+display(key)+'<span class="ct-index-label">지수</span>'+provisional(p)+'</span><b>'+amount(p.value)+'</b></div>'+
      changes(map,key).map((n,i)=>'<div><span>'+['전월 대비','전년 동월 대비','전년 말 대비'][i]+'</span><b>'+delta(n)+'</b><small>'+display(reference[i])+' · '+amount(map.get(reference[i])?.value)+'</small></div>').join('');
    root.querySelector('.ct-chart .ct-source').textContent=sourceName+' · '+label;
    draw();
    const rows=windowPoints(map,key,11).reverse();
    root.querySelector('.ct-date').textContent=label+' · '+display(rows.at(-1).period)+' ~ '+display(key);
    root.querySelector('tbody').innerHTML=rows.map(r=>'<tr><th scope="row">'+display(r.period)+provisional(r)+'</th><td>'+amount(r.value)+'</td>'+
      changes(map,r.period).map((n,i)=>'<td data-label="'+['전월 대비','전년 동월 대비','전년 말 대비'][i]+'">'+delta(n)+'</td>').join('')+'</tr>').join('');
  }
  kind.onchange=()=>{current=series.find(s=>s.label===kind.value);refresh()};
  year.onchange=month.onchange=()=>{
    const desired=year.value+'-'+month.value;
    state.month=current.map.has(desired)?desired:[...current.map.keys()].reverse().find(k=>k.startsWith(year.value));
    refresh();
  };
  for(const b of buttons)b.onclick=()=>{state.span=Number(b.dataset.span);draw()};
  refresh();
}
