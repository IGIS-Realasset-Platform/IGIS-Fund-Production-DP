import assert from 'node:assert/strict';
import {pageFor} from '../scripts/local-preview/page-routes.js';

assert.equal(pageFor('cost-ranges')?.path, 'market/benchmark', '공사비 벤치마크 독립 주소');
const {periods, types} = await import('../scripts/local-preview/cost-ranges-data.js');
assert.equal(periods.length,8);
assert.equal(Object.keys(types).length,16);
assert.deepEqual(periods.map(p=>Object.keys(p.costs).length), [13,13,13,14,14,14,14,13]);
assert.equal(periods[1].label,'2021년 상반기');
assert.equal(periods[2].label,'2021년 하반기');
assert.equal(periods[0].costs.dc,undefined);
assert.equal(periods[0].costs.officeHigh[1][0],6000);
const last=periods.at(-1);
assert.deepEqual(last.costs.officeHigh[1],[8400,9300,4610,5180,1380,1460,1230,1340,380,420,800,900]);
assert.deepEqual(last.costs.dc[1].slice(0,2),[13300,14700]);
assert.equal(last.costs.hotel4,undefined);
assert.match(last.costs.office[2],/10,000/);
assert.match(last.costs.cold[2],/30,000/);
assert.match(periods[0].costs.cold[2],/10,000/);
const reversed=[];
for (const p of periods) for (const [key,[,values]] of Object.entries(p.costs)){
 assert.ok(types[key]);
 assert.equal(values.length,2+2*p.trades.length);
 assert.ok(values.every(x=>Number.isFinite(x)&&x>=0));
 for(const offset of [0,1])
  assert.equal(values[offset],values.slice(2+offset).filter((_,i)=>i%2===0).reduce((s,v)=>s+v,0));
 for(let i=2;i<values.length;i+=2)if(values[i]>values[i+1])reversed.push([p.label,key,p.trades[i/2-1],values[i],values[i+1]]);
}
assert.deepEqual(reversed,[['2026년','apt','소방',250,240]]);
console.log('공사비 8개 시점, 16개 유형, 원본 총액·공종 일치 및 역전값 보존');
