import assert from 'node:assert/strict';
import {makeHarness} from './recovery-harness.mjs';
const h=makeHarness({modules:['core','legal','permit-views','report-form','report'],seed:{
 projects:[{id:'P383',name:'격리 검수',basic:{},building:{},land:{},construction:{},projectDates:{},contracts:[],loans:[],sales:[],permits:[],cbs:[],reportSnapshots:[]}],
 entities:[],companies:[],auditEvents:[],notifications:[]
}});
const {A}=h;
for(const init of A.initializers)init(A.state);
const p=A.current();
p.entityId='E383';
A.state.entities.push({id:'E383',name:'검수 시행법인',status:'등록',professionalRecords:[{id:'person383',name:'검수 전문인력',employmentStatus:'재직'}]});
p.landParcels=[{id:'parcel383',name:'필지 이름',area:120,owner:'소유자',right:'소유권'}];
p.landContracts=[{id:'contract383',name:'토지 계약',seller:'매도자',parcelIds:['parcel383'],amount:100,contractDate:'2026-01-01',balanceDate:'2026-03-01'}];
p.landPaymentSchedule=[{id:'payment383',contractId:'contract383',category:'계약금',amount:100,fundingState:'미확정',plannedDate:'2026-01-01',paid:false}];
p.sales=[{id:'sale383',category:'상가 분양',unit:'호',total:10,completed:1,amount:0}];
p.construction={...p.construction,actualStart:'2026-01-01',plannedStart:'2026-01-01',plannedCompletion:'2028-12-31'};
p.progressHistory=[{id:'progress383',date:'2026-02-01',planned:10,actual:9,reason:'검토 근거'}];
const before=JSON.stringify(p);
const buttons=html=>[...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([,attributes,body])=>({attributes,text:body.replace(/<[^>]*>/g,'').trim()}));
function findButton(html,action,label){
 const button=buttons(html).find(b=>b.attributes.includes(`data-action="${action}"`)&&b.text===label);
 assert(button,`${action}는 ${label} 자체를 눌러 진입`);
 return Object.fromEntries([...button.attributes.matchAll(/data-([\w-]+)="([^"]*)"/g)].map(([,key,value])=>[key.replace(/-([a-z])/g,(_,s)=>s.toUpperCase()),value]));
}
function click(data){const button={dataset:data};for(const listener of h.listeners.click)listener({target:{closest:selector=>selector==='[data-action]'?button:null},preventDefault(){}});}
const land=A.permitViews.land(p),sales=A.permitViews.sales(p),construction=A.permitViews.designConstruction(p);
const targets=[['parcel','필지 이름'],['landContract','토지 계약'],['landPayment','계약금']].map(([type,label])=>({type,data:findButton(land,'legal-edit',label)}));
targets.push({type:'sale',data:findButton(sales,'legal-edit','상가 분양')});
assert(!buttons(land+sales).some(b=>b.attributes.includes('data-action="legal-edit"')&&b.text==='수정'));
assert.equal(buttons(land).filter(b=>b.attributes.includes('data-action="legal-delete"')).length,3);
for(const label of ['착공','준공'])findButton(construction,'construction-section-edit',label);
const schedule=construction.match(/<table[^>]*construction-schedule-table[^>]*>([\s\S]*?)<\/table>/)?.[1]||'';
assert(!buttons(schedule).some(b=>b.text==='수정'));assert(!schedule.includes('>수정</th>'));
findButton(construction,'construction-input-open','전체 입력·수정');
let form,modal;A.form=(title,fields,submit,label,options)=>{form={title,fields,submit,label,options};};A.modal=(title,body,footer)=>{modal={title,body,footer};};
for(const {type,data}of targets){form=null;click(data);assert(form,`${type} 기존 폼 연결`);assert(form.title.includes('수정'));}
assert.equal(JSON.stringify(p),before,'수정 폼 진입 자체는 원자료를 변경하지 않음');
click({action:'construction-detail'});assert(modal);const progress=findButton(modal.body,'progress-record-edit','2026-02-01');
form=null;click(progress);assert(form);assert(form.fields.includes('검토 근거'));
const stale=targets[0].data;A.ui.projectId='other';form=null;click(stale);assert.equal(form,null,'이전 사업의 항목명은 다른 사업에서 열지 않음');A.ui.projectId=p.id;
A.legal.permitCanEdit=()=>false;A.canEditProject=()=>false;
assert(!buttons(A.permitViews.land(p)+A.permitViews.sales(p)).some(b=>b.attributes.includes('data-action="legal-edit"')));
assert(!buttons(A.permitViews.designConstruction(p)).some(b=>b.attributes.includes('data-action="construction-section-edit"')));
for(const label of ['필지 이름','토지 계약','계약금','상가 분양'])assert((A.permitViews.land(p)+A.permitViews.sales(p)).includes(label));
const registration=A.legal.ui.registration(p);
assert(registration.includes('검수 시행법인'));assert(registration.includes('검수 전문인력'));
assert(!registration.includes('data-action="legal-professional-edit"'));
assert.equal(JSON.stringify(p),before);
console.log('PASS LOCAL-UI-383 land/sale names, phase labels, history date, original forms, delete/section retention, readonly/project context and data preservation');
