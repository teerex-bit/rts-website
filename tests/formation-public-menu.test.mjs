import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('Formation introduction uses shared site menu without a second links row',()=>{
 const html=read('public/formation/index.html');
 const nav=html.match(/<nav id="main-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
 assert.ok(nav);assert.equal((nav.match(/<a /g)||[]).length,8);
 assert.match(html,/<button[^>]*class="menu"[^>]*aria-expanded="false"[^>]*aria-controls="main-nav">Menu<\/button>/);
 assert.match(nav,/href="\/formation\/" class="is-active" aria-current="page"/);
 assert.doesNotMatch(html,/context-nav__public/);
 assert.match(html,/class="context-nav__back" href="\/"/);
 assert.match(html,/class="rts-give-link" href="\/give\/"/);
 assert.match(html,/src="\/assets\/site.js"/);
 assert.match(html,/href="\/assets\/css\/public-header-navigation.css"/);
 assert.match(html,/href="\/assets\/css\/site-chrome-consistency.css/);
});
