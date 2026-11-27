import assert from 'node:assert/strict';
import {makeHarness} from './recovery-harness.mjs';

const fixture={
 id:'QA-A',name:'가상 사업',
 milestones:[
  {id:'start',name:'착공',planned:'2027-03-31',expected:'2027-03-31',status:'예정'},
  {id:'end',name:'준공',planned:'2030-03-31',expected:'2030-03-31',status:'예정'},
  {id:'permit',name:'인허가',planned:'2026-12-20',expected:'2026-12-20',status:'진행'},
  {id:'land',name:'부지',actual:'2025-06-26',status:'완료'},
  {id:'pf',name:'본PF',expected:'2027-01-31',status:'예정'}
 ],
 construction:{plannedStart:'2027-03-31',plannedCompletion:'2030-03-31'},
 permits:[{id:'P',name:'건축허가',expected:'2027-01-31',stage:'신청'}],
 landContracts:[{id:'C',name:'토지매매',contractDate:'2025-03-30'}],
 landPaymentSchedule:[{id:'L',contractId:'C',category:'잔금',plannedDate:'2025-06-25',actualDate:'2025-06-26',paid:true}],
 loans:[{id:'F',type:'본PF',institution:'가상 금융사',start:'2026-11-12'}],
 processScheduleItems:[{id:'D',name:'실시설계',group:'design',plannedEnd:'2027-04-01',status:'예정'}],
 sales:[{id:'S',category:'업무시설',start:'2027-06-01'}]
};
const h=makeHarness({seed:{projects:[fixture]},modules:['core','report-form','recovery-views']});
const {A}=h,p=A.current(),timeline=()=>A.recoveryViews.timeline(p);
assert.doesNotMatch(timeline(),/data-action="milestone-source-open"/,'개요 일정의 담당 메뉴 상세 연결 제거');
assert(!A.hasAction('milestone-mode'));
assert.equal(timeline().match(/data-action="milestone-actual-reference"/g)?.length,3,'세 개 일정에만 실제 기록 조회');
assert.match(timeline(),/2026-12-20/);
assert.match(timeline(),/2027-01-31/);
let reference;
A.modal=(title,body)=>{reference={title,body};};
const openReference=id=>{
 const button={dataset:{action:'milestone-actual-reference',projectId:p.id,id}};
 for(const click of h.listeners.click)click({target:{closest:()=>button},preventDefault(){}});
};
p.construction.actualStart='2027-03-02';
p.construction.actualCompletion='2030-04-07';
p.permits[0].application='2026-08-25';
openReference('start');
assert.equal(reference.title,'착공 실제 기록');
assert.match(reference.body,/2027\.03\.02/);
openReference('end');
assert.match(reference.body,/2030\.04\.07/);
openReference('permit');
assert.match(reference.body,/2026\.08\.25/);
assert.doesNotMatch(reference.body,/2027\.01\.31/);
const viewer=A.isSampleViewer;
A.isSampleViewer=()=>true;
assert.match(timeline(),/milestone-actual-reference/);
assert.doesNotMatch(timeline(),/milestone-edit/);
A.isSampleViewer=viewer;

const originalCalendar=timeline();
A.transaction(()=>{
 p.permits[0].expected='2026-12-01';
 p.construction.plannedStart='2027-05-06';
 p.landPaymentSchedule[0].actualDate='2025-07-07';
 p.loans[0].start='2026-11-17';
});
assert.equal(timeline(),originalCalendar);
assert.equal(A.recoveryViews.next(p).expected,'2026-12-20');

const owners=JSON.stringify([p.construction,p.permits,p.landPaymentSchedule,p.loans]);
A.scheduleEditor.begin(p,'pf');
const form=A.scheduleEditor.render(p);
assert.match(form,/name="expected"/);
assert.doesNotMatch(form,/sourceKey|기존 일정 연결|담당 메뉴 일정/);
A.scheduleEditor.set(p,{expected:'2027-02-01'});
A.scheduleEditor.cancel(p);
assert.match(timeline(),/2027-01-31/);
A.scheduleEditor.begin(p,'pf');
A.scheduleEditor.set(p,{expected:'2027-02-01'});
A.scheduleEditor.save(p);
assert.match(timeline(),/2027-02-01/);
assert.equal(JSON.stringify([p.construction,p.permits,p.landPaymentSchedule,p.loans]),owners);

A.scheduleEditor.begin(p);
A.scheduleEditor.set(p,{name:'투자심의',expected:'2026-12-05',status:'예정'});
const added=A.scheduleEditor.save(p);
assert.equal(A.recoveryViews.next(p).name,'투자심의');
assert.equal(added.planned,'2026-12-05');
assert.equal(A.milestones.move(p,added.id,-1),true);
A.milestones.remove(p,added.id);
assert.equal(A.recoveryViews.next(p).name,'인허가');
const report=A.reportForm.createModel(p,'plan','2026-11-27').blocks.find(block=>block.id==='2').rows;
assert.match(JSON.stringify(report),/2026\.12\.20/);
console.log('개요 직접 추가·수정·취소·순서·다음 일정·담당 메뉴 및 보고서 값 검증 통과');
