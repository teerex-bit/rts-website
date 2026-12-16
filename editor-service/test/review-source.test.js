const test=require('node:test'),assert=require('node:assert/strict');
const {readCurrentPage,resolveNumber,resolveEdit,pathForRoute}=require('../src/review-source');
const head='a'.repeat(40), html='<main><section aria-labelledby="heading"><h1 id="heading">Pay Attention</h1><p>First paragraph.</p></section></main>';
test('historic page numbers are not reassigned',()=>{
 assert.equal(resolveNumber(2).available,false);assert.equal(resolveNumber(3).route,'/awaken/lesson-1/');
 assert.equal(resolveNumber(1).locked,true);assert.equal(resolveNumber(38).locked,true);
 assert.throws(()=>resolveNumber('3'),/INVALID_PAGE_NUMBER/);
});
test('read current route using exact static source, returns real text and current field identity',async()=>{
 const calls=[],repo={readReviewFile:async path=>{calls.push(path);return {head,html};}};
 const p=await readCurrentPage(repo,{pageNumber:3},undefined,true);
 assert.deepEqual(calls,['public/awaken/lesson-1/index.html']);assert.equal(p.sourceCommit,head);
 assert.equal(p.fields[0].value,'Pay Attention');assert.equal(p.fields[0].writable,true);
 assert.equal((await readCurrentPage(repo,{route:'/music/'})).fields[0].writable,false);
});
test('route mismatches and protected routes fail closed',async()=>{
 const repo={readReviewFile:async()=>assert.fail('must not read')};
 for(const route of ['/','/conversations/','/formation/'])assert.equal((await readCurrentPage(repo,{route})).locked,true);
 assert.equal((await readCurrentPage(repo,{pageNumber:2})).available,false);
 assert.throws(()=>resolveEdit({pageNumber:3,route:'/music/'}),/PAGE_ROUTE_MISMATCH/);
 assert.throws(()=>resolveEdit({pageNumber:0,route:'/formation/'}),/LOCKED_PAGE/);
 assert.throws(()=>resolveEdit({pageNumber:38,route:'/music/'}),/LOCKED_PAGE/);
 assert.throws(()=>pathForRoute('/../secret/'),/UNKNOWN_REVIEW_ROUTE/);
});
