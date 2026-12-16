import {OAuthProvider} from '@cloudflare/workers-oauth-provider';
import {WorkerEntrypoint} from 'cloudflare:workers';
import github from './github.js';
import reviewSource from './review-source.js';
import staticChanges from './static-changes.js';
import {authHandler,ORIGIN,OWNER} from './auth.mjs';
const schema=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const tools=[
 {name:'get_page',description:'Resolve a historical page number against the current static review website. Pages 01 and 38 remain locked; retired numbers are not silently reassigned.',inputSchema:schema({pageNumber:{type:'integer',minimum:1,maximum:40}}),annotations:{readOnlyHint:true}},
 {name:'get_review_page',description:'Read actual heading fields from a current review-site route, such as /awaken/lesson-1/. Returns current writable text, link, and alt fields, with explicit route pageNumber 0.',inputSchema:schema({route:{type:'string'}}),annotations:{readOnlyHint:true}},
 {name:'plan_visual_change',description:'Image and layout migration is pending; this tool reports that no safe visual edit is available. Never guess a visual change.',inputSchema:schema({pageNumber:{type:'integer',minimum:1,maximum:40},request:{type:'string',minLength:3,maxLength:2000}}),annotations:{readOnlyHint:true}},
 {name:'preview_change',description:'Preview an actual writable static text, link or alt field exactly as returned by get_page or get_review_page. Does not save. Image/layout changes are temporarily unsupported.',inputSchema:schema({pageNumber:{type:'integer'},route:{type:'string'},sectionId:{type:'string'},fieldId:{type:'string'},kind:{enum:['text','link','image','alt','spacing','align','color','visibility','order']},value:{type:['string','boolean','integer']}}),annotations:{readOnlyHint:true}},
 {name:'apply_change',description:'Save the exact previously previewed review-only change after approval. The page, field, and proposed value must match the signed preview. Never changes production.',inputSchema:schema({changeToken:{type:'string'},pageNumber:{type:'integer'},route:{type:'string'},sectionId:{type:'string'},fieldId:{type:'string'},kind:{enum:['text','link','image','alt','spacing','align','color','visibility','order']},value:{type:['string','boolean','integer']}}),annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false}}
];
export class McpHandler extends WorkerEntrypoint{
 async fetch(request){
  if(this.ctx.props?.userId!==OWNER)return new Response('Forbidden',{status:403});
  if(request.method!=='POST')return new Response('Method not allowed',{status:405,headers:{Allow:'POST'}});
  if(Number(request.headers.get('content-length'))>40000)return new Response('Too large',{status:413});
  let msg;try{const body=await request.text();if(body.length>40000)throw Error();msg=JSON.parse(body);}catch{return new Response('Invalid request',{status:400});}
  const reply=result=>Response.json({jsonrpc:'2.0',id:msg.id,result},{headers:{'Cache-Control':'no-store'}});
  if(msg.method==='notifications/initialized')return new Response(null,{status:202});
  if(msg.method==='initialize')return reply({protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'RTS private editor',version:'0.1.0'}});
  if(msg.method==='ping')return reply({});
  if(msg.method==='tools/list')return reply({tools});
  if(msg.method!=='tools/call')return Response.json({jsonrpc:'2.0',id:msg.id,error:{code:-32601,message:'Unknown method'}});
  try{
   const writesEnabled=this.env.EDITOR_WRITES_ENABLED==='true';
   const applying=msg.params?.name==='apply_change';
   if(applying&&!writesEnabled)throw Error('REVIEW_WRITES_DISABLED');
   const repo=github.createRepository({appId:this.env.RTS_APP_ID,privateKey:this.env.RTS_APP_PRIVATE_KEY,readOnly:!applying});
   const args=msg.params?.arguments||{};let result;
   if(msg.params?.name==='get_page'||msg.params?.name==='get_review_page'){
    if(msg.params.name==='get_page'&&!Object.hasOwn(args,'pageNumber'))throw Error('Invalid page number');
    if(msg.params.name==='get_review_page'&&!Object.hasOwn(args,'route'))throw Error('Invalid review route');
    result=await reviewSource.readCurrentPage(repo,args,undefined,writesEnabled);
   }else if(msg.params?.name==='plan_visual_change'){
    result={available:false,note:'Image/layout editing has not been migrated to the new static review site. No change was made.'};
   }else if(msg.params?.name==='preview_change'||applying){
    if(!writesEnabled)throw Error('REVIEW_WRITES_DISABLED');
    const editor=staticChanges.createStaticEditor({repo,secret:this.env.CHANGE_TOKEN_SECRET,owner:OWNER});
    if(applying){const {changeToken,...confirmation}=args;if(typeof changeToken!=='string')throw Error('INVALID_CHANGE');result=await editor.apply(changeToken,confirmation,OWNER);}
    else result=await editor.preview(args,OWNER);
   }else throw Error('Unknown tool');
   return reply({content:[{type:'text',text:JSON.stringify(result)}]});
  }catch(error){
   const allowed=new Set(['REVIEW_WRITES_DISABLED','INVALID_PAGE_NUMBER','UNKNOWN_REVIEW_ROUTE','LOCKED_PAGE','PAGE_ROUTE_MISMATCH','INVALID_EDIT_ARGS','INVALID_VALUE','UNSUPPORTED_STATIC_EDIT','FIELD_NOT_WRITABLE','NO_CHANGE','UNSAFE_LINK','FORBIDDEN_WALK_ROUTE','EDIT_VALIDATION_FAILED','INVALID_CHANGE','EXPIRED_CHANGE','MISMATCH_CHANGE','STALE_CHANGE','FORBIDDEN','GITHUB_REQUEST_FAILED_401','GITHUB_REQUEST_FAILED_403','GITHUB_REQUEST_FAILED_404','GITHUB_REQUEST_FAILED_429','EDITOR_NOT_CONFIGURED','UNKNOWN_REVIEW_FILE']);
   const code=allowed.has(error?.message)?error.message:'REVIEW_REQUEST_FAILED';
   console.warn(JSON.stringify({event:'editor_call_failed',code}));
   return reply({isError:true,content:[{type:'text',text:JSON.stringify({error:code,note:'No successful save is confirmed.'})}]});
  }
 }
}
export default new OAuthProvider({apiRoute:'/mcp',apiHandler:McpHandler,defaultHandler:authHandler,authorizeEndpoint:'/authorize',tokenEndpoint:'/oauth/token',clientRegistrationEndpoint:'/oauth/register',scopesSupported:['rts:edit'],resourceMetadata:{resource:ORIGIN+'/mcp',authorization_servers:[ORIGIN],scopes_supported:['rts:edit'],resource_name:'Reforming the Soul private editor'}});

