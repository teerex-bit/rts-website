const test=require('node:test');const assert=require('node:assert/strict');
test('sign-in rejects wrong host, unbound callbacks, and unbound consent',async()=>{
 const {authHandler,ORIGIN}=await import('../src/auth.mjs');
 assert.equal((await authHandler.fetch(new Request('https://evil.invalid/authorize'),{})).status,400);
 assert.equal((await authHandler.fetch(new Request(ORIGIN+'/github/callback?state=forged&code=fake'),{})).status,403);
 assert.equal((await authHandler.fetch(new Request(ORIGIN+'/consent?consent=forged&decision=allow'),{OAUTH_KV:{get:async()=>null}})).status,403);
});
test('health reports whether the visual planner is configured without exposing the key',async()=>{
 const {authHandler,ORIGIN}=await import('../src/auth.mjs');
 const result=await authHandler.fetch(new Request(ORIGIN+'/health'),{EDITOR_WRITES_ENABLED:'true',OPENAI_API_KEY:'sk-secret-not-disclosed'});
 const body=await result.json();
 assert.equal(body.visualPlannerEnabled,true);
 assert.equal(JSON.stringify(body).includes('sk-secret'),false);
});
test('consent accepts a same-session approval link from a delegated browser',async()=>{
 const {authHandler,ORIGIN}=await import('../src/auth.mjs');
 const env={OAUTH_KV:{get:async()=>({session:'browser-session',auth:{scope:['rts:edit']},clientName:'Chat'}),delete:async()=>{}},OAUTH_PROVIDER:{completeAuthorization:async()=>({redirectTo:'https://chatgpt.com/return'})}};
 const request=new Request(ORIGIN+'/consent?consent=consent-id&decision=allow',{headers:{Cookie:'__Host-rts-auth=browser-session',Origin:'https://chatgpt.com'}});
 const response=await authHandler.fetch(request,env);
 assert.equal(response.status,302);
 assert.equal(response.headers.get('Location'),'https://chatgpt.com/return');
});
test('authorization request binds a short-lived browser cookie to the login state',async()=>{
 const {authHandler,ORIGIN}=await import('../src/auth.mjs');let record;
 const env={RTS_OAUTH_CLIENT_ID:'client',OAUTH_PROVIDER:{parseAuthRequest:async()=>({clientId:'chat',scope:['rts:edit']}),lookupClient:async()=>({clientName:'Private Chat'})},OAUTH_KV:{put:async(...args)=>{record=args;}}};
 const result=await authHandler.fetch(new Request(ORIGIN+'/authorize'),env);
 assert.equal(result.status,302);assert.match(result.headers.get('Set-Cookie'),/HttpOnly; Secure; SameSite=Lax/);
 assert.equal(record[2].expirationTtl,600);
 assert.equal(new URL(result.headers.get('Location')).searchParams.get('redirect_uri'),ORIGIN+'/github/callback');
});
test('unexpected authorization errors record only a safe diagnostic stage and never raw request data',async(t)=>{
 const {authHandler,ORIGIN}=await import('../src/auth.mjs');
 const sensitive='fake-private-oauth-value';
 const logs=[];t.mock.method(console,'error',(...args)=>logs.push(args));
 const result=await authHandler.fetch(new Request(ORIGIN+'/authorize?state='+sensitive),{
  OAUTH_PROVIDER:{parseAuthRequest:async()=>{throw Error('Invalid redirect_uri: '+sensitive);}}
 });
 assert.equal(result.status,400);
 assert.equal(await result.text(),'Unable to complete sign-in. Start again.');
 assert.equal(logs.length,1);
 assert.deepEqual(logs[0],[{event:'rts_oauth_error',stage:'authorize_parse',reason:'invalid_redirect_uri'}]);
 assert.equal(JSON.stringify(logs).includes(sensitive),false);
});
test('callback and consent failures report the stage without leaking a private OAuth value',async(t)=>{
 const {authHandler,ORIGIN}=await import('../src/auth.mjs');
 const sensitive='fake-private-oauth-value';
 const logs=[];t.mock.method(console,'error',(...args)=>logs.push(args));
 const callback=await authHandler.fetch(new Request(ORIGIN+'/github/callback?state=state&code='+sensitive,{headers:{Cookie:'__Host-rts-auth=state'}}),{
  OAUTH_KV:{get:async()=>{throw Error(sensitive);}}
 });
 assert.equal(callback.status,400);
 const consent=await authHandler.fetch(new Request(ORIGIN+'/consent?consent=consent-id&decision=allow',{headers:{Cookie:'__Host-rts-auth=session'}}),{
  OAUTH_KV:{get:async()=>({session:'session',auth:{scope:['rts:edit']},clientName:'Chat'}),delete:async()=>{}},
  OAUTH_PROVIDER:{completeAuthorization:async()=>{throw Error(sensitive);}}
 });
 assert.equal(consent.status,400);
 assert.deepEqual(logs,[
  [{event:'rts_oauth_error',stage:'callback_read_state',reason:'unexpected_error'}],
  [{event:'rts_oauth_error',stage:'consent_complete_authorization',reason:'unexpected_error'}]
 ]);
 assert.equal(JSON.stringify(logs).includes(sensitive),false);
});
