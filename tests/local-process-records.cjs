const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const clone=value=>JSON.parse(JSON.stringify(value));
const actions={},calls=[],forms=[];
const scheduleFields=[];
let editable=true,modal=null,uid=0;
const p={id:'P',processScheduleItems:[{id:'D',group:'design',name:'실시설계',status:'진행 중',plannedStart:'2026-10-01',plannedEnd:'2026-12-31',actualStart:'2026-10-05',actualEnd:'',detail:'날짜가 없는 기존 내용',custom:{keep:true}}]};
const q={id:'Q',processScheduleItems:[]};
let current=p;
const dialog={open:true,querySelector:selector=>selector==='.dialog-body'?{scrollTop:23}:selector==='[data-process-record-detail]'&&modal?{dataset:{processRecordDetail:'D',projectId:'P'}}:null};
const A={state:{projects:[p,q],auditEvents:[]},current:()=>current,permitViews:{canEdit:()=>editable},clone,uid:prefix=>prefix+'-'+(++uid),
 esc:value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),on:(name,fn)=>actions[name]=fn,
 inputError:errors=>Object.assign(Error(Object.values(errors)[0]),{fieldErrors:errors}),audit:(...args)=>A.state.auditEvents.push(args),
 transaction:fn=>{const before=clone(A.state);try{return fn();}catch(error){Object.assign(p,before.projects[0]);Object.assign(q,before.projects[1]);A.state.auditEvents=before.auditEvents;throw error;}},
 btn:(label,action,data={})=>`<button data-action="${action}" ${Object.entries(data).map(([k,v])=>`data-${k}="${v}"`).join(' ')}>${label}</button>`,
 field:(name,label,value='',type='text')=>`<label>${label}<input name="${name}" value="${value}" type="${type}"></label>`,
 table:(heads,rows)=>`<table>${rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</table>`,
 modal:(title,body,footer,options)=>{modal={title,body,footer,options};calls.push(modal);},form:(...args)=>forms.push(args),
 formParentOptions:returnTo=>({returnTo}),modalReturnContext:()=>null,closeModal:()=>{modal=null;},toast:message=>calls.push(message)};
const source=fs.readFileSync('src/process-records.js','utf8');
A.recordEditTrigger=({label,action,data})=>A.btn(label,action,data);
A.processMap={scheduleField:(project,item,key,display)=>{
 const labels={group:'구분',owner:'담당자',detail:'기존 진행내용',name:'일정명',status:'상태',plannedStart:'계획시작일',actualStart:'실제시작일',plannedEnd:'계획완료일',actualEnd:'실제완료일'};
 scheduleFields.push({projectId:project.id,id:item.id,key});
 const content=display??A.esc(item[key]||'—');
 return `<span ${editable?'data-inline-entity="processScheduleField"':''} data-inline-field="${key}" aria-label="${labels[key]}">${content}</span>`;
}};
vm.runInNewContext(source,{App:A,document:{getElementById:()=>dialog},Date,JSON,Map,Set,console,queueMicrotask:fn=>fn()});
const api=A.processRecords,row=()=>p.processScheduleItems[0],baseline=()=>JSON.stringify(row());
assert.deepEqual(JSON.parse(JSON.stringify(api.overview(row()))),{latest:'날짜가 없는 기존 내용',openCount:0});
const before=clone(row());
assert.throws(()=>api.saveRecord('P','D',baseline(),null,{date:'',content:'내용'}));
assert.throws(()=>api.saveRecord('P','D',baseline(),null,{date:'2026-02-30',content:'내용'}));
assert.throws(()=>api.saveRecord('P','D',baseline(),null,{date:'2026-11-01',content:' '}));
assert.deepEqual(row(),before);assert.equal(A.state.auditEvents.length,0);
const first=api.saveRecord('P','D',baseline(),null,{date:'2026-11-02',content:'첫 검토'});
const older=api.saveRecord('P','D',baseline(),null,{date:'2026-10-31',content:'과거 회의'});
assert.equal(api.overview(row()).latest,'첫 검토');
assert.equal(row().detail,before.detail);for(const key of ['name','status','plannedStart','plannedEnd','actualStart','actualEnd','custom'])assert.deepEqual(row()[key],before[key]);
const one=api.saveAction('P','D',baseline(),first.id,null,{content:'도면 보완',owner:'담당자',dueDate:'2026-11-10',result:'',completed:'no'});
const two=api.saveAction('P','D',baseline(),first.id,null,{content:'구조 확인',owner:'',dueDate:'',result:'확인 완료',completed:'yes'});
assert.equal(api.overview(row()).openCount,1);assert.equal(first.actions.length,2);
api.saveAction('P','D',baseline(),first.id,one.id,{content:one.content,owner:one.owner,dueDate:one.dueDate,result:'보완 제출',completed:'yes'});
assert.equal(api.overview(row()).openCount,0);
api.saveAction('P','D',baseline(),first.id,two.id,{content:two.content,owner:'',dueDate:'',result:two.result,completed:'no'});
assert.equal(api.overview(row()).openCount,1);
const stale=baseline();row().status='보류';const unchanged=JSON.stringify(A.state);
assert.throws(()=>api.saveRecord('P','D',stale,first.id,{date:'2026-11-03',content:'유실 금지'}));
assert.equal(JSON.stringify(A.state),unchanged);
assert.throws(()=>api.saveRecord('P','D',baseline(),'missing',{date:'2026-11-03',content:'수정이 추가되면 안 됨'}));
assert.throws(()=>api.saveAction('P','D',baseline(),first.id,'missing',{content:'유실',completed:'no'}));
assert.equal(JSON.stringify(A.state),unchanged);
editable=false;assert.throws(()=>api.saveRecord('P','D',baseline(),null,{date:'2026-11-03',content:'권한없음'}));
api.open(p,row());assert(!modal.body.includes('process-record-add'));assert(!modal.body.includes('process-action-add'));assert(!modal.footer.includes('process-item-edit'));
editable=true;current=q;assert.throws(()=>api.saveRecord('P','D',baseline(),null,{date:'2026-11-03',content:'다른사업'}));current=p;
scheduleFields.length=0;
api.open(p,row());assert(modal.body.includes('data-process-record-detail="D"'));assert(modal.body.includes('기존 진행내용'));assert(modal.body.includes('첫 검토'));assert(!modal.footer.includes('process-item-edit'));
assert.match(modal.body,/data-action="process-record-edit"[^>]*>첫 검토<\/button>/);
assert.match(modal.body,/data-action="process-action-edit"[^>]*>도면 보완<\/button>/);
assert(!modal.body.includes('>기록 수정</button>'));assert(!modal.body.includes('>조치 수정</button>'));
assert.equal(modal.title,'일정 상세');
assert.deepEqual(scheduleFields.map(item=>item.key),['name','group','status','owner','plannedStart','actualStart','plannedEnd','actualEnd','detail']);
assert(scheduleFields.every(item=>item.projectId==='P'&&item.id==='D'));
for(const label of ['계획시작일','실제시작일','계획완료일','실제완료일'])assert(modal.body.includes(`aria-label="${label}"`));
const visibleDates=modal.body.match(/<table[^>]*process-record-dates[^>]*>([\s\S]*?)<\/table>/)?.[1]||'';
assert.deepEqual([...visibleDates.matchAll(/<dt>([^<]+)<\/dt>/g)].map(match=>match[1]),['계획시작일','실제시작일','계획완료일','실제완료일']);
assert.equal((visibleDates.match(/<td>/g)||[]).length,4);
assert(!visibleDates.includes('<thead>'));
assert.equal((modal.body.match(/실시설계/g)||[]).length,1);
assert.equal(typeof modal.options.refreshInlineBody,'function');
const refresh=modal.options.refreshInlineBody;
row().name='실시설계 변경';row().plannedEnd='2027-01-01';
const refreshed=refresh();
assert(refreshed.includes('실시설계 변경'));assert(!refreshed.includes('2026.12.31'));assert(refreshed.includes('2027.01.01'));assert(refreshed.includes('첫 검토'));
row().name='실시설계';row().plannedEnd='2026-12-31';
editable=false;assert(!refresh().includes('data-inline-entity'));assert(refresh().includes('첫 검토'));editable=true;
current=q;assert(!refresh().includes('data-inline-entity'));assert(!refresh().includes('첫 검토'));current=p;
row().deletedAt='2026-11-04';assert(!refresh().includes('data-inline-entity'));delete row().deletedAt;
const parent=api.parentOptions('P','D');assert.equal(typeof parent.returnTo,'function');parent.returnTo();assert.equal(modal.title,'일정 상세');
actions['process-record-add']({dataset:{projectId:'P',id:'D'}});assert.equal(forms.at(-1)[0],'진행 기록 추가');assert.equal(typeof forms.at(-1)[4].returnTo,'function');
const errorsBefore=A.state.auditEvents.length;const originalAudit=A.audit;A.audit=()=>{throw Error('저장 실패');};
assert.throws(()=>api.saveRecord('P','D',baseline(),null,{date:'2026-11-04',content:'실패 원복'}));A.audit=originalAudit;
assert.equal(A.state.auditEvents.length,errorsBefore);assert(!row().progressRecords.some(r=>r.content==='실패 원복'));
api.removeAction('P','D',baseline(),first.id,two.id);assert.equal(api.overview(row()).openCount,0);
api.removeRecord('P','D',baseline(),first.id);assert.equal(api.overview(row()).latest,'과거 회의');
api.removeRecord('P','D',baseline(),older.id);assert.equal(api.overview(row()).latest,before.detail);assert.equal(row().detail,before.detail);
api.open(p,row());assert(modal.body.includes('진행 기록 0건'));assert(!modal.body.includes('등록된 진행 기록이 없습니다.'));
const duplicate=clone(row());p.processScheduleItems.push(duplicate);assert.throws(()=>api.saveRecord('P','D',baseline(),null,{date:'2026-11-04',content:'중복ID'}));p.processScheduleItems.pop();
row().deletedAt='2026-11-05';assert.throws(()=>api.saveRecord('P','D',baseline(),null,{date:'2026-11-04',content:'삭제대상'}));
console.log('PASS LOCAL-UI-376/377 records/actions CRUD, shared schedule fields and existing progress text, fresh inline body, legacy/date preservation, readonly, stale/missing/duplicate targets, project isolation, rollback, parent return');
