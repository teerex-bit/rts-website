'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {pathForRoute,resolveNumber,readCurrentPage,collectHeadings}=require('../src/review-source');
const head='a'.repeat(40);
test('historical numbers are not silently reassigned',()=>{
 assert.equal(resolveNumber(2).available,false);
 assert.equal(resolveNumber(3).route,'/awaken/lesson-1/');
 assert.equal(resolveNumber(1).locked,true);
 assert.equal(resolveNumber(38).locked,true);
 assert.throws(()=>resolveNumber('3'),/INVALID_PAGE_NUMBER/);
});
test('read current exact route, return source SHA and no write promise',async()=>{
 const calls=[];
 const repo={readReviewFile:async path=>{calls.push(path);return {head,html:'<main><h1 id="page-title">Pay Attention</h1></main>'};}};
 const extract=async(html)=>{assert.match(html,/Pay Attention/);return [{fieldId:'page-title',value:'Pay Attention',writable:false}];};
 const result=await readCurrentPage(repo,{pageNumber:3},extract);
 assert.deepEqual(calls,['public/awaken/lesson-1/index.html']);
 assert.equal(result.sourceCommit,head);
 assert.equal(result.fields[0].value,'Pay Attention');
 assert.equal(result.fields[0].writable,false);
 assert.match(result.writeState,/disabled/);
});
test('protected routes and retired number never read or write',async()=>{
 const repo={readReviewFile:async()=>assert.fail('must not read')};
 for(const route of ['/','/conversations/','/formation/'])assert.equal((await readCurrentPage(repo,{route})).locked,true);
 assert.equal((await readCurrentPage(repo,{pageNumber:2})).available,false);
 await assert.rejects(()=>readCurrentPage(repo,{route:'/../secret/'}),/UNKNOWN_REVIEW_ROUTE/);
 await assert.rejects(()=>readCurrentPage(repo,{route:'/music/',pageNumber:39}),/INVALID_REVIEW_QUERY/);
 assert.throws(()=>pathForRoute('/music/?x=1'),/UNKNOWN_REVIEW_ROUTE/);
});
test('missing source and malformed commit fail closed',async()=>{
 await assert.rejects(()=>readCurrentPage({readReviewFile:async()=>{throw Error('missing');}},{route:'/music/'}),/missing/);
 await assert.rejects(()=>readCurrentPage({readReviewFile:async()=>({head:'bad',html:''})},{route:'/music/'}),/INVALID_REVIEW_COMMIT/);
});
test('missing runtime HTML parser fails closed',async()=>{
 await assert.rejects(()=>collectHeadings('<main></main>',null),/PARSER_UNAVAILABLE/);
});

test('heading extractor concatenates chunks, preserves breaks and skips duplicate IDs',async()=>{
 class FakeRewriter {
  constructor(){this.handlers={};}
  on(selector,handler){this.handlers[selector]=handler;return this;}
  transform(response){
   const self=this;return {async text(){
    const a=self.handlers['[id]'], h=self.handlers['main h1[id]'], br=self.handlers['main h1[id] br'];
    let end;
    const element=id=>({tagName:'h1',getAttribute:()=>id,onEndTag:f=>{end=f;}});
    const e=element('page-title');a.element(e);h.element(e);h.text({text:'Pay'});br.element();h.text({text:'Attention'});end();
    const d=element('bad');a.element(d);h.element(d);h.text({text:'Duplicate'});end();a.element(d);
    return response.text();
   }};
  }
 }
 const result=await collectHeadings('<main></main>',FakeRewriter);
 assert.deepEqual(result.map(f=>[f.fieldId,f.value,f.writable]),[['page-title','Pay Attention',false]]);
});

test('pages without stable IDs are not advertised as available',async()=>{
 const result=await readCurrentPage({readReviewFile:async()=>({head,html:'<h1>Music</h1>'})},{route:'/music/'},async()=>[]);
 assert.equal(result.available,false);
 assert.deepEqual(result.fields,[]);
});
