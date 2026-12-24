import assert from 'node:assert/strict';
import { pageFor } from '../scripts/local-preview/page-routes.js';
assert.equal(pageFor('cost-ranges','cases')?.path,'market/benchmark/cases','사례 탭 직접 주소');
assert.equal(pageFor('cost-ranges')?.path,'market/benchmark');
const {cases}=await import('../scripts/local-preview/cost-cases-data.js');
const {selectCases}=await import('../scripts/local-preview/cost-cases.js');
const filter=state=>selectCases(cases,state);
assert.equal(cases.length,105);
assert.equal(new Set(cases.map(c=>c.id)).size,105);
assert.equal(filter({kind:'오피스'}).length,40);
assert.equal(filter({kind:'물류'}).length,65);
assert.equal(filter({year:'2026'}).length,6);
assert.equal(filter({year:'미상'}).length,10);
assert.equal(filter({price:'있음'}).length,88);
assert.equal(filter({price:'없음'}).length,17);
assert.equal(filter({q:'원창동 394-'}).filter(r=>!r.name).length,3);
assert.deepEqual(filter({q:'정왕동2100-2'}).map(r=>r.amount),[1050,1062]);
assert.equal(filter({q:'이천 백사',kind:'물류'}).length,2);
assert.equal(filter({q:'우미 건설',year:'2025',kind:'오피스'})[0].date,'2025-12');
assert.equal(filter({q:'부림빌딩'})[0].date,'2025-01');
assert.equal(filter({q:'서리풀'})[0].amount,21977.29);
assert.equal(filter({q:'서리풀'})[0].area,181341);
for(const q of ['KORENER','초저리','시화 MTV FC']) assert.equal(filter({q})[0].rate,null);
const cap=filter({q:'캡스톤 관수동'})[0];
assert.equal(cap.amount,null);
assert.equal(cap.rate,796);
assert.ok(Math.abs(cap.reported-16486.66782)<.00001);
for(const row of cases) {
 if (row.amount!=null && row.area!=null) assert.ok(Math.abs(row.amount*10000/row.area-row.rate)<.001,row.id);
}
for(const [kind,area,sum] of [['오피스',1095052.26505,127328.41158],['물류',2106763.79061,71753.52558]]){
 const rows=filter({kind});
 assert.ok(Math.abs(rows.reduce((n,r)=>n+(r.reported??r.amount??0),0)-sum)<.00001);
 assert.ok(Math.abs(rows.reduce((n,r)=>n+(r.area??0),0)-area)<.00001);
}
for(const key of ['amount','area','date','rate'])for(const dir of [1,-1]){
 const rows=filter({key,dir});
 assert.equal(rows.at(-1)[key],null);
 for(let i=1;i<rows.length;i++){
  const a=rows[i-1][key],b=rows[i][key];
  if(b!=null)assert.ok(a!=null && (dir===1?a<=b:a>=b),key);
 }
}
console.log('사례 105행, 단가 88행, 원문 합계·예외·복합 검색·정렬 통과');
