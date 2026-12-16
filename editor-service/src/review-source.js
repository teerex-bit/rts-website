'use strict';
// Static review source contract. Historical numeric identities are retained only
// where the old page and the current route are demonstrably the same page.
const CURRENT_ROUTES = Object.freeze([
 '/', '/about/', '/awaken/lesson-1/', '/awaken/lesson-2/',
 '/become/fruit/', '/become/', '/become/live-with-god/',
 '/become/practice-forms-the-person/', '/become/whole-person/',
 '/coming-soon/', '/contact/', '/conversations/', '/doorway/',
 '/formation/', '/join/', '/join/useful/', '/music/', '/see-clearly/',
 '/see-clearly/integration/', '/see-clearly/lesson-2/', '/see-clearly/part-1/'
]);
const LEGACY_ROUTES = Object.freeze({
 3: '/awaken/lesson-1/', 7: '/see-clearly/', 18: '/become/',
 37: '/join/', 39: '/music/'
});
const PROTECTED_ROUTES = new Set(['/', '/formation/', '/conversations/']);
const LOCKED_NUMBERS = new Set([1, 38]);

function pathForRoute(route) {
 if (!CURRENT_ROUTES.includes(route)) throw new Error('UNKNOWN_REVIEW_ROUTE');
 return route === '/' ? 'public/index.html' : 'public' + route + 'index.html';
}
function resolveNumber(pageNumber) {
 if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 40)
  throw new Error('INVALID_PAGE_NUMBER');
 if (LOCKED_NUMBERS.has(pageNumber)) return {pageNumber, locked:true};
 if (!Object.hasOwn(LEGACY_ROUTES,pageNumber)) return {
  pageNumber, available:false, reason:'This historical page number has no confirmed equivalent in the current static review site. Choose a current route.',
  availableRoutes:CURRENT_ROUTES
 };
 return {pageNumber, route:LEGACY_ROUTES[pageNumber]};
}
function resolveEdit(args) {
 if(!args||!Number.isInteger(args.pageNumber))throw Error('INVALID_PAGE_NUMBER');
 if(args.pageNumber!==0){
  const selected=resolveNumber(args.pageNumber);
  if(selected.locked)throw Error('LOCKED_PAGE');
  if(!selected.route||selected.route!==args.route)throw Error('PAGE_ROUTE_MISMATCH');
 }
 const path=pathForRoute(args.route);
 if(PROTECTED_ROUTES.has(args.route))throw Error('LOCKED_PAGE');
 return path;
}
async function readCurrentPage(repo,args,extract=require('./static-fields').publicFields,writesEnabled=false){
 const keys=Object.keys(args||{});
 if(keys.length!==1||!['pageNumber','route'].includes(keys[0]))throw Error('INVALID_REVIEW_QUERY');
 const selected=keys[0]==='pageNumber'?resolveNumber(args.pageNumber):{route:args.route,pageNumber:0};
 if(selected.locked||selected.available===false)return selected;
 const path=pathForRoute(selected.route);
 if(PROTECTED_ROUTES.has(selected.route))return {...selected,locked:true};
 const {head,html}=await repo.readReviewFile(path);
 if(!/^[a-f0-9]{40}$/i.test(head))throw Error('INVALID_REVIEW_COMMIT');
 const fields=(await extract(html)).map(f=>({...f,writable:writesEnabled&&f.writable}));
 return {...selected,available:fields.length>0,...(fields.length===0?{reason:'No safe static fields found on this page.'}:{}),
  sourceCommit:head,reviewUrl:'https://review.reformingthesoul.com'+selected.route,fields,
  writeState:writesEnabled?'review-only-text-link-alt':'disabled',
  note:'Use the exact route, pageNumber, sectionId, fieldId and kind from this response. A pageNumber of 0 identifies an explicit route, not a historical numbered page. Never edit fields marked non-writable.'};
}
module.exports={CURRENT_ROUTES,LEGACY_ROUTES,PROTECTED_ROUTES,pathForRoute,resolveNumber,resolveEdit,readCurrentPage};
