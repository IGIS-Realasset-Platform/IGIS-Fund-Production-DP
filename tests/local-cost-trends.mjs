import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pageFor} from '../scripts/local-preview/page-routes.js';

assert.equal(pageFor('cost-ranges','trends').path,'market/benchmark/trends');
const {bindTrends,indexSeries,pointsByMonth,changes,windowPoints}=await import('../scripts/local-preview/cost-trends.js');
const {series}=JSON.parse(await readFile('deployment/review-data/market-reference.json','utf8'));
const active=indexSeries(series);
assert.deepEqual(active.map(s=>s.label),['건설','건물건설 및 건축보수','주거용건물','비주거용건물','토목건설']);
const source=active[3];
assert.equal(indexSeries([{...source,baseYear:2015},{...source,frequency:'년'},{...source,unit:'억원'}]).length,0);
const map=pointsByMonth(source);
assert.equal(map.size,321);
assert.equal(map.get('2026-07').value,137.36);
assert.equal(map.get('2026-09').status,'잠정');
assert.deepEqual(changes(map,'2026-09').map(n=>+n.toFixed(2)),[0.25,5.43,4.92]);
assert.deepEqual(changes(map,'2000-01'),[null,null,null]);
assert.deepEqual(changes(map,'2026-01').map(n=>+n.toFixed(2)),[0.51,1.56,0.51]);
for(const [months,count] of [[12,13],[36,37],[60,61],[0,321]]){
 const points=windowPoints(map,'2026-09',months);
 assert.equal(points.length,count);
 assert.equal(points.at(-1).period,'2026-09');
}
assert.equal(windowPoints(map,'2000-01',60).length,1);
const partial=pointsByMonth({points:[{period:'2026-01',value:108},{period:'2025-01',value:120},
  {period:'2025-12',value:null},{period:'2025-10',value:0},{period:'2025-11',value:111}]});
assert.deepEqual([...partial.keys()],['2025-01','2025-11','2026-01']);
assert.equal(windowPoints(partial,'2026-01',12).at(-2).value,null);
assert.deepEqual(changes(partial,'2026-01').map(x=>x===null?null:Math.round(x)),[null,-10,null]);
console.log('공사비 동향 5계열·기간·월 경계·비교 기준·누락 검사 통과');

const root={isConnected:true};
const denied={canUseGlobalReferences:()=>false};
await bindTrends(denied,{querySelector:()=>root});
assert.match(root.textContent,/권한/);
