(() => {
  if(document.getElementById('rts-website-chat'))return;
  const host=document.createElement('div');host.id='rts-website-chat';
  // Reserve a small landing area immediately above the website footer.
  // A closed launcher docks here instead of floating over footer links.
  const siteFooter=document.querySelector('footer.public-footer, [role="contentinfo"], footer');
  let dock=null;
  if(siteFooter){
    dock=document.createElement('div');
    dock.setAttribute('data-rts-chat-dock','');
    dock.style.cssText='position:relative;display:block;width:100%;height:84px;flex:none;grid-column:1/-1;';
    siteFooter.before(dock);
    dock.append(host);
  }else{document.body.append(host);}
  const root=host.attachShadow({mode:'open'});
  root.innerHTML='<style>:host{all:initial;position:fixed;bottom:max(16px,env(safe-area-inset-bottom));left:max(16px,env(safe-area-inset-left));z-index:2147483000;font:15px/1.45 system-ui,sans-serif;color:#25342e}*{box-sizing:border-box}button,textarea{font:inherit}button{cursor:pointer}button:focus-visible,textarea:focus-visible,a:focus-visible{outline:3px solid #9fba88;outline-offset:2px}#launch{background:#25342e;color:white;border:1px solid #526057;border-radius:28px;padding:14px 20px;min-height:52px;box-shadow:0 4px 18px #0003}#panel{width:min(380px,calc(100vw - 32px));height:min(560px,calc(100dvh - 96px));background:#fff;color:#25342e;display:flex;flex-direction:column;border:1px solid #ccd3cc;border-radius:16px;box-shadow:0 8px 36px #0003;overflow:hidden;margin-bottom:10px}#panel[hidden]{display:none}header{background:#25342e;color:white;padding:12px 14px;display:flex;align-items:center;gap:8px}header strong{flex:1}header button{background:transparent;color:white;border:0;padding:7px;font-size:14px}.notice{font-size:12px;padding:9px 13px;background:#f5f4ef;border-bottom:1px solid #ddd}#messages{flex:1;min-height:0;overflow:auto;padding:12px;overscroll-behavior:contain}.message{white-space:pre-wrap;overflow-wrap:anywhere;background:#f0f2ed;border-radius:12px;padding:10px 12px;margin:0 0 9px}.user{background:#e0e9df;margin-left:22px}.assistant{margin-right:10px}form{display:flex;gap:7px;padding:10px;border-top:1px solid #ddd;align-items:flex-end}textarea{flex:1;min-width:0;resize:vertical;max-height:110px;border:1px solid #aebbb0;border-radius:8px;padding:8px;color:#25342e;background:white}#send{background:#25342e;color:white;border:0;border-radius:8px;padding:10px 12px}button:disabled{opacity:.5;cursor:default}footer{padding:0 12px 8px;font-size:12px}a{color:#365b43;text-decoration:underline}.assistant a{font-weight:600;text-underline-offset:2px}#status{font-size:12px;padding:0 12px;color:#8a3b2b}@media(max-width:600px){#panel{height:min(460px,calc(100dvh - 96px));min-height:0;width:min(380px,calc(100vw - 32px))}header{padding:5px 10px}.notice{padding:4px 10px;font-size:11px}#messages{padding:7px}form{padding:5px}textarea{padding:5px;max-height:64px}footer{padding:0 8px 4px}#launch{min-height:44px;padding:10px 16px}}</style><section id="panel" hidden aria-label="RTS website chat"><header><strong>RTS Chat</strong><button id="clear" type="button">New chat</button><button id="close" type="button" aria-label="Close chat">✕</button></header><div class="notice">Please avoid sharing private or sensitive information.</div><div id="messages" role="log" aria-live="polite" aria-relevant="additions"></div><div id="status" role="status"></div><form><textarea rows="2" maxlength="6000" aria-label="Your question" placeholder="Ask about Reforming the Soul…" required></textarea><button id="send" type="submit">Send</button></form><footer><a href="/contact/">Send feedback</a></footer></section><button id="launch" type="button" aria-controls="panel" aria-expanded="false">RTS Chat</button>';
  const $=s=>root.querySelector(s),panel=$('#panel'),launch=$('#launch'),messages=$('#messages'),input=$('textarea'),send=$('#send'),status=$('#status'),clear=$('#clear');
  const key='rts-chat-v1';let turns=[],open=false,busy=false;
  try{const saved=JSON.parse(sessionStorage.getItem(key)||'{}');if(Array.isArray(saved.turns))turns=saved.turns.filter(t=>t&&['user','assistant'].includes(t.role)&&typeof t.content==='string').slice(-18);open=!!saved.open;}catch{}
  function save(){try{sessionStorage.setItem(key,JSON.stringify({turns,open}));}catch{}}
  function add(role,content){
    const el=document.createElement('div');el.className='message '+role;
    if(role!=='assistant'){el.textContent=content;}
    else{
      const pattern=/\[([^\]\n]{1,120})\]\((https:\/\/(?:www\.)?reformingthesoul\.com\/[^\s<>)\]]*)\)|(https:\/\/(?:www\.)?reformingthesoul\.com\/[^\s<>()\]]*)/gi;
      let cursor=0;for(const match of content.matchAll(pattern)){
        const raw=match[2]||match[3];const href=raw.replace(/[.,;:!?]+$/,'');
        let url;try{url=new URL(href);}catch{continue;}
        if(url.protocol!=='https:'||!['www.reformingthesoul.com','reformingthesoul.com'].includes(url.hostname)||url.username||url.password||url.port)continue;
        el.append(document.createTextNode(content.slice(cursor,match.index)));
        const link=document.createElement('a');link.href=url.pathname+url.search+url.hash;
        link.textContent=url.pathname.replace(/\/$/,'')==='/formation'?'Begin the Formation Journey':url.pathname.replace(/\/$/,'')==='/awaken/lesson-1'?'Begin Awaken':(match[1]||'Explore '+(url.pathname.split('/').filter(Boolean).pop()||'Reforming the Soul').replace(/-/g,' '));
        el.append(link);
        if(!match[2])el.append(document.createTextNode(raw.slice(href.length)));
        cursor=match.index+match[0].length;
      }el.append(document.createTextNode(content.slice(cursor)));
    }
    messages.append(el);messages.scrollTop=messages.scrollHeight;
  }
  function render(){messages.replaceChildren();add('assistant','Welcome. What would you like to know about Reforming the Soul?');for(const t of turns)add(t.role,t.content);}
  function positionLauncher(){
    const docked=!!dock&&!open&&dock.getBoundingClientRect().bottom<=window.innerHeight;
    host.style.position=docked?'absolute':'fixed';
    host.style.bottom=docked?'16px':'';
  }
  let positionFrame=0;
  function schedulePosition(){
    if(positionFrame)return;
    positionFrame=requestAnimationFrame(()=>{positionFrame=0;positionLauncher();});
  }
  if(dock){
    window.addEventListener('scroll',schedulePosition,{passive:true});
    window.addEventListener('resize',schedulePosition,{passive:true});
    if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(schedulePosition);observer.observe(document.body);observer.observe(siteFooter);}
    window.visualViewport?.addEventListener('resize',schedulePosition);
  }
  function toggle(value,focus=true){open=value;panel.hidden=!open;launch.setAttribute('aria-expanded',String(open));positionLauncher();save();if(focus)(open?input:launch).focus({preventScroll:true});}
  launch.onclick=()=>toggle(!open);$('#close').onclick=()=>toggle(false);root.addEventListener('keydown',e=>{if(e.key==='Escape'&&open){e.stopPropagation();toggle(false);}});
  clear.onclick=()=>{if(busy)return;turns=[];status.textContent='';save();render();input.focus();};
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('form').requestSubmit();}});
  $('form').addEventListener('submit',async e=>{e.preventDefault();const content=input.value.trim();if(!content||busy)return;busy=true;send.disabled=clear.disabled=true;input.value='';status.textContent='';add('user',content);const pending=document.createElement('div');pending.className='message assistant';pending.textContent='Thinking…';messages.append(pending);messages.scrollTop=messages.scrollHeight;
    let context=[...turns,{role:'user',content}];while(context.length>19||context.reduce((n,t)=>n+t.content.length,0)>24000||context.some(t=>t.content.length>6000)){if(context.length===1)break;context=context.slice(2);}
    try{const r=await fetch('/api/website-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({turns:context}),signal:AbortSignal.timeout(65000)});if(!r.ok)throw Error(r.status===429?'The beta has reached its current response limit. Please try again later.':'Chat is temporarily unavailable. Please try again.');const d=await r.json();if(typeof d.answer!=='string'||!d.answer.trim())throw Error('No reply received. Please try again.');turns=[...context,{role:'assistant',content:d.answer}];save();render();}
    catch(err){render();input.value=content;status.textContent=err.name==='TimeoutError'?'The response timed out. Please try again.':err.message||'Chat is temporarily unavailable.';}
    finally{busy=false;send.disabled=clear.disabled=false;if(open)input.focus();}
  });render();toggle(open,false);
})();