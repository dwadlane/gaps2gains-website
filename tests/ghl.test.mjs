import test from 'node:test';
import assert from 'node:assert/strict';
import {createDatabase} from '../scripts/local-db.mjs';
import {deliverNotification} from '../server/notifications.js';
import {purgeGhlAssessments} from '../server/ghl.js';

const env={GHL_API_TOKEN:'synthetic-only',GHL_LOCATION_ID:'test-location',GHL_OWNER_ID:'test-owner',GHL_ASSESSMENT_FIELD_ID:'test-field',GHL_PIPELINE_ID:'test-pipeline',GHL_NEW_LEAD_STAGE_ID:'test-stage'};
function setup(t){
 const db=createDatabase();t.after(()=>db.close());const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original});
 const id=crypto.randomUUID(),now=Date.now();
 db.sqlite.prepare('INSERT INTO leads (id,created_at,name,email,company,score,payload) VALUES (?,?,?,?,?,?,?)').run(id,new Date(now).toISOString(),'Synthetic Owner','synthetic@example.com','Synthetic Firm',33,JSON.stringify({stage:'score'}));
 const detail={created_at:new Date(now).toISOString(),name:'Synthetic Owner',email:'synthetic@example.com',company:'Synthetic Firm',score:33,fitStatus:'ready',fitReasons:[],fitText:'budget: US$1,000 to US$2,500',answersText:'All fourteen synthetic answers',wish:'Less chasing'};
 db.sqlite.prepare('INSERT INTO lead_notifications (id,lead_id,stage,detail,created_at) VALUES (?,?,?,?,?)').run(id+'/score',id,'score',JSON.stringify(detail),now);
 return {db,id,now};
}
for (const company of ['Synthetic Firm', '']) test(`GHL delivery preserves contact data and names follow-up records with company ${company || 'omitted'}`,async t=>{
 const {db,id,now}=setup(t);const calls=[];let task,opportunity;
 const rowDetail=db.sqlite.prepare('SELECT detail FROM lead_notifications WHERE id = ?').get(id+'/score');
 const detail=JSON.parse(rowDetail.detail);detail.company=company;
 db.sqlite.prepare('UPDATE lead_notifications SET detail = ? WHERE id = ?').run(JSON.stringify(detail),id+'/score');
 globalThis.fetch=async(url,options)=>{
  const body=options.body?JSON.parse(options.body):null;calls.push({url,options,body});
  if(url.endsWith('/contacts/upsert'))return Response.json({contact:{id:'contact1',locationId:env.GHL_LOCATION_ID}});
  if(url.endsWith('/tasks')&&options.method==='GET')return Response.json({tasks:[]});
  if(url.endsWith('/tasks')){task={id:'task1',...body};return Response.json({task})}
  if(url.endsWith('/tasks/task1'))return Response.json({task});
  if(url.includes('/opportunities/search?')){
   const query=new URL(url).searchParams;
   if(options.headers.version!=='v3'&&query.has('locationId'))return Response.json({message:'location_id is required by the legacy API'},{status:422});
   assert.equal(query.get('contactId'),'contact1');assert.equal(query.get('pipelineId'),env.GHL_PIPELINE_ID);
   return Response.json({opportunities:[]});
  }
  if(url.endsWith('/opportunities/')){opportunity={id:'opportunity1',contact:{id:'contact1'},...body};return Response.json({opportunity})}
  if(url.endsWith('/opportunities/opportunity1'))return Response.json({opportunity});
  return Response.json({contact:{id:'contact1',locationId:env.GHL_LOCATION_ID,assignedTo:env.GHL_OWNER_ID,customFields:[{id:env.GHL_ASSESSMENT_FIELD_ID,value:task.body}]}});
 };
 assert.equal(await deliverNotification(db,env,id,'score',now),'sent');
 assert.match(task.body,/budget: US\$1,000/);assert.match(task.body,/fourteen synthetic answers/);assert.equal(task.assignedTo,'test-owner');
 assert.equal(calls[0].body.companyName,company || undefined);assert.equal(task.title,`GapCheck lead: ${company || 'Synthetic Owner'}`);assert.equal(opportunity.name,`${company || 'Synthetic Owner'} | GapCheck`);
 assert.equal(calls[0].body.assignedTo,'test-owner');assert.equal(calls[0].body.tags,undefined);assert.equal(calls[0].body.dnd,undefined);
 assert.equal(opportunity.pipelineId,'test-pipeline');assert.equal(opportunity.pipelineStageId,'test-stage');assert.equal(opportunity.assignedTo,'test-owner');
 assert.ok(calls.every(c=>c.options.headers.authorization==='Bearer synthetic-only'));
 const row=db.sqlite.prepare('SELECT status,provider_id FROM lead_notifications').get();assert.equal(row.status,'sent');assert.equal(row.provider_id,'ghl:contact1:task1:opportunity1');
 assert.equal(await deliverNotification(db,env,id,'score',now),'duplicate');assert.equal(calls.length,9);
});
test('GHL failure keeps the durable lead and retries without duplicating acknowledged CRM records',async t=>{
 const {db,id,now}=setup(t);let task,opportunity,taskCreates=0,opportunityCreates=0,fail=true;
 globalThis.fetch=async(url,options)=>{
  if(url.endsWith('/contacts/upsert'))return Response.json({contact:{id:'contact1',locationId:env.GHL_LOCATION_ID}});
  if(url.endsWith('/tasks')&&options.method==='GET')return Response.json({tasks:task?[task]:[]});
  if(url.endsWith('/tasks')){taskCreates++;task={id:'task1',...JSON.parse(options.body)};return Response.json({task})}
  if(url.endsWith('/tasks/task1')){if(fail)throw new Error('Transient readback failure');return Response.json({task})}
  if(url.includes('/opportunities/search?'))return Response.json({opportunities:opportunity?[opportunity]:[]});
  if(url.endsWith('/opportunities/')){opportunityCreates++;opportunity={id:'opportunity1',contact:{id:'contact1'},...JSON.parse(options.body)};return Response.json({opportunity})}
  if(url.endsWith('/opportunities/opportunity1'))return Response.json({opportunity});
  return Response.json({contact:{id:'contact1',locationId:env.GHL_LOCATION_ID,assignedTo:env.GHL_OWNER_ID,customFields:[{id:env.GHL_ASSESSMENT_FIELD_ID,value:task.body}]}});
 };
 assert.equal(await deliverNotification(db,env,id,'score',now),'failed');
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM leads').get().n,1);
 assert.equal(db.sqlite.prepare('SELECT provider_id FROM lead_notifications').get().provider_id,'ghl:contact1:task1');
 fail=false;assert.equal(await deliverNotification(db,env,id,'score',now+60001),'sent');assert.equal(taskCreates,1);assert.equal(opportunityCreates,1);
});
test('GHL delivery fails closed for a mismatched account or missing credential',async t=>{
 const {db,id,now}=setup(t);let count=0;
 globalThis.fetch=async()=>{count++;return Response.json({contact:{id:'contact1',locationId:'wrong-location'}})};
 assert.equal(await deliverNotification(db,{...env,GHL_API_TOKEN:''},id,'score',now),'not-configured');assert.equal(count,0);
 assert.equal(await deliverNotification(db,env,id,'score',now),'failed');assert.equal(count,1);
 assert.equal(db.sqlite.prepare('SELECT status FROM lead_notifications').get().status,'retry');
});
test('concurrent GHL deliveries share one outbox lease',async t=>{
 const {db,id,now}=setup(t);let calls=0;
 globalThis.fetch=async()=>{calls++;throw new Error('Synthetic outage')};
 const results=await Promise.all([deliverNotification(db,env,id,'score',now),deliverNotification(db,env,id,'score',now)]);
 assert.deepEqual(results.sort(),['failed','queued']);assert.equal(calls,1);
});

function expired(t){
 const state=setup(t);
 state.db.sqlite.prepare('UPDATE leads SET created_at = ?').run('2024-01-01T00:00:00.000Z');
 state.db.sqlite.prepare("UPDATE lead_notifications SET status = 'sent', provider_id = ?").run('ghl:contact1:task1');
 return state;
}
test('retention removes only owned assessment copies and verifies remote removal first',async t=>{
 const {db,id}=expired(t);const calls=[];let taskExists=true,field=`GapCheck ${id}/score\n\nOld assessment`;
 globalThis.fetch=async(url,options)=>{
  calls.push([url,options.method]);
  if(url.endsWith('/tasks/task1')){
   if(options.method==='DELETE'){taskExists=false;return new Response(null,{status:204})}
   return taskExists?Response.json({task:{body:`GapCheck ${id}/score\n\nOld assessment`}}):new Response(null,{status:404});
  }
  if(options.method==='PUT')field=JSON.parse(options.body).customFields[0].fieldValue;
  return Response.json({contact:{locationId:env.GHL_LOCATION_ID,customFields:[{id:env.GHL_ASSESSMENT_FIELD_ID,value:field}]}});
 };
 assert.equal(await purgeGhlAssessments(db,env,'2025-01-01T00:00:00.000Z'),1);
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM leads').get().n,0);
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM lead_notifications').get().n,0);
 assert.equal(field,'');assert.equal(calls.filter(([url,method])=>method==='DELETE'&&!url.endsWith('/tasks/task1')).length,0);
});
test('retention keeps the durable record when the remote task deletion does not persist',async t=>{
 const {db,id}=expired(t);t.mock.method(console,'error',()=>{});
 globalThis.fetch=async(url)=>url.endsWith('/tasks/task1')?Response.json({task:{body:`GapCheck ${id}/score\n\nOld assessment`}}):Response.json({contact:{locationId:env.GHL_LOCATION_ID}});
 assert.equal(await purgeGhlAssessments(db,env,'2025-01-01T00:00:00.000Z'),0);
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM leads').get().n,1);
});
test('retention preserves later assessments and rejects a different GHL location',async t=>{
 const {db}=expired(t);let writes=0,wrongLocation=true;t.mock.method(console,'error',()=>{});
 globalThis.fetch=async(url,options)=>{
  if(options.method!=='GET')writes++;
  if(url.endsWith('/tasks/task1'))return new Response(null,{status:404});
  return Response.json({contact:{locationId:wrongLocation?'other-account':env.GHL_LOCATION_ID,customFields:[{id:env.GHL_ASSESSMENT_FIELD_ID,value:'GapCheck a-later-assessment/score\n\nKeep this'}]}});
 };
 assert.equal(await purgeGhlAssessments(db,env,'2025-01-01T00:00:00.000Z'),0);assert.equal(writes,0);
 wrongLocation=false;
 assert.equal(await purgeGhlAssessments(db,env,'2025-01-01T00:00:00.000Z'),1);assert.equal(writes,0);
});
test('retention needs a credential for acknowledged GHL copies and leaves changed tasks intact',async t=>{
 const {db}=expired(t);let writes=0;t.mock.method(console,'error',()=>{});
 globalThis.fetch=async(url,options)=>{
  if(options.method!=='GET')writes++;
  return url.endsWith('/tasks/task1')?Response.json({task:{body:'Manually replaced by the owner'}}):Response.json({contact:{locationId:env.GHL_LOCATION_ID}});
 };
 assert.equal(await purgeGhlAssessments(db,{...env,GHL_API_TOKEN:''},'2025-01-01T00:00:00.000Z'),0);
 assert.equal(await purgeGhlAssessments(db,env,'2025-01-01T00:00:00.000Z'),0);assert.equal(writes,0);
});
