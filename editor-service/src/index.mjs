import {OAuthProvider} from '@cloudflare/workers-oauth-provider';
import {WorkerEntrypoint} from 'cloudflare:workers';
import github from './github.js';
import reviewSource from './review-source.js';
import {authHandler,ORIGIN,OWNER} from './auth.mjs';
const schema=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const tools=[
 {name:'get_page',description:'Resolve a historical page number against the current static review website. Pages 01 and 38 remain locked; retired numbers are not silently reassigned.',inputSchema:schema({pageNumber:{type:'integer',minimum:1,maximum:40}}),annotations:{readOnlyHint:true}},
 {name:'get_review_page',description:'Read actual heading fields from a current review-site route, such as /awaken/lesson-1/. This recovery candidate is read-only; saving is not yet migrated.',inputSchema:schema({route:{type:'string'}}),annotations:{readOnlyHint:true}},
 {name:'plan_visual_change',description:'REQUIRED for any request involving a page graphic, image, visual layout, or missing visual. It privately compares the approved reference and returns a safe pre-previewed review-only edit using a registered field and an existing project asset. Never call preview_change directly for an image; reference PNGs are never website assets.',inputSchema:schema({pageNumber:{type:'integer',minimum:1,maximum:40},request:{type:'string',minLength:3,maxLength:2000}}),annotations:{readOnlyHint:true}},
 {name:'preview_change',description:'Preview only text, links, alt text, or declared layout values. For every image or visual request, use plan_visual_change instead. Does not save.',inputSchema:schema({pageNumber:{type:'integer'},route:{type:'string'},sectionId:{type:'string'},fieldId:{type:'string'},kind:{enum:['text','link','image','alt','spacing','align','color','visibility','order']},value:{type:['string','boolean','integer']}}),annotations:{readOnlyHint:true}},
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
   const repo=github.createRepository({appId:this.env.RTS_APP_ID,privateKey:this.env.RTS_APP_PRIVATE_KEY,readOnly:true});
   const args=msg.params?.arguments||{};let result;
   if(msg.params?.name==='get_page'||msg.params?.name==='get_review_page'){
    if(msg.params.name==='get_page'&&!Object.hasOwn(args,'pageNumber'))throw Error('Invalid page number');
    if(msg.params.name==='get_review_page'&&!Object.hasOwn(args,'route'))throw Error('Invalid review route');
    result=await reviewSource.readCurrentPage(repo,args);
   }else if(['plan_visual_change','preview_change','apply_change'].includes(msg.params?.name)){
    // Until the static HTML save and deployment pipeline is migrated, never
    // issue an actionable stale preview or write to any legacy document.
    result={available:false,writeState:'disabled-pending-static-review-write-migration',note:'The static review source is readable; preview and save remain disabled until the new write path is validated.'};
   }else throw Error('Unknown tool');
   return reply({content:[{type:'text',text:JSON.stringify(result)}]});
  }catch{return reply({isError:true,content:[{type:'text',text:'The request could not be completed. No successful save is confirmed. Check configuration, approval expiry, and review status before retrying.'}]});}
 }
}
export default new OAuthProvider({apiRoute:'/mcp',apiHandler:McpHandler,defaultHandler:authHandler,authorizeEndpoint:'/authorize',tokenEndpoint:'/oauth/token',clientRegistrationEndpoint:'/oauth/register',scopesSupported:['rts:edit'],resourceMetadata:{resource:ORIGIN+'/mcp',authorization_servers:[ORIGIN],scopes_supported:['rts:edit'],resource_name:'Reforming the Soul private editor'}});
