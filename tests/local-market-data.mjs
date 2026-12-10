import assert from 'node:assert/strict';
import {normalizeMarketAssets} from '../scripts/local-preview/market-data.js';

const districts = [{
  key:'YBD', address_patterns:['여의도'], sort_order:1,
  membership_boundary:{bbox:[126.9,37.5,127,37.55], geometry:{type:'MultiPolygon',
    coordinates:[[[[126.9,37.5],[127,37.5],[127,37.55],[126.9,37.5]]]]}}
}];
const base = {name:'오피스',status:'operating',asset_category:'office',is_igis:false,
  standard_address:'서울특별시 영등포구 여의도동',latitude:37.52,longitude:126.92,completion_year:2020};
const buildings = [
  {...base,id:'t1',complex_id:'c',gross_area_m2:13000},
  {...base,id:'t2',complex_id:'c',gross_area_m2:12000},
  {...base,id:'small',gross_area_m2:30000},
  {...base,id:'logistics',is_igis:true,asset_category:'logistics',gross_area_m2:60000},
  {...base,id:'project',status:'development',is_igis:true,gross_area_m2:null,latitude:null}
];
const complexes=[{id:'c',name:'단지 전체',representative_building_id:'t2',gross_area_m2:50000}];
const developments=[{id:'before',building_id:'project',as_of:'2025-01',year:2029},
  {id:'latest',building_id:'project',as_of:'2026-01',year:2031}];
const source={buildings,complexes,developments,districts};
const result=normalizeMarketAssets(source);
assert.deepEqual(result.map(x=>x.id).sort(),['project','t2']);
const completed=result.find(x=>x.id==='t2');
assert.deepEqual([completed.name,completed.area,completed.year,completed.status,completed.district],
  ['단지 전체',50000,2020,'completed','YBD']);
const project=result.find(x=>x.id==='project');
assert.deepEqual([project.status,project.area,project.year,project.lat,project.lng],
  ['development',null,2031,null,null]);
const conflicting=[...developments,{id:'conflict',building_id:'project',as_of:'2026-01',year:2032}];
assert.equal(normalizeMarketAssets({...source,developments:conflicting}).find(x=>x.id==='project').year,null);
assert.throws(()=>normalizeMarketAssets({...source,buildings:[{...base,id:'unknown',status:'pending'}]}));
console.log('원본 단지·상태·면적·예정 연도·좌표 누락 검증 통과');
