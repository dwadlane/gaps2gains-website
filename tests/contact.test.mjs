import test from "node:test";
import assert from "node:assert/strict";
import {checkContact, deliverContact} from "../server/contact.js";
const now=1_800_000_000_000, ok={name:"Ann",email:"Ann@Example.com",message:"Hi",consent:true,startedAt:now-10000};
test("contact form: valid, bots and bad input",()=>{
  assert.deepEqual(checkContact(ok,now),{ok:true,name:"Ann",email:"ann@example.com",message:"Hi"});
  assert.equal(checkContact({...ok,website:"x"},now).spam,true);
  assert.equal(checkContact({...ok,startedAt:now-1000},now).spam,true);
  assert.equal(checkContact({...ok,message:"http://a http://b http://c"},now).spam,true);
  assert.ok(checkContact({...ok,email:"nope"},now).error);
  assert.ok(checkContact({...ok,consent:false},now).error);
});
test("contact form: delivers one contact and one task to GHL",async t=>{
  const calls=[];const real=globalThis.fetch;t.after(()=>globalThis.fetch=real);
  globalThis.fetch=async(url,init)=>{calls.push([new URL(url).pathname,init.method]);const p=new URL(url).pathname;
    return new Response(JSON.stringify(p.endsWith("/upsert")?{contact:{id:"c1",locationId:"L"}}:{task:{id:"t1"}}),{status:200});};
  assert.equal(await deliverContact({GHL_API_TOKEN:"x",GHL_LOCATION_ID:"L",GHL_OWNER_ID:"o"},{name:"Ann",email:"ann@example.com",message:"Hi"},now),true);
  assert.deepEqual(calls,[["/contacts/upsert","POST"],["/contacts/c1/tasks","POST"]]);
});
