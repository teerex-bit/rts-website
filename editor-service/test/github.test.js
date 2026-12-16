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
