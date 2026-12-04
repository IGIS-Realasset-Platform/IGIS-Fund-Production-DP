/* LOCAL-UI-376: dated progress records and their actions share the schedule's owner. */
(function(A){
 'use strict';
 const E=value=>A.esc(value),copy=value=>A.clone(value),live=rows=>(Array.isArray(rows)?rows:[]).filter(row=>row&&!row.deletedAt&&row.active!==false);
 const text=value=>String(value??'').trim(),date=value=>value?String(value).replace(/-/g,'.'):'—';
 const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
 const records=row=>live(row?.progressRecords).map((record,index)=>({record,index})).sort((a,b)=>String(b.record.date||'').localeCompare(String(a.record.date||''))||b.index-a.index).map(item=>item.record);
 const unique=(rows,id)=>{const matches=live(rows).filter(row=>row.id===id);return matches.length===1?matches[0]:null;};
 function overview(row){
  const rows=records(row),latest=rows.find(record=>text(record.content));
  return {latest:latest?text(latest.content):text(row?.detail),openCount:rows.reduce((count,record)=>count+live(record.actions).filter(action=>action.completed!==true).length,0)};
 }
 function target(projectId,id){
  const p=A.current();
  if(!p||p.id!==projectId||p.deletedAt||p.active===false)throw Error('현재 프로젝트를 다시 확인해 주세요. 입력한 내용은 유지됩니다.');
  const row=unique(p.processScheduleItems,id);
  if(!row)throw Error('일정이 삭제되었거나 중복되어 찾을 수 없습니다. 입력한 내용은 유지됩니다.');
  return {p,row};
 }
 function writeTarget(projectId,id,baseline){
  const current=target(projectId,id);
  if(!A.permitViews.canEdit(current.p))throw Error('이 일정을 수정할 권한이 없습니다. 입력한 내용은 유지됩니다.');
  if(JSON.stringify(current.row)!==baseline)throw Error('일정이나 진행 기록이 변경되었습니다. 입력한 내용을 보관하고 다시 열어 주세요.');
  return current;
 }
 const inputError=errors=>A.inputError?A.inputError(errors):Object.assign(Error(Object.values(errors)[0]),{fieldErrors:errors});
 function cleanRecord(values){
  const value={date:text(values.date),content:text(values.content)},errors={};
  if(!validDate(value.date))errors.date='기록일을 정확히 입력해 주세요.';
  if(!value.content)errors.content='진행내용을 입력해 주세요.';
  if(Object.keys(errors).length)throw inputError(errors);
  return value;
 }
 function cleanAction(values){
  const value={content:text(values.content),owner:text(values.owner),dueDate:text(values.dueDate),result:text(values.result),completed:values.completed==='yes'||values.completed===true},errors={};
  if(!value.content)errors.content='조치내용을 입력해 주세요.';
  if(value.dueDate&&!validDate(value.dueDate))errors.dueDate='기한을 정확히 입력해 주세요.';
  if(!['yes','no',true,false].includes(values.completed))errors.completed='처리 상태를 선택해 주세요.';
  if(Object.keys(errors).length)throw inputError(errors);
  return value;
 }
 function change(projectId,id,baseline,label,edit){
  return A.transaction(()=>{
   const {p,row}=writeTarget(projectId,id,baseline),before=copy(row),result=edit(row);
   if(JSON.stringify(before)!==JSON.stringify(row))A.audit('UPDATE','processSchedule',id,before,copy(row),label,{view:'permit',tab:'design-construction',projectId:p.id});
   return result;
  });
 }
 function saveRecord(projectId,id,baseline,recordId,values){
  const value=cleanRecord(values);
  return change(projectId,id,baseline,recordId?'공정 진행 기록 수정':'공정 진행 기록 추가',row=>{
   if(recordId){const record=unique(row.progressRecords,recordId);if(!record)throw Error('수정할 진행 기록이 삭제되었거나 변경되었습니다.');Object.assign(record,value);return record;}
   const record={id:A.uid('process-record'),...value,actions:[]};
   if((row.progressRecords||[]).some(existing=>existing.id===record.id))throw Error('진행 기록 식별자가 중복되었습니다. 다시 시도해 주세요.');
   (row.progressRecords??=[]).push(record);return record;
  });
 }
 function saveAction(projectId,id,baseline,recordId,actionId,values){
  const value=cleanAction(values);
  return change(projectId,id,baseline,actionId?'공정 조치 수정':'공정 조치 추가',row=>{
   const record=unique(row.progressRecords,recordId);if(!record)throw Error('조치를 연결할 진행 기록이 삭제되었거나 변경되었습니다.');
   if(actionId){const action=unique(record.actions,actionId);if(!action)throw Error('수정할 조치가 삭제되었거나 변경되었습니다.');Object.assign(action,value);return action;}
   const action={id:A.uid('process-action'),...value};
   if((record.actions||[]).some(existing=>existing.id===action.id))throw Error('조치 식별자가 중복되었습니다. 다시 시도해 주세요.');
   (record.actions??=[]).push(action);return action;
  });
 }
 function removeRecord(projectId,id,baseline,recordId){
  return change(projectId,id,baseline,'공정 진행 기록 삭제',row=>{const record=unique(row.progressRecords,recordId);if(!record)throw Error('삭제할 진행 기록이 없습니다.');record.deletedAt=new Date().toISOString();});
 }
 function removeAction(projectId,id,baseline,recordId,actionId){
  return change(projectId,id,baseline,'공정 조치 삭제',row=>{const record=unique(row.progressRecords,recordId),action=unique(record?.actions,actionId);if(!action)throw Error('삭제할 조치가 없습니다.');action.deletedAt=new Date().toISOString();});
 }
 const readValue=value=>E(text(value)||'—');
 function actionHTML(p,row,record,action,editable){
  const data={projectId:p.id,id:row.id,recordId:record.id,actionId:action.id};
  const result=text(action.result)
   ? `<dl class="process-record-result"><dt>처리 결과</dt><dd>${E(action.result)}</dd></dl>` : '';
  const controls=editable
   ? A.btn('조치 수정','process-action-edit',data,'small')+A.btn('조치 삭제','process-action-delete',data,'small') : '';
  return `<li class="process-record-action" data-process-record-action="${E(action.id)}">
   <div class="process-record-heading">
    <strong>${E(action.content)}</strong><span class="process-record-state">${action.completed===true?'완료':'미완료'}</span>
   </div>
   <dl class="process-record-action-facts">
    <div><dt>담당자</dt><dd>${readValue(action.owner)}</dd></div>
    <div><dt>기한</dt><dd>${E(date(action.dueDate))}</dd></div>
   </dl>
   ${result}${controls?`<div class="process-record-tools">${controls}</div>`:''}
  </li>`;
 }
 function recordHTML(p,row,record,editable){
  const data={projectId:p.id,id:row.id,recordId:record.id},items=live(record.actions);
  const add=editable?A.btn('조치 추가','process-action-add',data,'small'):'';
  const controls=editable
   ? A.btn('기록 수정','process-record-edit',data,'small')+A.btn('기록 삭제','process-record-delete',data,'small') : '';
  const actions=items.length
   ? `<div class="process-record-heading process-action-heading"><h5>조치 ${items.length}건</h5>${add}</div>
      <ul class="process-record-actions">${items.map(action=>actionHTML(p,row,record,action,editable)).join('')}</ul>`
   : add?`<div class="process-record-tools">${add}</div>`:'';
  return `<article class="process-progress-record" data-process-progress-record="${E(record.id)}">
   <div class="process-record-heading">
    <h4><time datetime="${E(record.date)}">${E(date(record.date))}</time></h4>
    ${controls?`<div class="process-record-tools">${controls}</div>`:''}
   </div>
   <p class="process-record-content">${E(record.content)}</p>${actions}
  </article>`;
 }
 function open(p,row,options={}){
  let current;try{current=target(p?.id,row?.id);}catch(error){return A.toast(error.message);}
  p=current.p;row=current.row;
  const editable=A.permitViews.canEdit(p),rows=records(row);
  const facts=`<dl class="process-record-identity"><div><dt>구분</dt><dd>${row.group==='design'?'설계':'시공'}</dd></div><div><dt>상태</dt><dd>${readValue(row.status)}</dd></div></dl>`;
  const dates=A.table(['구분','계획','실제'],[['시작일',E(date(row.plannedStart)),E(date(row.actualStart))],['완료일',E(date(row.plannedEnd)),E(date(row.actualEnd))]],'process-item-dates process-record-dates',{resizable:false});
  const legacy=text(row.detail)?`<section class="process-record-legacy"><h3>기존 진행내용</h3><p class="process-record-content">${E(row.detail)}</p></section>`:'';
  const progress=`<section class="process-record-list"><div class="process-record-heading"><h3>진행 기록 ${rows.length}건</h3>${editable?A.btn('진행 기록 추가','process-record-add',{projectId:p.id,id:row.id},'primary'):''}</div>${rows.length?rows.map(record=>recordHTML(p,row,record,editable)).join(''):'<p class="process-record-empty">등록된 진행 기록이 없습니다.</p>'}</section>`;
  return A.modal(row.name,`<div class="process-record-detail" data-process-record-detail="${E(row.id)}" data-project-id="${E(p.id)}">${facts}${dates}${legacy}${progress}</div>`,editable?A.btn('일정 수정','process-item-edit',{id:row.id}):'',options);
 }
 function parentOptions(projectId,id){
  const dialog=document.getElementById('app-dialog'),marker=dialog?.querySelector?.('[data-process-record-detail]');
  if(!dialog?.open||marker?.dataset.processRecordDetail!==id||marker.dataset.projectId!==projectId)return {};
  const scroll=dialog.querySelector?.('.dialog-body')?.scrollTop||0,context=A.modalReturnContext?.();
  const returnTo=()=>{
   let current;try{current=target(projectId,id);}catch{return A.closeModal({userInitiated:true});}
   open(current.p,current.row,context?{returnTo:context.callback,returnContext:context}:{});
   const body=document.getElementById('app-dialog')?.querySelector?.('.dialog-body');if(body)body.scrollTop=scroll;
  };
  return {...A.formParentOptions?.(returnTo)};
 }
 function clicked(button){
  const current=target(button.dataset.projectId,button.dataset.id);
  if(!A.permitViews.canEdit(current.p))throw Error('이 일정을 수정할 권한이 없습니다.');
  return {...current,baseline:JSON.stringify(current.row),data:button.dataset};
 }
 function recordForm(button,editing){
  const {p,row,baseline,data}=clicked(button),record=editing?unique(row.progressRecords,data.recordId):null;
  if(editing&&!record)throw Error('수정할 진행 기록을 찾을 수 없습니다.');
  const fields=`<div class="full process-record-form">${A.field('date','기록일',record?.date||'','date')}${A.field('content','진행내용',record?.content||'','textarea')}</div>`;
  A.form(editing?'진행 기록 수정':'진행 기록 추가',fields,values=>saveRecord(p.id,row.id,baseline,editing?record.id:null,values),'저장',{
   ...parentOptions(p.id,row.id),draftContext:'process-record:'+p.id+':'+row.id+':'+(record?.id||'new')
  });
 }
 function actionForm(button,editing){
  const {p,row,baseline,data}=clicked(button),record=unique(row.progressRecords,data.recordId),action=editing?unique(record?.actions,data.actionId):null;
  if(!record||editing&&!action)throw Error('조치를 연결할 기록이나 수정할 조치를 찾을 수 없습니다.');
  const fields=`<div class="full process-record-form">${A.field('content','조치내용',action?.content||'','textarea')}${A.field('owner','담당자',action?.owner||'')}${A.field('dueDate','기한',action?.dueDate||'','date')}${A.field('result','처리 결과',action?.result||'','textarea')}${A.field('completed','처리 상태',action?.completed===true?'yes':'no','select',[{value:'no',label:'미완료'},{value:'yes',label:'완료'}])}</div>`;
  A.form(editing?'조치 수정':'조치 추가',fields,values=>saveAction(p.id,row.id,baseline,record.id,editing?action.id:null,values),'저장',{
   ...parentOptions(p.id,row.id),draftContext:'process-action:'+p.id+':'+row.id+':'+record.id+':'+(action?.id||'new')
  });
 }
 function deleteForm(button,isAction){
  const {p,row,baseline,data}=clicked(button),record=unique(row.progressRecords,data.recordId),action=isAction?unique(record?.actions,data.actionId):null;
  if(!record||isAction&&!action)throw Error('삭제할 기록이나 조치를 찾을 수 없습니다.');
  const title=isAction?'조치 삭제':'진행 기록 삭제',message=isAction?'이 조치를 삭제하시겠습니까?':live(record.actions).length?'이 진행 기록과 연결된 조치를 함께 삭제하시겠습니까?':'이 진행 기록을 삭제하시겠습니까?';
  A.form(title,`<p class="full dp-confirm-delete">${E(message)}</p>`,()=>isAction?removeAction(p.id,row.id,baseline,record.id,action.id):removeRecord(p.id,row.id,baseline,record.id),'삭제',{
   ...parentOptions(p.id,row.id),draftContext:'process-record-delete:'+p.id+':'+row.id+':'+record.id+':'+(action?.id||'record')
  });
 }
 A.on('process-record-add',button=>recordForm(button,false));
 A.on('process-record-edit',button=>recordForm(button,true));
 A.on('process-record-delete',button=>deleteForm(button,false));
 A.on('process-action-add',button=>actionForm(button,false));
 A.on('process-action-edit',button=>actionForm(button,true));
 A.on('process-action-delete',button=>deleteForm(button,true));
 A.processRecords={overview,open,parentOptions,saveRecord,saveAction,removeRecord,removeAction};
})(App);
