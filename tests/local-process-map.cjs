const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const handlers=new Map(),inlineHandlers=new Map();
const A={onInline(name,handler){inlineHandlers.set(name,handler);},on(name,handler){handlers.set(name,handler);},today:'2026-11-25',ui:{},legal:{isDate:s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s}};
vm.runInNewContext(fs.readFileSync('src/process-map.js','utf8'),{App:A,document:{},window:{},Date,Intl,Set,Map,console});
const p={id:'P',permits:[{id:'permit',name:'허가'}],construction:{plannedStart:'2027-01-02',plannedCompletion:'2028-12-31',actualStart:''},processScheduleItems:[{id:'d',group:'design',name:'실시설계',plannedStart:'2026-12-28',plannedEnd:'2027-01-18',actualStart:'2026-12-30',actualEnd:''},{id:'c',group:'construction',name:'골조',plannedStart:'2027-04-01',plannedEnd:'2027-06-01'},{id:'deleted',group:'design',deletedAt:'x'}]};
const before=JSON.stringify(p),groups=A.processMap.groups(p),axis=A.processMap.axisForGroups(groups);
assert.deepEqual(Array.from(groups,g=>g.key),['permits','design','construction']);assert.equal(groups[1].rows.length,1);assert.equal(groups[2].rows.length,2);
const monthly=A.processMap.axisForGroups(groups,'month');
assert.equal(monthly.zoom,'month');
assert.equal(new Date(monthly.startDay*86400000).toISOString().slice(0,10),'2026-12-01');
assert.equal(monthly.months[0].shortLabel,'12');
assert.equal(monthly.months[1].shortLabel,'1');
assert.equal(monthly.months.find(m=>m.label==='2028년 2월').days,29);
assert.equal(monthly.years.reduce((n,y)=>n+y.days,0),monthly.dayCount);
assert(monthly.width<axis.width/5);
assert.equal(axis.dayWidth*7,32);assert.equal(axis.width,axis.dayCount*32/7);
assert.equal(axis.weeks[0].label,'1W');assert.equal(axis.weeks[1].label,'2W');assert.equal(axis.weeks[1].from-axis.weeks[0].from,7);assert.equal(axis.years[0].label,'2026년');assert.equal(axis.years[1].label,'2027년');assert(axis.weeks.at(-1).number>100);
assert.equal(axis.months[0].label,'2026년 12월');assert.equal(axis.months[0].days,4);assert.equal(axis.months[1].label,'2027년 1월');assert.equal(axis.months[1].days,31);assert.equal(axis.months.find(m=>m.label==='2028년 2월').days,29);assert.equal(axis.months.reduce((n,m)=>n+m.days,0),axis.dayCount);
assert.equal(groups[2].rows[0].periods.filter(x=>x.kind==='actual').length,0);assert.equal(groups[1].rows[0].events.filter(x=>x.kind==='actual').length,1);assert.equal(JSON.stringify(p),before);
assert.throws(()=>A.processMap.validate({name:'테스트',plannedStart:'2027-02-02',plannedEnd:'2027-01-01'}));assert.throws(()=>A.processMap.validate({name:'테스트',actualEnd:'2027-01-01'}));
assert.equal(A.processMap.validate({name:'테스트',plannedStart:'',plannedEnd:'',actualStart:'',actualEnd:''}).name,'테스트');
const dated={id:'four-dates',name:'인허가',plannedApplication:'2026-05-01',expected:'2026-08-31',
 application:'2026-05-03',approval:'2026-08-31',supplement:'2024-01-01',rounds:[{kind:'review',date:'2034-01-01'}],
 actionItems:[{date:'2040-12-31',title:'협의 의견'}]};
const permitSchedule=fields=>A.processMap.groups({permits:[{...dated,...fields}]})[0].rows[0];
const projected=permitSchedule({});
assert.deepEqual(Array.from(projected.events,e=>e.date),['2026-05-01','2026-08-31','2026-05-03','2026-08-31']);
const projectedAxis=A.processMap.axisFor([projected],'month');
assert.equal(projectedAxis.months[0].key,'2026-05');
assert.equal(projectedAxis.months.at(-1).key,'2026-08');
assert.deepEqual(Array.from(permitSchedule({application:'',approval:''}).events,e=>e.kind),['planned','planned']);
assert.deepEqual(Array.from(permitSchedule({plannedApplication:'',expected:'',application:'',approval:'2026-09-10'}).events,e=>e.label),['실제 승인일']);
assert.equal(permitSchedule({application:'2026-08-31'}).periods.filter(span=>span.kind==='actual').length,1);
assert.equal(permitSchedule({plannedApplication:'',expected:'',application:'',approval:''}).events.length,0);
console.log('PASS process map groups / cumulative week / year boundary / planned-actual / no fabricated actual / immutable projection / invalid date order / empty dates');
A.current=()=>p;A.permitViews={canEdit:()=>true};A.transaction=fn=>fn();A.audit=()=>{};A.clone=x=>JSON.parse(JSON.stringify(x));A.uid=()=> 'new-schedule';
const record=p.processScheduleItems[0];A.processMap.saveItem('P','d',JSON.stringify(record),{name:'설계 변경',plannedStart:'2026-12-28',plannedEnd:'2027-02-01'});
assert.equal(A.processMap.groups(p)[1].rows[0].periods[0].to,'2027-02-01');
assert.throws(()=>A.processMap.saveItem('other','d',JSON.stringify(record),{name:'오류'}));assert.throws(()=>A.processMap.saveItem('P','missing','{}',{name:'오류'}));
assert.throws(()=>A.processMap.saveItem('P','d','{}',{name:'오류'}));
const newRow=A.processMap.saveNew('P','design',{name:'검토',plannedStart:'2027-02-02',plannedEnd:'2027-02-03'});assert.equal(A.processMap.groups(p)[1].rows.length,2);
A.processMap.saveItem('P',newRow.id,JSON.stringify(newRow),{name:newRow.name,deletedAt:'2026-11-25'});assert.equal(A.processMap.groups(p)[1].rows.length,1);
A.permitViews.canEdit=()=>false;assert.throws(()=>A.processMap.saveNew('P','design',{name:'권한없음'}));
console.log('PASS table source edit/create/delete reflected in graph; missing/stale target, project isolation and readonly guards');

const orderFixture={id:'order',processScheduleItems:[
 {id:'design-a',group:'design',name:'기본설계'},{id:'construction-a',group:'construction',name:'착수'},
 {id:'design-b',group:'design',name:'실시설계'},{id:'design-new',group:'design',name:'새 일정'}
],processScheduleOrder:{design:['design-b','missing','design-a']}};
const detailOnly={processScheduleItems:[{id:'work-only',group:'construction',plannedStart:'2029-02-01',plannedEnd:'2029-04-30'}]};
const detailGroups=A.processMap.groups(detailOnly,'design-construction');
assert.equal(detailGroups[1].rows[0].events.length,0,'missing official dates stay empty');
assert.equal(detailGroups[1].rows[0].periods.length,0);
assert.equal(A.processMap.axisForGroups(detailGroups,'month').months.at(-1).key,'2029-04');
const orderedSource=JSON.stringify(orderFixture.processScheduleItems);
const reordered=A.processMap.groups(orderFixture);
assert.deepEqual(Array.from(reordered[1].rows,row=>row.id),['design-b','design-a','design-new']);
assert.deepEqual(Array.from(reordered[2].rows,row=>row.id),['project-construction','construction-a']);
assert.equal(JSON.stringify(orderFixture.processScheduleItems),orderedSource);

const orderProject={construction:{plannedStart:'2027-03-31'},processScheduleItems:[
 {id:'shell',group:'construction',plannedStart:'2027-04-01'},
 {id:'estimate',group:'construction',plannedStart:'2026-12-01'}
],processScheduleOrder:{construction:['estimate','shell']}};
const mapOrder=()=>Array.from(A.processMap.groups(orderProject)[2].rows,row=>row.id);
assert.deepEqual(mapOrder(),['estimate','project-construction','shell']);
orderProject.processScheduleOrder.construction=['shell','estimate','project-construction'];
assert.deepEqual(mapOrder(),['shell','estimate','project-construction']);

// Schedule details remain readable without edit permission.
const opened=[];
A.current=()=>orderProject;
A.esc=String;A.table=()=>'';A.modal=()=>{};
A.processRecords={open:(project,row)=>opened.push(row.id)};
A.permitViews.canEdit=()=>false;
handlers.get('process-item-open')({dataset:{id:'estimate'}});
assert.deepEqual(opened,['estimate']);

// Both list and map enter the same detail; only new schedules need a separate form.
assert.equal(handlers.has('process-item-edit'),false);
let registered;
A.current=()=>p;
A.permitViews.canEdit=()=>true;
A.table=(head,rows)=>rows.flat().join(' ');
A.field=(key,label)=>label;
A.form=(title,html)=>{registered={title,html};};
handlers.get('process-item-add')({dataset:{group:'design'}});
assert.equal(registered.title,'공정 일정 등록');
for(const label of ['담당자','계획시작일','실제시작일','계획완료일','실제완료일'])assert.ok(registered.html.includes(label));


// A cell saves only its own value even if the user has added a progress record.
A.ui.projectId=p.id;
A.editable=field=>field;
const row=p.processScheduleItems.find(item=>item.id==='d');
const inline=inlineHandlers.get('processScheduleField');
assert.equal(typeof inline,'function');
const edit=field=>{
 const descriptor=A.processMap.scheduleField(p,row,field);
 return value=>inline({project:p,id:row.id,field,value,capabilityBasis:descriptor.capabilityBasis});
};
const setDate=edit('plannedStart');
row.progressRecords=[{id:'one',content:'공정 회의 내용'}];
setDate('2026-12-27');
assert.equal(row.plannedStart,'2026-12-27');
assert.deepEqual(row.progressRecords,[{id:'one',content:'공정 회의 내용'}]);
const changed=edit('plannedStart');
row.plannedStart='2026-12-26';
assert.throws(()=>changed('2026-12-25'));
assert.equal(row.plannedStart,'2026-12-26');
const removed=edit('status');
row.deletedAt='2026-12-01';
assert.throws(()=>removed('완료'));
delete row.deletedAt;
const readOnly=edit('name');
A.permitViews.canEdit=()=>false;
assert.throws(()=>readOnly('변경'));
assert.equal(row.name,'설계 변경');
console.log('PASS LOCAL-UI-377 direct edit, progress preservation, conflict, deletion and permission guards');

// Existing notes, including multiline content, have their own edit boundary.
A.permitViews.canEdit=()=>true;
row.detail='검토 전';
const note=edit('detail');
row.progressRecords.push({id:'two',content:'후속 조치',actions:[{id:'action'}]});
const beforeNote=A.clone(row);
const updated='도면 확인\n두 번째 의견';
note(updated);
assert.deepEqual(row,{...beforeNote,detail:updated});
assert.throws(()=>note('이전 창에서 입력한 값'));
edit('detail')('');
const cleared=edit('detail');
delete row.detail;
assert.throws(()=>cleared('대상이 사라진 메모'));

const groupField=A.processMap.scheduleField(p,row,'group');
assert.equal(groupField.type,'select');
assert.equal(groupField.value,'design');
assert.equal(groupField.display,'설계');
assert.deepEqual(A.clone(groupField.options),[{value:'design',label:'설계'},{value:'construction',label:'시공'}]);
p.processScheduleItems.push({id:'design-remain',group:'design',name:'실시설계 완료'});
p.processScheduleOrder={design:['d','design-remain'],construction:['c','project-construction'],permits:['permit']};
const saveGroup=edit('group'),initialGroupState=JSON.stringify(p);
assert.throws(()=>saveGroup('permits'));
A.permitViews.canEdit=()=>false;
assert.throws(()=>saveGroup('construction'));
assert.equal(A.processMap.scheduleField(p,row,'group').editScope,'record');
A.permitViews.canEdit=()=>true;
assert.equal(JSON.stringify(p),initialGroupState);
const rowBeforeMove=A.clone(row);
saveGroup('construction');
const groupIds=(project,key)=>Array.from(A.processMap.groups(project).find(group=>group.key===key).rows,entry=>entry.id);
assert.deepEqual(row,{...rowBeforeMove,group:'construction'});
assert.deepEqual(groupIds(p,'design'),['design-remain']);
assert.deepEqual(groupIds(A.clone(p),'construction'),['c','project-construction','d']);
assert.deepEqual(p.processScheduleOrder.permits,['permit']);
assert.deepEqual(Array.from(p.processScheduleOrder.design),['design-remain']);
assert.throws(()=>saveGroup('design'));
edit('group')('design');
assert.deepEqual(groupIds(p,'construction'),['c','project-construction']);
assert.deepEqual(groupIds(p,'design'),['design-remain','d']);
assert.deepEqual(row,rowBeforeMove);
assert.throws(()=>inline({project:p,id:'project-construction',field:'group',value:'design',capabilityBasis:{group:'construction',value:'construction'}}));

const estimate={id:'estimate-before',group:'construction',name:'착공 전 견적',plannedStart:'2026-11-01'};
p.processScheduleItems.push(estimate);
p.processScheduleOrder.construction=['estimate-before','c'];
assert.deepEqual(groupIds(p,'construction'),['estimate-before','project-construction','c']);
const beforeReorder=edit('group');
p.processScheduleOrder.design=['d','design-remain'];
row.progressRecords[1].actions.push({id:'concurrent-action'});
beforeReorder('construction');
assert.deepEqual(groupIds(A.clone(p),'construction'),['estimate-before','project-construction','c','d']);
assert.equal(row.progressRecords[1].actions.at(-1).id,'concurrent-action');
const afterMoveGroups=A.processMap.groups(p,'design-construction');
assert(afterMoveGroups[0].rows.every(child=>child.periods.length===0));
assert.equal(afterMoveGroups[1].rows.find(child=>child.id==='d').periods[0].from,row.plannedStart);
console.log('PASS LOCAL-UI-381 group options, reassignment and stable manual order, record contents, access and conflict checks');
