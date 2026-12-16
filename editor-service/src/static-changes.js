'use strict';
const {createHmac,createHash,timingSafeEqual,randomUUID}=require('node:crypto');
const {resolveEdit}=require('./review-source');
const {prepareEdit}=require('./static-fields');
const hash=s=>createHash('sha256').update(s).digest('hex');
const KEYS=['pageNumber','route','sectionId','fieldId','kind','value'];
function exactEdit(input){
 if(!input||Object.keys(input).length!==KEYS.length||KEYS.some(k=>!Object.hasOwn(input,k)))throw Error('INVALID_EDIT_ARGS');
 const e=Object.fromEntries(KEYS.map(k=>[k,input[k]]));
 if(typeof e.route!=='string'||typeof e.sectionId!=='string'||typeof e.fieldId!=='string')throw Error('INVALID_EDIT_ARGS');
 resolveEdit(e);
 return e;
}
function createStaticEditor({repo,secret,owner,now=Date.now}){
 if(typeof secret!=='string'||secret.length<32||!owner)throw Error('EDITOR_NOT_CONFIGURED');
 const authorize=user=>{if(user!==owner)throw Error('FORBIDDEN');};
 const sign=s=>createHmac('sha256',secret).update(s).digest('base64url');
 const encode=x=>{let data=Buffer.from(JSON.stringify(x)).toString('base64url');return data+'.'+sign(data);};
 function decode(token){
  if(typeof token!=='string'||token.length>32768)throw Error('INVALID_CHANGE');
  const parts=token.split('.');if(parts.length!==2)throw Error('INVALID_CHANGE');
  const a=Buffer.from(sign(parts[0])),b=Buffer.from(parts[1]);
  if(a.length!==b.length||!timingSafeEqual(a,b))throw Error('INVALID_CHANGE');
  let p;try{p=JSON.parse(Buffer.from(parts[0],'base64url').toString());}catch{throw Error('INVALID_CHANGE');}
  if(p.v!==1||!Number.isSafeInteger(p.expires)||p.expires<=now())throw Error('EXPIRED_CHANGE');
  return p;
 }
 return {
  async preview(input,user){
   authorize(user);const edit=exactEdit(input),path=resolveEdit(edit);
   const {head,html}=await repo.readReviewFile(path);
   const p=prepareEdit(html,edit);
   const payload={v:1,id:randomUUID(),owner:user,edit,head,hash:hash(html),expires:now()+15*60*1000};
   return {changeToken:encode(payload),sourceCommit:head,edit,before:p.before,after:p.after,
    reviewUrl:'https://review.reformingthesoul.com'+edit.route,summary:'Preview only; no file saved.',untouched:['production','protected pages']};
  },
  async apply(token,confirmation,user){
   authorize(user);const payload=decode(token),edit=exactEdit(confirmation);
   if(payload.owner!==user||JSON.stringify(exactEdit(payload.edit))!==JSON.stringify(edit))throw Error('MISMATCH_CHANGE');
   const path=resolveEdit(edit),{head,html}=await repo.readReviewFile(path);
   if(head!==payload.head||hash(html)!==payload.hash)throw Error('STALE_CHANGE');
   const p=prepareEdit(html,edit);
   const outcome=await repo.commitStaticReviewFile(head,path,p.html,payload.id);
   if(outcome.state!=='saved')return {changeId:payload.id,validationState:outcome.state,candidateCommit:outcome.candidateCommit,changeToken:token,edit,summary:outcome.state==='pending'?'Approved candidate created; static website validation is pending. Retry the exact same apply_change with this token after validation; no review save yet.':'Static website validation failed; no review save or deployment.',untouched:['review','production','protected pages']};
   return {changeId:payload.id,commitSha:outcome.commitSha,reviewUrl:'https://review.reformingthesoul.com'+edit.route,
    summary:'Approved change saved on review branch only.',validationState:'pending review deployment; no successful deployment is implied',untouched:['production','protected pages']};
  }
 };
}
module.exports={createStaticEditor};
