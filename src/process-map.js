/* LOCAL-UI-274: shared permit tracks + project construction and local work schedules. */
(function(A){
 'use strict';
 const live=xs=>(xs||[]).filter(x=>!x.deletedAt&&x.active!==false),E=value=>A.esc(value),DAY=86400000;
 function day(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return null;const time=Date.parse(value+'T00:00:00Z');return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value?Math.floor(time/DAY):null;}
 const processLabelWidth=410;
 const iso=n=>new Date(n*DAY).toISOString().slice(0,10),date=v=>String(v||'—').replace(/-/g,'.');
 const shortDate=value=>date(value).replace(/^\d{2}(?=\d{2}\.\d{2}\.\d{2}$)/,'');
 const plannedCompletion=c=>c.revisedCompletion||c.plannedCompletion;
 const scheduleLabels={name:'일정명',group:'구분',status:'상태',owner:'담당자',detail:'기존 진행내용',plannedStart:'계획시작일',actualStart:'실제시작일',plannedEnd:'계획완료일',actualEnd:'실제완료일'};
 const scheduleGroups=[{value:'design',label:'설계'},{value:'construction',label:'시공'}];
 const scheduleStatuses=['','예정','미착수','진행 중','완료','보류'];
 const workDates=[
  ['planned','plannedStart','plannedEnd','계획 시작','계획 완료'],
  ['actual','actualStart','actualEnd','실제 시작','실제 완료']
 ];
 const permitDates=[
  ['planned','plannedApplication','expected','계획 신청일','승인 목표일'],
  ['actual','application','approval','실제 신청일','실제 승인일']
 ];
 function workRow(item,action='process-item-open',section=''){
  const permit=action==='permit-record-detail',events=[],periods=[];
  for(const [kind,start,end,fromLabel,toLabel] of permit?permitDates:workDates){
   const fromDay=day(item[start]),toDay=day(item[end]);
   for(const [key,label,value] of [[start,fromLabel,fromDay],[end,toLabel,toDay]]){
    if(value===null)continue;
    const awaitingApproval=permit&&key==='application'&&toDay===null;
    events.push({kind,date:item[key],day:value,precision:'day',label,source:permit?'schedule':'work',sourceIndex:key,short:label,awaitingApproval});
   }
   if(fromDay!==null&&toDay!==null&&fromDay<=toDay){
    periods.push({kind,from:item[start],to:item[end],fromDay,toDay,...(permit?{fromLabel,toLabel}:{})});
   }
  }
  const periodLabels=permit?{planned:'계획 신청~승인 목표',actual:'실제 신청~승인'}:{planned:'계획 시작~완료',actual:'실제 시작~완료'};
  return {id:item.id,name:item.name||(permit?'인허가':''),stage:permit?item.stage||'미확인':item.status||'',record:item,events,periods,action,section,periodLabels};
 }
 function orderedRows(p,group,rows){
  const order=p.processScheduleOrder?.[group];
  if(!Array.isArray(order)||!order.length)return rows;
  const rank=new Map(order.map((id,index)=>[id,index]));
  const position=row=>rank.get(row.id)??order.length;
  return [...rows].sort((a,b)=>position(a)-position(b));
 }
 function scheduleRows(p,group){
  const rows=group==='permits'?(p.permits||[]).filter(row=>!row.deletedAt):live(p.processScheduleItems).filter(row=>row.group===group);
  return orderedRows(p,group,rows);
 }
 const ownerTab=group=>group==='permits'?'permits':'design-construction';
 function constructionMapRows(p){
  const c=p.construction||{};
  const official=workRow({id:'project-construction',name:'착공 ~ 준공',plannedStart:c.plannedStart,plannedEnd:plannedCompletion(c),
   actualStart:c.actualStart,actualEnd:c.actualCompletion,status:c.suspended==='예'?'공사 중단':c.actualCompletion?'완료':c.actualStart?'진행 중':'착공 예정'},'process-construction-open');
  const rows=scheduleRows(p,'construction').map(record=>workRow(record));
  const order=p.processScheduleOrder?.construction;
  if(Array.isArray(order)&&order.includes(official.id)){
   return orderedRows(p,'construction',[official,...rows]);
  }
  // Older orders only rank detail rows. Insert the official span without reordering them.
  let index=0;
  while(index<rows.length && c.plannedStart && rows[index].record.plannedStart && rows[index].record.plannedStart<c.plannedStart)index++;
  rows.splice(index,0,official);
  return rows;
 }
 function groups(p,scope='construction'){
  return [
   {key:'permits',name:'인허가',rows:scheduleRows(p,'permits').map(record=>workRow(record,'permit-record-detail'))},
   {key:'design',name:'설계',rows:scheduleRows(p,'design').map(record=>workRow(record))},
   {key:'construction',name:'시공',rows:constructionMapRows(p)}
  ].filter(group=>scope==='construction'||ownerTab(group.key)===scope);
 }
 const orderRowKey=(group,id)=>group+':'+id;
 const canOrder=p=>A.canEditProject(p.id)&&!p.deletedAt&&p.active!==false&&A.permitViews?.canEdit(p);
 function orderRail(p,sections){
  if(!canOrder(p))return '';
  const content=sections.filter(section=>section.rows.length>1).map(({key,rows,filter='all'})=>rows.map((row,index)=>{
   const name=row.name||row.detail||'일정';
   const buttons=[[-1,'위로','↑'],[1,'아래로','↓']].map(([step,label,icon])=>{
    const neighbor=rows[index+step];
    return `<button type="button" class="process-order-button" data-action="process-order-move" data-project-id="${E(p.id)}" data-group="${key}" data-id="${E(row.id)}" data-filter="${E(filter)}" data-step="${step}" data-neighbor="${E(neighbor?.id||'')}" aria-label="${E(name+' '+label+' 이동')}" title="${label} 이동"${neighbor?'':' disabled'}>${icon}</button>`;
   }).join('');
   return `<div class="process-order-buttons" data-order-for="${E(orderRowKey(key,row.id))}" hidden>${buttons}</div>`;
  }).join('')).join('');
  if(!content)return '';
  queueMicrotask(mountOrderRails);
  return '<div class="process-order-rail" role="group" aria-label="일정 순서 이동">'+content+'</div>';
 }
 function orderTable(p,key,rows,table,filter='all'){
  const controls=orderRail(p,[{key,rows,filter}]);
  return controls?`<div class="process-order-table" data-order-surface="${key}">${table}${controls}</div>`:table;
 }
 const mountedRails=new WeakSet();
 function mountOrderRails(){
  for(const rail of document.querySelectorAll('.process-order-rail')){
   if(mountedRails.has(rail))continue;
   mountedRails.add(rail);
   const surface=rail.parentElement,scroll=surface.querySelector('.process-timeline-scroll,.table-wrap'),table=scroll?.querySelector('table');
   if(!table)continue;
   const rows=new Map([...table.querySelectorAll('[data-order-row]')].map(row=>[row.dataset.orderRow,row]));
   const controls=[...rail.children].map(buttons=>[buttons,rows.get(buttons.dataset.orderFor)]).filter(([,row])=>row);
   const halfButtonHeight=parseFloat(getComputedStyle(rail).getPropertyValue('--process-order-button-size'))/2;
   const border=table.tHead;
   const sync=()=>{
    if(!rail.isConnected){observer.disconnect();return;}
    const origin=rail.getBoundingClientRect(),viewport=scroll.getBoundingClientRect();
    const headerBottom=Math.max(viewport.top,...[...(border?.querySelectorAll('th')||[])].map(cell=>cell.getBoundingClientRect().bottom));
    const bottom=viewport.top+scroll.clientTop+scroll.clientHeight;
    for(const [buttons,row] of controls){
     const bounds=row.getBoundingClientRect(),center=(bounds.top+bounds.bottom)/2;
     buttons.hidden=center-halfButtonHeight<headerBottom||center+halfButtonHeight>bottom;
     buttons.style.top=center-origin.top+'px';
    }
   };
   const observer=new ResizeObserver(sync);
   observer.observe(scroll);
   observer.observe(table);
   for(const [,row] of controls)observer.observe(row);
   scroll.addEventListener('scroll',sync,{passive:true});
   sync();
  }
 }
 // Counts describe individual schedules, never the separately recorded progress percentage.
 function summary(p,asOf=A.businessDate?.()||A.today,sourceGroups=groups(p)){
  const today=day(asOf);
  return {asOf,groups:sourceGroups.map(group=>{
   const rows=group.rows.filter(row=>row.action!=='process-construction-open'&&row.record&&!row.record.deletedAt&&row.record.active!==false&&!/해당\s*없음/.test(row.record.stage||row.record.status||''));
   const result={key:group.key,name:group.name,total:rows.length,complete:[],delayed:[],unknown:[],next:null},upcoming=[];
   for(const row of rows){
    const r=row.record,permit=group.key==='permits',status=String(permit?r.stage||'':r.status||'').trim(),end=permit?r.expected:r.plannedEnd,actualEnd=permit?r.approval:r.actualEnd,start=permit?r.plannedApplication:r.plannedStart,actualStart=permit?r.application:r.actualStart;
    const fields=[start,end,actualStart,actualEnd],invalid=fields.some(v=>v&&day(v)===null),futureActual=[actualStart,actualEnd].some(v=>day(v)!==null&&day(v)>today),complete=status==='완료'||(!permit&&day(actualEnd)!==null);
    if(today===null||invalid||futureActual||!status){result.unknown.push(row);continue;}
    if(complete){result.complete.push(row);continue;}
    const endDay=day(end);
    if(endDay===null)result.unknown.push(row);
    if(permit){
     if(!actualEnd){
      const missedApplication=!actualStart&&day(start)!==null&&day(start)<today;
      const due=missedApplication?start:end;
      if(day(due)!==null&&day(due)<today)result.delayed.push({...row,date:due,delayStage:missedApplication?'신청':'승인',delayDays:today-day(due)});
     }
    }else if(endDay!==null&&endDay<today)result.delayed.push({...row,date:end,delayDays:today-endDay});
    if(!actualStart&&day(start)!==null&&day(start)>=today)upcoming.push({...row,date:start,event:permit?'신청 예정':'시작 예정'});
    if((!permit||!actualEnd)&&day(end)!==null&&day(end)>=today)upcoming.push({...row,date:end,event:permit?'승인 목표':'완료 예정'});
   }
   result.next=upcoming.sort((a,b)=>a.date.localeCompare(b.date))[0]||null;return result;
  })};
 }
 function renderDelayPopover(group){
  const id='process-delay-'+group.key;
  const plannedLabel=row=>group.key==='permits'?(row.delayStage==='신청'?'계획 신청일':'승인 목표일'):'계획 완료일';
  const items=group.delayed.map(row=>`<li><button type="button" class="process-delay-item" data-action="process-summary-show" data-group="${group.key}" data-kind="delayed" data-id="${E(row.id)}">
   <strong>${E(row.name||'일정')}</strong>
   <span>${plannedLabel(row)} <time datetime="${E(row.date)}">${E(date(row.date))}</time></span>
   <span class="process-delay-days">기준일 현재 ${row.delayDays}일 지연</span>
  </button></li>`).join('');
  return `<button type="button" class="btn text process-summary-count delayed" popovertarget="${id}">지연 ${group.delayed.length}</button><div class="process-delay-popover" id="${id}" popover="auto" role="group" aria-label="${E(group.name)} 지연 일정"><ul>${items}</ul></div>`;
 }
 function renderSummary(p){
  const data=summary(p),count=(g,key,label)=>A.btn(label,'process-summary-show',{group:g.key,kind:key},'text process-summary-count '+key);
  return `<section class="process-summary" aria-label="공정별 일정">
   <table class="process-summary-table">
    <colgroup><col style="width:11%"><col style="width:15%"><col style="width:18%"><col><col style="width:138px"></colgroup>
    <thead><tr><th scope="col">공정</th><th scope="col">완료</th><th scope="col">주의사항</th><th scope="col">다음 일정</th><th scope="col">날짜·내용</th></tr></thead>
    <tbody>${data.groups.map(g=>`<tr><th scope="row">${g.name}</th>
     <td>${g.complete.length?count(g,'complete',g.complete.length+'/'+g.total+' 완료'):'<span class="process-summary-total">0/'+g.total+' 완료</span>'}</td>
     <td><div class="process-summary-alerts">${g.delayed.length?renderDelayPopover(g):''}${g.unknown.length?count(g,'unknown','확인 필요 '+g.unknown.length):''}${!g.delayed.length&&!g.unknown.length?'<span class="process-summary-zero">—</span>':''}</div></td>
     <td>${g.next?`<button type="button" class="btn text process-summary-next" data-action="process-summary-show" data-group="${g.key}" data-kind="next"><span class="process-summary-next-name">${E(g.next.name||'일정')}</span></button>`:'<span class="process-summary-zero">예정 일정 없음</span>'}</td>
     <td>${g.next?`<button type="button" class="btn text process-summary-next process-summary-next-date" data-action="process-summary-show" data-group="${g.key}" data-kind="next" aria-label="${E(g.next.name||'일정')} ${E(date(g.next.date))} ${E(g.next.event)}"><time datetime="${E(g.next.date)}">${E(date(g.next.date))}</time> · ${E(g.next.event)}</button>`:''}</td></tr>`).join('')}</tbody>
   </table></section>`;
 }
 function positionDelayPopover(popover){
  const rect=popover.previousElementSibling.getBoundingClientRect(),edge=8,gap=6;
  const width=Math.min(290,document.documentElement.clientWidth-edge*2);
  const below=window.innerHeight-rect.bottom-gap-edge;
  const above=rect.top-gap-edge;
  const placeBelow=below>=96||below>=above;
  popover.style.width=width+'px';
  popover.style.left=Math.max(edge,Math.min(rect.left,document.documentElement.clientWidth-width-edge))+'px';
  popover.style.top=placeBelow?rect.bottom+gap+'px':'auto';
  popover.style.bottom=placeBelow?'auto':window.innerHeight-rect.top+gap+'px';
  popover.style.maxHeight=Math.max(0,placeBelow?below:above)+'px';
 }
 document.addEventListener?.('beforetoggle',event=>{
  if(event.newState==='open'&&event.target.classList?.contains('process-delay-popover'))positionDelayPopover(event.target);
 },true);
 document.addEventListener?.('scroll',event=>{
  const popover=document.querySelector('.process-delay-popover:popover-open');
  if(popover&&event.target.contains?.(popover.previousElementSibling))positionDelayPopover(popover);
 },true);
 window.addEventListener?.('resize',()=>{
  const popover=document.querySelector('.process-delay-popover:popover-open');
  if(popover)positionDelayPopover(popover);
 });
 function axisFor(rows,zoom='week'){
  const dates=rows.flatMap(row=>row.events.map(event=>event.day).concat(row.periods.flatMap(period=>[period.fromDay,period.toDay]))).filter(Number.isFinite);
  const first=dates.length?Math.min(...dates):day(A.today),last=dates.length?Math.max(...dates):first+83;
  const monthly=zoom==='month',firstDate=new Date(first*DAY);
  const startDay=monthly?Date.UTC(firstDate.getUTCFullYear(),firstDate.getUTCMonth(),1)/DAY:first;
  const minimumEnd=new Date(Math.max(last,startDay+83)*DAY);
  const dayCount=monthly?Date.UTC(minimumEnd.getUTCFullYear(),minimumEnd.getUTCMonth()+1,1)/DAY-startDay:Math.max(84,Math.ceil((last-startDay+1)/7)*7);
  const endDay=startDay+dayCount-1,dayWidth=monthly?20/30.4375:32/7,weeks=[],years=[],months=[];
  if(!monthly)for(let from=startDay,number=1;from<=endDay;from+=7,number++)weeks.push({from,to:from+6,days:7,number,label:number+'W'});
  for(let from=startDay;from<=endDay;){
   const year=new Date(from*DAY).getUTCFullYear(),to=Math.min(endDay,day((year+1)+'-01-01')-1);
   years.push({from,to,days:to-from+1,label:year+'년',key:String(year)});
   from=to+1;
  }
  for(let from=startDay;from<=endDay;){
   const date=new Date(from*DAY),year=date.getUTCFullYear(),month=date.getUTCMonth()+1;
   const to=Math.min(endDay,Date.UTC(year,month,1)/DAY-1);
   months.push({from,to,days:to-from+1,label:year+'년 '+month+'월',shortLabel:String(month),key:year+'-'+String(month).padStart(2,'0')});
   from=to+1;
  }
  return {startDay,endDay,dayCount,dayWidth,width:dayCount*dayWidth,weeks,years,months,zoom};
 }
 function axisForGroups(list,zoom){
  return axisFor(list.flatMap(group=>group.rows),zoom);
 }
 const mapKey=(p,scope)=>!scope||scope==='construction'?p.id:JSON.stringify([p.id,scope]);
 const mapScope=element=>element.closest('[data-process-map]')?.dataset.processScope||'construction';
 const mapZoom=(p,scope)=>A.ui.processMapZoom?.[mapKey(p,scope)]==='week'?'week':'month';
 const positionCSS=days=>`calc(${days} * var(--process-day-width))`;
 function groupRow(group){
  const points=group.rows.flatMap(r=>r.events),periods=[];
  const periodLabels={planned:'계획 일정',actual:'실제 일정'};
  if(group.key==='construction'){
   const bounds={id:group.key,name:group.name};
   for(const [kind,start,end] of workDates){
    const events=points.filter(event=>event.kind===kind);
    if(!events.length)continue;
    const days=events.map(event=>event.day),first=Math.min(...days),last=Math.max(...days);
    if(first!==last||events.some(event=>event.sourceIndex===start))bounds[start]=iso(first);
    if(first!==last||events.some(event=>event.sourceIndex===end))bounds[end]=iso(last);
   }
   return {...workRow(bounds,null),periodLabels};
  }
  const kinds=group.key==='permits'?['planned']:['planned','actual'];
  for(const kind of kinds){const dates=points.filter(e=>e.kind===kind&&Number.isFinite(e.day)).map(e=>e.day);if(dates.length>1){const fromDay=Math.min(...dates),toDay=Math.max(...dates);periods.push({kind,fromDay,toDay,from:iso(fromDay),to:iso(toDay)});}}
  return {id:group.key,name:group.name,events:[],periods,periodLabels,action:null};
 }
 function rowTooltip(row,group,delay){
  const permit=group==='permits',amounts=[];
  let comparison;
  if(row.record){
   const [planned,actual]=permit?permitDates:workDates;
   const labels=permit?['신청','승인']:row.action==='process-construction-open'?['착공','준공']:row.action?['시작','완료']:['시작','종료'];
   comparison=labels.map((name,i)=>[
    name,row.record[planned[i+1]],row.record[actual[i+1]]
   ]);
  }else{
   const planned=row.periods.find(period=>period.kind==='planned'),actual=row.periods.find(period=>period.kind==='actual');
   comparison=[['시작',planned?.from,actual?.from],['종료',planned?.to,actual?.to]];
  }
  if(delay){
   const dueLabel=permit?(delay.delayStage==='신청'?'계획 신청일':'승인 목표일'):'계획 완료일';
   amounts.push([(delay.delayStage||'완료')+' 지연',dueLabel+' '+date(delay.date)+' · '+delay.delayDays+'일 경과']);
  }
  const text=[row.name,...comparison.map(([name,plan,actual])=>name+'  계획 '+date(plan)+'  실제 '+date(actual)),...amounts.map(pair=>pair.join(' '))].join('\n');
  return ' data-tip="'+E(text)+'" data-process-tip="'+E(JSON.stringify({title:row.name,comparison,amounts}))+'"';
 }
 function state(p,scope='construction'){
  const opened=A.ui.processMapGroups?.[mapKey(p,scope)];
  return Array.isArray(opened)?opened:['permits','design','construction'].filter(group=>scope==='construction'||ownerTab(group)===scope);
 }
 function label(row,axis){
  const days=row.events.map(event=>event.day).filter(Number.isFinite);
  if(!days.length)return '일정 미입력';
  const show=axis.zoom==='month'?n=>iso(n).slice(2,7).replace('-','.'):n=>(Math.floor((n-axis.startDay)/7)+1)+'W';
  const first=show(Math.min(...days)),last=show(Math.max(...days));
  return first===last?first:first+' ~ '+last;
 }
 function statusTone(value){return /완료|승인/.test(value)?'complete':/보류|중단|보완/.test(value)?'hold':/진행|신청/.test(value)&&!/미신청/.test(value)?'progress':'pending';}
 function render(p,scope='construction'){
  const integrated=scope==='construction',list=groups(p,scope),zoom=mapZoom(p,scope),monthly=zoom==='month';
  const axis={...axisForGroups(list,zoom),positionCSS,compactTracks:true},opened=state(p,scope),all=list.every(g=>opened.includes(g.key));
  const delayedRows=new Map(summary(p,undefined,list).groups.map(group=>[group.key,new Map(group.delayed.map(row=>[row.id,row]))]));
  const selection=integrated&&A.ui.processSummaryHighlight?.[p.id];
  const selectedIds=new Set(selection?.ids?.filter(id=>selection.kind!=='delayed'||delayedRows.get(selection.group)?.has(id)));
  const highlighted=selectedIds.size?selection:null;
  // Use each calendar boundary's absolute day offset to avoid accumulated cell rounding.
  const calendarBounds=unit=>`left:${positionCSS(unit.from-axis.startDay)};right:${positionCSS(axis.endDay-unit.to)}`;
  const upper=(monthly?axis.years:axis.months).map(unit=>
   `<div class="permit-timeline-unit ${monthly?'process-year-unit':'process-month-unit'}" ${monthly?'data-process-year':'data-process-month'}="${unit.key}" style="${calendarBounds(unit)}"><span class="permit-timeline-header-label" data-permit-header-label="${monthly?'year':'month'}">${unit.label}</span></div>`
  ).join('');
  const monthBoundaries=axis.months.slice(1);
  const monthStarts=new Set(axis.months.map(month=>month.from));
  const weekLine=(week,origin)=>monthStarts.has(week.from)?'':'<i class="permit-timeline-line" style="left:'+positionCSS(week.from-origin)+'" aria-hidden="true"></i>';
  const lower=monthly?axis.months.map(month=>
   `<div class="permit-timeline-unit process-month-tick" data-process-month="${month.key}" style="${calendarBounds(month)}" title="${month.label}"><span class="permit-timeline-header-label" data-permit-header-label="month">${month.shortLabel}</span></div>`
  ).join(''):axis.weeks.map(week=>{
   const monthLines=monthBoundaries.filter(month=>month.from>=week.from&&month.from<=week.to).map(month=>
    `<i class="process-month-rule" style="left:${positionCSS(month.from-week.from)}" aria-hidden="true"></i>`
   ).join('');
   return `<div class="permit-timeline-unit permit-timeline-week" style="width:${positionCSS(week.days)}" title="${date(iso(week.from))} ~ ${date(iso(week.to))}"><span class="permit-timeline-header-label" data-permit-header-label="week">${week.label}</span>${weekLine(week,week.from)}${monthLines}</div>`;
  }).join('');
  const heads='<thead><tr><th class="permit-timeline-corner" rowspan="2">공정단계 / 주제</th><th class="process-axis-cell"><div class="process-axis-strip">'+upper+'</div></th></tr><tr><th class="process-axis-cell"><div class="process-axis-strip">'+lower+'</div></th></tr></thead>';
  const weeklyLines=monthly?'':axis.weeks.map(week=>weekLine(week,axis.startDay)).join('');
  const monthLines=monthBoundaries.map(month=>'<i class="process-month-rule" data-process-month-line="'+month.key+'" style="left:'+positionCSS(month.from-axis.startDay)+'" aria-hidden="true"></i>').join('');
  const gridLines=weeklyLines+monthLines;

  const detailAction=row=>integrated&&row.action?'process-map-detail':row.action;
  const track=(row,delay)=>{
   return A.permitMap.timelineTrack(row,axis,detailAction(row),delay).replace('class="permit-timeline-track"','class="permit-timeline-track'+(!row.events.length&&!row.periods.length?' process-unscheduled':'')+'"')+gridLines+(!row.events.length&&!row.periods.length?'<span class="process-unscheduled-label">일정 미정</span>':'');
  };
  const body=list.map(group=>{
   const expanded=opened.includes(group.key),summary=groupRow(group),summaryLabel={events:group.rows.flatMap(r=>r.events)};
   let html='<tr class="process-group-row" data-process-group="'+group.key+'"'+rowTooltip(summary,group.key)+'><th scope="row" class="permit-timeline-name"><div class="process-label-layout"><div class="process-label-content process-depth-group"><div class="process-label-main"><button type="button" class="process-group-toggle" data-action="process-group-toggle" data-id="'+group.key+'" aria-expanded="'+expanded+'" aria-label="'+group.name+' '+(expanded?'접기':'펼치기')+'"><span class="process-chevron" aria-hidden="true">'+(expanded?'▼':'▶')+'</span><span class="process-group-title">'+group.name+'</span></button></div><div class="process-label-secondary">일정 '+group.rows.length+'건</div></div><span class="process-item-period">'+label(summaryLabel,axis)+'</span></div></th><td class="permit-timeline-canvas" colspan="1">'+track(summary)+'</td></tr>';
   if(expanded)html+=group.rows.length?group.rows.map(row=>{
    const delay=delayedRows.get(group.key)?.get(row.id);
    const delayTag=delay?'<span class="process-item-status delayed">지연</span>':'';
    const showStage=row.stage&&!(delay&&group.key!=='permits'&&row.stage==='예정');
    return '<tr class="'+(highlighted?.group===group.key&&selectedIds.has(row.id)?'process-summary-match':'')+'" data-process-item-group="'+group.key+'" data-process-item="'+E(row.id)+'"'+rowTooltip(row,group.key,delay)+' data-order-row="'+E(orderRowKey(group.key,row.id))+'" data-action="'+E(detailAction(row))+'" data-id="'+E(row.id)+'"><th scope="row" class="permit-timeline-name"><div class="process-label-layout"><div class="process-label-content process-depth-item"><div class="process-label-main"><span class="process-item-dot" aria-hidden="true">•</span>'+A.btn(row.name,detailAction(row),{id:row.id},'text process-item-title')+delayTag+(showStage?'<span class="process-item-status '+statusTone(row.stage)+'">'+E(row.stage)+'</span>':'')+'</div></div><span class="process-item-period">'+label(row,axis)+'</span></div></th><td class="permit-timeline-canvas" colspan="1">'+track(row,delay)+'</td></tr>';
   }).join(''):'<tr><th class="permit-timeline-name">등록된 일정이 없습니다.</th><td class="permit-timeline-canvas" colspan="1">'+gridLines+'</td></tr>';
   return html;
  }).join('');
  const today=day(A.today),todayX=`calc(var(--process-label-width) + ${positionCSS(today-axis.startDay+.5)})`;
  const todayOverlay=today!==null&&today>=axis.startDay&&today<=axis.endDay?`<div class="process-today-head" aria-hidden="true"><span class="timeline-current-badge" style="left:${todayX}">현재 · ${date(A.today).slice(5)}</span><i style="left:${todayX}"></i></div><i class="process-today-line" style="left:${todayX}" aria-label="오늘 ${date(A.today)}"></i>`:'';
  const zoomControls=['month','week'].map(unit=>A.btn(unit==='month'?'월간':'주간','process-map-zoom',{unit},'small').replace('type="button"',`type="button" aria-pressed="${zoom===unit}"`)).join('');
  const controls=`<div class="process-map-zoom" role="group" aria-label="공정 MAP 보기 단위">${zoomControls}</div>`
   +A.btn('오늘','process-map-jump',{position:'today'},'small')+A.btn(all?'줄여보기':'펼쳐보기','process-map-all',{},'small')
   +(highlighted?A.btn('강조 해제','process-summary-clear',{},'small'):'');
  queueMicrotask(mount);
  const rail=integrated?'':orderRail(p,list.filter(group=>opened.includes(group.key)));
  return `<section class="panel process-map-panel" data-order-surface="map" data-process-map="${E(p.id)}" data-process-scope="${E(scope)}" data-process-zoom="${zoom}"><div class="panel-header"><h2>공정 MAP</h2><div class="permit-map-legend permit-timeline-legend"><span class="planned"><i aria-hidden="true"></i>계획</span><span class="actual"><i aria-hidden="true"></i>실제</span></div><div class="process-map-controls">${controls}</div></div><div class="panel-body"><div class="permit-map-scroll permit-timeline-scroll process-timeline-scroll" tabindex="0" aria-label="${integrated?'전체 공정':scope==='permits'?'인허가':'설계·시공'} 일정표" data-permit-time-axis="${zoom}" data-process-days="${axis.dayCount}" data-scroll-key="process-map-${E(mapKey(p,scope))}" style="--process-label-width:${processLabelWidth}px;--process-day-width:${axis.dayWidth}px;--permit-time-width:${positionCSS(axis.dayCount)}"><div class="process-timeline-inner" style="width:calc(var(--process-label-width) + var(--permit-time-width))">${todayOverlay}<table class="permit-map-table permit-timeline-table process-map-table"><colgroup><col class="permit-timeline-label-col"><col style="width:var(--permit-time-width)"></colgroup>${heads}<tbody>${body}</tbody></table></div></div></div>${rail}</section>`;
 }
 let observer=null;
 const detailReturnPositions=new Map();
 function mount(){
  const panel=document.querySelector('[data-process-map]');if(!panel)return;const scroll=panel.querySelector('.process-timeline-scroll'),content=document.getElementById('content'),owner=content?.parentElement;
  const frame=panel.dataset.processScope==='construction'?panel.closest('.construction-stage-group'):null;
  const monthly=panel.dataset.processZoom==='month';
  const fit=()=>{
   if(!panel.isConnected)return;
   let available=panel.clientWidth;
   if(frame){
    const wideInset=100,wideWidth=Math.max(0,owner.clientWidth-2*wideInset);
    frame.style.width=wideWidth+'px';
    const contentStyle=getComputedStyle(content),ownerLeft=owner.getBoundingClientRect().left;
    const contentStart=content.getBoundingClientRect().left+parseFloat(contentStyle.paddingLeft);
    const useMinimum=frame.offsetWidth>wideWidth;
    const margin=useMinimum?'0px':(ownerLeft+wideInset-contentStart)+'px';
    content.closest('.workspace')?.style.setProperty('--process-frame-margin',margin);
    frame.style.marginLeft=margin;
    available=useMinimum?owner.clientWidth-(contentStart-ownerLeft)-parseFloat(contentStyle.paddingRight):wideWidth;
   }
   if(monthly){
    if(frame)panel.style.maxWidth=Math.max(0,available)+'px';
    panel.classList.toggle('process-map-compact',available<530);
    scroll.style.setProperty('--process-label-width',Math.min(processLabelWidth,Math.round(scroll.clientWidth*.38))+'px');
    if(!scaleAnimations.has(scroll)){
     scroll.style.setProperty('--process-day-width',fittedMonthScale(scroll,Number(scroll.dataset.processDays))+'px');
     scroll.scrollLeft=0;
    }
   }
   A.permitMap.syncTimelineHeaders(scroll);
  };
  if(owner){
   fit();
   observer?.disconnect();
   observer=new ResizeObserver(fit);
   observer.observe(owner);
   if(monthly)observer.observe(scroll);
  }
  const projectId=panel.dataset.processMap;
  const previous=panel.dataset.processScope==='construction'&&detailReturnPositions.get(projectId);
  if(previous){
   detailReturnPositions.delete(projectId);
   if(!monthly)scroll.scrollLeft=previous.left;
   scroll.scrollTop=previous.top;
   requestAnimationFrame(()=>{
    const current=document.querySelector('[data-process-map][data-process-scope="construction"]');
    if(current?.dataset.processMap!==projectId||document.querySelector('#app-dialog[open]'))return;
    const row=[...current.querySelectorAll('[data-order-row]')].find(el=>el.dataset.orderRow===previous.rowKey);
    row?.querySelector('.process-item-title')?.focus({preventScroll:true});
   });
  }
  scroll.addEventListener('wheel',A.permitMap.timelineWheel,{passive:false});A.permitMap.syncTimelineHeaders(scroll);
 }
 function rerender(focus){
  const scroll=document.querySelector('.process-timeline-scroll');
  scaleAnimations.get(scroll)?.finish();
  const left=scroll?.scrollLeft||0,top=scroll?.scrollTop||0;
  A.render();
  queueMicrotask(()=>{
   const next=document.querySelector('.process-timeline-scroll');
   if(next){next.scrollLeft=left;next.scrollTop=Math.min(top,next.scrollHeight-next.clientHeight);}
   document.querySelector(focus)?.focus({preventScroll:true});
  });
 }
 A.on('process-summary-show',b=>{
  const p=A.current(),g=summary(p).groups.find(g=>g.key===b.dataset.group),kind=b.dataset.kind;if(!g||!['complete','delayed','unknown','next'].includes(kind))return;
  const rows=kind==='next'?(g.next?[g.next]:[]):kind==='delayed'?g.delayed.filter(row=>row.id===b.dataset.id):g[kind];if(!rows.length)return;
  b.closest('.process-delay-popover')?.hidePopover();
  A.ui.processSummaryHighlight={...A.ui.processSummaryHighlight,[p.id]:{group:g.key,kind,ids:rows.map(r=>r.id)}};
  A.ui.processMapGroups={...A.ui.processMapGroups,[p.id]:[...new Set([...state(p),g.key])]};A.render();
  queueMicrotask(()=>{
   const panel=document.querySelector('[data-process-map]'),scroll=panel?.querySelector('.process-timeline-scroll');
   const row=panel?.querySelector('.process-summary-match');
   panel?.scrollIntoView({block:'start',behavior:'smooth'});
   if(!scroll||!row)return;
   scroll.scrollTop+=row.getBoundingClientRect().top-scroll.getBoundingClientRect().top-64;
   const targetDay=day(rows.find(item=>item.id===row.dataset.processItem)?.date);
   if(targetDay!==null&&mapZoom(p)==='week'){
    const axis=axisForGroups(groups(p),mapZoom(p));
    scroll.scrollLeft=Math.max(0,(targetDay-axis.startDay)*axis.dayWidth-100);
   }
   row.querySelector('.process-item-title')?.focus({preventScroll:true});
  });
 });
 A.on('process-summary-clear',()=>{const p=A.current();if(A.ui.processSummaryHighlight)delete A.ui.processSummaryHighlight[p.id];rerender('[data-action="process-map-all"]');});
 A.on('process-group-toggle',b=>{
  const p=A.current(),scope=mapScope(b),key=b.dataset.id;
  if(!p||!groups(p,scope).some(g=>g.key===key))return;
  const open=new Set(state(p,scope));
  if(open.has(key))open.delete(key);else open.add(key);
  A.ui.processMapGroups={...A.ui.processMapGroups,[mapKey(p,scope)]:[...open]};
  rerender('[data-process-group="'+key+'"] [data-action="process-group-toggle"]');
 });
 A.on('process-map-all',b=>{
  const p=A.current(),scope=mapScope(b),keys=groups(p,scope).map(g=>g.key);
  A.ui.processMapGroups={...A.ui.processMapGroups,[mapKey(p,scope)]:keys.every(k=>state(p,scope).includes(k))?[]:keys};
  rerender('[data-action="process-map-all"]');
 });
 const scaleAnimations=new WeakMap();
 const reducedMotion=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 function timelineCenter(scroll){
  const labelWidth=scroll.querySelector('.permit-timeline-corner')?.offsetWidth||processLabelWidth;
  return Math.max(0,scroll.clientWidth-labelWidth)/2;
 }
 function fittedMonthScale(scroll,days){
  const labelWidth=parseFloat(scroll.style.getPropertyValue('--process-label-width'))||processLabelWidth;
  return Math.max(1,scroll.clientWidth-labelWidth)/days;
 }
 function setTimelineScale(scroll,axis,scale,anchor){
  scroll.style.setProperty('--process-day-width',scale+'px');
  scroll.scrollLeft=anchor===null?0:Math.max(0,(anchor-axis.startDay)*scale-timelineCenter(scroll));
  A.permitMap.syncTimelineHeaders(scroll);
 }
 A.on('process-map-zoom',button=>{
  const p=A.current(),scope=mapScope(button),unit=button.dataset.unit,previous=mapZoom(p,scope);
  const before=document.querySelector('.process-timeline-scroll');
  if(!before||!['week','month'].includes(unit)||unit===previous)return;
  const list=groups(p,scope),oldAxis=axisForGroups(list,previous),axis=axisForGroups(list,unit);
  const startScale=parseFloat(before.style.getPropertyValue('--process-day-width'))||oldAxis.dayWidth;
  const anchor=before.scrollLeft>1?oldAxis.startDay+(before.scrollLeft+timelineCenter(before))/startScale:null;
  const top=before.scrollTop;
  A.ui.processMapZoom={...A.ui.processMapZoom,[mapKey(p,scope)]:unit};
  A.render();
  queueMicrotask(()=>{
   const scroll=document.querySelector('.process-timeline-scroll');
   if(!scroll||scroll===before)return;
   scroll.scrollTop=top;
   document.querySelector('.process-map-zoom [data-unit="'+unit+'"]')?.focus({preventScroll:true});
   const targetScale=()=>axis.zoom==='month'?fittedMonthScale(scroll,axis.dayCount):axis.dayWidth;
   if(reducedMotion()){setTimelineScale(scroll,axis,targetScale(),anchor);return;}
   setTimelineScale(scroll,axis,startScale,anchor);
   const started=performance.now();
   const animation={finish:()=>{
    scaleAnimations.delete(scroll);
    setTimelineScale(scroll,axis,targetScale(),anchor);
   }};
   const step=now=>{
    if(!scroll.isConnected||scaleAnimations.get(scroll)!==animation)return;
    const fraction=Math.max(0,Math.min(1,(now-started)/240));
    if(fraction===1){animation.finish();return;}
    const eased=1-(1-fraction)**3;
    setTimelineScale(scroll,axis,startScale+(targetScale()-startScale)*eased,anchor);
    requestAnimationFrame(step);
   };
   scaleAnimations.set(scroll,animation);
   requestAnimationFrame(step);
  });
 });
 A.on('process-map-jump',button=>{
  const p=A.current(),scroll=document.querySelector('.process-timeline-scroll');
  if(!scroll)return;
  const scope=mapScope(button),axis=axisForGroups(groups(p,scope),mapZoom(p,scope));
  scaleAnimations.delete(scroll);
  if(axis.zoom==='month'){
   setTimelineScale(scroll,axis,fittedMonthScale(scroll,axis.dayCount),null);
   return;
  }
  scroll.style.setProperty('--process-day-width',axis.dayWidth+'px');
  scroll.scrollTo({left:Math.max(0,(day(A.today)-axis.startDay+.5)*axis.dayWidth-100),behavior:reducedMotion()?'auto':'smooth'});
  A.permitMap.syncTimelineHeaders(scroll);
 });
 function validate(values){const value={...values,name:String(values.name||'').trim()};if(!value.name)throw Error('일정명을 입력해 주세요.');for(const k of ['plannedStart','plannedEnd','actualStart','actualEnd'])if(value[k]&&day(value[k])===null)throw Error('유효한 날짜를 입력해 주세요.');for(const[start,end]of [['plannedStart','plannedEnd'],['actualStart','actualEnd']])if(value[start]&&value[end]&&day(value[end])<day(value[start]))throw Error('완료일은 시작일보다 빠를 수 없습니다.');if(value.actualEnd&&!value.actualStart)throw Error('실제 시작일을 먼저 입력해 주세요.');return value;}
 function scheduleTarget(projectId,id){
  const p=A.current();
  if(!p||p.id!==projectId||p.active===false||p.deletedAt||!A.permitViews.canEdit(p))throw Error('수정할 프로젝트와 권한을 다시 확인해 주세요.');
  const matches=live(p.processScheduleItems).filter(row=>row.id===id);
  if(!id||matches.length!==1)throw Error('일정이 변경되거나 삭제되었습니다. 다시 열어 주세요.');
  return {p,row:matches[0]};
 }
 function updateSchedule(p,row,values){
  const before=A.clone(row);
  Object.assign(row,values);
  A.audit('UPDATE','processSchedule',row.id,before,A.clone(row),'공정 일정 수정',{view:'permit',tab:'design-construction',projectId:p.id});
 }
 function saveItem(projectId,id,baseline,values){
  const {p,row}=scheduleTarget(projectId,id);
  if(JSON.stringify(row)!==baseline)throw Error('일정이 변경되거나 삭제되었습니다. 다시 열어 주세요.');
  const clean=validate(values);
  return A.transaction(()=>updateSchedule(p,row,clean));
 }
 const scheduleTextTypes={name:'text',group:'select',status:'select',owner:'text',detail:'textarea'};
 function scheduleField(p,row,key,display,instance='detail'){
  const type=scheduleTextTypes[key]??'date';
  const options=key==='group'?scheduleGroups:key==='status'?[...new Set([...scheduleStatuses,row.status||''])]:[];
  if(key==='group')display=E(scheduleGroups.find(option=>option.value===row.group)?.label||'—');
  const editable=p.active!==false&&!p.deletedAt&&A.permitViews.canEdit(p)&&row.id
   &&live(p.processScheduleItems).filter(record=>record.id===row.id).length===1;
  return A.editable({
   entity:'processScheduleField',id:row.id,projectId:p.id,field:key,value:row[key],type,options,
   label:scheduleLabels[key],display:display??E(type==='date'?date(row[key]):row[key]||'—'),
   activation:'value',instance,editScope:editable?'field':'record',
   capabilityBasis:editable?{group:row.group,value:row[key]??''}:null
  });
 }
 A.onInline('processScheduleField',({project,id,field,value,capabilityBasis})=>{
  if(A.ui.projectId!==project.id||!Object.hasOwn(scheduleLabels,field)||typeof value!=='string')throw Error('수정할 항목을 다시 확인해 주세요.');
  const {p,row}=scheduleTarget(project.id,id);
  if(!capabilityBasis||row.group!==capabilityBasis.group||(row[field]??'')!==capabilityBasis.value)throw Error('항목이 변경되었습니다. 다시 열어 주세요.');
  if(!['design','construction'].includes(row.group))throw Error('수정할 일정을 확인해 주세요.');
  if(field==='group'){
   if(id==='project-construction'||!scheduleGroups.some(option=>option.value===value))throw Error('목록에서 구분을 선택해 주세요.');
   if(value===row.group)return;
   const visibleIds=group=>(group==='construction'?constructionMapRows(p):scheduleRows(p,group)).map(item=>item.id);
   const sourceOrder=visibleIds(row.group).filter(itemId=>itemId!==id);
   const targetOrder=[...visibleIds(value),id];
   p.processScheduleOrder={...p.processScheduleOrder,[row.group]:sourceOrder,[value]:targetOrder};
   updateSchedule(p,row,{group:value});
   return;
  }
  if(field==='status'&&value!==row.status&&!scheduleStatuses.includes(value))throw Error('목록에서 상태를 선택해 주세요.');
  if(field==='detail'&&!Object.hasOwn(row,field))throw Error('기존 진행내용을 다시 확인해 주세요.');
  if(field==='owner'){
   updateSchedule(p,row,{owner:value.trim()});
   return;
  }
  const nextValue=field==='detail'?value:validate({...row,[field]:value})[field];
  updateSchedule(p,row,{[field]:nextValue});
 });
 function scheduleDateDelta(planned,actual){
  const from=day(planned),to=day(actual);
  if(from===null||to===null)return null;
  const days=to-from;
  if(!days)return {direction:'same',text:'계획대로',label:'계획과 동일'};
  const late=days>0,count=Math.abs(days);
  return {direction:late?'late':'early',text:(late?'▲ ':'▼ ')+count+'일',label:'계획보다 '+count+'일 '+(late?'늦음':'빠름')};
 }
 function scheduleDates(p,row,plannedKey,actualKey){
  const line=(key,extra='')=>{
   const value=row[key],stamp=value?'<time datetime="'+E(value)+'">'+E(shortDate(value))+'</time>':'—';
   return '<div><dt>'+E(scheduleLabels[key])+'</dt><dd>'+scheduleField(p,row,key,stamp,'table')+extra+'</dd></div>';
  };
  const delta=scheduleDateDelta(row[plannedKey],row[actualKey]);
  const change=delta?'<span class="lp-date-delta is-'+delta.direction+'" aria-label="'+delta.label+'">'+delta.text+'</span>':'';
  return '<dl class="process-schedule-dates">'+line(plannedKey)+line(actualKey,change)+'</dl>';
 }
 function scheduleTables(p){
  const editable=A.permitViews.canEdit(p);
  return ['design','construction'].map(group=>{
   const name=group==='design'?'설계':'시공',rows=scheduleRows(p,group);
   const head=['일정명','상태','시작 일정','완료 일정','담당자','진행내용',''].map(label=>'<th>'+E(label)+'</th>').join('');
   const body=rows.map(row=>{
    const actions=editable?A.btn('삭제','process-item-delete',{id:row.id},'small'):'';
    const {latest,openCount}=A.processRecords.overview(row);
    const title=A.btn(row.name,'process-item-open',{id:row.id},'text process-schedule-title');
    const pending=openCount?'<span class="process-note-count">미완료 조치 '+E(openCount)+'건</span>':'';
    const note='<button type="button" class="btn text process-note-open" data-action="process-item-open" data-id="'+E(row.id)+'" aria-label="'+E(row.name+' 진행내용 보기')+'"><span class="process-note-latest">'+E(latest||'—')+'</span>'+pending+'</button>';
    return `<tr data-process-record="${E(row.id)}" data-order-row="${E(orderRowKey(group,row.id))}"><td>${title}</td><td>${scheduleField(p,row,'status',undefined,'table')}</td><td>${scheduleDates(p,row,'plannedStart','actualStart')}</td><td>${scheduleDates(p,row,'plannedEnd','actualEnd')}</td><td class="process-schedule-owner">${scheduleField(p,row,'owner',undefined,'table')}</td><td>${note}</td><td><div class="process-row-actions">${actions}</div></td></tr>`;
   }).join('')||'<tr><td colspan="7">등록된 일정이 없습니다.</td></tr>';
   const table=`<div class="table-wrap"><table class="dense-table process-schedule-table" data-process-schedule="${group}"><colgroup><col style="width:18%"><col style="width:7%"><col style="width:17.5%"><col style="width:17.5%"><col style="width:8%"><col><col style="width:62px"></colgroup><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
   return A.panel(name+' 일정',orderTable(p,group,rows,table),editable?A.btn('+ 일정 추가','process-item-add',{group},'primary'):'');
  }).join('');
 }
 A.on('process-order-move',button=>{
  const p=A.current(),{projectId,group,id,step,neighbor,filter}=button.dataset;
  const currentSurface=button.closest('[data-order-surface]'),surface=currentSurface?.dataset.orderSurface;
  if(!p||p.id!==projectId||!canOrder(p)||!['permits','design','construction'].includes(group)||!['-1','1'].includes(step))return;
  if(filter!=='all'&&(surface!=='permits'||filter!==A.ui.permitStatusFilter))return;
  const all=group==='construction'?constructionMapRows(p):scheduleRows(p,group);
  let visible=all;
  if(group==='construction'&&surface==='construction')visible=all.filter(row=>row.action!=='process-construction-open');
  if(filter!=='all')visible=all.filter(row=>A.permitViews.permitBucket(row)===filter);
  const index=visible.findIndex(row=>row.id===id);
  if(index<0||!neighbor||visible[index+Number(step)]?.id!==neighbor)return;
  const before=all.map(row=>row.id),after=[...before];
  const a=after.indexOf(id),b=after.indexOf(neighbor);
  [after[a],after[b]]=[after[b],after[a]];
  const key=orderRowKey(group,id),focused=button===document.activeElement;
  const rowFor=area=>[...(area?.querySelectorAll('[data-order-row]')||[])].find(row=>row.dataset.orderRow===key);
  const oldTop=rowFor(currentSurface)?.getBoundingClientRect().top;
  A.transaction(()=>{
   p.processScheduleOrder={...p.processScheduleOrder,[group]:after};
   A.audit('UPDATE','processSchedule',id,{group,order:before},{group,order:after},'공정 일정 순서 변경',{view:'permit',tab:ownerTab(group),projectId:p.id});
  });
  const refresh=()=>{
   if(A.current()?.id!==projectId)return;
   A.render();
   if(!focused)return;
   queueMicrotask(()=>{
    const next=document.querySelector(`[data-order-surface="${surface}"]`);
    const scroll=next?.querySelector('.process-timeline-scroll,.table-wrap'),row=rowFor(next);
    if(scroll&&row&&Number.isFinite(oldTop))scroll.scrollTop+=row.getBoundingClientRect().top-oldTop;
    const buttons=[...(next?.querySelectorAll('.process-order-buttons')||[])].find(value=>value.dataset.orderFor===key);
    const focus=buttons?.querySelector(`button[data-step="${step}"]:enabled`)||buttons?.querySelector('button:enabled');
    focus?.focus({preventScroll:true});
   });
  };
  if(A.cloudPersistence?.pending?.())return A.cloudPersistence.wait().then(refresh);
  return refresh();
 });
 function saveNew(projectId,group,values){
  const p=A.current();
  if(!p||p.id!==projectId||!A.permitViews.canEdit(p)||!['design','construction'].includes(group))
   throw Error('등록할 프로젝트와 권한을 다시 확인해 주세요.');
  const clean=validate(values);
  return A.transaction(()=>{
   const row={...clean,owner:String(values.owner??'').trim(),id:A.uid('process'),group};
   (p.processScheduleItems??=[]).push(row);
   A.audit('CREATE','processSchedule',row.id,null,A.clone(row),'공정 일정 등록',{view:'permit',tab:'design-construction',projectId:p.id});
   return row;
  });
 }
 function addItem(p,group){
  if(!p||!A.permitViews.canEdit(p))return A.toast('일정을 등록할 권한을 확인해 주세요.');
  const identity=A.field('name',scheduleLabels.name)
   +A.field('status',scheduleLabels.status,'','select',scheduleStatuses)+A.field('owner',scheduleLabels.owner);
  const dates=['plannedStart','actualStart','plannedEnd','actualEnd']
   .map(key=>A.field(key,scheduleLabels[key],'','date')).join('');
  const fields=`<div class="process-item-fields"><div class="process-item-identity">${identity}</div>
   <div class="process-new-dates">${dates}</div></div>`;
  A.form('공정 일정 등록',fields,values=>saveNew(p.id,group,values),'저장',{draftContext:'process-item-new:'+group});
 }
 A.on('process-map-detail',button=>{
  const item=button.closest('[data-process-item]'),panel=item?.closest('[data-process-map]');
  if(!item||panel?.dataset.processScope!=='construction')return;
  const projectId=panel.dataset.processMap,group=item.dataset.processItemGroup,id=item.dataset.processItem,tab=ownerTab(group);
  A.leaveDraft(()=>{
   const p=A.current();
   if(p?.id!==projectId||A.ui.view!=='permit'||A.ui.tabs.permit!=='construction')return;
   const row=groups(p,tab).find(g=>g.key===group)?.rows.find(r=>r.id===id);
   if(!row||row.record?.active===false)return A.toast('일정을 찾을 수 없습니다.');
   if(tab==='permits')A.ui.permitLayout='list';
   A.ui.processMapGroups={...A.ui.processMapGroups,[mapKey(p,tab)]:[...new Set([...state(p,tab),group])]};
   const scroll=panel.querySelector('.process-timeline-scroll');
   const previous={left:scroll.scrollLeft,top:scroll.scrollTop,rowKey:item.dataset.orderRow};
   A.go('permit',tab,projectId);
   if(A.current()?.id!==projectId||A.ui.view!=='permit'||A.ui.tabs.permit!==tab)return;
   detailReturnPositions.set(projectId,previous);
   const target=[...document.querySelectorAll('[data-process-item]')].find(el=>el.dataset.processItemGroup===group&&el.dataset.processItem===id);
   target?.querySelector('.process-item-title')?.focus({preventScroll:true});
   if(tab==='permits')return A.permitViews.openPermitDetail(id);
   if(row.action==='process-construction-open')return openConstruction(p);
   return A.processRecords.open(p,row.record);
  });
 });
 A.on('process-item-open',button=>{
  const p=A.current(),row=live(p?.processScheduleItems).find(record=>record.id===button.dataset.id);
  if(!row)return A.toast('일정을 찾을 수 없습니다.');
  return A.processRecords.open(p,row);
 });
 A.on('process-item-add',button=>addItem(A.current(),button.dataset.group));
 A.on('process-item-delete',b=>{const p=A.current(),row=live(p?.processScheduleItems).find(r=>r.id===b.dataset.id);if(!row||!A.permitViews.canEdit(p))return A.toast('삭제할 일정과 권한을 확인해 주세요.');const baseline=JSON.stringify(row);A.confirmDelete(row.name,()=>saveItem(p.id,row.id,baseline,{name:row.name,deletedAt:new Date().toISOString()}));});
 function openConstruction(p){if(A.permitViews.canEdit(p))return A.permitViews.openConstructionEditor(p);const c=p.construction||{};A.modal('착공·준공 일정',A.table(['항목','계획','실제'],[['착공',E(date(c.plannedStart)),E(date(c.actualStart))],['준공',E(date(c.revisedCompletion||c.plannedCompletion)),E(date(c.actualCompletion))]]));}
 A.on('process-construction-open',()=>openConstruction(A.current()));
 A.processMap={groups,summary,renderSummary,axisFor,axisForGroups,render,scheduleTables,scheduleField,scheduleDateDelta,orderedRows,orderTable,validate,saveItem,saveNew};
})(App);
