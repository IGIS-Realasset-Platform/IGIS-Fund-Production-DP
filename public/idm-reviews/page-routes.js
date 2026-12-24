export const pageRoutes = [
 {path:'projects',view:'portfolio'},
 {path:'home',redirectTo:'projects'},
 {path:'overview',view:'overview',project:true},
 {path:'cost',view:'cost',tab:'overview',project:true},
 {path:'cost/detail',view:'cost',tab:'detail',project:true},
 {path:'cost/benchmark',view:'cost',tab:'benchmark',project:true},
 {path:'financing',view:'finance',tab:'loans',project:true},
 {path:'process',view:'permit',tab:'construction',project:true},
 {path:'process/land',view:'permit',tab:'land',project:true},
 {path:'process/permits',view:'permit',tab:'permits',layout:'list',project:true},
 {path:'process/permits/map',view:'permit',tab:'permits',layout:'map',project:true},
 {path:'process/permits/actions',view:'permit',tab:'permits',layout:'actions',project:true},
 {path:'process/design-construction',view:'permit',tab:'design-construction',project:true},
 {path:'process/sales',view:'permit',tab:'sales',project:true},
 {path:'process/registration',view:'permit',tab:'registration',project:true},
 {path:'documents',view:'document',project:true},
 {path:'reports',view:'report',project:true},
 {path:'market/overview',view:'market-overview'},
 {path:'market',view:'market'},
 {path:'market/benchmark',view:'cost-ranges',tab:'types'},
 {path:'market/benchmark/cases',view:'cost-ranges',tab:'cases'},
 {path:'market/benchmark/compare',view:'cost-ranges',tab:'compare'},
 {path:'market/benchmark/trends',view:'cost-ranges',tab:'trends'},
 {path:'market/benchmark/contractors',view:'cost-ranges',tab:'contractors'},
 {path:'partners',view:'company'},
 {path:'laws',view:'law',tab:'recent'},
 {path:'laws/catalog',view:'law',tab:'catalog'},
 {path:'laws/search',view:'law',tab:'search'},
 {path:'feed',view:'feed'},
 {path:'spec',view:'spec',tab:'design'},
 {path:'spec/menus',view:'spec',tab:'menus'},
 {path:'spec/handoff',view:'spec',tab:'handoff'},
 {path:'spec/history',view:'spec',tab:'history'},
 {path:'access',view:'settings',tab:'people'},
 {path:'access/organizations',view:'settings',tab:'organizations'},
 {path:'access/projects',view:'settings',tab:'projects'},
];

const byPath = new Map(pageRoutes.map(route => [route.path,route]));
const legacyScreens = {
 portfolio:'projects', overview:'overview', 'cost-overview':'cost', 'cost-detail':'cost/detail',
 'cost-benchmark':'cost/benchmark', land:'process/land', permits:'process/permits', finance:'financing', feed:'feed',
};

export function pageRouteAt(pathname) {
 return byPath.get(pathname.replace(/(^|\/)index\.html$/,'$1').replace(/^\/|\/$/g,''));
}

export function isProjectAssetId(value) {
 return typeof value==='string' && /^(?:TEST-20261016-[ABC]|IGIS-[A-Za-z0-9][A-Za-z0-9_-]{0,63})$/.test(value);
}

export function marketAssetId(value) {
 if(typeof value!=='string')return null;
 if(isProjectAssetId(value))return value;
 return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)?value.toLowerCase():null;
}

export function pageAt(url,base) {
 if(!url.pathname.startsWith(base.pathname))return null;
 const path=url.pathname.slice(base.pathname.length).replace(/(^|\/)index\.html$/,'$1');
 let route=pageRouteAt(path);
 if(!path){
  const screen=url.searchParams.get('screen');
  const legacy=Object.hasOwn(legacyScreens,screen)?legacyScreens[screen]:'';
  route=byPath.get(url.searchParams.get('page'))||byPath.get(legacy)||byPath.get('projects');
 }
 if(route?.redirectTo)route=byPath.get(route.redirectTo);
 if(route?.view==='market')return {route,projectId:'',assetId:marketAssetId(url.searchParams.get('asset'))};
 return route?{route,projectId:route.project?url.searchParams.get('project')||'':''}:null;
}

export function pageFor(view,tab,layout) {
 const routes=pageRoutes.filter(route=>route.view===view);
 return routes.find(route=>route.tab===tab&&(!route.layout||route.layout===layout))
  ||routes.find(route=>route.tab===tab)||routes[0];
}
