const test=require('node:test');
const assert=require('node:assert/strict');
const {generateKeyPairSync}=require('node:crypto');
const {createRepository}=require('../src/github');
test('GitHub writes only the override document on review using non-force update',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const calls=[];
 const replies=[{id:9},{token:'test-token',expires_at:'2099-01-01T00:00:00Z'},{tree:{sha:'base-tree'}},{sha:'new-tree'},{sha:'new-commit'},{}];
 const repo=createRepository({appId:4864592,privateKey,fetcher:async(url,options)=>{
  calls.push({url,method:options.method,body:options.body&&JSON.parse(options.body)});
  return Response.json(replies.shift());
 }});
 assert.equal(await repo.commit('a'.repeat(40),{version:1,overrides:[]}),'new-commit');
 assert.deepEqual(calls[1].body,{repositories:['rts-website'],permissions:{contents:'write',actions:'read'}});
 assert.equal(calls[3].body.tree.length,1);
 assert.equal(calls[3].body.tree[0].path,'src/editor/overrides.json');
 assert.equal(calls[5].url,'https://api.github.com/repos/teerex-bit/rts-website/git/refs/heads/review');
 assert.deepEqual(calls[5].body,{sha:'new-commit',force:false});
});

test('read-only recovery token requests contents read and rejects writes',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const calls=[],head='a'.repeat(40);
 const replies=[{id:9},{token:'test-token',expires_at:'2099-01-01T00:00:00Z'},{object:{sha:head}},{encoding:'base64',content:Buffer.from('<main><h1 id="page-title">Pay Attention</h1></main>').toString('base64')}];
 const repo=createRepository({appId:4864592,privateKey,readOnly:true,fetcher:async(url,options)=>{
  calls.push({url,method:options.method,body:options.body&&JSON.parse(options.body)});return Response.json(replies.shift());
 }});
 const result=await repo.readReviewFile('public/awaken/lesson-1/index.html');
 assert.equal(result.head,head);assert.match(result.html,/Pay Attention/);
 assert.deepEqual(calls[1].body.permissions,{contents:'read'});
 assert.match(calls[2].url,/git\/ref\/heads\/review$/);
 assert.match(calls[3].url,new RegExp('public/awaken/lesson-1/index.html\\?ref='+head+'$'));
 await assert.rejects(()=>repo.commit(head,{version:1,overrides:[]}),/WRITES_DISABLED/);
 await assert.rejects(()=>repo.readReviewFile('../secret'),/UNKNOWN_REVIEW_FILE/);
 assert.equal(calls.length,4);
});

test('static save stages one approved file and promotes only after genuine Actions validation',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const calls=[],head='a'.repeat(40),candidate='b'.repeat(40),path='public/awaken/lesson-1/index.html',html='<main>approved</main>',id='12345678-1234-1234-1234-123456789abc',branch='editor-candidate/'+id;
 let promoted=false,staged=false,validation=false;
 const repo=createRepository({appId:4864592,privateKey,fetcher:async(url,options)=>{
  const body=options.body&&JSON.parse(options.body);calls.push({url,method:options.method,body});
  if(url.endsWith('/installation'))return Response.json({id:9});
  if(url.endsWith('/access_tokens'))return Response.json({token:'test',expires_at:'2099-01-01T00:00:00Z'});
  if(url.endsWith('/git/ref/heads/review'))return Response.json({object:{sha:promoted?candidate:head}});
  if(url.endsWith('/git/ref/heads/'+branch))return staged?Response.json({object:{sha:candidate}}):Response.json({}, {status:404});
  if(url.endsWith('/git/refs')&&options.method==='POST'){assert.deepEqual(body,{ref:'refs/heads/'+branch,sha:head});return Response.json({});}
  if(url.endsWith('/git/commits/'+head))return Response.json({tree:{sha:'base-tree'}});
  if(url.endsWith('/git/trees')){assert.deepEqual(body.tree,[{path,mode:'100644',type:'blob',content:html}]);return Response.json({sha:'new-tree'});}
  if(url.endsWith('/git/commits')&&options.method==='POST')return Response.json({sha:candidate});
  if(url.endsWith('/git/refs/heads/'+branch)&&options.method==='PATCH'){assert.equal(body.force,false);staged=true;return Response.json({});}
  if(url.endsWith('/commits/'+candidate))return Response.json({parents:[{sha:head}],files:[{filename:path,status:'modified'}]});
  if(url.endsWith('/contents/'+path+'?ref='+candidate))return Response.json({encoding:'base64',content:Buffer.from(html).toString('base64')});
  if(url.endsWith('/actions/runs?head_sha='+candidate+'&event=push'))return Response.json({workflow_runs:validation?[{id:5,head_sha:candidate,head_branch:branch,path:'.github/workflows/editor-review-deploy.yml',status:'completed',conclusion:'success'}]:[]});
  if(url.endsWith('/actions/runs/5/jobs'))return Response.json({jobs:[{name:'Validate static website review',status:'completed',conclusion:'success'}]});
  if(url.endsWith('/git/refs/heads/review')&&options.method==='PATCH'){assert.equal(validation,true);assert.deepEqual(body,{sha:candidate,force:false});promoted=true;return Response.json({});}
  assert.fail(url);
 }});
 await assert.rejects(()=>repo.commitStaticReviewFile(head,'public/index.html',html,id),/LOCKED/);
 assert.equal(calls.length,0);
 assert.equal((await repo.commitStaticReviewFile(head,path,html,id)).state,'pending');assert.equal(promoted,false);
 validation=true;assert.deepEqual(await repo.commitStaticReviewFile(head,path,html,id),{state:'saved',commitSha:candidate});
 assert.equal(promoted,true);
});
