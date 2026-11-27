import assert from 'node:assert/strict';
import {makeHarness} from './recovery-harness.mjs';

const fixture={
 id:'QA-A',name:'가상 사업',
 milestones:[
  {id:'start',name:'착공',planned:'2027-03-31',expected:'2027-03-31',status:'예정'},
  {id:'end',name:'준공',planned:'2030-03-31',expected:'2030-03-31',status:'예정'},
  {id:'permit',name:'인허가',planned:'2026-12-20',expected:'2026-12-20',status:'진행'},
  {id:'land',name:'부지',actual:'2025-06-26',status:'완료'}
 ],
 construction:{plannedStart:'2027-03-31',plannedCompletion:'2030-03-31'},
 permits:[{id:'P',name:'건축허가',expected:'2027-01-31',stage:'신청'}],
 landContracts:[{id:'C',name:'토지매매',contractDate:'2025-03-30'}],
 landPaymentSchedule:[{id:'L',contractId:'C',category:'잔금',plannedDate:'2025-06-25',actualDate:'2025-06-26',paid:true}],
 loans:[{id:'F',type:'본PF',institution:'가상 금융사',start:'2026-11-12'}],
 processScheduleItems:[{id:'D',name:'실시설계',group:'design',plannedEnd:'2027-04-01',status:'예정'}],
 sales:[{id:'S',category:'업무시설',start:'2027-06-01'}]
};
const h=makeHarness({seed:{projects:[fixture,{id:'QA-B',name:'다른 사업',permits:[{id:'X',name:'다른 사업 허가',expected:'2027-05-01'}]}]},modules:['core','recovery-views']});
const {A}=h,p=A.current(),raw=()=>JSON.stringify(p.milestones),list=()=>A.milestoneLinks.list(p),find=id=>list().find(row=>row.id===id);
const initial=raw();
assert.equal(find('start').linkedSource.kind,'start');
assert.equal(find('end').linkedSource.kind,'completion');
assert.equal(find('permit').linkedSource,null);
assert.equal(find('permit').expected,'2026-12-20');
assert.equal(raw(),initial);
const candidates=A.milestoneLinks.options(p);
assert.deepEqual(Array.from(candidates,s=>s.kind),['landContract','landPayment','loan','permit','design','sale']);
assert.equal(candidates.find(s=>s.kind==='landPayment').actual,'2025-06-26');
assert.equal(candidates.find(s=>s.kind==='loan').actual,'2026-11-12');
assert.equal(candidates.find(s=>s.kind==='sale').actual,'');
const permit=candidates.find(s=>s.kind==='permit');
A.scheduleEditor.begin(p,'permit');
A.scheduleEditor.mode(p,'link');
A.scheduleEditor.set(p,{sourceKey:permit.key});
assert.match(A.scheduleEditor.render(p),/2026\.12\.20/);
assert.match(A.scheduleEditor.render(p),/2027\.01\.31/);
A.scheduleEditor.cancel(p);
assert.equal(raw(),initial);
A.scheduleEditor.begin(p,'permit');
A.scheduleEditor.mode(p,'link');
A.scheduleEditor.set(p,{sourceKey:permit.key});
A.scheduleEditor.save(p);
assert.equal(p.milestones[2].expected,'2026-12-20');
assert.equal(find('permit').expected,'2027-01-31');
assert.equal(find('permit').linkedSource.id,'P');
assert.equal(A.milestoneLinks.next(p).id,'permit');
assert(!A.milestoneLinks.options(p).some(s=>s.key===permit.key));
A.transaction(()=>{p.construction.plannedStart='2027-04-28';p.construction.revisedCompletion='2030-04-30';});
assert.equal(find('start').expected,'2027-04-28');
assert.equal(find('end').expected,'2030-04-30');
const persisted=JSON.parse(h.storage.get(A.key));
const reopened=makeHarness({seed:{projects:[]},stored:{[A.key]:JSON.stringify(persisted)},modules:['core','recovery-views']}).A;
assert.equal(reopened.milestoneLinks.list(reopened.current()).find(x=>x.id==='start').expected,'2027-04-28');
A.transaction(()=>{p.permits[0].approval='2026-11-16';p.permits[0].stage='조건부 승인';});
assert.equal(find('permit').actual,'2026-11-16');
assert.equal(find('permit').status,'조건부 승인');
assert.notEqual(A.milestoneLinks.next(p).id,'permit');
p.permits[0].deletedAt='2026-12-01';
assert.equal(find('permit').status,'연결 확인 필요');
assert.equal(find('permit').expected,'');
A.milestones.remove(p,'permit');
assert.equal(p.permits.length,1);
assert.equal(find('permit'),undefined);
console.log('기존 날짜, 개별 선택, 원장 변경과 재접속, 삭제 분리 및 프로젝트 범위 통과');

// Stale candidates and project changes preserve the user's draft and existing records.
const loan=A.milestoneLinks.options(p).find(x=>x.kind==='loan');
A.scheduleEditor.begin(p);
A.scheduleEditor.mode(p,'link');
A.scheduleEditor.set(p,{sourceKey:loan.key,name:'본PF 약정'});
p.loans[0].start='2026-11-25';
const stale=raw();
assert.throws(()=>A.scheduleEditor.save(p),error=>!!error.fieldErrors?.sourceKey);
assert.equal(raw(),stale);
assert.equal(A.scheduleEditor.isDirty(p),true);
p.loans[0].start='2026-11-12';
A.ui.projectId='QA-B';
assert.throws(()=>A.scheduleEditor.save(A.current()));
assert.equal(raw(),stale);
A.ui.projectId=p.id;
A.scheduleEditor.cancel(p);

const ambiguous=structuredClone(fixture);
ambiguous.milestones.push({id:'second-start',name:'착공',expected:'2027-03-31'});
assert( A.milestoneLinks.list(ambiguous).filter(x=>x.name==='착공').every(x=>!x.linkedSource));
ambiguous.milestones.pop();
ambiguous.construction.plannedStart='2027-04-01';
assert.equal(A.milestoneLinks.list(ambiguous).find(x=>x.id==='start').linkedSource,null);

h.load('report-form');
const reportRows=project=>A.reportForm.createModel(project,'plan','2026-11-27').blocks.find(block=>block.id==='2').rows;
const originalReport=JSON.stringify(reportRows(fixture));
assert.match(originalReport,/2026\.12\.20/);
const converted=structuredClone(fixture);
Object.assign(converted.milestones[2],{
 name:'건축허가 승인',
 sourceRef:{kind:'permit',id:'P',reportLabel:'인허가'}
});
converted.milestones.unshift({id:'new',name:'인허가',sourceRef:{kind:'design',id:'D'}});
assert.equal(JSON.stringify(reportRows(converted)),originalReport);
console.log('오래된 후보·다른 프로젝트 저장 거부 및 기존 보고서 날짜 보존 통과');
