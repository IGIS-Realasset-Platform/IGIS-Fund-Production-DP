(function(A){
 'use strict';
 const E=A.esc,live=xs=>(xs||[]).filter(x=>!x.deletedAt),money=A.money;
 const field=(p,path,label,type='text',display)=>A.editable({entity:'projectBasic',id:p.id,projectId:p.id,field:path,value:path.split('.').reduce((o,k)=>o?.[k],p),type,label,display,editScope:'record'});
 const delta=n=>n==null?'—':`<span class="${n>0?'increase':n<0?'decrease':''}">${n>0?'▲ ':n<0?'▼ ':''}${money(Math.abs(n))}</span>`;
 const unit=p=>A.unit(A.total(p),p.building?.gfaTotal);
 const next=p=>displayMilestones(p).filter(x=>x.active!==false&&!x.actual&&x.status!=='완료'&&x.status!=='해당 없음'&&(x.expected||x.planned)).sort((a,b)=>(a.expected||a.planned).localeCompare(b.expected||b.planned))[0];
 const reportDate=p=>{const eligibility=A.legal?.reportingEligibility(p);if(eligibility?.applicable)return {label:'다음 보고기한',date:p.reporting?.initialFiled?eligibility.nextQuarterDue:eligibility.initialDue};return {label:'보고 준비일',date:p.reporting?.nextDue||p.reporting?.nextReportDate||p.reporting?.nextDate||p.nextReportDue||''}};
 const due=p=>reportDate(p).date;
 function reportCountdown(date,today=A.businessDate()){
  const parse=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return NaN;const n=Date.parse(value+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?n:NaN;};
  const days=(parse(date)-parse(today))/86400000;
  return Number.isFinite(days)?{days,text:days>0?'D-'+days:days===0?'D-day':Math.abs(days)+'일 경과'}:{days:null,text:''};
 }
 function refreshReportCountdown(root=document){for(const node of root.querySelectorAll('[data-overview-report-summary]')){const project=A.state.projects.find(p=>p.id===node.dataset.overviewReportSummary);if(project&&A.report?.overviewSummaryHtml){const html=A.report.overviewSummaryHtml(project);if(node.innerHTML!==html)node.innerHTML=html;}}for(const badge of root.querySelectorAll('[data-report-countdown]')){const result=reportCountdown(badge.dataset.reportCountdown);badge.textContent=result.text;badge.hidden=!result.text;badge.classList.toggle('overdue',result.days<0);}}


 function projectRegion(p){
  const parts=String(p.location||'').trim().split(/\s+/).filter(Boolean);
  const cityIndex=parts.findIndex(part=>/(?:시|군)$/.test(part));
  if(cityIndex<0)return {city:'',district:''};
  return {city:parts.slice(0,cityIndex+1).join(' '),district:parts.slice(cityIndex+1).find(part=>/(?:구|군)$/.test(part))||''};
 }
 function sortPortfolioRows(rows){
  const key=A.ui.portfolioSort;if(!['initial','unit','delta'].includes(key))return rows;
  const value=p=>{const initial=A.total(p,'initial'),current=A.total(p),area=Number(p.building?.gfaTotal);
   if(key==='initial')return initial;
   if(key==='delta')return initial==null||current==null?null:current-initial;
   return current==null||!(area>0)?null:current/(area/3.305785);
  };
  const direction=A.ui.portfolioSortDirection==='asc'?1:-1;
  return rows.map((p,index)=>({p,index,value:value(p)})).sort((a,b)=>{
   const missingA=a.value==null||!Number.isFinite(a.value),missingB=b.value==null||!Number.isFinite(b.value);
   if(missingA||missingB)return missingA===missingB?a.index-b.index:missingA?1:-1;
   return direction*(a.value-b.value)||a.index-b.index;
  }).map(item=>item.p);
 }
 function projectRows(){const q=(A.ui.portfolioSearch||'').toLowerCase();const rows=A.state.projects.filter(p=>!p.isExample&&(!q||[p.id,p.name,p.location].join(' ').toLowerCase().includes(q))&&(!A.ui.portfolioType||p.type===A.ui.portfolioType)&&(!A.ui.portfolioStage||p.stage===A.ui.portfolioStage)&&(!A.ui.portfolioCity||projectRegion(p).city===A.ui.portfolioCity)&&(!A.ui.portfolioDistrict||projectRegion(p).district===A.ui.portfolioDistrict));return sortPortfolioRows(rows)}
 function portfolioChart(rows){if(!rows.length)return A.empty('표시할 프로젝트가 없습니다.');const values=rows.flatMap(p=>[A.total(p),A.total(p,'initial')]).filter(value=>value!==null&&value!==undefined);if(!values.length)return A.empty('입력된 사업비가 없습니다.');const scale=A.charts.numericScale(values,{includeZero:true,tickCount:4,padding:0}),pct=n=>n==null?0:scale.ratio(n)*100,zero=pct(0);return '<div class="portfolio-cost-axis"><span>단위: 억원</span><div class="portfolio-axis-ticks">'+scale.ticks.map((v,i)=>'<span style="left:'+pct(v)+'%;transform:translateX('+(i===0?'0':i===scale.ticks.length-1?'-100%':'-50%')+')">'+A.num(v/1e8,2)+'</span>').join('')+'</div><span class="num">현재 사업비</span><span class="num">평당 총사업비</span></div><div class="portfolio-cost-list">'+rows.map(p=>{const original=A.total(p,'initial'),current=A.total(p),label=A.realMode?p.name:p.id;return '<div class="portfolio-cost-row"><button class="table-link" data-action="go" data-view="overview" data-project-id="'+E(p.id)+'">'+E(label)+'</button><button class="portfolio-cost-track" data-action="portfolio-chart-detail" data-id="'+E(p.id)+'" aria-label="'+E(p.name+' 사업비 상세 보기')+'" data-tip="'+E(p.name+' / 최초 언더라이팅 '+money(original)+' / 현재 '+money(current)+' / '+unit(p))+'">'+(original!=null?'<span class="portfolio-initial-base" style="left:'+Math.min(zero,pct(original))+'%;width:'+Math.abs(pct(original)-zero)+'%"></span>':'')+(original!=null&&current!=null?'<span class="portfolio-cost-change '+(current>=original?'increase-bg':'decrease-bg')+'" style="left:'+pct(Math.min(original,current))+'%;width:'+Math.abs(pct(current)-pct(original))+'%"></span>':'')+(current!=null?'<span class="portfolio-current-marker" style="left:'+pct(current)+'%"></span>':'')+'</button><div class="num">'+money(current)+'</div><div class="num">'+unit(p)+'</div></div>'}).join('')+'</div><div class="legend"><span><i style="background:var(--navy)"></i>최초 언더라이팅 사업비</span><span>│ 현재 기준</span><span class="increase">상승</span><span class="decrease">하락</span></div>';}
 function renderPortfolio(){const rows=projectRows(),options=(values,selected,placeholder)=>'<option value="">'+E(placeholder)+'</option>'+[...new Set(values)].filter(Boolean).map(x=>`<option ${x===selected?'selected':''}>${E(x)}</option>`).join('');return A.panel('프로젝트별 현황',`<div class="table-toolbar"><div class="table-toolbar-left"><input class="control" id="portfolioSearch" aria-label="프로젝트 검색" placeholder="프로젝트 검색" value="${E(A.ui.portfolioSearch||'')}"><select class="control" id="portfolioType" aria-label="유형 선택">${options(A.state.projects.filter(p=>!p.isExample).map(p=>p.type),A.ui.portfolioType,'유형 선택')}</select><select class="control" id="portfolioStage" aria-label="단계 선택">${options(A.state.projects.filter(p=>!p.isExample).map(p=>p.stage),A.ui.portfolioStage,'단계 선택')}</select><select class="control" id="portfolioCity" aria-label="시 선택">${options(A.state.projects.filter(p=>!p.isExample).map(p=>projectRegion(p).city),A.ui.portfolioCity,'시 선택')}</select><select class="control" id="portfolioDistrict" aria-label="구 선택" ${!A.ui.portfolioCity||!A.state.projects.some(p=>!p.isExample&&projectRegion(p).city===A.ui.portfolioCity&&projectRegion(p).district)?'disabled':''}>${options(A.state.projects.filter(p=>!p.isExample&&projectRegion(p).city===A.ui.portfolioCity).map(p=>projectRegion(p).district),A.ui.portfolioDistrict,'구 선택')}</select>${A.btn('검색 조건 초기화','portfolio-reset',{},'small')}</div><span data-portfolio-count>${rows.length}건</span></div>`+A.table(['프로젝트','사업유형','현재단계','소재지','다음 일정','최초 언더라이팅','현재 사업비','최초 대비','국토부 보고'],rows.map(p=>{const n=next(p),initial=A.total(p,'initial'),current=A.total(p);return[A.link(A.realMode?p.name:p.id+' · '+p.name,'overview','',p.id),E(p.type),E(p.stage),E(p.location),E(n?`${n.name} ${n.expected||n.planned}`:p.milestones?.length?'—':`${p.nextMilestone||''} ${p.nextMilestoneDate||''}`),money(initial),`<span class="num">${money(current)}</span><span class="cell-sub">${unit(p)}</span>`,delta(initial==null||current==null?null:current-initial),A.link(due(p)||'보고서','report','generate',p.id)]}),'portfolio-table'),A.createButton('프로젝트','project-add'))+A.panel('프로젝트별 사업비 현황',portfolioChart(rows)).replace('<section class="panel">','<section class="panel" data-portfolio-chart>')+(A.projectRegistration?.renderDrafts?.()||'')}
 A.register('portfolio',renderPortfolio);
 A.on('portfolio-reset',()=>{A.ui.portfolioSearch='';A.ui.portfolioType='';A.ui.portfolioStage='';A.ui.portfolioCity='';A.ui.portfolioDistrict='';A.ui.portfolioSort='';A.ui.portfolioSortDirection='';A.persistUI();A.render()});
 A.on('portfolio-sort',b=>{const key=b.dataset.key;if(!['initial','unit','delta'].includes(key))return;
  A.ui.portfolioSortDirection=A.ui.portfolioSort===key&&A.ui.portfolioSortDirection==='desc'?'asc':'desc';
  A.ui.portfolioSort=key;A.persistUI();A.render();
  if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>document.querySelector('.portfolio-table [data-action="portfolio-sort"][data-key="'+key+'"]')?.focus({preventScroll:true}));
 });
 function refreshPortfolioSearch(value){if((A.ui.portfolioSearch||'')===value)return false;A.ui.portfolioSearch=value;A.persistUI();const content=document.getElementById('content'),tbody=content?.querySelector('.portfolio-table tbody'),chart=content?.querySelector('[data-portfolio-chart] .panel-body'),count=content?.querySelector('[data-portfolio-count]');if(!tbody||!chart||!count)return false;const next=document.createElement('div');next.innerHTML=renderPortfolio();const nextBody=next.querySelector('.portfolio-table tbody'),nextChart=next.querySelector('[data-portfolio-chart] .panel-body'),nextCount=next.querySelector('[data-portfolio-count]');if(!nextBody||!nextChart||!nextCount)return false;tbody.innerHTML=nextBody.innerHTML;chart.innerHTML=nextChart.innerHTML;count.textContent=nextCount.textContent;return true}
 document.addEventListener('input',e=>{if(e.target.id==='portfolioSearch')refreshPortfolioSearch(e.target.value)});
 document.addEventListener('change',e=>{if(e.target.id==='portfolioSearch'){refreshPortfolioSearch(e.target.value);return}const keys={portfolioType:'portfolioType',portfolioStage:'portfolioStage',portfolioCity:'portfolioCity',portfolioDistrict:'portfolioDistrict'};if(keys[e.target.id]){A.ui[keys[e.target.id]]=e.target.value;if(e.target.id==='portfolioCity')A.ui.portfolioDistrict='';A.persistUI();A.render()}});
 A.on('portfolio-chart-detail',b=>{const p=A.state.projects.find(x=>x.id===b.dataset.id);if(!p)throw Error('사업자료를 다시 확인해 주세요.');if(!A.companyCostProfile?.screenNodes||!A.domain?.modeValue)throw Error('사업비 조회를 준비하지 못했습니다.');const stage=A.domain.underwriting(p),rows=A.companyCostProfile.screenNodes(p).filter(x=>x.companyProfileRoot);A.modal(p.name+' 사업비',A.table(['항목','최초 언더라이팅','준공추정원가','평당가'],rows.map(x=>{const current=A.domain.modeValue(p,x.id,null,'amount'),initial=stage?A.domain.modeValue(p,x.id,stage,'amount'):null,basis=A.companyCostProfile.basis(p,x.id)==='acquisitionLandArea'?'취득대상 토지면적 기준':'연면적 기준';return[E(x.name),'<span class="num">'+money(initial)+'</span>','<span class="num">'+money(current)+'</span>',A.areas.unit(p,current,x.id)+'<span class="cell-sub">'+E(basis)+'</span>'];})))});
 const overviewFields=[['name','사업명'],['type','사업유형'],['stage','현재단계'],['basic.method','사업방식'],['basic.operator','사업시행자'],['basic.manager','담당자'],['location','소재지'],['building.representativeLot','대표지번'],['basic.periodStart','사업 시작월','month'],['basic.periodEnd','사업 종료월','month'],['basic.established','법인 설립일','date'],['building.zone','용도지역'],['building.mainUse','주용도'],['building.siteArea','대지면적 (㎡)','number'],['building.buildingArea','건축면적 (㎡)','number'],['building.gfaTotal','연면적 (㎡)','number'],['building.floorsAbove','지상층수','number'],['building.floorsBelow','지하층수','number'],['building.far','용적률 (%)','number'],['building.bcr','건폐율 (%)','number']];
 overviewFields.push(['building.gfaAbove','지상 연면적 (㎡)','number'],['building.gfaBelow','지하 연면적 (㎡)','number'],['building.farArea','용적률 산정 연면적 (㎡)','number'],['building.acquisitionLandArea','취득대상 토지면적 (㎡)','number']);
 overviewFields.push(['basic.fundName','펀드명 (아우름 등록 정식명)'],['basic.financeStructure','파이낸스 구조']);
 const overviewValue=(p,path)=>path.split('.').reduce((o,key)=>o?.[key],p),overviewKey=path=>path.replaceAll('.','__'),overviewSource=p=>JSON.stringify({id:p.id,entityId:p.entityId,managerRef:p.basic?.managerRef,values:overviewFields.map(([path])=>[path,overviewValue(p,path)])});
 function saveOverviewBasic(projectId,opened,baseline,values){
  const owners=A.state.projects.filter(p=>p.id===projectId&&!p.deletedAt&&p.active!==false),p=owners.length===1?owners[0]:null;
  if(!p||A.ui.projectId!==projectId||A.current()?.id!==projectId||!A.canEditProject(projectId)||overviewSource(p)!==opened)throw A.inputError({name:'사업 정보나 수정 권한이 변경되어 저장하지 않았습니다. 입력값을 확인하고 다시 열어 주세요.'});
  let managerRef=null,managerChanged=false;
  if(Object.prototype.hasOwnProperty.call(values,'basic__managerEmployeeId')){const selected=values.basic__managerEmployeeId,current=p.basic?.managerRef?.employeeId||'@legacy';if(selected!==current){managerRef=A.projectRegistration?.resolveEmployee?.(selected);if(!managerRef)throw A.inputError({basic__managerEmployeeId:'담당자를 직원 목록에서 선택해 주세요.'});managerChanged=true;values={...values,basic__manager:managerRef.name};}else if(p.basic?.managerRef)values={...values,basic__manager:p.basic.manager};}
  if(p.basic?.managerRef&&!managerChanged&&Object.prototype.hasOwnProperty.call(values,'basic__manager')&&values.basic__manager!==p.basic.manager)throw A.inputError({basic__managerEmployeeId:'담당자를 직원 목록에서 다시 선택해 주세요.'});
  const changed=overviewFields.filter(([path])=>Object.prototype.hasOwnProperty.call(values,overviewKey(path))&&String(values[overviewKey(path)]??'')!==String(baseline[overviewKey(path)]??''));if(!changed.length&&!managerChanged)return false;
  const normalized={},errors={};for(const [path,label,type]of changed){const key=overviewKey(path),raw=String(values[key]??'');let value=raw;if(type==='number'){if(!raw.trim())value=null;else {value=Number(raw);if(!Number.isFinite(value)||value<0)errors[key]=label+'에 0 이상의 숫자를 입력해 주세요.';if(/floors(?:Above|Below)$/.test(path)&&!Number.isInteger(value))errors[key]='층수는 정수로 입력해 주세요.';}}if(type==='date'&&raw&&(!/^\d{4}-\d{2}-\d{2}$/.test(raw)||!Number.isFinite(Date.parse(raw))||new Date(raw+'T00:00:00Z').toISOString().slice(0,10)!==raw))errors[key]='올바른 날짜를 입력해 주세요.';if(type==='month'&&raw&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(raw))errors[key]='올바른 연월을 입력해 주세요.';normalized[path]=value;}
  const validation=A.projectRegistration?.validateBasic?.(normalized,{partial:true});for(const [path,message]of Object.entries(validation?.errors||{}))errors[overviewKey(path)]=message;
  const start=values.basic__periodStart??baseline.basic__periodStart,end=values.basic__periodEnd??baseline.basic__periodEnd;if(changed.some(([path])=>path==='basic.periodStart'||path==='basic.periodEnd')&&start&&end&&start>end)errors.basic__periodEnd='사업 종료월은 시작월 이후로 입력해 주세요.';
  if(Object.keys(errors).length)throw A.inputError(errors);
  return A.transaction(()=>{const areaKeys=['building.siteArea','building.buildingArea','building.gfaTotal','building.gfaAbove','building.gfaBelow','building.farArea','building.acquisitionLandArea'],areaChanges=changed.filter(([path])=>areaKeys.includes(path));if(areaChanges.length&&A.areas?.save){const next={...A.areas.current(p)};for(const[path]of areaChanges)next[path.split('.')[1]]=normalized[path];A.areas.save(p,next);}
   for(const[path]of changed){if(areaChanges.length&&A.areas?.save&&areaKeys.includes(path))continue;A.commitInline({entity:'projectBasic',id:p.id,projectId:p.id,field:path,value:normalized[path]});}if(managerChanged){const before=A.clone(p.basic.managerRef||null);p.basic.managerRef=managerRef;p.basic.manager=managerRef.name;A.audit('UPDATE','projectManager',p.id,before,A.clone(managerRef),p.id+' 담당자 변경',{view:'overview',projectId:p.id});}return true;});
 }
 function openOverviewBasic(){const p=A.current();if(!p||p.deletedAt||p.active===false||!A.canEditProject(p.id))return A.toast('이 사업의 정보를 수정할 권한이 없습니다.');const opened=overviewSource(p),initial=Object.fromEntries(overviewFields.map(([path])=>[overviewKey(path),overviewValue(p,path)??''])),types=['복합개발사업','오피스','리테일','호텔','물류','데이터센터','시니어리빙','임대주택','분양주택'];
  const fields=overviewFields.map(([path,label,type='text'])=>{const key=overviewKey(path),value=initial[key];if(path==='type')return A.field(key,label,value,'select',[...new Set([...types,value].filter(Boolean))]);if(path==='basic.manager'&&A.projectRegistration?.managerFields)return A.projectRegistration.managerFields(p.basic?.managerRef?.employeeId,value,'basic__managerEmployeeId',undefined,p.id);return A.field(key,label,value,type);}).join(''),formInitial={...initial};if(A.projectRegistration?.managerFields){delete formInitial.basic__manager;formInitial.basic__managerEmployeeId=p.basic?.managerRef?.employeeId||(p.basic.manager?'@legacy':'');}const result=A.form('사업개요 수정',fields,values=>saveOverviewBasic(p.id,opened,initial,values),'변경사항 저장',{initialValues:formInitial,baselineValues:formInitial,draftContext:'overview-basic:'+p.id,draftAdapter:{resume(values){A.projectRegistration?.restoreEmployeeField?.(values,'basic__managerEmployeeId');A.projectRegistration?.refreshEmployeeField?.(p.id,'basic__managerEmployeeId');}}});return result;
 }
 A.on('overview-basic-edit',openOverviewBasic);A.on('project-edit',openOverviewBasic);A.overviewBasic={fields:overviewFields,open:openOverviewBasic,save:saveOverviewBasic,source:overviewSource};
function basicAuditSlice(p,path){if(path==='floors')return {building:{floorsAbove:p.building.floorsAbove,floorsBelow:p.building.floorsBelow}};if(path==='period')return {basic:{periodStart:p.basic.periodStart,periodEnd:p.basic.periodEnd}};const bits=path.split('.');return bits.length===1?{[bits[0]]:p[bits[0]]}:{[bits[0]]:{[bits[1]]:p[bits[0]]?.[bits[1]]}}}
function refreshLawImpacts(){const result=A.legal?.refreshProjectImpacts?.(A.state);for(const change of result?.changes||[])A.audit('RECLASSIFY','projectLawImpact',change.id,change.before,change.after,'',{projectId:change.after?.projectId||change.before?.projectId||A.project()?.id});return result}
A.onInline('projectBasic',({project:p,field:path,value})=>{const validation=A.projectRegistration?.validateBasic?.({[path]:value},{partial:true});if(validation&&!validation.valid)throw A.inputError(validation.errors);if(validation&&Object.prototype.hasOwnProperty.call(validation.normalized,path))value=validation.normalized[path];const before=A.clone(basicAuditSlice(p,path));if(path==='floors'){const m=String(value).match(/^\s*지상\s*(\d+)\s*층\s*[,，/]?\s*지하\s*(\d+)\s*층\s*$/);if(!m)throw Error('지상 28층, 지하 7층 형식으로 입력해 주세요.');p.building.floorsAbove=Number(m[1]);p.building.floorsBelow=Number(m[2])}else if(path==='basic.operator'&&p.entityId){A.renameEntity(p,value);return}else if(path==='period'){const m=String(value).match(/^(\d{4}-\d{2})\s*[~∼]\s*(\d{4}-\d{2})$/);if(!m||m[1]>m[2])throw Error('2024-06 ~ 2030-06 형식으로 입력해 주세요.');p.basic.periodStart=m[1];p.basic.periodEnd=m[2]}else {const keys=path.split('.'),last=keys.pop();if(!['name','type','stage','location','basic','building'].includes(path.split('.')[0]))throw Error('편집할 수 없는 항목입니다.');let obj=p;for(const key of keys)obj=obj[key]||(obj[key]={});if(typeof value==='number'&&value<0)throw Error('0 이상으로 입력해 주세요.');if(path.startsWith('building.')&&A.areas&&['gfaTotal','siteArea','buildingArea','gfaAbove','gfaBelow','farArea','acquisitionLandArea'].includes(last)){A.areas.save(p,{...A.areas.current(p),[last]:value});return}obj[last]=value}if(['type','stage','location','basic.method','building.gfaTotal'].includes(path))refreshLawImpacts();A.audit('UPDATE','projectBasic',p.id,before,basicAuditSlice(p,path),`${p.id} 사업개요 변경`,{view:'overview',projectId:p.id})});
 function overviewInfo(p){const f=(path,label,type,display)=>field(p,path,label,type,display),b=p.building||{},sourceValue=value=>E(value)||'—',sourceRows=p.sourceFacts?.origin==='notion'?[['비히클',sourceValue(p.sourceFacts.vehicle),'원본 구분',sourceValue(p.sourceFacts.sourceStatus)],['담당 실무',sourceValue(p.sourceFacts.manager),'담당 팀장',sourceValue(p.sourceFacts.teamLead)]]:[],floor=value=>value===null||value===undefined||value===''?'—':A.num(value,0)+'층',floorText=`지상 ${floor(b.floorsAbove)}, 지하 ${floor(b.floorsBelow)}`,period=[p.basic.periodStart,p.basic.periodEnd].every(Boolean)?p.basic.periodStart+' ~ '+p.basic.periodEnd:'';const rows=[...sourceRows,['사업명',f('name','사업명'),'사업유형',f('type','사업유형')],['현재단계',f('stage','현재단계'),'사업방식',f('basic.method','사업방식')],['사업시행자',f('basic.operator','사업시행자'),'담당자',f('basic.manager','담당자')],['소재지',f('location','소재지'),'대표지번',f('building.representativeLot','대표지번')],['사업기간',A.editable({entity:'projectBasic',field:'period',value:period,label:'사업기간',editScope:'record'}),'법인 설립일',f('basic.established','법인 설립일','date')],['용도지역',f('building.zone','용도지역'),'주용도',f('building.mainUse','주용도')],['대지면적',f('building.siteArea','대지면적','number',A.num(b.siteArea)+'㎡'),'건축면적',f('building.buildingArea','건축면적','number',A.num(b.buildingArea)+'㎡')],['연면적',f('building.gfaTotal','연면적','number',A.num(b.gfaTotal)+'㎡'),'층수',A.editable({entity:'projectBasic',field:'floors',value:floorText,label:'층수',editScope:'record'})],['용적률',f('building.far','용적률','number',A.num(b.far)+'%'),'건폐율',f('building.bcr','건폐율','number',A.num(b.bcr)+'%')]];rows.splice(sourceRows.length+1,0,['펀드명',f('basic.fundName','펀드명'),'파이낸스 구조',f('basic.financeStructure','파이낸스 구조')]);return A.details('overview-basic','사업개요',`<div class="dp-project-facts-frame">${A.canEditProject(p.id)&&p.active!==false&&!p.deletedAt?'<div class="table-toolbar"><div class="table-toolbar-left"></div><div class="table-toolbar-right">'+A.btn('사업개요 수정','overview-basic-edit',{},'small')+'</div></div>':''}<dl class="dp-project-facts">${rows.map(r=>`<dt>${r[0]}</dt><dd>${r[1]}</dd><dt>${r[2]}</dt><dd>${r[3]}</dd>`).join('')}</dl></div>`)}
 const listMilestones=p=>(p.milestones||[]).filter(x=>!x.deletedAt).slice().sort((a,b)=>(a.sortOrder??p.milestones.indexOf(a))-(b.sortOrder??p.milestones.indexOf(b)));
 const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value?value:'';
 const shownDate=value=>value?String(value).replaceAll('-','.'):'—';
 const sourceKey=(kind,id='')=>JSON.stringify([kind,id]);
 const scheduleName=value=>String(value||'').replace(/\s+/g,'').toUpperCase();
 function milestoneGroup(name){
  const key=scheduleName(name);
  if(['부지','부지확보','토지매입','토지잔금','토지매입잔금','토지대금잔금'].includes(key))return 'landBalance';
  if(['본PF','본PF약정'].includes(key))return 'mainPf';
  return '';
 }
 function sourceGroup(source){
  if(source.kind==='landPayment'&&['잔금','잔금지급','토지잔금','토지매입잔금','토지대금잔금'].includes(scheduleName(source.record.category)))return 'landBalance';
  if(source.kind==='loan'&&scheduleName(source.record.type)==='본PF')return 'mainPf';
  return '';
 }
 const milestoneDate=row=>row.actual||row.expected||row.planned||'';
 const constructionDates=p=>{
  const c=p.construction||{};
  return [validDate(c.plannedStart),validDate(c.actualStart),validDate(c.revisedCompletion)||validDate(c.plannedCompletion),validDate(c.actualCompletion)];
 };
 function sourceCatalog(p){
  const records=key=>{
   const rows=live(p[key]),counts=new Map();
   for(const row of rows)counts.set(row.id,(counts.get(row.id)||0)+1);
   return rows.filter(row=>row.active!==false&&row.id&&counts.get(row.id)===1);
  };
  const [start,started,completion,completed]=constructionDates(p),sources=[];
  const add=(kind,id,group,tab,label,context,expected,actual,status,record)=>{
    expected=validDate(expected);actual=validDate(actual);
    sources.push({key:sourceKey(kind,id),kind,id,group,view:tab==='loans'?'finance':'permit',tab,label,context,expected,actual,status:status||(actual?'완료':expected?'예정':'일정 미정'),record});
  };
  const land=records('landContracts');
  for(const x of land)add('landContract',x.id,'부지·토지계약','land','토지매입 계약',x.name,'',x.contractDate,'',x);
  for(const x of records('landPaymentSchedule')){
    const contract=land.find(c=>c.id===x.contractId);if(!contract)continue;
    add('landPayment',x.id,'부지·토지계약','land','토지매입 '+(x.category||'지급'),contract.name,x.plannedDate,x.paid===true?x.actualDate:'',x.paid===true&&!validDate(x.actualDate)?'실제 지급일 확인':'',x);
  }
  for(const x of records('loans'))add('loan',x.id,'파이낸싱','loans',(x.type||'대출')+' 약정',x.institution,'',x.start,validDate(x.start)?'약정일 등록':'',x);
  for(const x of records('permits')){
    const excluded=[x.stage,x.handling].includes('해당 없음');
    add('permit',x.id,'인허가·심의','permits',(x.name||x.category||'인허가')+' 승인','',excluded?'':x.expected,excluded?'':x.approval,excluded?'해당 없음':x.stage,x);
  }
  add('start','','전체 공정','construction','착공','',start,started,p.construction?.startDelayed==='예'&&!started?'지연':'');
  add('completion','','전체 공정','construction','준공','',completion,completed,p.construction?.completionDelayed==='예'&&!completed?'지연':'');
  for(const x of records('processScheduleItems')){
    if(!['design','construction'].includes(x.group))continue;
    add(x.group,x.id,'전체 공정','construction',x.name,x.group==='design'?'설계':'시공',x.plannedEnd,x.actualEnd,x.status,x);
  }
  for(const x of records('sales'))add('sale',x.id,'분양·매각','sales',(x.category||'분양·매각')+' 개시','',x.start,'',validDate(x.start)?'개시일 등록':'',x);
  return sources;
 }
 function automaticRefs(p,rows=listMilestones(p),sources=sourceCatalog(p)){
  const refs=new Map(),[start,started,completion,completed]=constructionDates(p);
  for(const [kind,name,expected,actual] of [['start','착공',start,started],['completion','준공',completion,completed]]){
   const matches=rows.filter(x=>x.active!==false&&x.name?.trim()===name),row=matches[0];
   if(matches.length!==1||Object.hasOwn(row,'sourceRef')||!(expected||actual))continue;
   if(rows.some(x=>x.active!==false&&x.sourceRef?.kind===kind))continue;
   if((row.actual||'')===actual&&(row.actual||row.expected||row.planned)===(actual||expected))refs.set(row.id,{kind,id:'',reportLabel:row.name});
  }
  for(const group of ['landBalance','mainPf']){
   const matches=rows.filter(row=>row.active!==false&&milestoneGroup(row.name)===group),row=matches[0];
   if(matches.length!==1||row.sourceRef||!validDate(milestoneDate(row)))continue;
   const related=sources.filter(source=>sourceGroup(source)===group);
   if(related.some(source=>rows.some(item=>item.active!==false&&item.sourceRef?.kind===source.kind&&item.sourceRef.id===source.id)))continue;
   const sameDate=related.filter(source=>milestoneDate(source)===milestoneDate(row)&&(!row.actual||row.actual===source.actual));
   if(sameDate.length===1)refs.set(row.id,{kind:sameDate[0].kind,id:sameDate[0].id,reportLabel:row.name});
  }
  return refs;
 }
 function displayMilestones(p){
  const rows=listMilestones(p),catalog=sourceCatalog(p),refs=automaticRefs(p,rows,catalog),sources=new Map(catalog.map(s=>[s.key,s]));
  return rows.map(row=>{
   const ref=row.sourceRef||refs.get(row.id);
   if(!ref)return {...row,linkedSource:null};
   const source=sources.get(sourceKey(ref.kind,ref.id));
   return {...row,planned:source?.expected||'',expected:source?.expected||'',actual:source?.actual||'',status:source?.status||'연결 확인 필요',linkedSource:source||null,sourceRef:ref};
  });
 }
 function existingScheduleGroup(row){
  return row.linkedSource&&sourceGroup(row.linkedSource)||milestoneGroup(row.name);
 }
 function sourceOptions(p,id=''){
  const rows=displayMilestones(p),used=new Set(rows.filter(row=>row.id!==id&&row.active!==false&&row.sourceRef).map(row=>sourceKey(row.sourceRef.kind,row.sourceRef.id)));
  const target=rows.find(row=>row.id===id),current=target?.linkedSource?.key,targetGroup=target&&existingScheduleGroup(target);
  const reserved=Map.groupBy(rows.filter(row=>row.id!==id&&row.active!==false),existingScheduleGroup);
  return sourceCatalog(p).filter(source=>{
   if(used.has(source.key))return false;
   if(source.key===current)return true;
   const group=sourceGroup(source);
   if(source.status==='해당 없음'||targetGroup&&group!==targetGroup)return false;
   if(group&&group!==targetGroup&&reserved.get(group)?.some(row=>{
    const linked=row.linkedSource;
    if(!linked||!milestoneDate(linked)||!milestoneDate(source))return true;
    return group==='landBalance'?linked.record?.contractId===source.record.contractId:milestoneDate(linked)===milestoneDate(source);
   }))return false;
   return !!(source.expected||source.actual||source.record);
  });
 }
 // Preserve an already inferred link in the same write that changes its source or makes the match ambiguous.
 function retainAutomaticLinks(before,after){
  const oldProjects=new Map(before.projects.map(p=>[p.id,p]));
  for(const p of after.projects){
   const old=oldProjects.get(p.id);
   if(!old||['construction','landContracts','landPaymentSchedule','loans'].every(key=>JSON.stringify(old[key])===JSON.stringify(p[key])))continue;
   const refs=automaticRefs(old),remaining=automaticRefs(p),oldRows=new Map(listMilestones(old).map(row=>[row.id,row]));
   for(const row of listMilestones(p)){
    const ref=refs.get(row.id),previous=oldRows.get(row.id),inferred=remaining.get(row.id);
    if(!ref||row.sourceRef||row.active===false||row.name!==previous.name||milestoneDate(row)!==milestoneDate(previous))continue;
    if(inferred?.kind===ref.kind&&inferred.id===ref.id)continue;
    row.sourceRef=ref;row.sourceType='linked';
   }
  }
 }
 A.milestoneLinks={list:displayMilestones,options:sourceOptions,next,retainAutomaticLinks};
 function validateMilestone(v){const out={};for(const key of ['name','detail','planned','expected','actual','status'])if(key in v){const value=String(v[key]??'').trim();if(key==='name'&&(!value||value.length>80))throw Error('단계명은 1~80자로 입력해 주세요.');if(['planned','expected','actual'].includes(key)&&value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))throw Error('유효한 날짜를 입력해 주세요.');out[key]=value}return out}
 A.milestones={
   list:listMilestones,
   add(p,values,afterId,ref=null){return A.transaction(()=>{const clean=validateMilestone(values);if(!clean.name)throw Error('단계명을 입력해 주세요.');p.milestones=p.milestones||[];const rows=listMilestones(p),anchor=afterId?rows.findIndex(x=>x.id===afterId):rows.length-1;if(afterId&&anchor<0)throw Error('추가할 위치를 찾을 수 없습니다.');const x={id:A.uid('milestone'),name:clean.name,detail:'',planned:'',expected:'',actual:'',status:'예정',...clean,sourceType:ref?'linked':'manual',sourceRef:ref,createdAt:new Date().toISOString()};rows.splice(anchor+1,0,x);rows.forEach((item,i)=>item.sortOrder=i);p.milestones.push(x);A.audit('CREATE','milestone',x.id,null,x,p.id+' '+x.name+' 일정 추가',{view:'overview',projectId:p.id});return x})},
   update(p,id,values,ref){return A.transaction(()=>{const x=listMilestones(p).find(x=>x.id===id);if(!x)throw Error('일정을 찾을 수 없습니다.');const before=A.clone(x);Object.assign(x,validateMilestone(values));if(ref){x.sourceRef=ref;x.sourceType='linked';}if(JSON.stringify(before)!==JSON.stringify(x))A.audit('UPDATE','milestone',id,before,x,p.id+' '+x.name+' 일정 변경',{view:'overview',projectId:p.id});return x})},
   move(p,id,offset){return A.transaction(()=>{const rows=listMilestones(p),index=rows.findIndex(x=>x.id===id),next=index+Number(offset);if(index<0||next<0||next>=rows.length)return false;const before=rows.map(x=>x.id),x=rows.splice(index,1)[0];rows.splice(next,0,x);rows.forEach((item,i)=>item.sortOrder=i);A.audit('REORDER','milestone',id,before,rows.map(x=>x.id),p.id+' 사업 일정 순서 변경',{view:'overview',projectId:p.id});return true})},
   remove(p,id){return A.transaction(()=>{const x=listMilestones(p).find(x=>x.id===id);if(!x)throw Error('일정을 찾을 수 없습니다.');const before=A.clone(x);x.deletedAt=new Date().toISOString();A.audit('DELETE','milestone',id,before,x,p.id+' '+x.name+' 일정 삭제',{view:'overview',projectId:p.id})})}
 };
 function canWriteSchedule(p){return!!p&&!p.deletedAt&&p.active!==false&&A.ui.projectId===p.id&&A.current()?.id===p.id&&A.canEditProject(p.id);}
 function scheduleOwner(projectId,id='',expected){const matches=A.state.projects.filter(project=>project.id===projectId&&!project.deletedAt&&project.active!==false),p=matches.length===1?matches[0]:null;if(!canWriteSchedule(p))throw A.inputError({name:'사업이나 수정 권한이 변경되어 저장하지 않았습니다. 입력값을 확인하고 다시 열어 주세요.'});const rows=id?listMilestones(p).filter(row=>row.id===id&&row.active!==false):[],row=rows.length===1?rows[0]:null;if(id&&(!row||expected!==undefined&&JSON.stringify(milestoneFormSource(row))!==JSON.stringify(expected)))throw A.inputError({name:'일정이 변경되거나 삭제됐습니다. 입력값을 보관한 뒤 다시 열어 주세요.'});return{project:p,row};}
 function timeline(p){
  const rows=displayMilestones(p),editable=canWriteSchedule(p);
  if(!rows.length)return A.empty('등록된 사업 주요 일정이 없습니다.');
  return `<div class="dp-timeline" style="--steps:${rows.length}" data-scroll-key="major-schedule">${rows.map(x=>{
   const edit=editable&&x.active!==false,linked=x.linkedSource&&A.canUseView(x.linkedSource.view)&&A.canUseAction('milestone-source-open');
   const connect=edit&&!x.sourceRef&&milestoneGroup(x.name)&&sourceOptions(p,x.id).length;
   const label=connect?'연결':'수정';
   const action=edit?A.btn(label,'milestone-edit',{id:x.id},'small').replace('<button ','<button aria-label="'+E(x.name+' 일정 '+label)+'" '):'';
   const title=linked?A.btn(x.name,'milestone-source-open',{id:x.id,projectId:p.id},'table-link dp-milestone-source').replace('<button ','<button aria-label="'+E(x.name+' 담당 메뉴 상세 보기')+'" '):E(x.name);
   const entered=x.linkedSource?.kind==='loan'&&x.actual?'약정일':x.linkedSource?.kind==='sale'&&x.expected?'개시일':x.actual?'실제':x.expected||x.planned?'예정':'';
   const status=entered==='약정일'?entered:[entered,x.status].filter((item,index,labels)=>item&&labels.indexOf(item)===index).join(' · ')||'일정 미정';
   return `<div class="dp-timeline-step ${x.actual?'done':x.status==='진행'?'current':''}" role="group"${edit||linked?'':' tabindex="0"'} data-id="${E(x.id)}" data-tip="${E(x.name+'\n'+(x.detail||'')+'\n'+(x.linkedSource?.group||'')+'\n예정 '+(x.expected||x.planned||'—')+'\n실제 '+(x.actual||'—'))}">
    <span class="dp-timeline-marker"><span class="dp-timeline-dot"></span></span><b>${title}</b>
    <div class="dp-milestone-date"><time>${E(shownDate(x.actual||x.expected||x.planned))}</time><small>${E(status)}</small></div>${action}</div>`;
  }).join('')}</div>`;
 }
 function openSourceDetail(p,source){
  const x=source.record||{};
  if(source.kind==='permit')return A.permitViews.openPermitDetail(source.id);
  if(source.kind==='loan')return A.contracts.showLoanDetail(p.id,source.id);
  const facts=[
   ...(source.context?[['담당 내역',E(source.context)]]:[]),
   ['상태',E(source.status)],
   ...(source.kind==='sale'?[['개시일',E(shownDate(source.expected))]]:
    source.kind==='landContract'?[['계약일',E(shownDate(source.actual))]]:
    [['예정일',E(shownDate(source.expected))],['실제일',E(shownDate(source.actual))]])
  ];
  const addDate=(name,value)=>{if(validDate(value))facts.push([name,E(shownDate(value))]);};
  if(source.kind==='landContract'){
   if(x.seller)facts.push(['매도자',E(x.seller)]);
   addDate('잔금일',x.balanceDate);
   facts.push(['매매금액',money(x.amount)]);
  }
  if(source.kind==='landPayment')facts.push(['지급회차',E(x.category)],['회차 금액',money(x.amount)]);
  if(['design','construction'].includes(source.kind)){
   addDate('계획 시작일',x.plannedStart);addDate('실제 시작일',x.actualStart);
   if(x.detail)facts.push(['진행내용',E(x.detail)]);
  }
  if(source.kind==='start')addDate('착공신고일',p.construction?.noticeDate);
  if(source.kind==='completion'&&p.construction?.plannedCompletion!==source.expected)addDate('최초 준공예정일',p.construction?.plannedCompletion);
  return A.modal(source.label,A.table(['항목','내용'],facts));
 }
 A.on('milestone-source-open',button=>{
  const projectId=button.dataset.projectId,id=button.dataset.id;
  return A.leaveDraft(()=>{
   const p=A.current(),source=p?.id===projectId&&!p.deletedAt?displayMilestones(p).find(row=>row.id===id)?.linkedSource:null;
   if(!source)return A.toast('연결된 일정을 찾을 수 없습니다.');
   if(A.go(source.view,source.tab,p.id))openSourceDetail(p,source);
  });
 });
 // The selected milestone owns its draft; saved project data changes only at Save.
 let scheduleDraft=null;
 const milestoneFormSource=row=>row?Object.fromEntries(['id','name','detail','planned','expected','actual','status','sourceRef'].map(key=>[key,key==='sourceRef'?A.clone(row.sourceRef):row[key]??''])):null;
 function scheduleDirty(p){return !!scheduleDraft&&scheduleDraft.projectId===p.id&&JSON.stringify(scheduleDraft.values)!==JSON.stringify(scheduleDraft.baseline)}
 function beginSchedule(p,id='',afterId='',defaultMode='manual'){
   const target=scheduleOwner(p?.id,id);p=target.project;const row=target.row;
   const displayed=id?displayMilestones(p).find(x=>x.id===id):null,candidates=sourceOptions(p,id);
   const values=row?{name:row.name||'',detail:row.detail||'',expected:row.expected||row.planned||'',actual:row.actual||'',status:row.actual?'완료':row.status||'예정'}:{name:'',detail:'',expected:'',actual:'',status:'예정'};
   values.sourceKey=displayed?.linkedSource?.key||'';
   const group=row&&milestoneGroup(row.name);
   const mode=displayed?.sourceRef||group&&candidates.length?'link':defaultMode;
   scheduleDraft={projectId:p.id,id,afterId,values:A.clone(values),baseline:A.clone(values),planned:row?.planned||'',source:milestoneFormSource(row),ref:displayed?.sourceRef,mode,candidates,group};
   A.setDraftGuard({scope:'schedule',label:id?row.name:'새 일정',isDirty:()=>scheduleDirty(p),save:()=>saveSchedule(p),discard:()=>cancelSchedule(p),resume:error=>{A.render();queueMicrotask(()=>{const form=document.getElementById('milestone-detail-form');if(error&&form)A.showFormErrors(error,form);else form?.querySelector?.('[name="name"]')?.focus?.()})}});
   return scheduleDraft;
 }
 function setSchedule(p,values){
  if(!scheduleDraft||scheduleDraft.projectId!==p.id)throw Error('일정을 먼저 선택해 주세요.');
  const d=scheduleDraft;
  for(const key of ['name','detail','expected','actual','status','sourceKey'])if(key in values)d.values[key]=String(values[key]??'');
  if('status' in values&&values.status!=='완료')d.values.actual='';
  return d.values;
 }
 function setScheduleMode(p,mode){
  if(scheduleDraft?.projectId!==p.id||!['link','manual'].includes(mode)||scheduleDraft.ref)return false;
  scheduleDraft.mode=mode;return true;
 }
 const sourceSignature=source=>JSON.stringify([source.expected,source.actual,source.status,source.label,source.context]);
 function cancelSchedule(p){if(scheduleDraft?.projectId===p.id){scheduleDraft=null;A.clearDraftGuard('schedule')}}
 function saveSchedule(p){
   if(!scheduleDraft||!p||scheduleDraft.projectId!==p.id)throw Error('일정을 먼저 선택해 주세요.');
   const d=scheduleDraft,v=d.values,errors={};
   if(d.pendingSubmission)return d.pendingSubmission;
   p=scheduleOwner(d.projectId,d.id,d.id?d.source:undefined).project;
   if(A.current()?.id!==d.projectId)throw A.inputError({name:'현재 사업이 바뀌었습니다. 원래 사업의 일정을 다시 열어 주세요.'});
   let values,ref;
   if(d.mode==='link'){
    const selected=d.candidates.find(source=>source.key===v.sourceKey),latest=sourceOptions(p,d.id).find(source=>source.key===v.sourceKey);
    if(!selected)throw A.inputError({sourceKey:'연결할 담당 메뉴 일정을 선택해 주세요.'});
    if(!latest||sourceSignature(latest)!==sourceSignature(selected))throw A.inputError({sourceKey:'담당 메뉴의 일정이 바뀌었거나 이미 연결됐습니다. 최신 일정을 다시 열어 확인해 주세요.'});
    values={name:v.name.trim()||latest.label,detail:v.detail};
    ref={kind:latest.kind,id:latest.id};
    if(d.id){const reportLabel=d.ref?d.ref.reportLabel:d.source.name;if(reportLabel)ref.reportLabel=reportLabel;}
   }else{
    if(!v.name.trim())errors.name='단계명을 입력해 주세요.';
    if(!['예정','진행','완료','보류'].includes(v.status))errors.status='상태를 선택해 주세요.';
    if(v.status==='완료'&&!v.actual)errors.actual='실제 완료일을 입력해 주세요.';
    if(v.actual>A.businessDate())errors.actual='실제 완료일은 오늘 이후일 수 없습니다.';
    for(const key of ['expected','actual'])if(v[key]){try{validateMilestone({[key]:v[key]})}catch{errors[key]='유효한 날짜를 입력해 주세요.'}}
    if(Object.keys(errors).length)throw A.inputError(errors);
    values={name:v.name,detail:v.detail,expected:v.expected,actual:v.status==='완료'?v.actual:'',status:v.status};
    if(!d.id)values.planned=v.expected;
   }
   if(!d.id){
    const group=milestoneGroup(values.name);
    const duplicate=group&&displayMilestones(p).find(row=>row.active!==false&&existingScheduleGroup(row)===group);
    if(duplicate)throw A.inputError({name:'이미 있는 ‘'+duplicate.name+'’ 일정에서 연결하거나 수정해 주세요.'});
   }
   const result=d.id?A.milestones.update(p,d.id,values,ref):A.milestones.add(p,values,d.afterId,ref);
   const finish=()=>{if(scheduleDraft===d&&A.current()?.id===d.projectId){const owner=A.state.projects.find(project=>project.id===d.projectId),id=d.id||result?.id;d.saved=true;d.savedId=id;d.savedSource=milestoneFormSource(owner?.milestones?.find(row=>row.id===id));cancelSchedule(p);}return result;};
   if(A.cloudPersistence?.pending?.()){const pending=A.cloudPersistence.wait().then(finish).finally(()=>{if(d.pendingSubmission===pending)d.pendingSubmission=null;});d.pendingSubmission=pending;return pending;}
   return finish();
 }
 function sourceComparison(d){
  const source=d.candidates.find(item=>item.key===d.values.sourceKey);
  const row=d.source;
  const dates=(label,expected,actual)=>'<div><dt>'+E(label)+'</dt><dd>예정 '+E(shownDate(expected))+' · 실제 '+E(shownDate(actual))+'</dd></div>';
  if(!source&&d.ref)return '연결된 일정을 찾을 수 없습니다. 담당 메뉴의 일정을 다시 선택해 주세요.';
  const current=!d.ref&&row&&(source||d.group)?dates('현재 개요 일정',row.expected||row.planned,row.actual):'';
  const uniform=d.group&&d.candidates.length&&d.candidates.every(item=>item.expected===d.candidates[0].expected&&item.actual===d.candidates[0].actual);
  const candidate=source||(uniform?d.candidates[0]:null);
  const comparison=candidate&&(candidate.kind==='loan'
   ?'<div><dt>'+E(candidate.label+(source&&candidate.context?' · '+candidate.context:''))+'</dt><dd>약정일 '+E(shownDate(candidate.actual))+'</dd></div>'
   :dates(candidate.label,candidate.expected,candidate.actual));
  return current||comparison?'<dl>'+current+(comparison||'')+'</dl>':'';
 }
 function sourceField(d){
  const groups=Map.groupBy(d.candidates,item=>item.group);
  return '<label class="form-field full" data-field="sourceKey"><span>담당 메뉴 일정</span><select name="sourceKey" class="control"><option value="">연결할 일정 선택</option>'+
   [...groups].map(([label,items])=>'<optgroup label="'+E(label)+'">'+items.map(s=>'<option value="'+E(s.key)+'"'+(s.key===d.values.sourceKey?' selected':'')+'>'+E([s.label,s.context,shownDate(s.actual||s.expected)].filter(Boolean).join(' · '))+'</option>').join('')+'</optgroup>').join('')+
   '</select></label><div class="dp-milestone-comparison full" data-source-comparison aria-live="polite">'+sourceComparison(d)+'</div>';
 }
 function milestoneEditor(p){
  const d=scheduleDraft;if(!d||d.projectId!==p.id)return '';
  const v=d.values,rows=listMilestones(p),index=rows.findIndex(x=>x.id===d.id),link=d.mode==='link';
  const modes=d.ref?'':'<div class="inline dp-milestone-modes" aria-label="일정 입력 방식">'+[['link','기존 일정 연결'],['manual','직접 입력']].map(([mode,label])=>A.btn(label,'milestone-mode',{mode},d.mode===mode?'primary':'small').replace('<button ','<button aria-pressed="'+(d.mode===mode)+'" ')).join('')+'</div>';
  const existing=!d.id&&link?displayMilestones(p).filter(row=>row.active!==false&&!row.sourceRef&&milestoneGroup(row.name)&&sourceOptions(p,row.id).length):[];
  const links=existing.length?'<div class="full inline dp-milestone-existing">'+existing.map(row=>A.btn(row.name+' 일정에서 연결','milestone-edit',{id:row.id},'table-link')).join('')+'</div>':'';
  const dates=link?links+sourceField(d):A.field('expected','예정일',v.expected,'date')+A.field('status','상태',v.status,'select',['예정','진행','완료','보류'])+'<div data-completion-field '+(v.status==='완료'?'':'hidden')+'>'+A.field('actual','실제 완료일',v.actual,'date')+'</div>';
  return '<div class="dp-milestone-editor" id="milestone-editor"><form id="milestone-detail-form" novalidate><div class="dp-inline-editor-heading"><h3>'+E(d.id?'일정 수정':'일정 추가')+'</h3><span data-schedule-dirty class="muted">'+(scheduleDirty(p)?'저장 전 변경':'')+'</span></div>'+modes+'<div class="form-grid">'+
   (link?dates+A.field('name','개요에 표시할 이름 (선택)',v.name):A.field('name','단계명',v.name)+dates)+A.field('detail','내용',v.detail,'textarea')+'</div>'+
   (!link&&d.planned?'<div class="dp-baseline-date">최초 계획일 <time>'+E(d.planned)+'</time></div>':'')+'<p class="field-error" data-error-summary role="alert"></p><div class="dp-editor-footer"><div class="inline">'+
   (d.id?(index>0?A.btn('앞으로','milestone-move',{id:d.id,offset:-1}):'')+(index<rows.length-1?A.btn('뒤로','milestone-move',{id:d.id,offset:1}):'')+A.createButton('다음 일정','milestone-add',{afterId:d.id})+A.btn(d.ref?'개요에서 제거':'삭제','milestone-delete',{id:d.id},'danger'):'')+
   '</div><div class="inline">'+A.btn('취소','milestone-cancel')+'<button class="btn primary" type="submit">저장</button></div></div></form></div>';
 }
 A.scheduleEditor={begin:beginSchedule,set:setSchedule,mode:setScheduleMode,save:saveSchedule,cancel:cancelSchedule,isDirty:scheduleDirty,render:milestoneEditor};
 A.onInline('milestone',({project:p,id,field,value})=>A.milestones.update(p,id,{[field]:value}));
 function openSchedule(id='',afterId=''){const p=A.current();if(!canWriteSchedule(p))return A.toast('현재 사업의 일정을 수정할 권한이 없습니다.');const projectId=p.id,source=id?milestoneFormSource(listMilestones(p).find(row=>row.id===id)):undefined,prior=scheduleDraft;A.leaveDraft(()=>{const expected=prior?.saved&&prior.projectId===projectId&&prior.savedId===id?prior.savedSource:source,owner=scheduleOwner(projectId,id,expected).project;beginSchedule(owner,id,afterId,id?'manual':'link');A.render();queueMicrotask(()=>{document.getElementById('milestone-editor')?.scrollIntoView?.({block:'nearest'});document.getElementById('milestone-detail-form')?.querySelector?.(scheduleDraft?.mode==='link'?'[name="sourceKey"]':'[name="name"]')?.focus()})});}
 A.on('milestone-edit',b=>openSchedule(b.dataset.id));
 A.on('milestone-add',b=>openSchedule('',b.dataset.afterId||''));
 A.on('milestones-all',()=>openSchedule(listMilestones(A.current())[0]?.id||''));
 A.on('milestone-mode',button=>{if(setScheduleMode(A.current(),button.dataset.mode)){A.render();queueMicrotask(()=>document.querySelector?.('#milestone-editor [data-mode="'+button.dataset.mode+'"]')?.focus?.({preventScroll:true}));}});
 A.on('milestone-cancel',()=>{const id=scheduleDraft?.id;cancelSchedule(A.current());A.render();queueMicrotask(()=>[...document.querySelectorAll('[data-action="milestone-edit"],[data-action="milestone-add"]')].find(button=>id?button.dataset.id===id:!button.dataset.afterId)?.focus?.({preventScroll:true}));});
 A.on('milestone-move',b=>{const p=A.current();if(!canWriteSchedule(p))return A.toast('현재 사업의 일정을 수정할 권한이 없습니다.');const id=b.dataset.id,projectId=p.id,source=milestoneFormSource(listMilestones(p).find(row=>row.id===id)),prior=scheduleDraft;A.leaveDraft(()=>{const expected=prior?.saved&&prior.projectId===projectId&&prior.savedId===id?prior.savedSource:source,owner=scheduleOwner(projectId,id,expected).project;A.milestones.move(owner,id,Number(b.dataset.offset));beginSchedule(owner,id);A.render();});});
 A.on('milestone-delete',b=>{const p=A.current();if(!canWriteSchedule(p))return A.toast('현재 사업의 일정을 수정할 권한이 없습니다.');const id=b.dataset.id,x=listMilestones(p).find(row=>row.id===id);if(!x)return;const projectId=p.id,source=milestoneFormSource(x),prior=scheduleDraft;A.leaveDraft(()=>{const expected=prior?.saved&&prior.projectId===projectId&&prior.savedId===id?prior.savedSource:source,target=scheduleOwner(projectId,id,expected),confirmSource=milestoneFormSource(target.row);const remove=()=>{const owner=scheduleOwner(projectId,id,confirmSource).project;A.milestones.remove(owner,id);cancelSchedule(owner);};if(displayMilestones(target.project).find(row=>row.id===id)?.sourceRef)A.form('개요에서 일정 제거','<p class="full">'+E(target.row.name)+' 일정을 개요에서 제거하시겠습니까?</p>',remove,'개요에서 제거');else A.confirmDelete(target.row.name,remove);});});
 document.addEventListener('input',e=>{const form=e.target.closest?.('#milestone-detail-form');if(!form||!e.target.name)return;setSchedule(A.current(),{[e.target.name]:e.target.value});if(e.target.name==='sourceKey'){const comparison=form.querySelector('[data-source-comparison]');if(comparison)comparison.innerHTML=sourceComparison(scheduleDraft);}const status=form.querySelector('[data-schedule-dirty]');if(status)status.textContent=scheduleDirty(A.current())?'저장 전 변경':'';if(e.target.name==='status'){const actual=form.querySelector('[data-completion-field]');if(actual)actual.hidden=e.target.value!=='완료';const input=form.querySelector('[name="actual"]');if(input&&e.target.value!=='완료')input.value='';}});
 document.addEventListener('submit',async e=>{if(e.target.id!=='milestone-detail-form')return;e.preventDefault();const form=e.target,d=scheduleDraft;if(!d||d.pendingSubmission)return;const buttons=[...(form.querySelectorAll?.('button[type="submit"]')||[])].map(button=>({button,disabled:button.disabled}));try{const result=saveSchedule(A.current());if(result&&typeof result.then==='function'){form.setAttribute?.('aria-busy','true');for(const {button}of buttons)button.disabled=true;await result;}if(d.saved&&A.current()?.id===d.projectId&&!scheduleDraft)A.render();}catch(error){if(scheduleDraft===d&&A.current()?.id===d.projectId){const current=document.getElementById('milestone-detail-form');if(current)A.showFormErrors(error,current);}}finally{form.removeAttribute?.('aria-busy');for(const {button,disabled}of buttons)if(button.isConnected!==false)button.disabled=disabled;}});
 function costMini(p){const total=A.total(p),base=A.total(p,'initial');const info=[['최초 언더라이팅',base],['현재 기준',total]];return info.map(([label,v])=>`<div class="dp-cost-mini-line"><div class="progress-track"><div class="progress-fill" style="width:${v==null?0:v/Math.max(base||1,total||1)*100}%"><div class="overview-cost-bar-content"><span class="overview-cost-label">${label}</span><span class="progress-value">${money(v)}</span></div></div></div></div>`).join('')+`<div class="mini-footer"><span>${unit(p)}</span>${delta(base==null||total==null?null:total-base)}</div>`}
 function financeMini(p){const sum=(rows,key)=>!rows.length||rows.some(x=>x[key]==null||typeof x[key]==='string'&&x[key].trim()===''||!Number.isFinite(Number(x[key])))?null:rows.reduce((n,x)=>n+Number(x[key]),0),equity=sum(live(p.equities),'amount'),loans=live(p.loans).filter(x=>!x.endedAt),debt=sum(loans,'commitment'),balance=sum(loans,'balance'),total=equity==null||debt==null?null:equity+debt,pct=v=>total>0&&v!=null?v/total*100:0,tip=(label,v)=>label+'\n'+money(v)+'\n조달 구성비 '+(total>0&&v!=null?A.num(v/total*100,1)+'%':'—');return '<div class="stack-bar overview-finance-bar"><div class="stack-seg" tabindex="0" style="width:'+pct(equity)+'%;background:var(--studio-capital-equity,var(--navy))" data-tip="'+E(tip('자기자본',equity))+'"><span>'+money(equity)+'</span></div><div class="stack-seg" tabindex="0" style="width:'+pct(debt)+'%;background:var(--studio-capital-debt,var(--blue))" data-tip="'+E(tip('대출 약정',debt))+'"><span>'+money(debt)+'</span></div></div><div class="stack-list overview-finance-list"><div class="mini-footer"><span>자기자본</span><b class="overview-equity-amount">'+money(equity)+'</b></div><div class="mini-footer"><span>대출 약정</span><b class="overview-debt-amount">'+money(debt)+'</b></div><div class="mini-footer"><span>대출 잔액</span><b>'+money(balance)+'</b></div></div>'}
 function issueTable(p){const labels={date:'발생일',title:'현안',current:'진행내용',costImpact:'원가 영향',scheduleImpact:'일정 영향'},editable=A.canEditProject(p.id)&&p.active!==false&&!p.deletedAt;return A.table(['발생일','현안','진행내용','원가 영향','일정 영향',''],live(p.issues).map(x=>[...['date','title','current','costImpact','scheduleImpact'].map(k=>A.editable({entity:'issue',id:x.id,field:k,value:x[k],type:k==='date'?'date':k==='costImpact'?'money':'text',display:k==='costImpact'?money(x[k]):undefined,projectId:p.id,label:labels[k],editScope:'record'})),editable?A.btn('수정','issue-edit',{id:x.id,projectId:p.id},'text')+A.btn('삭제','issue-delete',{id:x.id},'text'):'']))}
 A.onInline('issue',({project:p,id,field,value})=>{const x=p.issues.find(x=>x.id===id);if(!x)throw Error('현안을 찾을 수 없습니다.');const before=A.clone(x);x[field]=value;A.audit('UPDATE','issue',id,before,x,`${p.id} 현안 변경`,{view:'overview',projectId:p.id})});
 A.on('issue-add',()=>A.form('현안 추가',A.field('date','발생일',A.today,'date')+A.field('title','현안')+A.field('current','진행내용')+A.field('costImpact','원가 영향 (원)',0,'number')+A.field('scheduleImpact','일정 영향'),v=>{if(!v.title.trim())throw Error('현안을 입력해 주세요.');const p=A.current(),x={...v,id:A.uid('issue'),costImpact:Number(v.costImpact)};p.issues=p.issues||[];p.issues.push(x);A.audit('CREATE','issue',x.id,null,x,`${p.id} ${x.title} 현안 추가`,{view:'overview',projectId:p.id})}));
 A.on('issue-edit',button=>{
  const projectId=button.dataset.projectId||A.current()?.id,id=button.dataset.id,keys=['date','title','current','costImpact','scheduleImpact'],owner=()=>{const matches=A.state.projects.filter(p=>p.id===projectId&&!p.deletedAt&&p.active!==false);return matches.length===1&&A.ui.projectId===projectId&&A.current()?.id===projectId&&A.canEditProject(projectId)?matches[0]:null;},p=owner(),rows=p&&typeof id==='string'&&id.trim()?live(p.issues).filter(x=>x.id===id&&x.active!==false):[],x=rows.length===1?rows[0]:null;
  if(!x)return A.toast('수정할 현안이나 현재 사업의 수정 권한을 확인해 주세요.');
  const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(Date.parse(value))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value,opened=JSON.stringify(x),initial=Object.fromEntries(keys.map(key=>[key,key==='date'&&!validDate(x[key])?'':String(x[key]??'')])),dateField=A.field('date','발생일',initial.date,'date').replace('</label>',(!validDate(x.date)&&x.date?'<span class="muted">'+E(x.date)+'</span>':'')+'</label>');
  return A.form('현안 수정',dateField+A.field('title','현안',initial.title)+A.field('current','진행내용',initial.current)+A.field('costImpact','원가 영향 (원)',initial.costImpact,'number')+A.field('scheduleImpact','일정 영향',initial.scheduleImpact),values=>{
   const current=owner(),matches=current?live(current.issues).filter(row=>row.id===id&&row.active!==false):[],target=matches.length===1?matches[0]:null;if(!target||JSON.stringify(target)!==opened)throw A.inputError({title:'사업·현안 또는 수정 권한이 변경되어 저장하지 않았습니다. 입력값을 확인하고 다시 열어 주세요.'});
   const changed=keys.filter(key=>Object.prototype.hasOwnProperty.call(values,key)&&String(values[key]??'')!==initial[key]);if(!changed.length)return false;
   const next=A.clone(target),errors={};for(const key of changed){const raw=String(values[key]??'');if(key==='title'){if(!raw.trim())errors.title='현안을 입력해 주세요.';else next.title=raw.trim();}else if(key==='date'){if(raw&&!validDate(raw))errors.date='올바른 날짜를 입력해 주세요.';else next.date=raw;}else if(key==='costImpact'){try{next.costImpact=A.parseInlineValue('money',raw,1);}catch(error){errors.costImpact=error.message;}}else next[key]=raw;}
   if(Object.keys(errors).length)throw A.inputError(errors);const before=A.clone(target);Object.assign(target,next);A.audit('UPDATE','issue',id,before,target,`${current.id} 현안 변경`,{view:'overview',projectId:current.id});return true;
  },'변경사항 저장',{initialValues:initial,baselineValues:initial,draftContext:'issue:'+projectId+':'+id});
 });
 A.on('issue-delete',b=>{const p=A.current(),x=p.issues.find(x=>x.id===b.dataset.id);A.confirmDelete(x.title,()=>{const before=A.clone(x);x.deletedAt=new Date().toISOString();A.audit('DELETE','issue',x.id,before,x,`${p.id} 현안 삭제`,{view:'overview',projectId:p.id})})});
 A.isCostAudit=x=>['cost','cbs','costStage','costTransfer','reserveTransfer','costManagement','managementItem','vatCostApplication','vatReclassification','vatReconciliation','cbsOrder'].includes(x.entity)||x.entity==='vatRecord'&&(x.after?.kind||x.before?.kind)==='cost';
 function history(p,limit,inDialog=false){return A.auditPresentation.renderCostHistory(A.state.auditEvents.filter(x=>x.projectId===p.id&&A.isCostAudit(x)),{project:p,limit});}
 function projectHistoryOwner(projectId){const p=A.state.projects.find(item=>item.id===projectId&&!item.deletedAt);if(p&&A.current()?.id===projectId)return p;A.closeModal();A.toast('프로젝트가 변경되었습니다. 현재 프로젝트에서 다시 열어 주세요.');return null;}
 function openProjectHistory(projectId){const p=projectHistoryOwner(projectId);if(p)A.modal('전체 원가 변경이력',history(p,Infinity,true));}
 A.on('project-history',()=>openProjectHistory(A.current()?.id));
 A.on('project-audit-detail',b=>{const projectId=b.dataset.projectId,p=projectHistoryOwner(projectId);if(!p)return;if(!A.state.auditEvents.some(event=>event.id===b.dataset.id&&event.projectId===projectId&&A.isCostAudit(event)))throw Error('변경이력을 찾을 수 없습니다.');A.auditPresentation.openDetail(b.dataset.id,{projectId,costHistory:true,returnTo:()=>openProjectHistory(projectId)});});
 A.register('overview',p=>{A.report?.prepareOverview?.(p)?.catch?.(()=>{});return overviewInfo(p)+`<div class="dp-overview-row">${A.panel('사업 주요 일정',timeline(p)+milestoneEditor(p),canWriteSchedule(p)?A.createButton('일정','milestone-add'):'')}${A.panel('인허가',live(p.permits).slice(0,5).map(x=>`<button class="dp-permit-mini-row" data-action="go" data-view="permit" data-tab="permits" data-tip="${E((x.agency||'')+'\n'+(x.detail||x.name||'')+'\n'+(x.approval?'실제 승인일: ':'계획 완료일: ')+(x.approval||x.expected||'—'))}"><span class="dp-permit-name">${E(x.name||x.category)}</span><span class="dp-permit-state">${E(x.stage||'')}</span><time class="dp-permit-date">${E(x.approval||x.expected||'—')}</time></button>`).join(''),A.link('인허가 현황','permit','permits'))}</div><div class="dp-overview-cards">${A.panel('원가',costMini(p),A.link('원가현황','cost','overview'))}${A.panel('파이낸싱',financeMini(p),A.link('조달 현황','finance','loans'))}${A.panel('국토부 보고',`<div class="overview-report-summary" data-overview-report-summary="${E(p.id)}">${A.report?.overviewSummaryHtml?.(p)||''}</div>`,A.btn('국토부 보고 추가정보','report-participant-input-open',{projectId:p.id})+A.link('보고서','report','generate'))}</div>${A.panel('주요 현안',issueTable(p),A.createButton('현안','issue-add'))}${A.panel('원가 변경이력',history(p,5),A.btn('전체 이력','project-history',{},'small'))}`;});
 // One tooltip contract for chart marks, legends and keyboard focus.
 let tooltip=null,tooltipOwner=null,tooltipFocused=false;
 function hideTooltip(){if(tooltip)tooltip.hidden=true;if(tooltipOwner)tooltipOwner.removeAttribute('aria-describedby');tooltipOwner=null;tooltipFocused=false}
 function showTooltip(el,focused=false){if(!el)return;if(el.closest?.('.cell-editable.is-editing,[data-inline-control]')||el.querySelector?.('.cell-editable.is-editing,[data-inline-control]')){hideTooltip();return;}const text=el.dataset.tip||el.dataset.tooltip;if(!text)return;const host=el.closest('dialog')||document.body;if(!tooltip){tooltip=document.createElement('div');tooltip.id='dp-chart-tooltip';tooltip.className='dp-tooltip';tooltip.setAttribute('role','tooltip')}if(tooltipOwner&&tooltipOwner!==el)tooltipOwner.removeAttribute('aria-describedby');if(tooltip.parentElement!==host)host.append(tooltip);tooltip.textContent=text;tooltip.hidden=false;tooltipOwner=el;tooltipFocused=focused;el.setAttribute('aria-describedby','dp-chart-tooltip');const rect=el.getBoundingClientRect(),bounds=host===document.body?{left:0,top:0,right:window.innerWidth,bottom:window.innerHeight}:host.getBoundingClientRect();tooltip.style.maxWidth=Math.max(160,Math.min(360,bounds.right-bounds.left-24))+'px';const size=tooltip.getBoundingClientRect(),left=Math.max(bounds.left+8,Math.min(rect.left,bounds.right-size.width-8));let top=rect.bottom+8;if(top+size.height>bounds.bottom-8)top=rect.top-size.height-8;tooltip.style.left=left+'px';tooltip.style.top=Math.max(bounds.top+8,Math.min(top,bounds.bottom-size.height-8))+'px'}
 document.addEventListener('pointerover',e=>{const el=e.target.closest?.('[data-tip],[data-tooltip]');if(el&&el!==tooltipOwner)showTooltip(el)});
 document.addEventListener('pointerout',e=>{const el=e.target.closest?.('[data-tip],[data-tooltip]');if(el&&!el.contains(e.relatedTarget))hideTooltip()});
 document.addEventListener('focusin',e=>showTooltip(e.target.closest?.('[data-tip],[data-tooltip]'),true));
 document.addEventListener('focusout',e=>{if(e.target===tooltipOwner)hideTooltip()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTooltip()});
 document.addEventListener('scroll',()=>{const owner=tooltipOwner;if(tooltipFocused&&owner?.isConnected&&document.activeElement===owner){const rect=owner.getBoundingClientRect();if(rect.width>0&&rect.height>0&&rect.bottom>0&&rect.top<window.innerHeight&&rect.right>0&&rect.left<window.innerWidth)return showTooltip(owner,true);}hideTooltip();},true);window.addEventListener('resize',hideTooltip);
 A.hideTooltip=hideTooltip;
 A.recoveryViews={projectRegion,projectRows,next,due,reportCountdown,refreshReportCountdown,overviewInfo,portfolioChart,timeline,financeMini};
})(App);
