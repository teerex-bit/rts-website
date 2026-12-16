const test=require('node:test'),assert=require('node:assert/strict');
const {build}=require('esbuild'),{Miniflare}=require('miniflare');
const path=require('node:path');

test('real Cloudflare runtime parses source and validates exact preview/apply',async()=>{
 const root=path.resolve(__dirname,'../src');
 const src=`
 import fields from './static-fields.js';
 import changes from './static-changes.js';
 export default {async fetch(){
 const html='<main><section aria-labelledby="title"><h1 id="title">Pay<br>Attention</h1><p>Hello &amp; welcome.</p></section></main>';
 let current=html,head='a'.repeat(40),writes=0;
 const repo={readReviewFile:async()=>({head,html:current}),commitStaticReviewFile:async(parent,path,next)=>{if(parent!==head||path!=='public/awaken/lesson-1/index.html')throw Error('bad destination');current=next;head='b'.repeat(40);writes++;return {state:'saved',commitSha:head};}};
 const editor=changes.createStaticEditor({repo,secret:'runtime-test-only-secret-32-characters',owner:'test',now:()=>1000});
 const f=fields.publicFields(current).find(f=>f.value==='Hello & welcome.');
 const edit={pageNumber:3,route:'/awaken/lesson-1/',sectionId:f.sectionId,fieldId:f.fieldId,kind:f.kind,value:'Changed <safely>.'};
 const preview=await editor.preview(edit,'test');
 if(writes!==0)throw Error('preview wrote');
 const saved=await editor.apply(preview.changeToken,edit,'test');
 return Response.json({before:preview.before,after:preview.after,saved:saved.commitSha,writes,expected:current===html.replace('Hello &amp; welcome.','Changed &lt;safely&gt;.')});
 }};
 `;
 const bundled=await build({stdin:{contents:src,resolveDir:root,sourcefile:'runtime-test.js'},bundle:true,format:'esm',platform:'browser',external:['node:crypto'],banner:{js:"import * as nodeCrypto from 'node:crypto'; const require = name => { if(name==='node:crypto')return nodeCrypto; throw Error('unexpected require'); };"},write:false});
 const mf=new Miniflare({modules:true,script:bundled.outputFiles[0].text,compatibilityDate:'2026-05-03',compatibilityFlags:['nodejs_compat']});
 try{
  const r=await mf.dispatchFetch('http://localhost/');assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{before:'Hello & welcome.',after:'Changed <safely>.',saved:'b'.repeat(40),writes:1,expected:true});
 }finally{await mf.dispose();}
});
