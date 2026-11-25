// LOCAL-UI-274: explicitly approved local dummy planning records only.
// Run manually against the local preview. Existing processScheduleItems is never replaced.
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

const origin=new URL(process.argv.find(value=>value.startsWith('--origin='))?.slice(9)||'http://127.0.0.1:4178');
if(origin.protocol!=='http:'||origin.hostname!=='127.0.0.1'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('127.0.0.1 로컬 작업실 주소만 사용할 수 있습니다.');
const endpoint=new URL('/api/workspace',origin);
const targets=new Map([
 ['TEST-20261016-A','office'],
 ['TEST-20261016-B','logistics'],
 ['TEST-20261016-C','mixed']
]);
const dayMs=86400000;
function day(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('기존 계획 착공·준공일을 확인해 주세요.');
 const time=Date.parse(value+'T00:00:00Z');
 if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==value)throw Error('기존 계획 날짜가 올바르지 않습니다.');
 return time/dayMs;
}
const date=value=>new Date(Math.round(value)*dayMs).toISOString().slice(0,10);
function monthsBefore(value,count){
 const d=new Date(day(value)*dayMs),target=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-count,1));
 const last=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
 target.setUTCDate(Math.min(d.getUTCDate(),last));return target.getTime()/dayMs;
}
function schedules(project,kind){
 const first=day(project.construction?.plannedStart),last=day(project.construction?.plannedCompletion);
 if(last<=first)throw Error(project.id+': 계획 준공일은 계획 착공일 이후여야 합니다.');
 const at=fraction=>Math.round(first+(last-first)*fraction);
 const row=(group,key,name,start,end,detail)=>({
  id:'local-process-274-'+project.id+'-'+group+'-'+key,group,name,
  plannedStart:date(start),plannedEnd:date(end),actualStart:'',actualEnd:'',status:'예정',detail
 });
 // These are approved planning examples, not observations of completed work.
 // Actual dates stay empty: aggregate actualStart does not establish phase-level actual dates.
 const designs={
  office:[['basic','기본설계·업무시설 평면 검토','업무시설 코어·임대구획과 저층부 상업시설 동선을 검토합니다.'],['detail','실시설계·도서 조정','건축·구조·외장 도서를 조정하고 공종별 간섭을 검토합니다.'],['services','기계·전기·소방 설계','업무시설 부하·공조·전력·방재 계획과 수직 샤프트를 조정합니다.'],['change','설계변경·현장 기술지원','시공 중 질의, 자재 변경과 임차구획 변경사항을 검토합니다.'],['interior','로비·공용부 인테리어 설계','로비·공용부·저층 상업시설의 마감과 안내 체계를 설계합니다.']],
  logistics:[['basic','물류 운영·기본설계','차량 회차·도크·램프·보관구획과 운영 동선을 검토합니다.'],['detail','물류센터 실시설계','적재하중·장스팬 구조와 바닥·도크 상세를 조정합니다.'],['services','물류 기계·전기·소방 설계','물류 운영 전력·환기·소방 구획과 설비 간섭을 검토합니다.'],['change','물류 설계변경·현장 기술지원','시공 상세와 입주사 물류설비 요구사항을 검토합니다.'],['interior','관리동·근로자 편의시설 설계','관리사무실·휴게실·공용부의 평면과 마감을 설계합니다.']],
  mixed:[['basic','복합시설 기본설계·동선 검토','업무·판매시설의 공용부와 차량·보행 동선을 조정합니다.'],['detail','복합시설 실시설계','용도별 건축·구조·외장 도서와 접속부 상세를 조정합니다.'],['services','복합시설 통합 설비설계','용도별 기계·전기·소방 용량과 통합 방재 계획을 검토합니다.'],['change','복합시설 설계변경·현장 기술지원','용도별 시공 상세·자재 변경과 운영 요구사항을 조정합니다.'],['interior','복합시설 공용부·상업공간 설계','공용 로비·판매시설·공용 동선의 인테리어를 설계합니다.']]
 };
 const designWindows=[
  [monthsBefore(project.construction.plannedStart,20),monthsBefore(project.construction.plannedStart,14)],
  [monthsBefore(project.construction.plannedStart,14),first],
  [monthsBefore(project.construction.plannedStart,12),first],
  [first,at(.8)],
  [monthsBefore(project.construction.plannedStart,3),at(.42)]
 ];
 const design=designs[kind].map(([key,name,detail],i)=>row('design',key,name,...designWindows[i],detail));
 const logistics=kind==='logistics';
 const works=[
  ['preparation',logistics?'부지 정리·가설공사':'기존 시설 철거·가설공사',0,.08,logistics?'작업구역·가설동선·안전시설을 정리하는 검토용 계획입니다.':'철거 대상 유무·범위 확인 후 적용하는 가상 계획이며 기존 시설 존재를 확정하지 않습니다.'],
  ['earth','토공·흙막이·기초공사',.05,.28,'굴착·흙막이와 기초공사의 단계별 작업을 계획합니다.'],
  ['structure',logistics?'기둥·보·슬래브 골조공사':'지하·지상 골조공사',.22,.67,'공종별 골조와 후속 작업 인계 일정을 계획합니다.'],
  ['envelope',logistics?'외장·지붕·도크 설치':'외장·창호·방수공사',.5,.83,logistics?'물류센터 외피·지붕과 차량 도크 설치를 계획합니다.':'외피 성능 확보를 위한 외장·창호·방수 작업을 계획합니다.'],
  ['services','기계·전기·소방 설비공사',.35,.9,'공종별 배관·배선·기기 설치와 통합 연계 작업을 계획합니다.'],
  ['finishes',logistics?'창고 바닥·관리동 마감공사':'내부 마감·공용부 조성',.68,.94,logistics?'창고 바닥과 관리동·근로자 편의공간 마감을 계획합니다.':'내부 마감과 공용 로비·부대시설 조성을 계획합니다.'],
  ['commissioning','종합 시운전·준공검사',.91,1,'설비 시운전·성능 확인·준공검사와 인계 준비를 계획합니다.']
 ];
 return [...design,...works.map(([key,name,start,end,detail])=>row('construction',key,name,at(start),at(end),detail))];
}
async function request(options={}){
 const response=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(30000),...options});
 if(response.status===409)throw Error('작업실 자료가 변경되어 저장하지 않았습니다. 최신 자료를 다시 읽어 실행해 주세요.');
 if(!response.ok)throw Error('로컬 작업실 응답 오류: '+response.status);
 return response.json();
}
const original=await request();
if(!original.workspaceId?.startsWith('design-preview-')||!Number.isSafeInteger(original.revision)||original.revision<0||!Array.isArray(original.state?.projects)||!original.state.sourceLoad)throw Error('로컬 작업실 저장 형식을 확인해 주세요.');
const state=structuredClone(original.state),added=[],skipped=[];
for(const [id,kind]of targets){
 const matches=state.projects.filter(project=>project.id===id);
 if(matches.length!==1||matches[0].deletedAt||matches[0].active===false)throw Error(id+': 승인된 활성 샘플 사업을 찾을 수 없습니다.');
 const project=matches[0];
 // Presence, including [] or null, belongs to the user and is never overwritten.
 if(Object.hasOwn(project,'processScheduleItems')){skipped.push(id);continue;}
 project.processScheduleItems=schedules(project,kind);added.push({projectId:id,count:project.processScheduleItems.length});
}
if(!added.length){console.log(JSON.stringify({added:0,skipped,revision:original.revision}));}
else{
 const restored=structuredClone(state);
 for(const {projectId}of added)delete restored.projects.find(project=>project.id===projectId).processScheduleItems;
 if(!isDeepStrictEqual(restored,original.state))throw Error('신규 공정일정 외 자료 변경이 감지되어 저장하지 않았습니다.');
 const requestId=randomUUID(),body=JSON.stringify({workspaceId:original.workspaceId,requestId,baseRevision:original.revision,state});
 if(Buffer.byteLength(body)>32*1024*1024)throw Error('로컬 저장 요청 크기를 초과했습니다.');
 const saved=await request({method:'PUT',headers:{Origin:origin.origin,'Content-Type':'application/json'},body});
 if(saved.workspaceId!==original.workspaceId||saved.requestId!==requestId||saved.revision!==original.revision+1||!isDeepStrictEqual(saved.state,state))throw Error('저장 응답이 요청과 다릅니다. 자동 재시도하지 않고 작업실 자료를 확인해 주세요.');
 console.log(JSON.stringify({added,skipped,revision:saved.revision}));
}
