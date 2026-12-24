import { cases } from './cost-cases-data.js';
import { details } from './cost-comparison-data.js';

const digits=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0});
export const integer=value=>value==null?'—':digits.format(value);
export const scopeText=text=>text?.replace(/[\d,]+\.\d+(?=\s*(?:억|평))/g,n=>integer(Number(n.replaceAll(',',''))));
export const rateDifference=(value,base)=>value==null||base==null?null:
  (Math.sign(value-base)*Math.round(Math.abs(value-base))||0);
const date=value=>value?.replaceAll('-','.');
const title=c=>c.name||c.address;
const trades=['건축','기계','전기','소방','토목','조경','공종 소계','간접비'];
const sources={contracts:cases,trades:details};
const selected={contracts:['office-9','office-11','office-18'],trades:['south','north','burim']};
let mode='trades';
export const picks=new Set();

export function usePickedCases(){
  if(picks.size<2||picks.size>3)return;
  selected.contracts=[...picks];
  mode='contracts';
}

function picker(c,index,esc){
  const option=item=>{
    const label=title(item)+(mode==='contracts'?' · '+(date(item.date)||'계약일 미상'):'');
    const status=item.id===c?.id?' selected':selected[mode].includes(item.id)?' disabled':'';
    return '<option value="'+item.id+'"'+status+'>'+esc(label)+'</option>';
  };
  const options=mode==='trades'?details.map(option).join(''):
    ['오피스','물류'].map(kind=>'<optgroup label="'+kind+'">'+cases.filter(item=>item.kind===kind).map(option).join('')+'</optgroup>').join('');
  return `<div class="cp-picker"><span class="cp-title">${c?esc(title(c)):'+ 사례 추가'}</span>
    <select data-column="${index}" aria-label="${index?'비교 사례 '+index:'기준 사례'}">
      ${index===2?'<option value="">'+(c?'비교에서 제외':'사례 추가')+'</option>':'' }${options}
    </select></div>`;
}

function table(esc){
  const detailed=mode==='trades';
  const items=selected[mode].map(id=>sources[mode].find(item=>item.id===id));
  const row=(label,read,style='')=>`<tr class="${style}"><th scope="row">${label}</th>${
    items.map(c=>'<td>'+esc(String(read(c)||'—'))+'</td>').join('')}</tr>`;
  const cost=(label,read,style='')=>row(label,c=>integer(read(c)),'cp-number '+style);
  const base=items[0].rate;
  const delta=items.map((c,i)=>{
    const diff=rateDifference(c.rate,base);
    if(!i)return '<td>'+(base==null?'—':'기준')+'</td>';
    if(!diff)return '<td>'+integer(diff)+'</td>';
    return '<td class="'+(diff>0?'cp-up':'cp-down')+'">'+(diff>0?'▲ ':'▼ ')+integer(Math.abs(diff))+'</td>';
  }).join('');
  const body=[
    row(detailed?'적용 시점':'계약일',c=>date(c.date)),
    row('시공사',c=>c.contractor),
    cost('연면적 (평)',c=>c.area),
    row(detailed?'공사비 (억원)':'도급공사비 (억원)',c=>c.reported!=null?'확인 필요':integer(c.amount),'cp-number'),
    cost('평당 공사비 (만원)',c=>c.rate,'cp-key'),
    '<tr class="cp-number cp-delta"><th scope="row">기준 대비 (만원/평)</th>'+delta+'</tr>',
    row('공사 범위·비고',c=>scopeText(c.scope)),
  ];
  if(detailed){
    body.push('<tr class="cp-group"><th colspan="'+(items.length+1)+'">공종별 공사비 (만원/평)</th></tr>',
      ...trades.map((name,i)=>cost(name,c=>c.trades[i],i===6?'cp-subtotal':'')),
      cost('합계',c=>c.rate,'cp-key'),
      row('공사 기간',c=>c.duration),cost('대지면적 (평)',c=>c.site),row('흙막이·구조',c=>c.structure));
  }else{
    body.push(row('시설 유형',c=>[c.kind,c.storage].filter(Boolean).join(' · ')),
      row('착공일',c=>c.start?.includes('건축허가')?null:date(c.start)),
      row('준공(예정)일',c=>date(c.end)));
    if(items.some(c=>c.start?.includes('건축허가')))body.push(row('건축허가일',c=>c.start?.includes('건축허가')?date(c.start.split(' ')[0]):null));
    if(items.some(c=>c.reported!=null))body.push(row('금액 확인',c=>c.reported!=null?'원본 '+integer(c.reported)+'억원과 연면적 × 평당 공사비 불일치':null));
  }
  body.push(row('규모',c=>c.floors),row('소재지',c=>c.address),
    row('원자료',c=>detailed?'오피스 비교표 Sheet1 '+c.source:c.kind+' 공사비 '+c.row+'행','cp-source'));
  return `<table class="cp-table" style="--count:${items.length}" aria-label="${detailed?'오피스 공종별 비교':'계약별 비교'}">
    <thead><tr><th scope="col">${items.length===2?picker(null,2,esc):'프로젝트'}</th>${items.map((c,i)=>'<th scope="col">'+picker(c,i,esc)+'</th>').join('')}</tr></thead>
    <tbody>${body.join('')}</tbody></table>`;
}

export function renderComparison(app){
  return `<section class="panel cp-panel">
    <div class="panel-header"><h2>사례 상세 비교</h2>
      <div class="cp-modes">${[['contracts','계약별 비교'],['trades','공종별 비교']].map(([key,name])=>
        '<button type="button" aria-pressed="'+(mode===key)+'" data-mode="'+key+'">'+name+'</button>').join('')}</div>
    </div>
    <div class="panel-body"><div class="cp-grid">${table(app.esc)}</div></div>
  </section>`;
}

export function bindComparison(app,content){
  const root=content.querySelector('.cp-panel');
  if(!root)return;
  const grid=root.querySelector('.cp-grid');
  function update(index){
    grid.innerHTML=table(app.esc);
    if(index!==undefined)grid.querySelector('[data-column="'+index+'"]').focus({preventScroll:true});
  }
  function sync(){
    if(mode!=='contracts')return;
    picks.clear();
    for(const id of selected.contracts)picks.add(id);
  }
  for(const b of root.querySelectorAll('[data-mode]'))b.addEventListener('click',()=>{
    mode=b.dataset.mode;
    for(const item of root.querySelectorAll('[data-mode]'))item.setAttribute('aria-pressed',String(item===b));
    update();
  });
  grid.addEventListener('change',e=>{
    const index=Number(e.target.dataset.column);
    const ids=selected[mode];
    const id=e.target.value;
    if(!Number.isInteger(index)||index<0||index>2||ids.includes(id))return;
    if(index===2&&!id&&ids.length===3)ids.pop();
    else if(sources[mode].some(c=>c.id===id))ids[index]=id;
    else return;
    sync();
    update(Math.min(index,ids.length-1));
  });
}
