// Website contact form: one GHL contact + one task for Dwad. No marketing enrolment.
// Spam layers: same-origin, honeypot, minimum fill time, link limit, per-IP rate limit (caller).
import {requestGhl} from "./ghl.js";

const text=(v,max,req)=>typeof v==="string"&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)&&(!req||v.trim().length>0);

export function checkContact(body,now=Date.now()){
  if(!body||typeof body!=="object")return {error:"Invalid request"};
  if(body.website)return {spam:true};                       // honeypot filled: bot
  if(!(Number.isFinite(body.startedAt)&&now-body.startedAt>=4000&&now-body.startedAt<86400000))return {spam:true}; // filled in under 4s or stale
  if(!text(body.name,120,true)||!text(body.email,200,true)||!text(body.message,1500,true))return {error:"Please fill in your name, email and message."};
  const email=body.email.trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\r\n]/.test(body.name+email))return {error:"Please check your email address."};
  if((body.message.match(/https?:\/\/|www\./gi)||[]).length>2)return {spam:true};
  if(body.consent!==true)return {error:"Please tick the consent box."};
  return {ok:true,name:body.name.trim(),email,message:body.message.trim()};
}

export async function deliverContact(env,c,now=Date.now()){
  if(!env.GHL_API_TOKEN||!env.GHL_LOCATION_ID||!env.GHL_OWNER_ID)throw new Error("CRM not configured");
  const api=(p,m,b)=>requestGhl(env,p,m,b);
  const r=await api("/contacts/upsert","POST",{locationId:env.GHL_LOCATION_ID,name:c.name,email:c.email,assignedTo:env.GHL_OWNER_ID,source:"Website contact form",createNewIfDuplicateAllowed:false});
  const contact=r.contact;
  if(!contact?.id||contact.locationId!==env.GHL_LOCATION_ID)throw new Error("CRM location mismatch");
  const t=await api(`/contacts/${encodeURIComponent(contact.id)}/tasks`,"POST",{title:`Website message: ${c.name}`.slice(0,200),body:`Website contact form, ${new Date(now).toISOString()}\n\n${c.message}`,dueDate:new Date(now+86400000).toISOString(),completed:false,assignedTo:env.GHL_OWNER_ID});
  if(!t.task?.id)throw new Error("Missing task acknowledgement");
  return true;
}
