const test=require('node:test'),assert=require('node:assert/strict');
const {publicFields,prepareEdit}=require('../src/static-fields');
const {createStaticEditor}=require('../src/static-changes');
const route='/awaken/lesson-1/',owner='owner',secret='test-only-secret-at-least-32-characters';
const original='<!doctype html><html><body><header><h1 id="not-main">Header</h1></header><main><section aria-labelledby="page-title"><h1 id="page-title">Pay<br>Attention</h1><h2 id="practice-title">A practice</h2><p>Some text &amp; more.</p><a href="/join/">Join</a><img src="/assets/example.webp" alt="Example image"><p><em>Keep formatting</em></p></section></main></body></html>';
const field=publicFields(original).find(f=>f.fieldId==='practice-title');
const edit={pageNumber:3,route,sectionId:field.sectionId,fieldId:field.fieldId,kind:'text',value:'A changed practice <test> & more'};
function fixture(){
 let html=original,head='a'.repeat(40),writes=0;
 const repo={readReviewFile:async p=>{assert.equal(p,'public/awaken/lesson-1/index.html');return{head,html};},
 commitStaticReviewFile:async(parent,p,next)=>{assert.equal(parent,head);assert.equal(p,'public/awaken/lesson-1/index.html');html=next;head='b'.repeat(40);writes++;return {state:'saved',commitSha:head};}};
 return {editor:createStaticEditor({repo,secret,owner,now:()=>1000}),writes:()=>writes,html:()=>html,bump:()=>{head='c'.repeat(40);}};
}
test('inspect real body fields, protect formatting and header',()=>{
 const fields=publicFields(original);assert.equal(fields.some(f=>f.fieldId==='not-main'),false);
 assert.equal(fields.find(f=>f.fieldId==='page-title').writable,false);
 assert.equal(fields.find(f=>f.value==='Keep formatting').writable,false);
 assert.ok(fields.some(f=>f.kind==='text'&&f.value==='Some text & more.'&&f.writable));
 assert.ok(fields.some(f=>f.kind==='link'&&f.value==='/join/'&&f.writable));
 assert.ok(fields.some(f=>f.kind==='alt'&&f.value==='Example image'&&f.writable));
});
test('preview does not write; exact signed approval changes precisely one text range',async()=>{
 const f=fixture(),p=await f.editor.preview(edit,owner);
 assert.equal(f.writes(),0);assert.equal(p.before,'A practice');assert.equal(p.after,edit.value);
 const r=await f.editor.apply(p.changeToken,edit,owner);
 assert.equal(r.commitSha,'b'.repeat(40));assert.equal(f.writes(),1);
 assert.equal(f.html(),original.replace('>A practice<','>A changed practice &lt;test&gt; &amp; more<'));
 await assert.rejects(()=>f.editor.apply(p.changeToken,edit,owner),/STALE_CHANGE/);assert.equal(f.writes(),1);
});
test('deny mismatch, forged token, stale source, unauthorized user and locked route',async()=>{
 const f=fixture(),p=await f.editor.preview(edit,owner);
 await assert.rejects(()=>f.editor.apply(p.changeToken,{...edit,value:'Wrong'},owner),/MISMATCH_CHANGE/);
 await assert.rejects(()=>f.editor.apply(p.changeToken+'x',edit,owner),/INVALID_CHANGE/);
 await assert.rejects(()=>f.editor.preview(edit,'other'),/FORBIDDEN/);
 await assert.rejects(()=>f.editor.preview({...edit,pageNumber:1},owner),/LOCKED_PAGE/);
 await assert.rejects(()=>f.editor.preview({...edit,pageNumber:0,route:'/conversations/'},owner),/LOCKED_PAGE/);
 f.bump();await assert.rejects(()=>f.editor.apply(p.changeToken,edit,owner),/STALE_CHANGE/);
 assert.equal(f.writes(),0);
});
test('duplicate IDs and rich markup cannot be changed',()=>{
 const rich=publicFields(original).find(f=>f.fieldId==='page-title');
 assert.throws(()=>prepareEdit(original,{...rich,value:'Other'}),/FIELD_NOT_WRITABLE/);
 const dup=original.replace('</header>','<h2 id="practice-title">Duplicate</h2></header>');
 const duplicate=publicFields(dup).find(f=>f.value==='A practice');
 assert.equal(duplicate.writable,false);
});
test('link and alt are exact attributes and unsafe links are rejected',()=>{
 const a=publicFields(original).find(f=>f.kind==='link');
 const i=publicFields(original).find(f=>f.kind==='alt');
 assert.equal(prepareEdit(original,{...a,value:'/music/'}).html,original.replace('href="/join/"','href="/music/"'));
 assert.equal(prepareEdit(original,{...i,value:'New & "quoted" alt'}).html,original.replace('alt="Example image"','alt="New &amp; &quot;quoted&quot; alt"'));
 for(const value of ['javascript:alert(1)','//external.example','/walk/','/formation/?stage=walk','https://user:pass@example.com'])assert.throws(()=>prepareEdit(original,{...a,value}),/UNSAFE_LINK|FORBIDDEN_WALK_ROUTE/);
});
test('expired tokens fail without writing',async()=>{
 const f=fixture(),p=await f.editor.preview(edit,owner);
 const late=createStaticEditor({repo:{},secret,owner,now:()=>1_000_000});
 await assert.rejects(()=>late.apply(p.changeToken,edit,owner),/EXPIRED_CHANGE/);
});
