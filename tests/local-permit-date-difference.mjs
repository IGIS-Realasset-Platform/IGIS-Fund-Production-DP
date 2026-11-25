import assert from 'node:assert/strict';
import {permitDateDifference as difference} from '../scripts/local-preview/permits.js';
for(const [plan,actual,expected] of [
 ['2025-08-01','2025-08-14',13],['2025-07-31','2025-07-29',-2],
 ['2025-12-22','2025-12-22',0],['2024-02-28','2024-03-01',2],
 ['2025-12-31','2026-01-01',1],['2026-03-07','2026-03-09',2],
 ['', '2026-01-01',null],['2026-01-01',null,null],
 ['2025-02-29','2025-03-01',null],['2026-02-30','2026-03-01',null],
 ['2026.01.01','2026-01-02',null]
])assert.equal(difference(plan,actual),expected,`${plan}/${actual}`);
console.log('일정 차이 11개 독립 기대값: 지연/단축/동일/빈값/윤년/연도/잘못된 날짜 통과');
