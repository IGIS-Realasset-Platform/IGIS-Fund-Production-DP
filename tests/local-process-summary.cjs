const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A={on(){},today:'2026-11-25',ui:{}};
vm.runInNewContext(fs.readFileSync('src/process-map.js','utf8'),{App:A,document:{},window:{},Date,Intl,Set,Map,console});
assert.equal(typeof A.processMap.summary,'function','automatic summary must exist');
const p={id:'one',construction:{plannedStart:'2020-01-01',plannedCompletion:'2020-12-31',plannedProgress:25,actualProgress:12},permits:[
{id:'p1',stage:'완료',approval:'2026-11-01'},
{id:'p2',stage:'조건부 승인',approval:'2026-11-01',expected:'2026-11-20'},
{id:'p3',stage:'미신청',expected:'2026-11-25',plannedApplication:'2026-11-25'},
{id:'p4',stage:'해당 없음',expected:'2020-01-01'},
{id:'p5',stage:'',expected:'2020-01-01'},
{id:'p6',stage:'진행',expected:'invalid'},
{id:'p7',stage:'완료',approval:'2026-12-01'},
{id:'p8',stage:'미신청',expected:'2020-01-01',active:false}
],processScheduleItems:[
{id:'d1',group:'design',status:'완료'},
{id:'d2',group:'design',status:'진행 중',plannedEnd:'2026-11-24'},
{id:'d3',group:'design',status:'예정',plannedStart:'2026-12-01',plannedEnd:'2026-12-20'},
{id:'d4',group:'design',status:'예정'},
{id:'d5',group:'design',status:'완료',deletedAt:'x'},
{id:'c1',group:'construction',status:'진행 중',actualEnd:'2026-11-24'},
{id:'c2',group:'construction',status:'진행 중',plannedEnd:'2026-11-25'}]};
const before=JSON.stringify(p),s=A.processMap.summary(p,'2026-11-25'),[permit,design,work]=s.groups;
assert.equal(permit.total,6);assert.equal(permit.complete.length,1);assert.equal(permit.delayed.length,0,'실제 승인 기록이 있으면 승인 지연이 아님');assert.equal(permit.unknown.length,3);assert.equal(permit.next.id,'p3');assert.equal(permit.next.date,'2026-11-25');
assert.equal(design.total,4);assert.equal(design.complete.length,1);assert.equal(design.delayed.length,1);assert.equal(design.delayed[0].delayDays,1);assert.equal(design.unknown.length,1);assert.equal(design.next.id,'d3');
assert.equal(work.total,2,'construction summary must not double count');assert.equal(work.complete.length,1);assert.equal(work.delayed.length,0);
assert.equal(JSON.stringify(p),before);p.processScheduleItems[1].status='완료';assert.equal(A.processMap.summary(p,'2026-11-25').groups[1].delayed.length,0);assert.equal(p.construction.actualProgress,12);
assert.equal(A.processMap.summary({id:'empty'},'2026-11-25').groups.reduce((n,g)=>n+g.total,0),0);
assert.equal(A.processMap.summary(p,'2026-11-26').groups[2].delayed.length,1,'today boundary');
console.log('PASS summary: dates/status/missing/excluded/deleted/parent dedup/today/update/manual unchanged');

const agenda=A.processMap.summary({id:'agenda',construction:{plannedStart:'2026-11-28',plannedCompletion:'2030-12-31'},permits:[
 {id:'active-review',stage:'신청',plannedApplication:'2026-10-10',application:'2026-10-11',expected:'2027-01-31'},
 {id:'later-row',stage:'미신청',plannedApplication:'2027-02-01',expected:'2028-03-31'},
 {id:'other-row',stage:'미신청',plannedApplication:'2026-12-15',expected:'2029-03-31'}
],processScheduleItems:[
 {id:'later-listed-first',group:'design',status:'예정',plannedStart:'2027-02-01',plannedEnd:'2029-12-31'},
 {id:'earlier-listed-second',group:'design',status:'예정',plannedStart:'2026-12-21',plannedEnd:'2028-12-31'},
 {id:'construction-work',group:'construction',status:'예정',plannedStart:'2027-01-01',plannedEnd:'2027-03-01'}
]},'2026-12-03').groups;
assert.deepEqual(Array.from(agenda,row=>[row.next.id,row.next.date,row.next.event]),[
 ['other-row','2026-12-15','신청 예정'],['earlier-listed-second','2026-12-21','시작 예정'],['construction-work','2027-01-01','시작 예정']
]);
console.log('PASS next schedule compares actual individual dates, including start/finish, excluding the construction parent');

const elapsed = A.processMap.plannedElapsed;
const timeline = {
 permits:[
  {name:'건축 심의',plannedApplication:'2024-02-28',stage:'완료'},
  {name:'후속 인허가',plannedApplication:'2024-03-01'},
  {name:'제외',plannedApplication:'2024-01-01',handling:'해당 없음'},
  {name:'비활성',plannedApplication:'2023-12-01',active:false},
  {name:'삭제',plannedApplication:'2023-11-01',deletedAt:'2026-01-01'},
  {name:'실제만 등록',application:'2023-10-01'},
  {name:'잘못된 날짜',plannedApplication:'2024-02-30'}
 ],
 construction:{plannedCompletion:'2024-03-03',plannedProgress:30,actualProgress:15}
};
const saved = JSON.stringify(timeline);
const half = elapsed(timeline,'2024-03-01');
assert.equal(half.start,'2024-02-28');
assert.equal(half.startName,'건축 심의');
assert.equal(half.end,'2024-03-03');
assert.equal(half.elapsedDays,2);
assert.equal(half.totalDays,4);
assert.equal(half.rate,50,'count the leap day');
assert.equal(elapsed(timeline,'2024-02-27').rate,0);
assert.equal(elapsed(timeline,'2024-02-28').rate,0);
assert.equal(elapsed(timeline,'2024-03-03').rate,100);
assert.equal(elapsed(timeline,'2024-03-04').elapsedDays,4);
assert.equal(elapsed(timeline,'').rate,null);
assert.equal(elapsed({...timeline,permits:[]},'2024-03-01').rate,null);
assert.equal(elapsed({...timeline,construction:{}},'2024-03-01').rate,null);
assert.equal(elapsed({...timeline,construction:{plannedCompletion:'2024-02-28'}},'2024-03-01').rate,null);
assert.equal(elapsed({...timeline,construction:{plannedCompletion:'2024-02-27'}},'2024-03-01').rate,null);
const revised = elapsed({...timeline,construction:{...timeline.construction,revisedCompletion:'2024-03-07'}},'2024-03-01');
assert.equal(revised.rate,25);
assert.equal(revised.endLabel,'변경 준공예정일');
assert.equal(JSON.stringify(timeline),saved);
console.log('PASS planned schedule elapsed: date range, leap day, excluded rows, revision, boundaries, immutable inputs');

const dates={plannedApplication:'2026-11-01',expected:'2026-11-20'};
const milestones=[
 {id:'unfiled',stage:'미신청',...dates},
 {id:'awaiting',stage:'신청',...dates,expected:'2026-11-25',application:'2026-11-05'},
 {id:'overdue',stage:'신청',...dates,application:'2026-11-01'},
 {id:'approved',stage:'조건부 승인',...dates,application:'2026-11-04',approval:'2026-11-23'}
];
const overdue=A.processMap.summary({id:'delays',permits:milestones},'2026-11-25').groups[0].delayed;
assert.deepEqual(Array.from(overdue,x=>[x.id,x.delayStage,x.date,x.delayDays]),[
 ['unfiled','신청','2026-11-01',24],['overdue','승인','2026-11-20',5]
]);
