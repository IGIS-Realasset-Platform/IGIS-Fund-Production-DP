(function(A){
 'use strict';
 const E=A.esc,live=xs=>(xs||[]).filter(x=>!x.deletedAt);
 const collections={permit:'permits',parcel:'landParcels',landContract:'landContracts',landPayment:'landPaymentSchedule',sale:'sales'};
 const permitInputOptions=A.legal.inputOptions;
 const inputPolicy=(kind,key)=>kind==='land'&&['titleSecured','delay'].includes(key)?permitInputOptions.yesNo:kind==='parcel'&&key==='right'?permitInputOptions.parcelRight:kind==='sale'&&key==='unit'?permitInputOptions.saleUnit:null;
 const cell=(p,kind,x,key,label,type='text',options=[],shown,activation='value')=>{const choices=inputPolicy(kind,key);if(choices){type='select';options=choices;}const display=shown??(type==='money'?A.money(x[key]):type==='number'?A.num(x[key]):undefined);if(x.deletedAt||x.active===false||collections[kind]&&(!x.id||live(p[collections[kind]]).filter(row=>row.id===x.id).length!==1))return display??E(x[key]??'—');return A.editable({entity:'legalRecord',id:x.id||p.id,projectId:p.id,field:kind+'.'+key,value:x[key],type,options,label,editScope:canEdit(p)&&!['land','parcel','landContract','landPayment','sale'].includes(kind)?'field':'record',display,activation});};
 const fieldFacts=rows=>'<dl class="permit-detail-facts">'+rows.map(([label,html])=>'<div><dt>'+E(label)+'</dt><dd>'+html+'</dd></div>').join('')+'</dl>';
 const valueAction=(p,label,value,action,data={},activation='value')=>{const shown=E(value===null||value===undefined||value===''?'미입력':String(value));if(canEdit(p)&&activation==='value')return A.btn(value===null||value===undefined||value===''?'미입력':String(value),action,{projectId:p.id,...data},'text permit-detail-value-trigger').replace('<button ','<button aria-label="'+E(label+' 수정')+'" ');return canEdit(p)?'<span class="permit-value-action"><span>'+shown+'</span>'+A.btn('수정',action,{projectId:p.id,...data},'text').replace('<button ','<button aria-label="'+E(label+' 수정')+'" ')+'</span>':shown;};
 const stableValue=value=>Array.isArray(value)?value.map(stableValue):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,stableValue(value[key])])):value,recordBasis=value=>JSON.stringify(stableValue(value));
 function currentRecord(projectId,kind,id){const owners=A.state.projects.filter(p=>p.id===projectId&&!p.deletedAt&&p.active!==false),p=owners.length===1?owners[0]:null;if(!p||A.current()?.id!==projectId||A.ui.projectId!==projectId||!canEdit(p))throw Error('사업이나 수정 권한이 변경되었습니다. 원래 화면에서 다시 열어 주세요.');const rows=live(p[collections[kind]]).filter(row=>row.id===id&&row.active!==false);if(rows.length!==1)throw Error('수정할 항목이 없거나 변경되었습니다.');return{p,row:rows[0]};}
 const linkDefinitions={predecessorIds:{kind:'permit',source:'permits',multiple:true,label:'선행 인허가'},integratedWith:{kind:'permit',source:'permits',multiple:true,label:'함께 심의'},deemedBy:{kind:'permit',source:'permits',label:'의제 인허가'},amendsId:{kind:'permit',source:'permits',label:'변경 전 인허가'}};
 function linkEditor(button){const key=button.dataset.field,definition=linkDefinitions[key];if(!definition)throw Error('편집할 연결 항목을 확인해 주세요.');const original=currentRecord(button.dataset.projectId,definition.kind,button.dataset.id),opened=recordBasis(original.row),selected=key==='predecessorIds'?A.permitDomain.permitPredecessors(original.row):definition.multiple?[...(original.row[key]||[])]:original.row[key]?[original.row[key]]:[],candidates=live(original.p[definition.source]).filter(row=>row.active!==false&&!(definition.kind==='permit'&&row.id===original.row.id)),known=new Set(candidates.map(row=>row.id)),candidateBases=new Map(candidates.map(row=>[row.id,recordBasis(row)])),options=candidates.map(row=>({id:row.id,label:row.name||row.category||'이름 미입력'}));for(const id of selected)if(!known.has(id))options.push({id,label:'기존 연결 · 미확인'});const fields=definition.multiple?(options.length?options.map((o,i)=>'<label class="permit-checkbox"><input type="checkbox" name="choice-'+E(encodeURIComponent(o.id))+'" value="yes"'+(selected.includes(o.id)?' checked':'')+'>'+E(o.label)+'</label>').join(''):A.empty('연결할 항목이 없습니다.')):A.field('choice',definition.label,selected[0]||'','select',[{value:'',label:'선택 안 함'},...options.map(o=>({value:o.id,label:o.label}))]);return A.form(definition.label,fields,values=>{const current=currentRecord(original.p.id,definition.kind,original.row.id);if(recordBasis(current.row)!==opened)throw Error('원래 연결 내용이 변경되었습니다. 입력값을 유지하고 다시 열어 주세요.');const ids=definition.multiple?options.filter((o,i)=>values['choice-'+encodeURIComponent(o.id)]==='yes').map(o=>o.id):values.choice?[values.choice]:[];if(new Set(ids).size!==ids.length)throw Error('연결 항목을 다시 선택해 주세요.');const liveRows=live(current.p[definition.source]).filter(row=>row.active!==false),liveIds=new Set(liveRows.map(row=>row.id));for(const id of ids)if(!liveIds.has(id)&&(!selected.includes(id)||known.has(id))||known.has(id)&&candidateBases.get(id)!==recordBasis(liveRows.find(row=>row.id===id)))throw Error('연결할 항목이 삭제되거나 변경되었습니다.');if(ids.length===selected.length&&ids.every(id=>selected.includes(id)))return true;const before=A.clone(current.row),candidate={...current.row,[key]:definition.multiple?ids:ids[0]||''};if(key==='predecessorIds')candidate.predecessorId='';if(recordBasis(candidate)===recordBasis(before))return true;if(definition.kind==='permit'){const validation=A.permitDomain.validatePermitFieldChange(before,candidate,current.p.permits);if(!validation.valid)throw A.inputError(validation.errors);}const sourceBefore=definition.kind==='permit'?A.clone(current.p.permits):null;Object.assign(current.row,candidate);if(sourceBefore)A.report?.captureSource(current.p,'permits',sourceBefore);A.audit('UPDATE',definition.kind,current.row.id,before,A.clone(current.row),current.p.name+' '+definition.label+' 변경',{view:'permit',tab:definition.kind==='permit'?'permits':'land',projectId:current.p.id});return true;},'적용',{draftContext:'record-link:'+original.p.id+':'+definition.kind+':'+original.row.id+':'+key,...(definition.kind==='permit'?A.formParentOptions(()=>{if(A.current()?.id!==original.p.id)return A.closeModal({userInitiated:true});openPermitDetail(original.row.id,{tab:'overview'});}):{})});}
 A.on('permit-link-edit',linkEditor);
 function constructionCellSave(p,kind,key,value){const definitions=constructionDefinitions(),baseline=Object.fromEntries(definitions.map(row=>[fieldName(row),inputValue(row,p[row[0]]?.[row[1]])]));baseline.progressAsOf=currentProgress(p).date||'';const name=kind==='project'&&key==='progressAsOf'?'progressAsOf':kind+'__'+key;if(name!=='progressAsOf'&&!definitions.some(row=>fieldName(row)===name))throw Error('편집할 수 없는 공사 항목입니다.');return storeConstructionInput(p.id,constructionFingerprint(p),baseline,{[name]:value});}
 const opinionLabels={resultCategory:'검토의견 유형',title:'검토의견 내용',date:'의견 통보일',sourcePath:'검토의견 문서 경로'},planLabels={actionPlan:'조치계획',owner:'담당자',deadline:'기한',status:'상태',backDataPath:'이행자료'};
 function opinionTarget(p,id,plan=false){let keys;try{keys=JSON.parse(id);}catch{throw Error('수정할 항목을 다시 선택해 주세요.');}if(!Array.isArray(keys)||keys.length!==(plan?3:2)||keys.some(k=>typeof k!=='string'||!k.trim()))throw Error('수정할 항목을 다시 선택해 주세요.');const unique=(rows,key)=>{const matches=live(rows).filter(row=>row.id===key&&row.active!==false);if(matches.length!==1)throw Error('수정할 항목이 없거나 변경되었습니다.');return matches[0];},permit=unique(p.permits,keys[0]),opinion=unique(permit.actionItems,keys[1]);return{permit,opinion,row:plan?unique(opinion.plans,keys[2]):opinion};}
 function opinionField(p,permit,result,plan,key,value){const labels=plan?planLabels:opinionLabels,type=['date','deadline'].includes(key)?'date':['resultCategory','status'].includes(key)?'select':['title','actionPlan'].includes(key)?'textarea':'text',options=key==='status'?['초안','진행 중','확정','완료']:key==='resultCategory'?A.legal.permitResultCategoryOptions(result.resultCategory):[],id=JSON.stringify([permit.id,result.id,...(plan?[plan.id]:[])]);try{const target=opinionTarget(p,id,!!plan);if(!Object.hasOwn(target.opinion,'resultCategory')&&![1,2].includes(target.opinion.plansVersion))return E(display(value));}catch{return E(display(value));}return A.editable({entity:plan?'permitPlanField':'permitOpinionField',id,projectId:p.id,field:key,value,type,options,label:labels[key],activation:'value',editScope:canEdit(p)?'field':'record'});}
 for(const[entity,isPlan]of [['permitOpinionField',false],['permitPlanField',true]])A.onInline(entity,({project:p,id,field,value})=>{
  if(A.current()?.id!==p.id||A.ui.projectId!==p.id||!canEdit(p))throw Error('사업이나 수정 권한이 변경되었습니다. 원래 화면에서 다시 열어 주세요.');
  const labels=isPlan?planLabels:opinionLabels;
  if(!Object.hasOwn(labels,field))throw Error('편집할 수 없는 항목입니다.');
  const target=opinionTarget(p,id,isPlan);
  return A.legal.updatePermitReviewField(p.id,target.permit.id,target.opinion.id,isPlan?target.row.id:null,field,value);
 });
 A.onInline('legalRecord',({project:p,id,field,value})=>{
  if(A.current()?.id!==p.id||A.ui.projectId!==p.id||!canEdit(p))throw Error('사업이나 수정 권한이 변경되었습니다. 원래 화면에서 다시 열어 주세요.');
  const parts=field.split('.');if(parts.length!==2)throw Error('편집할 수 없는 항목입니다.');if(['construction','projectDates'].includes(parts[0])||parts[0]==='project'&&parts[1]==='progressAsOf'){if(id!==p.id)throw Error('수정할 항목을 찾을 수 없습니다.');return constructionCellSave(p,parts[0],parts[1],value);}
  const [kind,key]=field.split('.');if(field.split('.').length!==2||!Object.hasOwn(collections,kind)&&kind!=='land'||['__proto__','constructor','prototype','id','deletedAt','active'].includes(key))throw Error('편집할 수 없는 항목입니다.');const targets=Object.hasOwn(collections,kind)?live(p[collections[kind]]).filter(row=>row.id===id&&row.active!==false):[p[kind]],x=targets.length===1?targets[0]:null;if(!x)throw Error('항목을 찾을 수 없습니다.');
  if(kind==='land'&&id!==(x.id||p.id))throw Error('수정할 항목을 찾을 수 없습니다.');const choices=inputPolicy(kind,key);if(choices){if(String(value??'')===String(x[key]??''))return false;if(value!==''&&!choices.includes(value))throw Error('목록에서 값을 선택해 주세요.');}
  const reportSourcePath=kind==='permit'?'permits':kind==='sale'?'sales':null,reportSourceBefore=reportSourcePath?A.clone(p[reportSourcePath]):null;const before=A.clone(x),historyBefore=A.clone(p.progressHistory||[]),asOfBefore=p.progressAsOf||'',candidate={...x,[key]:value};if(typeof value==='number'&&value<0)throw Error('0 이상으로 입력해 주세요.');if(/Date$|application|approval|expected|supplement|plannedStart|actualStart|plannedCompletion|actualCompletion|start$/.test(key)&&value&&!A.legal.isDate(value))throw Error('날짜를 확인해 주세요.');if(/Progress/.test(key)&&value>100)throw Error('공정률은 100% 이하로 입력해 주세요.');if(kind==='permit'){const validation=A.permitDomain.validatePermitFieldChange(before,candidate,p.permits);if(!validation.valid)throw A.inputError(validation.errors);if(key==='group'&&!A.legal.permitGroups.includes(value))throw Error('관리 분야를 선택해 주세요.');}
  if(kind==='sale'&&['total','planned','completed'].includes(key)&&candidate.total!==null&&candidate.total!==undefined&&candidate.total!==''&&[candidate.planned,candidate.completed].some(v=>v!==null&&v!==undefined&&v!==''&&Number(v)>Number(candidate.total)))throw Error('계획·완료 수량은 전체 수량을 초과할 수 없습니다.');if(kind==='landPayment'&&['amount','equityAmount','debtAmount','fundingState'].includes(key)&&candidate.fundingState!=='미확정'&&!A.legal.fundingRatios(candidate).complete)throw Error('자기·타인자본 합계를 확인해 주세요.');Object.assign(x,candidate);if(reportSourcePath)A.report?.captureSource(p,reportSourcePath,reportSourceBefore);
  const progressChange=kind==='construction'&&/Progress/.test(key);if(progressChange)storeProgress(p,{date:A.today,planned:p.construction.plannedProgress??null,actual:p.construction.actualProgress??null},null,{audit:false,baseline:{id:'progress-baseline-'+p.id,date:asOfBefore||p.asOf,planned:before.plannedProgress??null,actual:before.actualProgress??null}});
  A.audit('UPDATE',kind,id,progressChange?{construction:before,progressHistory:historyBefore,progressAsOf:asOfBefore}:before,progressChange?{construction:x,progressHistory:p.progressHistory,progressAsOf:p.progressAsOf}:x,`${p.id} ${kind==='construction'?'공사 현황':kind==='permit'?'인허가':kind==='sale'?'분양·매각':'부지'} 변경`,{view:'permit',tab:kind==='permit'?'permits':kind==='sale'?'sales':kind==='construction'?'construction':'land',projectId:p.id});
 });
 const actions=(p,kind,id)=>canEdit(p)&&p.active!==false&&!p.deletedAt?A.btn('수정','legal-edit',{type:kind,id},'text')+A.btn('삭제','legal-delete',{type:kind,id},'quiet'):'';
 function rateValue(value){if(value==null||typeof value==='string'&&!value.trim())return null;const n=Number(value);return Number.isFinite(n)&&n>=0&&n<=100?n:null;}
 function progressValues(p){
  const planned=rateValue(p.construction?.plannedProgress),actual=rateValue(p.construction?.actualProgress);
  // An undated legacy 0/0 pair is an initial value, not a saved record.
  const initial=!planned&&!actual&&!A.legal.isDate(p.progressAsOf)
   &&!live(p.progressHistory).some(row=>A.legal.isDate(row.date)&&(rateValue(row.planned)!=null||rateValue(row.actual)!=null));
  return {planned,actual:initial?null:actual,initial};
 }
 function progressRows(p){
  const byDate=new Map();
  for(const row of live(p.progressHistory)){
   if(A.legal.isDate(row.date))byDate.set(row.date,{...row,planned:rateValue(row.planned),actual:rateValue(row.actual)});
  }
  if(!byDate.size){
   const date=p.progressAsOf||p.asOf,{planned,actual,initial}=progressValues(p);
   if(!initial&&A.legal.isDate(date)&&(planned!=null||actual!=null)){
    byDate.set(date,{id:'progress-baseline-'+p.id,date,planned,actual,source:'current-values'});
   }
  }
  return [...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
 }
 function currentProgress(p){
  const rows=progressRows(p),latest=rows.filter(row=>row.date<=A.today).at(-1)||rows.at(-1);
  const {planned,actual,initial}=progressValues(p);
  const date=p.progressAsOf||latest?.date||p.asOf||'';
  return {date,planned,actual,initial,reason:rows.find(row=>row.date===date)?.reason||''};
 }
 function calculatedPlanValue(elapsed){return elapsed?.rate==null?null:String(Number(elapsed.rate.toFixed(1)));}
 const progressToday=()=>A.businessDate?.()||A.today;
 function firstPlanEstimate(p,current){
  if(!current.initial)return null;
  const date=progressToday();
  const value=calculatedPlanValue(A.processMap?.plannedElapsed?.(p,date));
  return value===null?null:{date,value};
 }
 function actualProgressEntry(field,reasonName,reason){
  const rate=field
   .replace('<input ','<input aria-describedby="progress-actual-guide" ')
   .replace('</label>','<small id="progress-actual-guide" class="progress-entry-guide">사업의 실제 진행 상황을 종합해 책임자가 판단한 공정률을 입력해주세요.</small></label>');
  const evidence=A.field(reasonName,'판단 근거',reason,'textarea')
   .replace('<textarea ','<textarea aria-describedby="progress-reason-guide" ')
   .replace('rows="3"','rows="1"')
   .replace('</label>','<small id="progress-reason-guide" class="progress-entry-guide">공정률 판단 근거를 간략하게 입력해주세요.</small></label>');
  return `<div class="full progress-actual-entry">
   ${rate}${evidence}
  </div>`;
 }
 function elapsedPercent(elapsed){const value=calculatedPlanValue(elapsed);return value===null?'확인 필요':A.num(value)+'%';}
 function elapsedExplanation(elapsed){
  const displayDate=value=>A.legal.isDate(value)?value.replace(/-/g,'.'):'확인 필요';
  const dates=[
   ['최초 인허가 계획 신청일',displayDate(elapsed.start)+(elapsed.startName?' · '+elapsed.startName:'')],
   [elapsed.endLabel,displayDate(elapsed.end)],
   ['공정률 기록일',displayDate(elapsed.asOf)]
  ];
  const fields=dates.map(([label,value])=>`<div><dt>${E(label)}</dt><dd>${E(value)}</dd></div>`).join('');
  const formula=elapsed.rate===null
   ?(elapsed.invalidRange?elapsed.endLabel+'이 최초 인허가 계획 신청일보다 늦어야 합니다.':'날짜 확인 필요 · '+elapsed.issues.join(', '))
   :`${A.num(elapsed.elapsedDays)}일 ÷ ${A.num(elapsed.totalDays)}일 × 100 = ${elapsedPercent(elapsed)}`;
  return `<dl>${fields}</dl><p class="progress-elapsed-formula">${E(formula)}</p>
   <p>전체 계획 기간 중 기록일까지 지난 일수의 비율입니다. 시작 전에는 0%, 계획 준공일부터는 100%로 표시합니다.</p>`;
 }
 function elapsedDisclosure(p,elapsed,originalPlan,autoFill){
  if(!elapsed)return '';
  const initial=calculatedPlanValue(elapsed)??originalPlan;
  const autofill=autoFill?` data-auto-value="${E(initial)}" data-original-plan="${E(originalPlan)}"`:'';
  return `<details class="progress-elapsed" data-progress-elapsed="${E(p.id)}"${autofill}>
    <summary><span class="progress-elapsed-chevron" aria-hidden="true"></span><span>자동 계산 근거</span><strong data-elapsed-rate>${E(elapsedPercent(elapsed))}</strong></summary>
    <div class="progress-elapsed-detail" data-elapsed-detail>${elapsedExplanation(elapsed)}</div>
  </details>`;
 }
 function refreshElapsed(form,p,changedInput){
  const details=form?.querySelector?.('[data-progress-elapsed]');
  if(!details||details.dataset.progressElapsed!==p?.id)return;
  const asOf=form.querySelector('[name="date"],[name="progressAsOf"]');
  const planned=form.querySelector('[name="planned"],[name="construction__plannedProgress"]');
  if(changedInput===planned){details.dataset.manualPlan='true';return;}
  if(changedInput&&changedInput!==asOf&&!['construction__plannedCompletion','construction__revisedCompletion'].includes(changedInput.name))return;
  const construction={...p.construction};
  for(const field of ['plannedCompletion','revisedCompletion']){
   const input=form.querySelector(`[name="construction__${field}"]`);
   if(input&&input.value!==input.defaultValue)construction[field]=input.value;
  }
  const elapsed=A.processMap.plannedElapsed({...p,construction},asOf.value);
  const suggestion=calculatedPlanValue(elapsed)??details.dataset.originalPlan;
  if(changedInput&&details.dataset.manualPlan!=='true'&&planned.value===details.dataset.autoValue){
   planned.value=suggestion;
   details.dataset.autoValue=suggestion;
   A.formEditor?.captureDraft?.();
  }
  details.querySelector('[data-elapsed-rate]').textContent=elapsedPercent(elapsed);
  details.querySelector('[data-elapsed-detail]').innerHTML=elapsedExplanation(elapsed);
 }
 document.addEventListener('input',event=>{
  const input=event.target,form=input.closest?.('#app-form');
  if(form)refreshElapsed(form,A.current(),input);
 });
 function hasTrend(rows){return new Set(rows.map(x=>x.date)).size>=2&&['planned','actual'].some(key=>rows.filter(x=>x[key]!=null).length>=2);}
 function progressGeometry(input){const byDate=new Map();for(const r of input||[])if(A.legal.isDate(r.date))byDate.set(r.date,{...r,planned:rateValue(r.planned),actual:rateValue(r.actual)});const rows=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));if(!hasTrend(rows))return{visible:false,points:[],ticks:[],yMin:0,yMax:100,segments:{planned:[],actual:[]}};const values=rows.flatMap(r=>[r.planned,r.actual]).filter(x=>x!==null),automatic=A.charts?.numericScale(values,{tickCount:5,padding:.15,nonNegative:true}),yMin=automatic?Math.max(0,automatic.min):0,yMax=automatic?Math.min(100,automatic.max):100,scale=A.charts?.numericScale(values,{min:yMin,max:yMax,padding:0,tickCount:5}),time=A.charts?.dateScale(rows.map(x=>x.date),{min:rows[0].date,max:rows.at(-1).date,tickCount:3}),first=Date.parse(rows[0].date),last=Date.parse(rows.at(-1).date),points=rows.map(r=>({...r,x:100*(time?time.ratio(r.date):(Date.parse(r.date)-first)/(last-first)),plannedY:r.planned===null?null:100*(yMax-r.planned)/(yMax-yMin),actualY:r.actual===null?null:100*(yMax-r.actual)/(yMax-yMin)})),segments={};for(const key of ['planned','actual']){segments[key]=[];let run=[];for(const r of points){if(r[key]===null){if(run.length>=2)segments[key].push(run);run=[];}else run.push(r);}if(run.length>=2)segments[key].push(run);}return{visible:true,points,yMin,yMax,ticks:scale?.ticks||[0,50,100],segments};}
 function progressChart(p){const g=progressGeometry(progressRows(p));if(!g.visible)return '';const editable=canEdit(p),y=v=>100*(g.yMax-v)/(g.yMax-g.yMin),series=[['planned','#94a8bf','계획'],['actual','#10243e','실제']],tip=r=>r.date+'\n계획 '+(r.planned===null?'미입력':A.num(r.planned)+'%')+'\n실제 '+(r.actual===null?'미입력':A.num(r.actual)+'%'),point=(r,key,color,label)=>{const edit=editable&&typeof r.id==='string'&&r.id.trim(),tag=edit?'button':'span',action=edit?` type="button" data-action="progress-record-edit" data-id="${E(r.id)}"`:' role="img" tabindex="0"';return `<${tag}${action} class="permit-progress-point ${key}" style="left:${r.x}%;top:${r[key+'Y']}%;--point-color:${color}" title="${E(tip(r))}" aria-label="${E(tip(r)+' · '+label+(edit?' 기록 수정':' 기록'))}"></${tag}>`;};return `<div class="permit-progress-chart" role="group" aria-label="기준일별 계획·실제 공정률"><div class="permit-progress-y">${g.ticks.map(v=>`<span style="top:${y(v)}%">${A.num(v,3)}%</span>`).join('')}</div><div class="permit-progress-plot"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">${g.ticks.map(v=>`<path d="M0 ${y(v)}H1000" stroke="#dce3eb" vector-effect="non-scaling-stroke"/>`).join('')}${series.map(([key,color])=>g.segments[key].map(run=>`<polyline points="${run.map(r=>`${r.x*10},${r[key+'Y']}`).join(' ')}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/>`).join('')).join('')}</svg>${series.map(([key,color,label])=>g.points.filter(r=>r[key]!==null).map(r=>point(r,key,color,label)).join('')).join('')}<div class="permit-progress-dates"><span>${E(g.points[0].date)}</span><span>${E(g.points.at(-1).date)}</span></div></div></div><div class="permit-progress-legend"><span>계획</span><span>실제</span></div>`;}
 function permitBucket(x){if(x.handling==='해당 없음'||x.stage==='해당 없음')return 'excluded';if(x.stage==='완료')return 'complete';if(/보완/.test(x.stage||''))return 'supplement';if(x.stage==='미신청')return 'notStarted';if(!x.stage)return 'unknown';return 'inProgress';}
 const statusOptions=['미신청','신청','심의 중','보완 중','조건부 승인','완료','해당 없음'];
 function permitList(p,scope='permits'){
  const records=live(p.permits);
  const all=A.processMap?.orderedRows?.(p,'permits',records)||records;
  const filterKey=scope==='overview'?'overviewPermitStatusFilter':'permitStatusFilter';
  const rawSelected=A.ui[filterKey]||'all';
  const filters=[['all','전체'],['notStarted','미신청'],['inProgress','진행'],['supplement','보완'],['complete','완료'],['excluded','해당 없음']];
  if(all.some(row=>permitBucket(row)==='unknown'))filters.push(['unknown','미확인']);
  const selected=filters.some(([key])=>key===rawSelected)?rawSelected:'all';
  const rows=all.filter(row=>selected==='all'||permitBucket(row)===selected);
  const editable=canEdit(p),value=(x,key,label,type='text',options=[])=>editable?cell(p,'permit',x,key,label,type,options,undefined,'value'):E(x[key]||'—');
  const status=filters.map(([key,label])=>A.btn(label+' '+(key==='all'?all.length:all.filter(x=>permitBucket(x)===key).length),'permit-status-filter',{key,scope},selected===key?'active':'').replace('type="button"','type="button" aria-pressed="'+(selected===key)+'"')).join('');
  const table=A.table(['인허가명','분야','상태','목표 완료일','승인일','담당자','검토의견·조치'],rows.map(x=>[
   A.btn(x.name||x.detail||'인허가','permit-record-detail',{id:x.id},'text permit-name-button'),value(x,'group','관리 분야','select',A.legal.permitGroups),
   value(x,'stage','상태','select',statusOptions),value(x,'expected','목표 완료일','date'),value(x,'approval','승인일','date'),
   value(x,'owner','담당자'),A.btn('조치계획 보기','legal-results',{id:x.id},'text')
  ]),'permit-core-table',{rowAttrs:i=>({'data-order-row':'permits:'+rows[i].id})});
  const list=scope==='permits'?A.processMap?.orderTable?.(p,'permits',rows,table,selected)||table:table;
  return '<div class="permit-status-filters" role="group" aria-label="인허가 상태 필터">'+status+'</div>'+list;
 }
 const reviewColumns=[['title','검토의견'],['actionPlan','조치계획'],['authorityReported','인허가청 보고 완료'],['drawingReflected','도면 반영 완료'],['completionReflected','준공 반영 완료'],['actionParty','행위 주체'],['costParty','비용 부담 주체']];
 const reviewFlags=new Set(['authorityReported','drawingReflected','completionReflected']),reviewParties=new Set(['actionParty','costParty']),reviewStates=new Map();
 function reviewState(p){if(!reviewStates.has(p.id))reviewStates.set(p.id,{permitId:'',sortField:'',descending:false,filters:{},openInformation:new Set()});return reviewStates.get(p.id);}
 function reviewPermit(p){const permits=live(p.permits).filter(x=>x.active!==false),state=reviewState(p);if(!permits.some(x=>x.id===state.permitId))state.permitId=permits[0]?.id||'';return permits.find(x=>x.id===state.permitId);}
 function reviewPartyText(value){if(!value||!['발주처','시공사','기타'].includes(value.type))return '미입력';return value.type==='기타'?'기타'+(value.name?' · '+value.name:''):value.type;}
 function reviewValue(row,field){if(field==='title')return row.result.title||'';if(!row.plan)return '';const value=row.plan[field];if(reviewFlags.has(field))return value===true?'완료':value===false?'미완료':'미확인';return reviewParties.has(field)?reviewPartyText(value):value||'';}
 function reviewRows(p,permit){
  if(!permit)return [];
  const state=reviewState(p);
  const rows=(A.legal.permitResults(permit)||[]).flatMap(result=>{
   const plans=A.legal.resultPlans(permit,result)||[];
   return (plans.length?plans:[null]).map(plan=>({result,plan}));
  }).filter(row=>reviewColumns.every(([field])=>{
   const query=String(state.filters[field]||'').trim().toLocaleLowerCase();
   if(!query)return true;
   if(reviewFlags.has(field)){
    const value=row.plan?.[field],key=value===true?'true':value===false?'false':'unknown';
    return key===query;
   }
   return reviewValue(row,field).toLocaleLowerCase().includes(query);
  }));
  if(state.sortField)rows.sort((a,b)=>{
   const compared=reviewValue(a,state.sortField).localeCompare(reviewValue(b,state.sortField),'ko',{numeric:true,sensitivity:'base'});
   return state.descending?-compared:compared;
  });
  return rows;
 }
 function reviewCell(p,permit,row,field){
  const {result,plan}=row,value=field==='title'?result.title:plan?.[field],label=reviewColumns.find(([key])=>key===field)?.[1];
  if(field!=='title'&&!plan)return field==='actionPlan'&&canEdit(p)?A.btn('조치계획 추가','permit-review-add',{projectId:p.id,permitId:permit.id,resultId:result.id},'text'):'—';
  const type=reviewFlags.has(field)?'select':reviewParties.has(field)?'permit-review-party':'textarea';
  const options=reviewFlags.has(field)?[{value:'',label:'미확인'},{value:'false',label:'미완료'},{value:'true',label:'완료'}]:[];
  const raw=reviewFlags.has(field)?value===true?'true':value===false?'false':'':reviewParties.has(field)?JSON.stringify(value||null):value||'';
  const editor=A.editable({entity:'permitReviewField',id:JSON.stringify([permit.id,result.id,plan?.id||'']),projectId:p.id,field,value:raw,type,options,label,display:E(reviewValue(row,field)||'미입력'),instance:plan?.id||'opinion',activation:'value',capabilityBasis:{before:recordBasis(field==='title'?result:plan)},editScope:canEdit(p)?'field':'record'});
  const informationKey=JSON.stringify([permit.id,result.id,plan?.id||'',field]);
  let information='';
  if(field==='title')information='<details class="permit-review-information" data-permit-review-information="'+E(informationKey)+'"'+(reviewState(p).openInformation.has(informationKey)?' open':'')+'><summary>의견 정보</summary>'+fieldFacts([['검토의견 유형',opinionField(p,permit,result,null,'resultCategory',result.resultCategory)],['의견 통보일',opinionField(p,permit,result,null,'date',result.date)],['검토의견 문서 경로',opinionField(p,permit,result,null,'sourcePath',result.sourcePath)]])+(canEdit(p)?A.btn('조치계획 추가','permit-review-add',{projectId:p.id,permitId:permit.id,resultId:result.id},'text'):'')+'</details>';
  if(field==='actionPlan')information='<details class="permit-review-information" data-permit-review-information="'+E(informationKey)+'"'+(reviewState(p).openInformation.has(informationKey)?' open':'')+'><summary>조치 정보</summary>'+fieldFacts([['담당자',opinionField(p,permit,result,plan,'owner',plan.owner)],['기한',opinionField(p,permit,result,plan,'deadline',plan.deadline)],['상태',opinionField(p,permit,result,plan,'status',plan.status)],['이행자료',opinionField(p,permit,result,plan,'backDataPath',plan.backDataPath)]])+'</details>';
  return editor+information;
 }
 function reviewBody(p,permit){const rows=reviewRows(p,permit);return rows.length?rows.map(row=>`<tr data-permit-review-result="${E(row.result.id)}" data-permit-review-plan="${E(row.plan?.id||'')}">${reviewColumns.map(([field])=>`<td>${reviewCell(p,permit,row,field)}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="7">${A.empty((A.legal.permitResults(permit)||[]).length?'조건에 맞는 검토의견과 조치계획이 없습니다.':'등록된 검토의견과 조치계획이 없습니다.')}</td></tr>`;}
 function reviewActions(p){
  const permits=live(p.permits).filter(x=>x.active!==false),permit=reviewPermit(p),state=reviewState(p);
  if(!permit)return A.panel('검토의견 및 조치계획',A.empty('등록된 인허가가 없습니다.'));
  const tabs=`<div class="permit-review-tabs" role="tablist" aria-label="검토할 인허가">${permits.map(x=>{
   const selected=x.id===permit.id;
   return A.btn(x.name||x.detail||'인허가','permit-review-select',{id:x.id,projectId:p.id},selected?'active':'')
    .replace('<button ','<button role="tab" id="permit-review-tab-'+E(encodeURIComponent(x.id))+'" data-permit-review-select="'+E(x.id)+'" aria-controls="permit-review-panel" aria-selected="'+selected+'" tabindex="'+(selected?'0':'-1')+'" ');
  }).join('')}</div>`;
  const head=reviewColumns.map(([field,label])=>{
   const selected=state.sortField===field,order=selected?state.descending?'descending':'ascending':'none';
   const button=A.btn(label,'permit-review-sort',{field,projectId:p.id},'text')
    .replace('<button ','<button data-permit-review-sort="'+field+'" aria-label="'+E(label+' '+(selected&&!state.descending?'내림차순':'오름차순')+' 정렬')+'" ');
   return `<th scope="col" aria-sort="${order}">${button}<span class="permit-review-sort-direction" aria-hidden="true">${selected?state.descending?'↓':'↑':'↕'}</span></th>`;
  }).join('');
  const filters=reviewColumns.map(([field,label])=>{
   const value=state.filters[field]||'',attributes=`data-permit-review-filter="${field}" aria-label="${E(label+' 필터')}"`;
   const control=reviewFlags.has(field)?`<select ${attributes}>${[['','전체'],['unknown','미확인'],['false','미완료'],['true','완료']].map(([key,text])=>`<option value="${key}"${value===key?' selected':''}>${text}</option>`).join('')}</select>`
    :`<input type="search" ${attributes} value="${E(value)}" placeholder="검색">`;
   return `<th>${control}</th>`;
  }).join('');
  const add=canEdit(p)?'<div class="permit-review-actions">'+A.btn('검토의견·조치 수정','permit-detail-results-edit',{id:permit.id},'text')+A.btn('검토의견 추가','permit-review-add',{projectId:p.id,permitId:permit.id})+'</div>':'';
  return `<section class="permit-review-workspace" data-permit-review-project="${E(p.id)}">${tabs}
   <section id="permit-review-panel" role="tabpanel" aria-labelledby="permit-review-tab-${E(encodeURIComponent(permit.id))}">
    <div class="permit-review-heading"><h3>${E(permit.name||permit.detail||'인허가')}</h3>${add}</div>
    <div class="permit-review-scroll" role="region" aria-label="${E((permit.name||'인허가')+' 검토의견 및 조치계획 표')}" tabindex="0" data-scroll-key="permit-review-${E(p.id)}-${E(permit.id)}">
     <table class="dense-table permit-review-table" data-permit-review-table><thead><tr>${head}</tr><tr class="permit-review-filters">${filters}</tr></thead><tbody data-permit-review-body>${reviewBody(p,permit)}</tbody></table>
    </div>
   </section>
  </section>`;
 }
 function refreshReviewRows(p){const root=document.querySelector?.('[data-permit-review-project]');if(root?.dataset.permitReviewProject!==p.id)return;const body=root.querySelector?.('[data-permit-review-body]');if(body)body.innerHTML=reviewBody(p,reviewPermit(p));}
 function openReviewActions(id){const p=A.current(),permit=live(p?.permits).find(x=>x.id===id&&x.active!==false);if(!p||!permit)return false;reviewState(p).permitId=id;detailSession=null;A.closeModal({userInitiated:true});A.ui.permitLayout='actions';A.go('permit','permits',p.id);return true;}
 function addReviewAction(button){
  const p=A.current(),permit=live(p?.permits).find(x=>x.id===button.dataset.permitId&&x.active!==false);
  if(!p||p.id!==button.dataset.projectId||!permit||!canEdit(p))return A.toast('검토의견을 추가할 인허가와 수정 권한을 확인해 주세요.');
  const resultId=button.dataset.resultId||'',result=resultId?A.legal.permitResults(permit).find(x=>x.id===resultId):null;
  if(resultId&&!result)return A.toast('검토의견이 변경되었습니다. 다시 선택해 주세요.');
  const fields=(result?'':A.field('title','검토의견','','textarea'))+A.field('actionPlan','조치계획','','textarea');
  let added=null;
  const returnTo=()=>{
   const current=A.current(),target=live(current?.permits).find(x=>x.id===permit.id);
   const stored=added&&target&&A.legal.permitResults(target).some(row=>row.id===added.resultId&&A.legal.resultPlans(target,row).some(plan=>plan.id===added.planId));
   if(current?.id!==p.id)return A.closeModal({userInitiated:true});
   if(stored){const state=reviewState(current);state.filters={};state.sortField='';state.descending=false;}
   openReviewActions(permit.id);
   if(stored)queueMicrotask(()=>{
    const rows=[...(document.querySelectorAll?.('[data-permit-review-plan]')||[])];
    const row=rows.find(node=>node.dataset.permitReviewPlan===added.planId);
    row?.scrollIntoView?.({block:'nearest',inline:'nearest'});
    row?.querySelector?.('[data-inline-field="actionPlan"]')?.focus?.({preventScroll:true});
   });
  };
  return A.form(result?'조치계획 추가':'검토의견 추가',fields,values=>{
   const saved=A.legal.addPermitReviewAction(p.id,permit.id,{...values,...(resultId?{resultId}:{})});
   if(saved&&typeof saved.then==='function')return saved.then(ids=>{added=ids;return ids;});
   added=saved;
   return saved;
  },'추가',{draftContext:'permit-review:'+p.id+':'+permit.id+':'+resultId,returnTo});
 }
 A.registerInlineEditor('permit-review-party',{
  parse:raw=>{
   let value;
   try{value=JSON.parse(raw);}catch{throw Error('주체를 선택해 주세요.');}
   if(value!==null&&(!value||Array.isArray(value)||!['발주처','시공사','기타'].includes(value.type)||value.type==='기타'&&!String(value.name||'').trim()))throw Error('기타 주체의 이름을 입력해 주세요.');
   return value;
  },
  focus:cell=>cell.querySelector('[data-permit-party-type]'),
  mount({cell,raw,setRaw,save,cancel}){
   const initial=JSON.parse(raw),hidden=document.createElement('input'),group=document.createElement('div');
   const select=document.createElement('select'),name=document.createElement('input');
   hidden.type='hidden';hidden.value=raw;hidden.dataset.inlineControl='true';
   select.dataset.permitPartyType='true';
   select.className=name.className='cell-edit-input';
   select.setAttribute('aria-label','주체 구분');name.setAttribute('aria-label','기타 주체 이름');
   name.type='text';name.value=initial?.name||'';
   for(const value of['','발주처','시공사','기타']){
    const option=document.createElement('option');option.value=value;option.textContent=value||'미입력';select.append(option);
   }
   select.value=initial?.type||'';name.hidden=select.value!=='기타';
   group.className='permit-review-party-editor';
   const update=()=>{
    name.hidden=select.value!=='기타';
    hidden.value=JSON.stringify(select.value?{type:select.value,...(select.value==='기타'?{name:name.value}:{})}:null);
    setRaw(hidden.value);
   };
   for(const control of[select,name]){
    control.addEventListener('input',update);control.addEventListener('change',update);
    control.addEventListener('keydown',event=>{
     if(event.isComposing)return;
     if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel();}
     else if(event.key==='Enter'){event.preventDefault();event.stopPropagation();update();save();}
    });
   }
   group.append(select,name);cell.append(hidden,group);
   return hidden;
  }
 });
 A.onInline('permitReviewField',({project:p,id,field,value,capabilityBasis})=>{
  if(!p||A.current()?.id!==p.id||A.ui.projectId!==p.id||!canEdit(p)||!reviewColumns.some(([key])=>key===field))throw Error('사업이나 수정 권한이 변경되었습니다. 다시 열어 주세요.');
  let keys;
  try{keys=JSON.parse(id);}catch{}
  if(!Array.isArray(keys)||keys.length!==3||!keys[0]||!keys[1]||keys.some(key=>typeof key!=='string'))throw Error('수정할 항목을 다시 선택해 주세요.');
  const permit=live(p.permits).find(x=>x.id===keys[0]&&x.active!==false);
  const result=permit&&A.legal.permitResults(permit).find(x=>x.id===keys[1]);
  const plan=result&&A.legal.resultPlans(permit,result).find(x=>x.id===keys[2]);
  if(!result||field!=='title'&&!plan||capabilityBasis&&capabilityBasis.before!==recordBasis(field==='title'?result:plan))throw Error('검토의견이나 조치계획이 변경되었습니다. 입력값을 확인하고 다시 열어 주세요.');
  if(reviewFlags.has(field)){
   if(!['','false','true'].includes(value))throw Error('완료 여부를 선택해 주세요.');
   value=value===''?undefined:value==='true';
  }
  return A.legal.updatePermitReviewField(p.id,keys[0],keys[1],field==='title'?null:keys[2]||null,field,value);
 });
 A.on('permit-review-add',addReviewAction);
 A.on('permit-review-select',button=>{const p=A.current();if(!p||p.id!==button.dataset.projectId||!live(p.permits).some(x=>x.id===button.dataset.id&&x.active!==false))return;const change=()=>{if(A.current()?.id!==p.id)return;reviewState(p).permitId=button.dataset.id;A.render();queueMicrotask(()=>document.getElementById('permit-review-tab-'+encodeURIComponent(button.dataset.id))?.focus?.({preventScroll:true}));};if(A.leaveDraft)A.leaveDraft(change);else change();});
 A.on('permit-review-sort',button=>{const p=A.current(),field=button.dataset.field;if(!p||p.id!==button.dataset.projectId||!reviewColumns.some(([key])=>key===field))return;const change=()=>{if(A.current()?.id!==p.id)return;const state=reviewState(p);state.descending=state.sortField===field?!state.descending:false;state.sortField=field;A.render();queueMicrotask(()=>document.querySelector?.('[data-permit-review-sort="'+field+'"]')?.focus?.({preventScroll:true}));};if(A.leaveDraft)A.leaveDraft(change);else change();});
 const filterReview=event=>{const input=event.target,field=input?.dataset?.permitReviewFilter;if(!reviewColumns.some(([key])=>key===field))return;const p=A.current();if(!p||input.closest?.('[data-permit-review-project]')?.dataset?.permitReviewProject!==p.id)return;const apply=()=>{if(A.current()?.id!==p.id)return;reviewState(p).filters[field]=input.value;refreshReviewRows(p);};if(A.leaveDraft){if(!A.leaveDraft(apply))input.value=reviewState(p).filters[field]||'';}else apply();};
 document.addEventListener('input',filterReview);document.addEventListener('change',filterReview);
 document.addEventListener('toggle',event=>{
  const details=event.target,key=details?.dataset?.permitReviewInformation,p=A.current();
  if(!key||!p||details.isConnected===false||details.closest?.('[data-permit-review-project]')?.dataset?.permitReviewProject!==p.id)return;
  const open=reviewState(p).openInformation;
  if(details.open)open.add(key);else open.delete(key);
 },true);
 document.addEventListener('keydown',event=>{const current=event.target?.closest?.('[data-permit-review-select]');if(!current||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const tabs=[...(current.closest?.('[role="tablist"]')?.querySelectorAll?.('[data-permit-review-select]')||[])],index=tabs.indexOf(current);if(index<0||!tabs.length)return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next]?.focus?.();tabs[next]?.click?.();});
 function permits(p){const layout=A.ui.permitLayout==='actions'?'actions':A.ui.permitLayout==='map'&&A.permitMap?'map':'list',button=(label,key)=>A.btn(label,'permit-layout',{layout:key},layout===key?'active':'').replace('type="button"','type="button" aria-pressed="'+(layout===key)+'"'),tools=canEdit(p)?`<div class="permit-workspace-additions" role="group" aria-label="인허가 추가">${A.btn('인허가 선택·추가','permit-type-select',{},'primary')}${A.btn('직접 입력','legal-add',{type:'permit'},'text')}</div>`:'',controls=`<div class="permit-workspace-controls"><div class="permit-workspace-views" role="group" aria-label="인허가 보기">${button('목록','list')}${button('일정 맵','map')}${button('검토의견 및 조치계획','actions')}</div></div>`;return `<section class="panel permit-workspace" data-permit-workspace><div class="panel-header permit-workspace-heading"><h2>인허가·심의</h2>${tools}</div><div class="panel-body permit-workspace-body">${controls}${layout==='actions'?reviewActions(p):layout==='map'?(live(p.permits).length?A.permitMap.render(p):A.panel('인허가 일정 맵',A.empty('등록된 인허가가 없습니다.'))):`<section class="panel permit-workspace-list">${permitList(p)}</section>`}</div></section>`;}
 A.on('permit-status-filter',b=>{const filterKey=b.dataset.scope==='overview'?'overviewPermitStatusFilter':'permitStatusFilter';A.ui[filterKey]=b.dataset.key;A.render();});
 const detailTabs=[['overview','개요'],['rounds','신청·심의 기록'],['results','검토의견·조치'],['law','법령·조건']],detailTabIds=new Set(detailTabs.map(([id])=>id));let detailSession=null;
 const display=value=>value===null||value===undefined||value===''?'미입력':String(value),facts=rows=>`<dl class="permit-detail-facts">${rows.map(([label,value])=>`<div><dt>${E(label)}</dt><dd>${E(display(value))}</dd></div>`).join('')}</dl>`;
 function canEdit(p){return A.legal?.permitCanEdit?.(p)===true;}
 function editTrigger(p,label,action,data={},scope='row'){return canEdit(p)?'<span class="record-editable">'+A.recordEditTrigger({label,action,data,className:scope==='row'?'record-row-trigger':'record-section-trigger'})+'</span>':'';}
 function currentDetailBody(){if(!detailSession)return null;const dialog=document.getElementById('app-dialog'),mounted=dialog?.querySelector?.('[data-permit-detail-id]');return dialog?.open&&mounted?.dataset?.permitDetailId===detailSession.id?dialog.querySelector?.('.dialog-body')||null:null;}
 function detailContext(){if(!detailSession)return null;const body=currentDetailBody();if(body){detailSession.scrollByTab=detailSession.scrollByTab||{};detailSession.scrollByTab[detailSession.tab]=body.scrollTop??0;}const saved=detailSession.scrollByTab?.[detailSession.tab];return{projectId:detailSession.projectId,id:detailSession.id,tab:detailSession.tab,scrollTop:body?body.scrollTop??0:Number.isFinite(saved)?saved:0};}
 function restoreDetailScroll(body,top=0,left=0){if(!body||!detailSession)return;const session=detailSession,token={},startTop=body.scrollTop??0,valid=()=>body.isConnected!==false&&detailSession===session&&session.scrollRestoreToken===token&&A.ui.projectId===session.projectId&&session.tab&&currentDetailBody()===body;session.scrollRestoreToken=token;let userMoved=false;const cancel=()=>{userMoved=true;};for(const event of ['wheel','touchmove','pointerdown','keydown'])body.addEventListener?.(event,cancel,{once:true,passive:event!=='keydown'});const cleanup=()=>{for(const event of ['wheel','touchmove','pointerdown','keydown'])body.removeEventListener?.(event,cancel);},apply=()=>{if(valid()&&!userMoved&&(body.scrollTop===startTop||body.scrollTop===0||body.scrollTop===top)){A.workspaceUX?.refresh?.();if(valid()&&!userMoved){body.scrollTop=top;body.scrollLeft=left;}}cleanup();};queueMicrotask(()=>{if(typeof requestAnimationFrame==='function')requestAnimationFrame(apply);else apply();});}
 function relationRows(p,x){const linked=target=>p.permits.find(t=>t.id===target&&!t.deletedAt)?.name||'',rows=[['의제',linked(x.deemedBy)],['선행',(A.permitDomain?.permitPredecessors(x)||[x.predecessorId]).filter(Boolean).map(linked).filter(Boolean).join(', ')],['함께 심의',(x.integratedWith||[]).map(linked).filter(Boolean).join(', ')],['변경 전',linked(x.amendsId)]];return rows.filter(([,value])=>value);}
 function overviewPane(p,x){const relations=relationRows(p,x),completion=A.legal.permitCompleteness(x,p.permits),warning=completion.warnings?.length?`<p class="permit-relation-warning">${E(completion.warnings.join(' · '))}</p>`:'',v=(key,label,type='text',options=[])=>cell(p,'permit',x,key,label,type,options,undefined,'value');return `<section class="permit-detail-section"><h3>핵심 현황</h3>${fieldFacts([['인허가명',v('name','인허가명')],['관리 분야',v('group','관리 분야','select',A.legal.permitGroups)],['상태',v('stage','상태','select',statusOptions)],['처리 방식',v('handling','처리 방식','select',['별도 진행','의제 포함','해당 없음'])],['최초 / 변경',v('requestType','최초 / 변경','select',['최초','변경허가'])],['담당기관',v('agency','담당기관')],['담당자',v('owner','담당자')]])}</section><section class="permit-detail-section"><h3>계획 / 실제 일정</h3>${A.table(['구분','신청','보완','완료'],[['계획',v('plannedApplication','계획 신청일','date'),'—',v('expected','목표 완료일','date')],['실제',v('application','실제 신청일','date'),v('supplement','보완 요청일','date'),v('approval','승인일','date')]],'permit-detail-schedule')}</section><section class="permit-detail-section"><h3>보고·관계</h3>${fieldFacts([['국토부 보고 분류',v('reportCategory','국토부 보고 분류','select',A.legal.reportCategories)],['국토부 보고 기한 기준',v('reportTrigger','국토부 보고 기한 기준','select',['아님','인가·허가','시행자 지정'])]])}${warning}${A.table(['관계','연결 대상'],[['deemedBy','의제'],['predecessorIds','선행'],['integratedWith','함께 심의'],['amendsId','변경 전']].map(([key,label])=>[E(label),valueAction(p,label,Object.fromEntries(relations)[label]||'미입력','permit-link-edit',{id:x.id,field:key},'value')]),'permit-detail-relations')}</section><section class="permit-detail-section"><h3>자료</h3>${fieldFacts([['인허가 신청·진행자료 경로',v('sourcePath','인허가 신청·진행자료 경로')]])}</section>`;}
 function roundsPane(p,x){const body=A.permitMap?.roundsHtml?.(x)||A.empty('등록된 진행 기록이 없습니다.'),action=canEdit(p)?A.btn('진행 기록 추가','permit-detail-round-add',{id:x.id},'primary'):'';return `<section class="permit-detail-section"><div class="permit-detail-section-head"><h3>신청·보완·심의 기록</h3>${action}</div>${body}</section>`;}
 function resultsPane(p,x){const results=A.legal.permitResultView?.(x)||[],body=results.length?results.map((result,index)=>`<section class="permit-result-read"><h4>검토의견 ${index+1}</h4>${fieldFacts([['검토의견 유형',opinionField(p,x,result,null,'resultCategory',result.resultCategory)],['검토의견 내용',opinionField(p,x,result,null,'title',result.title)],['의견 통보일',opinionField(p,x,result,null,'date',result.date)],['검토의견 문서 경로',opinionField(p,x,result,null,'sourcePath',result.sourcePath)]])}${result.plans.length?A.table(['조치계획','담당자','기한','상태','이행자료'],result.plans.map(plan=>[opinionField(p,x,result,plan,'actionPlan',plan.actionPlan),opinionField(p,x,result,plan,'owner',plan.owner),opinionField(p,x,result,plan,'deadline',plan.deadline),opinionField(p,x,result,plan,'status',plan.status),opinionField(p,x,result,plan,'backDataPath',plan.backDataPath)]),'permit-plan-read-table'):'<p class="permit-detail-empty">등록된 조치계획이 없습니다.</p>'}</section>`).join(''):A.empty('등록된 검토의견·조치계획이 없습니다.'),action=canEdit(p)?A.btn('검토의견·조치 입력','permit-detail-results-edit',{id:x.id},'quiet'):'';return `<section class="permit-detail-section"><div class="permit-detail-section-head"><h3>검토의견·조치</h3>${action}</div>${body}</section>`;}
 function lawPane(p,x){const record=facts([['사업 기록 근거법령·조문',x.law],['현재 담당기관',x.agency]]),reference=A.permitMap?.metadataHtml?.(x,{detailPane:true})||'<p class="permit-detail-empty">등록된 기준 자료가 없습니다.</p>';return `<section class="permit-detail-section"><h3>사업 기록</h3>${record}</section><section class="permit-detail-section"><div class="permit-detail-section-head"><h3>기준 자료</h3>${A.btn('다른 법령·조례 검색','law-search-open',{id:x.id,returnTab:'law'})}</div>${reference}</section>`;}
 function tabList(id,active){return `<div class="permit-detail-tabs" role="tablist" aria-label="인허가 상세 항목">${detailTabs.map(([tab,label])=>`<button type="button" class="permit-detail-tab${tab===active?' active':''}" role="tab" id="permit-detail-tab-${tab}" aria-selected="${tab===active}" aria-controls="permit-detail-panel-${tab}" tabindex="${tab===active?'0':'-1'}" data-action="permit-detail-tab" data-permit-detail-tab data-id="${E(id)}" data-tab="${tab}">${label}</button>`).join('')}</div>`;}
 function permitDetailBody(p,x,tab='overview'){const active=detailTabIds.has(tab)?tab:'overview',content=active==='rounds'?roundsPane(p,x):active==='results'?resultsPane(p,x):active==='law'?lawPane(p,x):overviewPane(p,x);return `<div class="permit-detail-section-head permit-detail-nav">${tabList(x.id,active)}${canEdit(p)?A.btn('삭제','legal-delete',{type:'permit',id:x.id},'quiet'):''}</div><div id="permit-detail-panel-${active}" class="permit-detail-panel" role="tabpanel" aria-labelledby="permit-detail-tab-${active}" tabindex="0" data-permit-detail-panel="${active}">${content}</div>`;}
 function settlePermitDetail(projectId,id,mounted){const dialog=document.getElementById('app-dialog');if(A.ui.projectId!==projectId||!dialog?.open||!mounted?.isConnected||!dialog.contains?.(mounted))return;const p=live(A.state.projects).find(row=>row.id===projectId&&row.active!==false),x=live(p?.permits).find(row=>row.id===id&&row.active!==false);if(!x)return;const body=dialog.querySelector?.('.dialog-body'),active=document.activeElement,selected=active?.closest?.('[data-permit-detail-tab]'),focusTab=mounted.contains?.(selected)===true&&selected.dataset.tab===detailSession?.tab&&selected.getAttribute?.('aria-selected')==='true'?selected.dataset.tab:'',positions={top:body?.scrollTop??0,left:body?.scrollLeft??0};mounted.innerHTML=permitDetailBody(p,x,detailSession?.tab);A.workspaceUX?.refresh?.();restoreDetailScroll(body,positions.top,positions.left);queueMicrotask(()=>{if(!mounted.isConnected||!dialog.open||!dialog.contains?.(mounted))return;const current=document.activeElement,lost=current===document.body||current===active&&!active?.isConnected;if(focusTab&&lost)mounted.querySelector?.(`[data-permit-detail-tab][data-tab="${focusTab}"]`)?.focus?.({preventScroll:true});});}
 function openPermitDetail(id,options={}){if(options.tab==='results')return openReviewActions(id);const p=A.current(),x=live(p?.permits).find(t=>t.id===id&&t.active!==false);if(!p||!x||A.ui.projectId!==p.id){if(detailSession?.id===id){detailSession=null;A.closeModal({userInitiated:true});}return false;}const same=detailSession?.projectId===p.id&&detailSession?.id===id,body=same?currentDetailBody():null,scrollByTab=same?{...(detailSession.scrollByTab||{})}:{};if(same&&body)scrollByTab[detailSession.tab]=body.scrollTop??0;const tab=detailTabIds.has(options.tab)?options.tab:'overview';if(Number.isFinite(options.scrollTop))scrollByTab[tab]=options.scrollTop;detailSession={projectId:p.id,id,tab,scrollByTab};const editable=canEdit(p),footer=editable?`<div class="permit-detail-footer"><div class="permit-detail-footer-danger">${A.btn('삭제','legal-delete',{type:'permit',id:x.id},'danger')}</div><div class="permit-detail-footer-main">${A.btn('변경 인허가 추가','legal-permit-amend',{id:x.id})}${A.btn('인허가 정보 수정','legal-edit',{type:'permit',id:x.id},'primary')}</div></div>`:'';A.modal(x.name||'인허가 상세',`<div data-permit-detail-id="${E(x.id)}">${permitDetailBody(p,x,tab)}</div>`,footer);const current=document.getElementById('app-dialog'),currentBody=current?.querySelector?.('.dialog-body'),top=Number.isFinite(scrollByTab[tab])?scrollByTab[tab]:0;restoreDetailScroll(currentBody,top,0);queueMicrotask(()=>{if(!current?.open||detailSession?.projectId!==p.id||detailSession?.id!==id||detailSession?.tab!==tab)return;if(options.focusTab)current.querySelector?.(`[data-permit-detail-tab][data-tab="${tab}"]`)?.focus?.({preventScroll:true});});if(A.cloudPersistence?.pending?.()){const mounted=document.getElementById('app-dialog')?.querySelector?.('[data-permit-detail-id]');if(mounted)A.cloudPersistence.wait().then(()=>settlePermitDetail(p.id,id,mounted),()=>settlePermitDetail(p.id,id,mounted));}return true;}
 A.on('permit-record-detail',b=>openPermitDetail(b.dataset.id,{tab:detailTabIds.has(b.dataset.tab)?b.dataset.tab:'overview'}));A.on('permit-detail-tab',b=>openPermitDetail(b.dataset.id,{tab:b.dataset.tab,focusTab:true}));
 document.addEventListener('keydown',event=>{const current=event.target?.closest?.('[data-permit-detail-tab]');if(!current||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const tabs=[...(current.closest?.('[role="tablist"]')?.querySelectorAll?.('[data-permit-detail-tab]')||[])],index=tabs.indexOf(current);if(index<0||!tabs.length)return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next]?.focus?.();});
 const landDefinitions=[['협약체결일','agreementDate','date'],['협약당사자','agreementParties','text'],['법인 유형','spvType','text'],['법인명','spvName','text'],['법인 설립일','spvDate','date'],['토지 확보 방식','acquisitionMethod','text'],['매입률 (%)','purchaseRate','number'],['권원 확보','titleSecured','select'],['권원 지연','delay','select'],['지연사유','delayReason','text'],['지연내용','delayDetail','text']];
 const landInputValue=value=>value===null||value===undefined?'':String(value),landInputSource=p=>JSON.stringify(landDefinitions.map(([,key])=>[key,Object.hasOwn(p.land||{},key),p.land?.[key]]));
 function openLandEditor(p=A.current()){if(!p||p.deletedAt||p.active===false||A.ui.projectId!==p.id||A.current()?.id!==p.id||!canEdit(p))return A.toast('이 사업의 부지확보를 수정할 권한이 없습니다.');const projectId=p.id,opened=landInputSource(p),initialValues=Object.fromEntries(landDefinitions.map(([,key])=>[key,landInputValue(p.land?.[key])])),fields=landDefinitions.map(([label,key,type])=>{const html=A.field(key,label,initialValues[key],type,type==='select'?permitInputOptions.yesNo:[]);return type==='number'?html.replace('<input ','<input min="0" '):html;}).join('');return A.form('부지확보 수정','<div class="full construction-input-fields">'+fields+'</div>',values=>{const matches=A.state.projects.filter(row=>row.id===projectId&&!row.deletedAt&&row.active!==false),owner=matches.length===1?matches[0]:null,errorField='agreementDate';if(!owner||A.ui.projectId!==projectId||A.current()?.id!==projectId||!canEdit(owner))throw A.inputError({[errorField]:'사업이나 수정 권한이 변경되어 저장하지 않았습니다. 입력값을 확인해 주세요.'});if(landInputSource(owner)!==opened)throw A.inputError({[errorField]:'부지확보 자료가 변경되어 저장하지 않았습니다. 입력값을 확인한 뒤 다시 열어 주세요.'});const allowed=new Set(landDefinitions.map(([,key])=>key)),changes=[],errors={};for(const key of Object.keys(values))if(!allowed.has(key))errors[errorField]='입력할 항목을 확인해 주세요.';for(const[label,key,type]of landDefinitions){const input=Object.hasOwn(values,key)?values[key]:initialValues[key];if(landInputValue(input)===initialValues[key])continue;let value=input;if(type==='number'){try{value=A.parseInlineValue('number',input);if(value!==null&&value<0)throw Error();}catch{errors[key]='0 이상의 숫자를 입력해 주세요.';}}else if(type==='date'&&input&&!A.legal.isDate(input))errors[key]='날짜를 확인해 주세요.';else if(type==='select'&&input!==''&&!permitInputOptions.yesNo.includes(input))errors[key]='목록에서 값을 선택해 주세요.';changes.push([key,value]);}if(Object.keys(errors).length)throw A.inputError(errors);if(!changes.length)return true;return A.transaction(()=>{const before=A.clone(owner.land);owner.land=owner.land||{};Object.assign(owner.land,Object.fromEntries(changes));A.audit('UPDATE','land',owner.id,before,owner.land,owner.name+' 부지확보 변경',{view:'permit',tab:'land',projectId:owner.id});return true;});},'변경사항 저장',{initialValues,baselineValues:initialValues,draftContext:'land-input:'+projectId});}
 A.on('land-input-open',()=>openLandEditor());
 function land(p){const l=p.land||{},editable=canEdit(p)&&p.active!==false&&!p.deletedAt,add=(label,type)=>editable?A.btn(label,'legal-add',{type},'small'):'',basic=landDefinitions;return A.panel('부지확보',A.table(['항목','내용'],basic.map(([label,key,type])=>[label,cell(p,'land',l,key,label,type)])),editable?A.btn('부지확보 수정','land-input-open',{},'text'):'')+A.panel('토지 필지',A.table(['필지','면적 (㎡)','소유자','권원',''],live(p.landParcels).map(x=>[cell(p,'parcel',x,'name','필지'),cell(p,'parcel',x,'area','면적','number'),cell(p,'parcel',x,'owner','소유자'),cell(p,'parcel',x,'right','권원'),actions(p,'parcel',x.id)])),add('필지 추가','parcel'))+A.panel('토지매매계약',A.table(['계약','매도자','연결 필지','계약일','잔금일','매매금액','계약원장',''],live(p.landContracts).map(x=>[cell(p,'landContract',x,'name','계약'),cell(p,'landContract',x,'seller','매도자'),E((x.parcelIds||[]).map(id=>p.landParcels.find(t=>t.id===id)?.name||id).join(', ')),cell(p,'landContract',x,'contractDate','계약일','date'),cell(p,'landContract',x,'balanceDate','잔금일','date'),cell(p,'landContract',x,'amount','매매금액','money'),E(p.contracts.find(c=>c.id===x.sourceContractId)?.name||'—'),actions(p,'landContract',x.id)])),add('토지계약 추가','landContract'))+A.panel('토지대금 지급회차',A.table(['계약','회차','금액','자기자본','자기 비율','타인자본','타인 비율','계획일','실제일','지급',''],live(p.landPaymentSchedule).map(x=>{const r=A.legal.fundingRatios(x);return[E(p.landContracts.find(t=>t.id===x.contractId)?.name||'—'),cell(p,'landPayment',x,'category','회차'),cell(p,'landPayment',x,'amount','회차금액','money'),A.money(x.equityAmount),r.equityPct==null?'—':A.num(r.equityPct)+'%',A.money(x.debtAmount),r.debtPct==null?'—':A.num(r.debtPct)+'%',cell(p,'landPayment',x,'plannedDate','계획일','date'),cell(p,'landPayment',x,'actualDate','실제일','date'),x.paid?'지급':'미지급',actions(p,'landPayment',x.id)]})),add('회차 추가','landPayment'))}
 const constructionGroups=[['start','착공',['noticeDate','plannedStart','actualStart','startDelayed','startDelayReportDate','startDelayReason','startDelayDetail','restartDate']],['pf','본PF',['mainPf','mainPfDate','mainPfDelayed','mainPfDelayReason','mainPfDelayDetail']],['work','공사',['delay','suspended','suspensionDate','suspensionReason','suspensionDetail','constructionRestartDate','constructionDelayReason']],['completion','준공',['plannedCompletion','actualCompletion','completionDelayed','completionDelayReason','completionDelayDetail','revisedCompletion']]];
 const agreementDefinitions=[['projectDates','contractCompletion','계약상 준공일','date'],['projectDates','responsibleCompletion','책임준공 약정일','date'],['projectDates','responsibleExtension','책임준공 연장 약정일','date'],['projectDates','responsibleSourcePath','책임준공 약정 근거 경로','text']];
 function constructionDefinitions(){const definitions=A.report?.fieldDefinitions?.filter(row=>row[0]==='construction');if(!definitions?.length)throw Error('공사 기재항목을 불러오지 못했습니다. 다시 열어 주세요.');return definitions.map(row=>A.clone(row)).concat([['construction','delay','사업 전체 지연','select',['','예','아니오']]],agreementDefinitions);}
 const fieldName=definition=>definition[0]+'__'+definition[1],constructionFingerprint=p=>JSON.stringify([p.construction||{},p.projectDates||{},p.progressHistory||[],p.progressAsOf||'']);
 const constructionReasonKeys=new Set(['startDelayReason','mainPfDelayReason','suspensionReason','completionDelayReason']);
 const constructionReasonValues=value=>(Array.isArray(value)?value:value===null||value===undefined||value===''?[]:[value]).map(String).filter(value=>value.trim());
 const isConstructionReason=definition=>definition[0]==='construction'&&constructionReasonKeys.has(definition[1]);
 function inputValue(definition,value){if(isConstructionReason(definition))return JSON.stringify(constructionReasonValues(value));return definition[3]==='date'&&!A.legal.isDate(value)||value===null||value===undefined?'':String(value);}
 function constructionOptions(definition,value){const original=definition[4]||[],values=original.map(option=>typeof option==='object'?String(option.value):String(option)),options=original.map(option=>option===''?{value:'',label:'선택해 주세요'}:option);if(value!==null&&value!==undefined&&String(value)!==''&&!values.includes(String(value)))options.push({value:String(value),label:String(value)});return options;}
 function constructionField(definition,value,agreementRequired=false,customName=''){if(isConstructionReason(definition)){const name=customName||fieldName(definition),selected=constructionReasonValues(value),choices=[...new Set([...(definition[4]||[]).filter(Boolean),...selected])];return '<div class="field" data-field="'+E(name)+'"><span>'+E(definition[2])+'</span><div class="construction-reason-choices" data-construction-reasons="'+E(name)+'"><input type="hidden" name="'+E(name)+'" value="'+E(JSON.stringify(selected))+'">'+choices.map(choice=>'<label><input type="checkbox" data-construction-reason-choice value="'+E(choice)+'"'+(selected.includes(choice)?' checked':'')+'>'+E(choice)+'</label>').join('')+'</div></div>';} const name=customName||fieldName(definition),type=definition[3],legacy=type==='date'&&value!==null&&value!==undefined&&value!==''&&!A.legal.isDate(value),options=type==='select'?constructionOptions(definition,value):[],required=definition[1]==='responsibleSourcePath'?'<b class="permit-required" data-required-when="completion-source" aria-label="필수"'+(agreementRequired?'':' hidden')+'>*</b>':'';let html=A.field(name,definition[2],inputValue(definition,value),type,options);if(type==='number')html=html.replace('step="any"','step="any" min="0"'+(definition[1].includes('Progress')?' max="100"':''));if(required){html=html.replace('<span>'+E(definition[2])+'</span>','<span>'+E(definition[2])+required+'</span>');html=html.replace(/<(input|select|textarea)\b/,'<$1 aria-required="'+String(agreementRequired)+'"');}if(legacy)html=html.replace(/(<input[^>]*>)/,'$1<span class="construction-original-value" data-construction-legacy-date="'+E(name)+'">'+E(value)+'</span>');return html;}
 function syncConstructionForm(){const form=document.getElementById('app-form');if(!form?.querySelector?.('[name="projectDates__responsibleSourcePath"]'))return;const value=name=>form.querySelector?.('[name="'+name+'"]')?.value||'',required=!!value('projectDates__responsibleCompletion')||!!value('projectDates__responsibleExtension');for(const marker of form.querySelectorAll?.('[data-required-when]')||[]){if(marker.dataset.requiredWhen!=='completion-source')continue;marker.hidden=!required;marker.closest?.('[data-field]')?.querySelector?.('input')?.setAttribute?.('aria-required',String(required));}for(const legacy of form.querySelectorAll?.('[data-construction-legacy-date]')||[])legacy.hidden=!!value(legacy.dataset.constructionLegacyDate);}
 function storeConstructionInput(projectId,opened,baseline,values){const p=A.state.projects.find(row=>row.id===projectId&&!row.deletedAt&&row.active!==false),errorField='construction__plannedStart';if(!p||A.ui.projectId!==projectId||A.current()?.id!==projectId||constructionFingerprint(p)!==opened)throw A.inputError({[errorField]:'입력 중 사업이나 원래 자료가 변경되어 저장하지 않았습니다. 입력값을 확인하고 다시 열어 주세요.'});if(!canEdit(p))throw A.inputError({[errorField]:'이 사업의 기재사항을 수정할 권한이 변경되었습니다.'});const initial=progressValues(p).initial;
  if(initial)baseline={...baseline,construction__actualProgress:''};
  const definitions=constructionDefinitions(),allowed=new Set(definitions.map(fieldName).concat('progressAsOf','progressReason')),changes=[];for(const name of Object.keys(values))if(!allowed.has(name))throw A.inputError({[errorField]:'입력할 항목을 확인해 주세요.'});for(const definition of definitions){const name=fieldName(definition),input=values[name]??baseline[name];if(String(input??'')===String(baseline[name]??''))continue;let value;try{const validation=definition[3]==='select'?{...definition,4:constructionOptions(definition,p[definition[0]]?.[definition[1]]).map(option=>typeof option==='object'?option.value:option)}:definition;if(isConstructionReason(definition)){try{value=JSON.parse(input);}catch{throw Error('지연·중단 사유를 다시 선택해 주세요.');}const allowedReasons=new Set([...(definition[4]||[]).filter(Boolean),...constructionReasonValues(p[definition[0]]?.[definition[1]])]);if(!Array.isArray(value)||value.some(item=>typeof item!=='string'||!allowedReasons.has(item))||new Set(value).size!==value.length)throw Error('지연·중단 사유를 목록에서 선택해 주세요.');}else value=A.report.validateValue(validation,definition[3]==='number'&&String(input??'').trim()===''?'':input);}catch(error){throw A.inputError({[name]:error.message});}changes.push({definition,name,value});}
  const reason=values.progressReason??baseline.progressReason;
  const reasonChanged=String(reason??'').trim()!==String(baseline.progressReason??'').trim();
  const progressDate=values.progressAsOf??baseline.progressAsOf,progressChanged=reasonChanged||changes.some(change=>change.definition[0]==='construction'&&change.definition[1].includes('Progress'))||String(progressDate??'')!==String(baseline.progressAsOf??''),candidate={...(p.construction||{})},dates={...(p.projectDates||{})};if(initial)candidate.actualProgress=null;for(const change of changes)(change.definition[0]==='construction'?candidate:dates)[change.definition[1]]=change.value;if(changes.some(change=>change.definition[0]==='projectDates')&&(A.legal.isDate(dates.responsibleCompletion)||A.legal.isDate(dates.responsibleExtension))&&!String(dates.responsibleSourcePath||'').trim())throw A.inputError({projectDates__responsibleSourcePath:'책임준공 약정 근거 경로를 입력해 주세요.'});if(progressChanged){if(String(reason??'').trim()&&rateValue(candidate.actualProgress)===null)throw A.inputError({progressReason:'판단 근거와 함께 책임자 기록 공정률을 입력해 주세요.'});if(!A.legal.isDate(progressDate))throw A.inputError({progressAsOf:'공정률 기준일을 입력해 주세요.'});if(rateValue(candidate.plannedProgress)===null&&rateValue(candidate.actualProgress)===null)throw A.inputError({construction__plannedProgress:'계획 또는 실제 공정률을 입력해 주세요.'});if(candidate.actualProgress!==null&&candidate.actualProgress!==''&&candidate.actualProgress!==undefined&&progressDate>A.today)throw A.inputError({progressAsOf:'미래 날짜에 실제 공정률을 기록할 수 없습니다.'});}if(!changes.length&&!progressChanged)return false;
  return A.transaction(()=>{const before=A.clone({construction:p.construction||{},projectDates:p.projectDates||{},progressHistory:p.progressHistory||[],progressAsOf:p.progressAsOf||''}),at=A.businessDate?.()||A.today;for(const change of changes){const [section,key]=change.definition;p[section]=p[section]||{};p[section][key]=change.value;}if(progressChanged)storeProgress(p,{date:progressDate,planned:candidate.plannedProgress??null,actual:candidate.actualProgress??null,reason},null,{audit:false,baseline:initial?null:{id:'progress-baseline-'+p.id,date:before.progressAsOf||p.asOf,planned:before.construction.plannedProgress??null,actual:before.construction.actualProgress??null}});for(const change of changes){const[section,key]=change.definition;if(section==='construction'&&JSON.stringify(before.construction[key]??null)!==JSON.stringify(p.construction[key]??null)){p.reportFieldHistory=p.reportFieldHistory||[];p.reportFieldHistory.push({id:A.uid('report-field'),date:at,section,field:key,before:before.construction[key]??null,after:p.construction[key]??null});p.reportDataAsOf=at;}}A.audit('UPDATE','construction',p.id,before,{construction:p.construction,projectDates:p.projectDates,progressHistory:p.progressHistory||[],progressAsOf:p.progressAsOf||''},`${p.name} 착공·공사·준공 기재사항이 변경되었습니다`,{view:'permit',tab:'construction',projectId:p.id});return true;});
 }
 function openConstructionEditor(p=A.current(),prefillProgress=false){
  if(!canEdit(p))return A.toast('이 사업의 기재사항을 수정할 권한이 없습니다.');
  const definitions=constructionDefinitions(),byKey=new Map(definitions.map(row=>[fieldName(row),row]));
  const baseline=Object.fromEntries(definitions.map(row=>[fieldName(row),inputValue(row,p[row[0]]?.[row[1]])]));
  const current=currentProgress(p),autoFill=prefillProgress&&current.initial;
  const progressDate=autoFill?progressToday():current.date,progressDefinition=['project','progressAsOf','공정률 기준일','date'];
  baseline.progressAsOf=inputValue(progressDefinition,current.date);
  baseline.progressReason=current.reason;
  if(current.initial)baseline.construction__actualProgress='';
  const elapsed=A.processMap?.plannedElapsed?.(p,progressDate),originalPlan=baseline.construction__plannedProgress;
  const planned=autoFill?(calculatedPlanValue(elapsed)??originalPlan):originalPlan;
  const section=(key,label,fields)=>`<fieldset class="construction-input-section" data-construction-section="${key}"><legend>${E(label)}</legend><div class="construction-input-fields">${fields}</div></fieldset>`;
  const fields=constructionGroups.map(([key,label,keys])=>section(key,label,keys.map(name=>constructionField(byKey.get('construction__'+name),p.construction?.[name])).join(''))).join('')
   +section('progress','공정률',constructionField(progressDefinition,progressDate,false,'progressAsOf')
    +constructionField(byKey.get('construction__plannedProgress'),planned)
    +elapsedDisclosure(p,elapsed,originalPlan,autoFill)
    +actualProgressEntry(constructionField(['construction','actualProgress','책임자 기록 공정률(%)','number'],baseline.construction__actualProgress),'progressReason',current.reason))
   +section('agreements','계약·책임준공 약정',agreementDefinitions.map(row=>constructionField(row,p.projectDates?.[row[1]],A.legal.isDate(p.projectDates?.responsibleCompletion)||A.legal.isDate(p.projectDates?.responsibleExtension))).join(''));
  const opened=constructionFingerprint(p);
  const ordered=[...constructionGroups.flatMap(([, ,keys])=>keys.map(key=>'construction__'+key)),'progressAsOf','construction__plannedProgress','construction__actualProgress','progressReason',...agreementDefinitions.map(fieldName)];
  const submittedBaseline=Object.fromEntries(ordered.map(name=>[name,baseline[name]]));
  const initialValues={...submittedBaseline,progressAsOf:inputValue(progressDefinition,progressDate),construction__plannedProgress:planned};
  return A.form('착공·공사·준공 입력',`<div class="full construction-batch-form" data-construction-batch>${fields}</div>`,values=>{
   storeConstructionInput(p.id,opened,submittedBaseline,values);
  },'변경사항 저장',{
   initialValues,baselineValues:initialValues,draftContext:'construction-batch:'+p.id,
   draftAdapter:{resume:()=>{syncConstructionForm();queueMicrotask(()=>{syncConstructionForm();refreshElapsed(document.getElementById('app-form'),p);});}}
  });
 }
 A.on('construction-input-open',()=>openConstructionEditor());
 A.on('construction-section-edit',button=>{const section=button.dataset.section;if(!['start','pf','work','completion','progress','agreements'].includes(section))return A.toast('수정할 공사 항목을 확인해 주세요.');const p=A.current();if(!canEdit(p))return A.toast('이 사업의 기재사항을 수정할 권한이 없습니다.');openConstructionEditor(p,section==='progress');queueMicrotask(()=>{const target=document.querySelector?.('[data-construction-section="'+section+'"]');target?.scrollIntoView?.({block:'start',inline:'nearest'});target?.querySelector?.('input,select,textarea')?.focus?.({preventScroll:true});});});
 document.addEventListener('change',event=>{const target=event.target;if(target?.matches?.('[data-construction-reason-choice]')){const group=target.closest('[data-construction-reasons]'),hidden=group?.querySelector('input[type="hidden"]');if(hidden){hidden.value=JSON.stringify([...group.querySelectorAll('[data-construction-reason-choice]:checked')].map(input=>input.value));hidden.dispatchEvent(new Event('input',{bubbles:true}));}}if(target?.closest?.('[data-construction-batch]'))syncConstructionForm();});document.addEventListener('input',event=>{if(event.target?.closest?.('[data-construction-batch]'))syncConstructionForm();});
 function construction(p){
  const c=p.construction||{},d=p.projectDates||{},current=currentProgress(p),editable=canEdit(p);
  const shown=value=>E(value===null||value===undefined||value===''?'—':value);
  const value=(section,key,raw,kind='text')=>{
   const definition=constructionDefinitions().find(row=>row[0]===section&&row[1]===key);
   const type=definition?.[3]||kind,label=definition?.[2]||key;
   const options=type==='select'?constructionOptions(definition,raw):[];
   if(section==='construction'&&constructionReasonKeys.has(key)){
    return '<span data-construction-field="'+E(section+'.'+key)+'">'+A.report.reasonField(p,section,key,label)+'</span>';
   }
   return '<span data-construction-field="'+E(section+'.'+key)+'"'+(kind==='date'&&A.legal.isDate(raw)?' class="construction-date"':'')+'>'+cell(p,section,p[section]||{},key,label,type,options)+'</span>';
  };
  const progressValue=(field,label,display,missing=false)=>'<span data-construction-field="'+E(field)+'"'+(missing?' class="construction-progress-missing"':'')+'>'+valueAction(p,label,display,'progress-current-edit')+'</span>';
  const estimate=firstPlanEstimate(p,current);
  const recordDate=estimate?.date||current.date;
  const actualMissing=current.actual==null;
  const actual=progressValue('construction.actualProgress','실제 공정률',actualMissing?'미입력':A.num(current.actual)+'%',actualMissing);
  const planned=estimate?.value??current.planned;
  const plan=progressValue('construction.plannedProgress','계획 공정률',planned==null?'미입력':A.num(planned)+'%');
  const field=(key,kind='text')=>value('construction',key,c[key],kind),modify=section=>editable?A.btn('수정','construction-section-edit',{section},'small'):'';
  const facts=(rows,className='')=>'<dl class="construction-facts '+className+'">'+rows.map(([label,content])=>'<div><dt>'+E(label)+'</dt><dd>'+content+'</dd></div>').join('')+'</dl>';
  const gap=actualMissing||current.planned==null?null:Number((current.actual-current.planned).toFixed(1));
  const gapText=actualMissing?'—':gap==null?'미확인':(gap>0?'+':'')+A.num(gap)+'%p';
  const gapTone=actualMissing?'construction-progress-missing':gap>0?'ahead':gap<0?'behind':'';
  const manual=`<section class="construction-manual-progress" aria-label="공정률">
    <div class="construction-progress-values">
      <div class="construction-progress-actual"><span class="construction-progress-label">실제<br>공정률</span>${actual}</div>
      <div class="construction-progress-planned"><span class="construction-progress-label">계획<br>공정률</span>${plan}</div>
      <div><span class="construction-progress-label">계획<br>대비</span><span class="construction-progress-gap ${gapTone}">${E(gapText)}</span></div>
    </div>
    <div class="construction-progress-date"><span>기록일</span>${progressValue('project.progressAsOf','공정률 기준일',recordDate||'미입력')}</div>
    <p class="construction-progress-notice">실무책임자의 판단에 따라 직접 기록한 값이며, 하단 공정맵의 개별 일정과 자동 연동되지 않습니다.</p>
  </section>`;
  const progress=A.panel('공정 현황','<div class="construction-overview-grid">'+manual+(A.processMap?.renderSummary(p)||'')+'</div>',(editable?modify('progress'):'')+A.btn('공정 이력','construction-detail')+(editable?A.btn('공정률 기록','progress-record-add',{entry:'main'}):''));

  const headers=['단계','예정일','실제일','지연 여부','지연사유',...(editable?['수정']:[])],scheduleRows=[['start','착공',field('plannedStart','date'),field('actualStart','date'),field('startDelayed'),field('startDelayReason'),...(editable?[modify('start')]:[])],['completion','준공',field('plannedCompletion','date'),field('actualCompletion','date'),field('completionDelayed'),field('completionDelayReason'),...(editable?[modify('completion')]:[])]],comparison='<div class="table-wrap"><table class="dense-table construction-read-table construction-schedule-table"><thead><tr>'+headers.map(label=>'<th scope="col">'+E(label)+'</th>').join('')+'</tr></thead><tbody>'+scheduleRows.map(([phase,label,...cells])=>'<tr data-construction-phase="'+phase+'"><td data-label="단계">'+E(label)+'</td>'+cells.map((content,i)=>'<td data-label="'+E(headers[i+1])+'">'+content+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>',scheduleDetails=facts([['착공신고일',field('noticeDate','date')],['착공연기신고일',field('startDelayReportDate','date')],['착공 재개예정일',field('restartDate','date')],['착공 지연 세부내용',field('startDelayDetail')],['변경 준공예정일',field('revisedCompletion','date')],['준공 지연 세부내용',field('completionDelayDetail')]]),schedule=A.panel('착공·준공 일정','<div data-construction-schedule>'+comparison+'<details class="construction-supporting-details" '+A.disclosureAttributes('construction-notice-details',true,p.id)+'><summary>신고·지연 세부내용</summary>'+scheduleDetails+'</details></div>',editable?A.btn('전체 입력·수정','construction-input-open',{},'primary'):'');
  const work=A.panel('공사 지연·중단',facts([['사업 전체 지연',field('delay')],['공사지연 사유',field('constructionDelayReason')],['중단 여부',field('suspended')],['중단일',field('suspensionDate','date')],['재개예정일',field('constructionRestartDate','date')],['중단사유',field('suspensionReason')],['중단 세부내용',field('suspensionDetail')]]),modify('work')),pf=A.panel('본PF 전환(실행)',facts([['실행 여부',field('mainPf')],['실행일',field('mainPfDate','date')],['지연 여부',field('mainPfDelayed')],['지연사유',field('mainPfDelayReason')],['세부내용',field('mainPfDelayDetail')]]),modify('pf')),agreements=A.panel('계약·대출 약정 일정',facts([['계약상 준공일',value('projectDates','contractCompletion',d.contractCompletion,'date')],['책임준공 약정일',value('projectDates','responsibleCompletion',d.responsibleCompletion,'date')],['책임준공 연장 약정일',value('projectDates','responsibleExtension',d.responsibleExtension,'date')],['책임준공 약정 근거 경로',value('projectDates','responsibleSourcePath',d.responsibleSourcePath)],...live(p.loans).map(loan=>[(loan.institution||loan.name||'대출')+' 만기',shown(loan.maturity)])]),modify('agreements'));
  return '<div class="construction-workspace construction-management" data-construction-workspace><div class="construction-stage-group">'+progress+(A.processMap?.render(p)||'')+'</div>'+ (A.processMap?.scheduleTables(p)||'')+schedule+work+'<details class="construction-supporting-details construction-financial-context" '+A.disclosureAttributes('construction-finance-details',true,p.id)+'><summary>본PF·준공 약정</summary>'+pf+agreements+'</details></div>';
 }
 function storeProgress(p,values,id=null,options={}){
  const previous=progressRows(p).find(row=>id?row.id===id:row.date===values.date);
  if(id&&!previous)throw Error('수정할 공정률 기록이 없어 저장하지 않았습니다. 다시 열어 주세요.');
  if(!A.legal.isDate(values.date))throw Error('기준일을 입력해 주세요.');
  for(const key of ['planned','actual']){
   if(values[key]!=null&&values[key]!==''&&rateValue(values[key])==null)throw Error('공정률은 0~100 사이로 입력해 주세요.');
  }
  const planned=rateValue(values.planned),actual=rateValue(values.actual);
  const reason=String(values.reason??previous?.reason??'').trim();
  if(reason&&actual===null)throw A.inputError({reason:'판단 근거와 함께 책임자 기록 공정률을 입력해 주세요.'});
  if(planned==null&&actual==null)throw Error('계획 또는 실제 공정률을 입력해 주세요.');
  if(actual!=null&&values.date>A.today)throw Error('미래 날짜에 실제 공정률을 기록할 수 없습니다.');
  const before=A.clone({history:p.progressHistory||[],construction:p.construction||{},progressAsOf:p.progressAsOf||''});
  if(!p.progressHistory?.length){
   const baseline=Object.hasOwn(options,'baseline')?options.baseline:progressRows(p)[0];
   p.progressHistory=baseline&&A.legal.isDate(baseline.date)?[A.clone(baseline)]:[];
  }
  const existing=p.progressHistory.find(x=>id?x.id===id:!x.deletedAt&&x.date===values.date);
  if(p.progressHistory.some(x=>!x.deletedAt&&x.date===values.date&&x.id!==existing?.id))throw Error('해당 기준일의 기록을 수정해 주세요.');
  const record={id:existing?.id||A.uid('progress'),date:values.date,planned,actual,updatedAt:new Date().toISOString()};
  if(reason||Object.hasOwn(existing||{},'reason'))record.reason=reason;
  if(existing)Object.assign(existing,record);
  else p.progressHistory.push(record);
  const rows=progressRows(p),latest=rows.filter(x=>x.date<=A.today).at(-1)||rows.at(-1);
  p.construction=p.construction||{};
  p.construction.plannedProgress=latest?.planned??null;
  p.construction.actualProgress=latest?.actual??null;
  p.progressAsOf=latest?.date||'';
  if(options.audit!==false)A.audit(existing?'UPDATE':'CREATE','progressHistory',p.id,before,{history:p.progressHistory,construction:p.construction,progressAsOf:p.progressAsOf},`${p.id} ${values.date} 공정률 기록이 저장되었습니다`,{view:'permit',tab:'construction',projectId:p.id});
  return record;
 }
 function restoreProgressHistory(projectId){const p=A.state.projects.find(x=>x.id===projectId&&!x.deletedAt&&x.active!==false);if(!p||A.ui.projectId!==projectId||A.current()?.id!==projectId)return A.closeModal();return openProgressHistory(p);}
 function progressRecordForm(p,record,options={}){if(!p||p.deletedAt||p.active===false||!canEdit(p))return A.toast('이 사업의 공정률을 수정할 권한이 없습니다.');const opened=record?JSON.stringify(record):null,asOf=record?.date??options.defaultDate??A.today;
  const elapsed=A.processMap?.plannedElapsed?.(p,asOf),originalPlan=record?.planned??'';
  const planned=A.field('planned','계획 공정률(%)',(record?originalPlan:calculatedPlanValue(elapsed)??originalPlan),'number');
  A.form('기준일별 공정률',A.field('date','기준일',asOf,'date').replace('<span>기준일</span>','<span>기준일<b class="permit-required" aria-label="필수">*</b></span>').replace('<input ','<input aria-required="true" ')+'<div class="progress-planned-field">'+planned+elapsedDisclosure(p,elapsed,originalPlan,!record)+'</div>'+actualProgressEntry(A.field('actual','책임자 기록 공정률(%)',record?.actual??'','number'),'reason',record?.reason||'')+progressHistoryDisclosure(p),values=>{const current=A.state.projects.find(x=>x.id===p.id&&!x.deletedAt&&x.active!==false);if(!current||A.ui.projectId!==p.id||A.current()?.id!==p.id)throw A.inputError({date:'사업이 변경되거나 삭제되어 저장하지 않았습니다. 입력값을 확인한 뒤 다시 열어 주세요.'});if(!canEdit(current))throw A.inputError({date:'이 사업의 수정 권한이 변경되어 저장하지 않았습니다. 입력값을 확인해 주세요.'});if(record&&JSON.stringify(progressRows(current).find(x=>x.id===record.id))!==opened)throw A.inputError({date:'수정할 공정률 기록이 변경되었습니다. 입력값을 보존했으니 다시 확인해 주세요.'});if(!record&&progressRows(current).some(row=>row.date===values.date))throw A.inputError({date:'같은 기준일의 기록이 있습니다. 공정 이력에서 해당 기록을 수정해 주세요.'});return storeProgress(current,values,record?.id);},'저장',{
   ...(options.direct?{}:A.formParentOptions(()=>restoreProgressHistory(p.id))),
   draftAdapter:{resume:()=>queueMicrotask(()=>refreshElapsed(document.getElementById('app-form'),p))}
  });}
 A.on('progress-record-add',b=>{
  return progressRecordForm(A.current(),null,{direct:b.dataset.entry==='main',defaultDate:progressToday()});
 });A.on('progress-record-edit',b=>{const p=A.current();if(b.dataset.projectId&&p?.id!==b.dataset.projectId)return A.toast('원래 사업의 공정 이력을 다시 열어 주세요.');const record=progressRows(p).find(x=>x.id===b.dataset.id);if(!record)return A.toast('수정할 공정률 기록을 찾을 수 없습니다.');progressRecordForm(p,record);});
 const recordedPercent=value=>rateValue(value)===null?'미입력':E(A.num(value))+'%';
 const progressReasonText=value=>`<span class="progress-reason-text">${E(value||'—')}</span>`;
 function progressHistoryTable(p,editable=false){
  const rows=progressRows(p);
  if(!rows.length)return A.empty('저장된 공정률 기록이 없습니다.');
  return A.table(['기준일','계획','책임자 기록','차이','판단 근거',...(editable?['']:[])],rows.map(row=>{
   const difference=row.planned==null||row.actual==null?'미입력':E(A.num(row.actual-row.planned))+'%p';
   const cells=[E(row.date),recordedPercent(row.planned),recordedPercent(row.actual),difference,progressReasonText(row.reason)];
   if(editable)cells.push(typeof row.id==='string'&&row.id.trim()?A.btn('수정','progress-record-edit',{id:row.id}):'');
   return cells;
  }),'progress-history-table');
 }
 function progressChangeRows(p){
  const rows=[];
  const fields=[['date','기준일',E],['planned','계획 공정률',recordedPercent],['actual','책임자 기록 공정률',recordedPercent],['reason','판단 근거',progressReasonText]];
  for(const event of A.state.auditEvents||[]){
   if(event.projectId!==p.id||!['progressHistory','construction'].includes(event.entity))continue;
   const key=event.entity==='progressHistory'?'history':'progressHistory';
   const prior=event.before?.[key],saved=event.after?.[key];
   if(!Array.isArray(prior)||!Array.isArray(saved))continue;
   const before=new Map(live(prior).map(row=>[row.id||row.date,row]));
   for(const row of live(saved)){
    const old=before.get(row.id||row.date);
    if(!old)continue;
    for(const [field,label,format] of fields){
     const from=format(old[field]),to=format(row[field]);
     if(from!==to)rows.push([E(A.formatTimestamp(event.at)),E(row.date),label,from,to]);
    }
   }
  }
  return rows;
 }
 function progressHistoryDisclosure(p){
  const changes=progressChangeRows(p);
  return `<details class="full progress-history-disclosure"><summary>변경 기록</summary>
   ${progressHistoryTable(p)}
   ${changes.length?A.table(['변경 시각','기준일','항목','변경 전','변경 후'],changes,'progress-history-table'):''}
  </details>`;
 }
 function openProgressHistory(p=A.current()){const editable=canEdit(p);A.modal('공정 이력',progressChart(p)+progressHistoryTable(p,editable),editable?A.btn('공정률 기록','progress-record-add'):'');}
 A.on('construction-detail',()=>openProgressHistory());
 function sales(p){const labels={category:'구분',unit:'단위',total:'전체',planned:'계획',completed:'완료',start:'개시일',amount:'매각금액'};return A.panel('분양·매각 현황',A.table(['구분','단위','전체','계획','완료','개시일','매각금액',''],live(p.sales).map(x=>[...['category','unit','total','planned','completed','start','amount'].map(k=>cell(p,'sale',x,k,labels[k],k==='amount'?'money':k==='start'?'date':['total','planned','completed'].includes(k)?'number':'text')),actions(p,'sale',x.id)])),canEdit(p)&&p.active!==false&&!p.deletedAt?A.btn('분양·매각 항목 추가','legal-add',{type:'sale'},'small'):'')}
 A.register('permit',p=>{const tab=A.ui.tabs.permit||'construction';return A.tabs('permit',[['construction','전체 공정'],['land','부지·토지계약'],['permits','인허가·심의'],['sales','분양·매각'],['registration','개발업 등록']])+(tab==='land'?land(p):tab==='permits'?permits(p)+(A.report?.progressPanel?A.report.progressPanel(p,'permit','인허가 주요 추진경과'):''):tab==='construction'?construction(p)+(A.report?.progressPanel?A.report.progressPanel(p,'start','착공 관련 주요 추진경과')+A.report.progressPanel(p,'construction','공사 및 준공 관련 주요 추진경과'):''):tab==='sales'?sales(p):A.legal.ui.registration(p)+A.legal.ui.annual(p))});
 A.on('progress-current-edit',b=>{const p=A.current();if(!p||p.id!==b.dataset.projectId||!canEdit(p))return A.toast('수정할 공정률을 다시 선택해 주세요.');const current=currentProgress(p),date=firstPlanEstimate(p,current)?.date||current.date,record=progressRows(p).find(row=>row.date===date);return progressRecordForm(p,record||null,{direct:true,defaultDate:date});});
 A.onCloudReset?.(()=>{detailSession=null;reviewStates.clear();});A.permitViews={land,openLandEditor,permits,permitList,reviewActions,openReviewActions,construction,sales,openPermitDetail,detailContext,canEdit,permitBucket,progressRows,currentProgress,hasTrend,progressGeometry,progressChart,storeProgress,openConstructionEditor,constructionDefinitions,storeConstructionInput,inputOptions:permitInputOptions};
 A.spec.featureContracts.permitUsability={version:'0.10.2',taxonomy:'group=관리6분야 / stage=업무상태 / reportCategory=국토부5분류. legacyCategory 보존, 미분류는 누락없이 보고.',permits:'상태 필터1줄,7개핵심열,행상세에서 나머지 일정·기관·의제·선행·분류 편집.',progress:'기준일·계획·실제·차이1줄.0~1날짜는추이금지.두 날짜이상 동일지표가 있을때만추이.미입력과0구별,차이는두값이있을때%p.기준일별입력과감사이력.'};
 A.spec.featureContracts.permitUsability.v0109='부지·토지계약/개발업 등록·신고 범위를 탭 이름에 반영. 추천 인허가 추가·인허가 직접 추가·조치 N건·수정·삭제처럼 실제 결과 중심 문구를 사용하고 action ID는 유지.';
 A.spec.featureContracts.permitUsability.v0111='인허가 5개 날짜와 조치기한은 입력여부 선택 없이 날짜를 직접 필수 입력한다. 추천 후보는 원장 밖에서 일반폼을 거쳐 유효한 항목만 저장한다. 개발업 등록은 수동 상태와 등록정보 조회·단일 입력팝업만 제공하며 숨긴 기존 원장은 보존한다.';
})(App);
