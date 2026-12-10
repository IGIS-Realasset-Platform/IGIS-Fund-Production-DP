// Temporary directory and isolated listener; never uses the user's sample workspace.
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSampleState} from './support/local-design-fixture.mjs';
import {startPreview} from '../scripts/local-preview/server.mjs';
import {createSharedDirectoryReader} from '../scripts/local-preview/feed/shared-directory.mjs';
const dir=await mkdtemp(join(tmpdir(),'igis-preview-test-'));
let server;
try {
 await writeFile(join(dir,'original-workspace.json'), JSON.stringify(createSampleState()), {flag:'wx',mode:0o600});
 const envFile=join(dir,'iota.env');
 await writeFile(envFile,'VITE_SUPABASE_URL=https://fixture.supabase.co\nVITE_SUPABASE_ANON_KEY=test-key\n',{mode:0o600});
 const rows=[
  {company_name:'테스트 회사',contact_name:'담당자 1',role_category:'LP'},
  {company_name:'테스트 회사',contact_name:'담당자 2',role_category:'LP'},
 ];
 const offsets=[];
 const reader=createSharedDirectoryReader({envFile,request:async (url,options)=>{
  assert.equal(url.pathname,'/rest/v1/iota_stakeholder_master');
  assert.equal(options.method,'GET');
  assert.equal(url.searchParams.get('select'),'company_name,contact_name,role_category');
  assert.equal(url.searchParams.get('order'),'id.asc');
  const offset=Number(url.searchParams.get('offset'));
  offsets.push(offset);
  return new Response(JSON.stringify([{...rows[offset],email:'outside-scope@example.test'}]),{status:206,headers:{'Content-Range':`${offset}-${offset}/2`}});
 }});
 let directoryDown=false;
 const readStakeholders=()=>directoryDown?Promise.reject(Error('directory unavailable')):reader();
 let localMapAvailable=true;
 const start=async()=>{server=await startPreview({port:0,directory:dir,readStakeholders,isLocalWorkplaceAvailable:async()=>localMapAvailable});return 'http://127.0.0.1:'+server.address().port};
 let origin=await start();
 const get=async()=> (await fetch(origin+'/api/workspace')).json();
 const put=(data,from=origin)=>fetch(origin+'/api/workspace',{method:'PUT',headers:{origin:from,'content-type':'application/json'},body:JSON.stringify(data)});
 const initial=await get();
 assert.ok(initial.state.projects.length>=2);
 const board=await fetch(origin+'/work-feed/');
 assert.ok([200,503].includes(board.status),'the optional local board reports an explicit missing build');
 assert.match(await board.text(),/논의·협업 Feed/);
 assert.match(board.headers.get('content-security-policy'),/frame-ancestors 'self'/);
 assert.match((await fetch(origin+'/')).headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.equal((await fetch(origin+'/work-feed/',{headers:{origin:'https://example.test'}})).status,403);
 assert.equal((await fetch(origin+'/work-feed/seed.js')).status,404);
 const directoryUrl=origin+'/api/work-feed/stakeholders';
 assert.deepEqual(await (await fetch(directoryUrl)).json(),{stakeholders:rows,stale:false});
 assert.deepEqual(await (await fetch(directoryUrl)).json(),{stakeholders:rows,stale:false});
 assert.deepEqual(offsets,[0,1]);
 assert.equal((await fetch(directoryUrl+'?select=email')).status,400);
 assert.equal((await fetch(directoryUrl,{headers:{origin:'https://example.test'}})).status,403);
 assert.equal((await fetch(directoryUrl,{method:'POST'})).status,404);
 directoryDown=true;
 assert.equal((await fetch(directoryUrl)).status,503);
 directoryDown=false;
 const font=await fetch(origin+'/InterVariable.woff2');
 assert.equal(font.status,200);
 assert.equal(font.headers.get('content-type'),'font/woff2');
 assert.equal(Buffer.from(await font.arrayBuffer()).subarray(0,4).toString(),'wOF2');
 const captureUrl=origin+'/api/local-access-preview';
 assert.equal((await fetch(captureUrl)).status,404,'no member data is fabricated without a capture');
 const capture={people:[['테스트 이름','example@example.test','테스트 조직','가입 전',[],[]]],projects:['A']};
 await writeFile(join(dir,'access-screen-capture.json'),JSON.stringify(capture),{flag:'wx',mode:0o600});
 assert.deepEqual(await (await fetch(captureUrl)).json(),capture);
 assert.equal((await fetch(captureUrl,{method:'POST',headers:{origin}})).status,404);
 assert.equal((await fetch(origin+'/api/admin-settings')).status,404);
 const photoUrl=origin+'/local-account-photo.png';
 assert.equal((await fetch(photoUrl)).status,404);
 const photo=Buffer.from('89504e470d0a1a0a','hex');
 await writeFile(join(dir,'account-photo.png'),photo,{flag:'wx',mode:0o600});
 const photoResponse=await fetch(photoUrl);
 assert.equal(photoResponse.headers.get('content-type'),'image/png');
 assert.deepEqual(Buffer.from(await photoResponse.arrayBuffer()),photo);
 assert.equal((await fetch(photoUrl,{method:'POST',headers:{origin}})).status,404);
 const partners=origin+'/api/reference-data?kind=partners';
 assert.equal((await fetch(partners)).status,503,'an absent reference must not be presented as an empty company list');
 const company={companyKey:'source-company',fields:[{label:'업체명',value:'검사용 회사'}],officialComments:[{body:'기준자료 댓글'}],legacyOnlineComments:[{body:'보관 댓글'}]};
 const snapshot={version:'source-version',groups:[{key:'cak-rows',rows:[{companyKey:company.companyKey}]}],market:{series:[]}};
 await writeFile(join(dir,'partners-reference.json'),JSON.stringify({snapshot,companies:{[company.companyKey]:company}}),{flag:'wx',mode:0o600});
 assert.deepEqual(await (await fetch(partners)).json(),snapshot);
 const marketSeries={id:'official-construction-test',displayRole:'primary',points:[{period:'2026-09',value:123.45}]};
 const marketCheckedAt='2026-11-11T07:00:00Z';
 await writeFile(join(dir,'market-reference.json'),JSON.stringify({checkedAt:marketCheckedAt,series:[marketSeries]}),{flag:'wx',mode:0o600});
 const updatedReference=await (await fetch(partners)).json();
 assert.deepEqual(updatedReference,{...snapshot,market:{series:[{...marketSeries,checkedAt:marketCheckedAt}]}});
 assert.deepEqual(await (await fetch(partners+'&version=source-version&companyKey=source-company')).json(),{version:snapshot.version,company});
 assert.equal((await fetch(partners+'&version=other')).status,404);
 assert.equal((await fetch(partners+'&companyKey=missing')).status,404);
 assert.equal((await fetch(partners+'&kind=partners')).status,400);
 assert.equal((await fetch(partners,{method:'POST',headers:{origin}})).status,404);
 const comments=origin+'/api/partner-comments';
 assert.deepEqual((await (await fetch(comments+'?mode=summary')).json()).summaries,[{companyKey:company.companyKey,totalCount:2,onlineCount:0,recent31day:false}]);
 const archived=await (await fetch(comments+'?companyKey=source-company&limit=50')).json();
 assert.deepEqual(archived.seedComments,company.officialComments);
 assert.deepEqual(archived.legacyOnlineComments,company.legacyOnlineComments);
 assert.equal((await fetch(comments,{method:'POST',headers:{origin}})).status,404);
 assert.deepEqual(await get(),initial);
 const html=await fetch(origin);
 assert.match(html.headers.get('Content-Security-Policy'),/connect-src 'self'/);
 assert.doesNotMatch(html.headers.get('Content-Security-Policy'),/supabase|naver|pstatic/);
 const frameSources=html.headers.get('Content-Security-Policy').match(/frame-src ([^;]+)/)?.[1].split(' ');
 assert.deepEqual(new Set(frameSources),new Set(["'self'",'blob:','https://this8369.github.io/workplace-seoul/','http://127.0.0.1:5173']));
 const mapEntry=origin+'/workplace-map/?status=development&embed=project-map';
 for(const [available,destination] of [
  [true,'http://127.0.0.1:5173/?status=development&embed=project-map'],
  [false,'https://this8369.github.io/workplace-seoul/?status=development&embed=project-map'],
 ]){
  localMapAvailable=available;
  const redirect=await fetch(mapEntry,{redirect:'manual'});
  assert.equal(redirect.status,302);
  assert.equal(redirect.headers.get('location'),destination);
 }
 assert.equal((await fetch(origin+'/workplace-market/')).status,404);
 const page=await html.text();
 assert.match(page,/로컬 디자인 작업실/);
 assert.doesNotMatch(page, /id="studio-tools"|class="studio-bar"/);
 assert.ok(page.endsWith('<script type="module" src="/studio.js"></script></body></html>'));
 const data={baseRevision:initial.revision,requestId:'preview-test-001',workspaceId:initial.workspaceId,state:initial.state};
 data.state.projects[0].name='저장 확인용 프로젝트';
 assert.equal((await put(data,'https://example.org')).status,403);
 assert.equal((await put({...data,workspaceId:'design-preview'})).status,422);
 const foreignHost=await new Promise((ok,fail)=>http.get(origin,{headers:{host:'foreign.example'}},res=>{res.resume();ok(res.statusCode)}).on('error',fail));
 assert.equal(foreignHost,403);
 assert.equal((await fetch(origin+'/api/maintenance',{method:'POST',headers:{origin}})).ok,false);
 assert.equal((await put(data)).status,200);
 assert.equal((await put({...data,requestId:'preview-stale'})).status,409);
 await new Promise(resolve=>server.close(resolve)); origin=await start();
 assert.equal((await get()).state.projects[0].name,'저장 확인용 프로젝트');
 console.log('PASS: 샘플, 로컬 한정, 저장 충돌, 재시작 후 보존');
} finally {
 if(server?.listening)await new Promise(resolve=>server.close(resolve));
 await rm(dir,{recursive:true,force:true});
}
