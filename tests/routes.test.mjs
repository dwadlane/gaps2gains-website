import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../server/index.js';
import {createDatabase} from '../scripts/local-db.mjs';
const fileOf=r=>r==='free-assessment'?'gapcheck':r;
const routes=['free-assessment','gapmap','case-studies','about','call','results','privacy','terms'];
test('clean destinations serve the expected document and booking alone permits its frame',async()=>{
 for(const route of ['',...routes]){
  let requested;
  const response=await worker.fetch(new Request('https://example.com/'+route+'?utm_source=linkedin'),{ASSETS:{fetch:async request=>{requested=new URL(request.url);return new Response('page',{headers:{'content-type':'text/html'}})}}});
  assert.equal(response.status,200);assert.equal(requested.pathname,'/'+(fileOf(route)||'index')+'.html');assert.equal(requested.search,'?utm_source=linkedin');
  assert.equal(response.headers.get('content-security-policy').includes('https://api.leadconnectorhq.com'),route==='call');
  assert.equal(response.headers.get('cache-control'),'no-store');
 }
});
test('legacy and trailing-slash destinations permanently redirect without losing query attribution',async()=>{
 const redirects={'index.html':'','index':'','proof.html':'case-studies','proof':'case-studies','proof/':'case-studies'};
 for(const route of routes){redirects[fileOf(route)+'.html']=route;redirects[route+'/']=route}
 redirects['gapcheck']='free-assessment';redirects['gapcheck/']='free-assessment';
 for(const [legacy,canonical] of Object.entries(redirects)){
  const response=await worker.fetch(new Request('https://example.com/'+legacy+'?utm_source=linkedin&utm_campaign=owner%20gaps&ref=old'),{});
  assert.equal(response.status,308,legacy);assert.equal(response.headers.get('location'),'https://example.com/'+canonical+'?utm_source=linkedin&utm_campaign=owner%20gaps&ref=old');
 }
});
test('new destinations record anonymous page categories without storing full URLs',async t=>{
 const DB=createDatabase();t.after(()=>DB.close());
 for(const page of ['case-studies','about']){
  const response=await worker.fetch(new Request('https://example.com/api/event',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({page,event:'page_view',source:'linkedin'})}),{DB});
  assert.equal(response.status,200);
  assert.equal(DB.sqlite.prepare('SELECT count FROM event_counts WHERE page=?').get(page).count,1);
 }
});
test.skip('[superseded by 2026-10-04 comic site] published links and metadata use canonical paths, with founder and delivery evidence separate',()=>{
 for(const page of ['index',...routes]){
  const source=readFileSync(new URL('../'+page+'.html',import.meta.url),'utf8');
  assert.doesNotMatch(source,/(?:href|content)="(?:https:\/\/gaps2gains.com\/|\/)?[^"\s]*\.html(?:[#?"])/);
  assert.match(source,/href="\/about">About<\/a>/);
  assert.match(source,/class="nav-contact" href="\/call"/);
 }
 const cases=readFileSync(new URL('../case-studies.html',import.meta.url),'utf8');
 assert.doesNotMatch(cases,/Woosa|Bond University|RE\/MAX|Remax/);
 assert.match(cases,/Staff materials/);assert.match(cases,/approved account access/);assert.match(cases,/Quotes are still being built/);
 const about=readFileSync(new URL('../about.html',import.meta.url),'utf8');
 for(const fact of ['September 2010 to June 2013','March 2010 to January 2011','7 years','AgentOS'])assert.ok(about.includes(fact),fact);
});
