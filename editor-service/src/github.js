const {createSign} = require('node:crypto');
const {validateOverrideDocument} = require('../../src/editor/override-schema');
const ROOT='https://api.github.com';
const REPO='/repos/teerex-bit/rts-website';
const FILE='src/editor/overrides.json';
const BRANCH='review';

function createRepository({appId,privateKey,fetcher=fetch,now=Date.now,readOnly=false}) {
 let accessToken;
 async function request(path,token,method='GET',body) {
  const result=await fetcher(ROOT+path,{method,headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','User-Agent':'RTS-private-editor','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  if(!result.ok)throw new Error(result.status===409||result.status===422?'STALE_CHANGE':`GITHUB_REQUEST_FAILED_${result.status}`);
  return result.json();
 }
 async function token() {
  if(accessToken&&accessToken.until>now()+60000)return accessToken.value;
  const encode = value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const data=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iat:Math.floor(now()/1000)-60,exp:Math.floor(now()/1000)+540,iss:String(appId)});
  const signer=createSign('RSA-SHA256');signer.update(data);signer.end();
  const jwt=data+'.'+signer.sign(privateKey,'base64url');
  const installation=await request(REPO+'/installation',jwt);
  const result=await request(`/app/installations/${installation.id}/access_tokens`,jwt,'POST',{repositories:['rts-website'],permissions:readOnly?{contents:'read'}:{contents:'write',actions:'read'}});
  accessToken={value:result.token,until:Date.parse(result.expires_at)};return accessToken.value;
 }
 async function read(path) {return request(REPO+path,await token());}
 return {
  async readReviewFile(path) {
   const {pathForRoute,CURRENT_ROUTES}=require('./review-source');
   if(!CURRENT_ROUTES.map(pathForRoute).includes(path))throw new Error('UNKNOWN_REVIEW_FILE');
   const ref=await read('/git/ref/heads/'+BRANCH);const head=ref.object.sha;
   if(!/^[a-f0-9]{40}$/i.test(head))throw new Error('INVALID_REVIEW_COMMIT');
   const file=await read('/contents/'+path+'?ref='+head);
   if(file.encoding!=='base64'||typeof file.content!=='string')throw new Error('UNSUPPORTED_CONTENT');
   return {head,html:Buffer.from(file.content,'base64').toString('utf8')};
  },
  async commitStaticReviewFile(parent,path,html,changeId) {
   if(readOnly)throw Error('REVIEW_WRITES_DISABLED');
   const {pathForRoute,CURRENT_ROUTES,PROTECTED_ROUTES}=require('./review-source');
   if(!CURRENT_ROUTES.filter(r=>!PROTECTED_ROUTES.has(r)).map(pathForRoute).includes(path))throw Error('LOCKED_OR_UNKNOWN_REVIEW_FILE');
   if(!/^[a-f0-9]{40}$/i.test(parent)||typeof html!=='string'||html.length>2_000_000||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(changeId))throw Error('INVALID_STATIC_REVIEW_FILE');
   const t=await token(), branch='editor-candidate/'+changeId, prefix='/git/ref/heads/';
   const ref=await request(REPO+prefix+BRANCH,t);
   if(ref.object.sha!==parent)throw Error('STALE_CHANGE');
   let candidate;
   try{candidate=(await request(REPO+prefix+branch,t)).object.sha;}
   catch(error){
    if(error.message!=='GITHUB_REQUEST_FAILED_404')throw error;
    // Start at the current protected review head, then push the proposed commit.
    // The next ref update triggers real GitHub Actions validation.
    await request(REPO+'/git/refs',t,'POST',{ref:'refs/heads/'+branch,sha:parent});
    candidate=parent;
   }
   if(candidate===parent){
    const base=await request(REPO+'/git/commits/'+parent,t);
    const tree=await request(REPO+'/git/trees',t,'POST',{base_tree:base.tree.sha,tree:[{path,mode:'100644',type:'blob',content:html}]});
    const commit=await request(REPO+'/git/commits',t,'POST',{message:'editor: apply approved static review change',tree:tree.sha,parents:[parent]});
    candidate=commit.sha;
    await request(REPO+'/git/refs/heads/'+branch,t,'PATCH',{sha:candidate,force:false});
   }
   if(!/^[a-f0-9]{40}$/i.test(candidate))throw Error('INVALID_REVIEW_COMMIT');
   // A retry must never promote a branch altered by someone else.
   const detail=await request(REPO+'/commits/'+candidate,t);
   if(detail.parents?.length!==1||detail.parents[0].sha!==parent||detail.files?.length!==1||detail.files[0].filename!==path||detail.files[0].status!=='modified')throw Error('CANDIDATE_MISMATCH');
   const file=await request(REPO+'/contents/'+path+'?ref='+candidate,t);
   if(file.encoding!=='base64'||Buffer.from(file.content,'base64').toString('utf8')!==html)throw Error('CANDIDATE_MISMATCH');
   const runs=await request(REPO+'/actions/runs?head_sha='+candidate+'&event=push',t);
   const run=runs.workflow_runs?.find(r=>r.head_sha===candidate&&r.head_branch===branch&&r.path?.split('@')[0]==='.github/workflows/editor-review-deploy.yml');
   if(!run||run.status!=='completed')return {state:'pending',candidateCommit:candidate,branch};
   if(run.conclusion!=='success')return {state:'failed',candidateCommit:candidate,branch};
   const jobs=await request(REPO+'/actions/runs/'+run.id+'/jobs',t);
   const validated=jobs.jobs?.some(j=>j.name==='Validate static website review'&&j.status==='completed'&&j.conclusion==='success');
   if(!validated)return {state:'failed',candidateCommit:candidate,branch};
   const fresh=await request(REPO+prefix+BRANCH,t);
   if(fresh.object.sha!==parent)throw Error('STALE_CHANGE');
   // Existing branch protection independently enforces the real required check.
   await request(REPO+'/git/refs/heads/'+BRANCH,t,'PATCH',{sha:candidate,force:false});
   return {state:'saved',commitSha:candidate};
  },
  async snapshot() {
   const ref=await read('/git/ref/heads/'+BRANCH);const head=ref.object.sha;
   const file=await read('/contents/'+FILE+'?ref='+head);
   if(file.encoding!=='base64')throw new Error('UNSUPPORTED_CONTENT');
   const document=JSON.parse(Buffer.from(file.content,'base64').toString('utf8'));
   validateOverrideDocument(document);return {head,document};
  },
  async reference(path) {
   if(typeof path!=='string'||!path.startsWith('done/')||!path.endsWith('.png'))throw new Error('INVALID_REFERENCE');
   const file=await read('/contents/'+encodeURIComponent(path)+'?ref='+BRANCH);
   if(file.encoding!=='base64'||typeof file.content!=='string')throw new Error('UNSUPPORTED_REFERENCE');
   return {data:file.content.replace(/\s/g,''),mimeType:'image/png'};
  },
  async assets(head) {
   if(typeof head!=='string'||!/^[a-f0-9]{40}$/i.test(head))throw new Error('INVALID_COMMIT');
   const tree=await read('/git/trees/'+head+'?recursive=1');
   return tree.tree.filter(item=>item.type==='blob'&&item.path.startsWith('public/assets/')&&/\.(png|jpe?g|webp|svg)$/i.test(item.path)).map(item=>'/assets/'+item.path.slice('public/assets/'.length));
  },
  async commit(parent,document) {
   if(readOnly)throw Error('REVIEW_WRITES_DISABLED');
   validateOverrideDocument(document);
   const t=await token();const base=await request(REPO+'/git/commits/'+parent,t);
   const tree=await request(REPO+'/git/trees',t,'POST',{base_tree:base.tree.sha,tree:[{path:FILE,mode:'100644',type:'blob',content:JSON.stringify(document,null,2)+'\n'}]});
   const commit=await request(REPO+'/git/commits',t,'POST',{message:'editor: apply approved routine review change',tree:tree.sha,parents:[parent]});
   // Never force: if review advanced meanwhile, GitHub rejects this update.
   await request(REPO+'/git/refs/heads/'+BRANCH,t,'PATCH',{sha:commit.sha,force:false});
   return commit.sha;
  }
 };
}
module.exports={createRepository};

