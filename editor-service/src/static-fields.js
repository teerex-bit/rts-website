'use strict';
const {parse}=require('parse5');
const TAGS=new Set(['h1','h2','h3','h4','p','blockquote','cite','li']);
const ignored=new Set(['script','style','template','noscript','nav','header','footer','form']);
const attr=(n,k)=>n.attrs?.find(a=>a.name===k)?.value;
const txt=n=>n.nodeName==='#text'?n.value:(n.childNodes||[]).map(c=>c.tagName==='br'?' ':txt(c)).join('');
const normalized=s=>s.replace(/\s+/g,' ').trim();
const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const escapeAttr=s=>escapeText(s).replaceAll('"','&quot;').replaceAll("'",'&#39;');

function inspect(html) {
 if(typeof html!=='string'||html.length>2_000_000)throw Error('INVALID_REVIEW_HTML');
 const doc=parse(html,{sourceCodeLocationInfo:true}), ids=new Map();
 const count=n=>{const id=attr(n,'id');if(id)ids.set(id,(ids.get(id)||0)+1);for(const c of n.childNodes||[])count(c);};
 count(doc);
 const fields=[];
 function visit(n,inside,section,path,blocked){
  let tag=n.tagName||'', id=attr(n,'id');
  blocked=blocked||ignored.has(tag);
  if(tag==='main')inside=true;
  if(tag==='section')section=attr(n,'aria-labelledby')||id||'section-'+path.join('-');
  let loc=n.sourceCodeLocation;
  if(inside&&!blocked&&loc?.startTag&&loc?.endTag&&TAGS.has(tag)){
   let value=normalized(txt(n)); const plain=(n.childNodes||[]).every(c=>c.nodeName==='#text');
   if(value){
    const fieldId=id&&ids.get(id)===1&&/^[a-zA-Z][a-zA-Z0-9_-]{0,127}$/.test(id)?id:'text-'+path.join('-');
    const writable=plain&&(!id||ids.get(id)===1);
    fields.push({fieldId,sectionId:section||'content',kind:'text',tag,value,writable,
     start:loc.startTag.endOffset,end:loc.endTag.startOffset});
   }
  }
  if(inside&&!blocked&&loc?.attrs&&['a','img'].includes(tag)){
   const name=tag==='a'?'href':'alt',kind=tag==='a'?'link':'alt';
   const raw=attr(n,name), aLoc=loc.attrs[name];
   if(typeof raw==='string'&&aLoc){
    fields.push({fieldId:kind+'-'+path.join('-'),sectionId:section||'content',kind,tag,value:raw,writable:true,
     attribute:name,start:aLoc.startOffset,end:aLoc.endOffset});
   }
  }
  (n.childNodes||[]).forEach((c,i)=>visit(c,inside,section,[...path,i],blocked));
 }
 visit(doc,false,'content',[],false);
 // Never expose a writeable ambiguous identity, even with duplicate IDs.
 const keys=new Map();
 for(const f of fields){const k=[f.sectionId,f.fieldId,f.kind].join('|');keys.set(k,(keys.get(k)||0)+1);}
 return fields.filter(f=>keys.get([f.sectionId,f.fieldId,f.kind].join('|'))===1);
}
function publicFields(html){return inspect(html).map(({start,end,attribute,...f})=>f);}
function validateLink(value){
 if(value.startsWith('//')||/[\\\u0000-\u001f\u007f]/.test(value))throw Error('UNSAFE_LINK');
 let u;try{u=new URL(value,'https://review.reformingthesoul.com');}catch{throw Error('UNSAFE_LINK');}
 if(!['https:','http:','mailto:','tel:'].includes(u.protocol))throw Error('UNSAFE_LINK');
 if(!/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(value))throw Error('UNSAFE_LINK');
 if(u.username||u.password)throw Error('UNSAFE_LINK');
 let path;try{path=decodeURIComponent(u.pathname).toLowerCase();}catch{throw Error('UNSAFE_LINK');}
 if(path.split('/').some(s=>/^walk(?:[^a-z0-9]|$)/.test(s))||[...u.searchParams].some(([k,v])=>k.toLowerCase()==='stage'&&/^walk(?:[^a-z0-9]|$)/i.test(v)))throw Error('FORBIDDEN_WALK_ROUTE');
}
function prepareEdit(html,edit){
 if(!['text','link','alt'].includes(edit.kind))throw Error('UNSUPPORTED_STATIC_EDIT');
 if(typeof edit.value!=='string'||!edit.value.trim()||edit.value.length>8000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(edit.value))throw Error('INVALID_VALUE');
 if(edit.kind==='link')validateLink(edit.value);
 const matches=inspect(html).filter(f=>f.fieldId===edit.fieldId&&f.sectionId===edit.sectionId&&f.kind===edit.kind);
 if(matches.length!==1||!matches[0].writable)throw Error('FIELD_NOT_WRITABLE');
 const f=matches[0];
 const newValue=edit.kind==='text'?normalized(edit.value):edit.value;
 if(newValue===f.value)throw Error('NO_CHANGE');
 const replacement=f.attribute?f.attribute+'="'+escapeAttr(newValue)+'"':escapeText(newValue);
 const next=html.slice(0,f.start)+replacement+html.slice(f.end);
 const resulting=inspect(next).filter(n=>n.fieldId===edit.fieldId&&n.sectionId===edit.sectionId&&n.kind===edit.kind);
 if(resulting.length!==1||resulting[0].value!==newValue||!resulting[0].writable)throw Error('EDIT_VALIDATION_FAILED');
 return {before:f.value,after:newValue,html:next};
}
module.exports={publicFields,prepareEdit};
