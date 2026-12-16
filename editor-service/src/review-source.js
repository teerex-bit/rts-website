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
// Read-only extraction using the runtime HTML parser; never interpret or execute
// scripts from the source. Only unique heading IDs inside <main> are returned.
async function collectHeadings(html, Rewriter = globalThis.HTMLRewriter) {
 if (typeof html !== 'string' || typeof Rewriter !== 'function')
  throw new Error('REVIEW_HTML_PARSER_UNAVAILABLE');
 const found=[], ids=new Map(), allIds=new Map();
 let current=null;
 const parser=new Rewriter()
  .on('[id]', {element(e){const id=e.getAttribute('id');allIds.set(id,(allIds.get(id)||0)+1);}});
 for(const tag of ['h1','h2','h3']) parser.on('main '+tag+'[id]', {
   element(e) {
    const id=e.getAttribute('id');
    if(!/^[a-zA-Z][a-zA-Z0-9_-]{0,127}$/.test(id))return;
    const field={fieldId:id,sectionId:'heading',kind:'text',tag:e.tagName,value:'',writable:false};
    found.push(field);ids.set(id,(ids.get(id)||0)+1);current=field;
    e.onEndTag(()=>{current=null;});
   },
   text(t){if(current)current.value+=t.text;}
  });
 for(const tag of ['h1','h2','h3'])parser.on('main '+tag+'[id] br',{element(){if(current)current.value+=' ';}});
 await parser.transform(new Response(html)).text();
 return found.filter(f=>ids.get(f.fieldId)===1 && allIds.get(f.fieldId)===1 && f.value.trim())
  .map(f=>({...f,value:f.value.replace(/\s+/g,' ').trim()}));
}
async function readCurrentPage(repo, args, extract=collectHeadings) {
 const keys=Object.keys(args||{});
 if(keys.length!==1 || !['pageNumber','route'].includes(keys[0]))throw new Error('INVALID_REVIEW_QUERY');
 const selected=keys[0]==='pageNumber'?resolveNumber(args.pageNumber):{route:args.route};
 if(selected.locked || selected.available===false)return selected;
 const path=pathForRoute(selected.route);
 if(PROTECTED_ROUTES.has(selected.route))return {...selected,locked:true};
 const {head,html}=await repo.readReviewFile(path);
 if(!/^[a-f0-9]{40}$/i.test(head))throw new Error('INVALID_REVIEW_COMMIT');
 const fields=await extract(html);
 return {...selected,available:fields.length>0,...(fields.length===0?{reason:'No unique heading IDs are registered in this static page.'}:{}),sourceCommit:head,reviewUrl:'https://review.reformingthesoul.com'+selected.route,
  fields,writeState:'disabled-pending-static-review-write-migration',
  note:'These values were read from current GitHub review source. They are not a confirmation that a deployment or saving pipeline is ready.'};
}
module.exports={CURRENT_ROUTES,LEGACY_ROUTES,PROTECTED_ROUTES,pathForRoute,resolveNumber,collectHeadings,readCurrentPage};
