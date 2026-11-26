// Gaps2Gains-only CRM delivery. No marketing enrolment, SMS or customer email.
export async function requestGhl(env,path,method='GET',body){
  const version=path.startsWith('/opportunities/')?'v3':'2021-07-28';
  const response=await fetch(`https://services.leadconnectorhq.com${path}`,{method,signal:AbortSignal.timeout(8000),headers:{authorization:`Bearer ${env.GHL_API_TOKEN}`,version,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  if(response.status===404 && (method==='GET'||method==='DELETE'))return {missing:true};
  if(!response.ok)throw Object.assign(new Error('CRM did not acknowledge the request'),{httpStatus:response.status});
  if(response.status===204)return {};
  return response.json();
}

export async function deliverGhl(db, env, id, stage, now=Date.now()) {
  if (!env.GHL_API_TOKEN || !env.GHL_LOCATION_ID || !env.GHL_OWNER_ID || !env.GHL_ASSESSMENT_FIELD_ID || !env.GHL_PIPELINE_ID || !env.GHL_NEW_LEAD_STAGE_ID) return 'not-configured';
  const key=`${id}/${stage}`;
  const row=await db.prepare('SELECT * FROM lead_notifications WHERE id = ?').bind(key).first();
  if(!row)return 'not-queued';
  if(row.status==='sent')return 'duplicate';
  if(row.status==='attention')return 'attention';
  if(row.next_attempt_at>now)return 'queued';
  // Freeze each submission's details. Its task is an immutable dated assessment;
  // the contact field is a convenience copy, not the assessment source of truth.
  const d=JSON.parse(row.detail);
  const reference=`GapCheck ${key}`;
  const summary=[reference,`Received: ${d.created_at}`,`Stage: ${stage==='review'?'Scoping requested':'GapCheck completed'}`,`Company: ${d.company || "Not supplied"}`,`Process score: ${d.score}/100 (self-reported, not a financial estimate)`,`Fit: ${d.fitStatus}`,`Fit flags: ${(d.fitReasons||[]).join(', ')||'None; confirm manually'}`,d.fitText,`Priority: ${d.wish||'Not supplied'}`,'Consent: inquiry follow-up only. No newsletter or unrelated marketing.',d.answersText].join('\n\n');
  const claim=await db.prepare("UPDATE lead_notifications SET status = 'sending', message = ?, first_attempt_at = COALESCE(first_attempt_at, ?), next_attempt_at = ?, attempts = attempts + 1 WHERE id = ? AND status IN ('pending', 'retry', 'sending') AND next_attempt_at <= ?").bind(summary,now,now+60000,key,now).run();
  if(!claim.meta?.changes)return 'queued';
  const api=(path,method,body)=>requestGhl(env,path,method,body);
  let phase='contact';
  try {
    // Email-based upsert does not replace existing tags or DND/consent settings.
    const result=await api('/contacts/upsert','POST',{locationId:env.GHL_LOCATION_ID,name:d.name,email:d.email,...(d.company?{companyName:d.company}:{}),assignedTo:env.GHL_OWNER_ID,createNewIfDuplicateAllowed:false});
    const contact=result.contact;
    if(!contact?.id || contact.locationId!==env.GHL_LOCATION_ID)throw new Error('CRM location mismatch');
    const contactPath=`/contacts/${encodeURIComponent(contact.id)}`;
    phase='task';
    const existing=await api(`${contactPath}/tasks`);
    if(!Array.isArray(existing.tasks))throw new Error('Missing task list');
    let task=existing.tasks.find(t=>t.body?.startsWith(reference+'\n'));
    if(!task){
      const created=await api(`${contactPath}/tasks`,'POST',{title:`GapCheck ${stage==='review'?'scoping request':'lead'}: ${d.company || d.name}`.slice(0,200),body:summary,dueDate:new Date(row.created_at+86400000).toISOString(),completed:false,assignedTo:env.GHL_OWNER_ID});
      task=created.task;
    }
    if(!task?.id)throw new Error('Missing task acknowledgement');
    // Retain the owned remote IDs even if a later readback or field write fails.
    await db.prepare('UPDATE lead_notifications SET provider_id = ? WHERE id = ?').bind(`ghl:${contact.id}:${task.id}`,key).run();
    // Verify persisted task, including all 14 answers and qualification details.
    const verified=await api(`${contactPath}/tasks/${encodeURIComponent(task.id)}`);
    if(verified.task?.body!==summary || verified.task?.assignedTo!==env.GHL_OWNER_ID)throw new Error('Task readback mismatch');
    // Do not let a delayed score delivery overwrite the subsequent review field.
    const lead=await db.prepare('SELECT payload FROM leads WHERE id = ?').bind(id).first();
    const latest=lead?.payload?JSON.parse(lead.payload):null;
    if(latest?.stage===stage){
      phase='assessment';
      await api(contactPath,'PUT',{customFields:[{id:env.GHL_ASSESSMENT_FIELD_ID,fieldValue:summary}]});
      const saved=await api(contactPath);
      if(saved.contact?.locationId!==env.GHL_LOCATION_ID || saved.contact?.assignedTo!==env.GHL_OWNER_ID || saved.contact?.customFields?.find(f=>f.id===env.GHL_ASSESSMENT_FIELD_ID)?.value!==summary)throw new Error('Contact readback mismatch');
    }
    phase='opportunity-search';
    const query=new URLSearchParams({locationId:env.GHL_LOCATION_ID,pipelineId:env.GHL_PIPELINE_ID,contactId:contact.id,status:'all',limit:'100'});
    const found=await api(`/opportunities/search?${query}`);
    if(!Array.isArray(found.opportunities))throw new Error('Missing opportunity list');
    let opportunity=found.opportunities.find(item=>item.pipelineId===env.GHL_PIPELINE_ID && item.contact?.id===contact.id);
    if(!opportunity){
      phase='opportunity-create';
      const created=await api('/opportunities/','POST',{pipelineId:env.GHL_PIPELINE_ID,pipelineStageId:env.GHL_NEW_LEAD_STAGE_ID,locationId:env.GHL_LOCATION_ID,name:`${d.company || d.name} | GapCheck`.slice(0,200),status:'open',contactId:contact.id,assignedTo:env.GHL_OWNER_ID});
      opportunity=created.opportunity;
    }
    if(!opportunity?.id)throw new Error('Missing opportunity acknowledgement');
    phase='opportunity-readback';
    const savedOpportunity=await api(`/opportunities/${encodeURIComponent(opportunity.id)}`);
    const persisted=savedOpportunity.opportunity;
    if(persisted?.locationId!==env.GHL_LOCATION_ID || persisted?.pipelineId!==env.GHL_PIPELINE_ID || persisted?.contact?.id!==contact.id || persisted?.assignedTo!==env.GHL_OWNER_ID)throw new Error('Opportunity readback mismatch');
    await db.prepare("UPDATE lead_notifications SET status = 'sent', provider_id = ? WHERE id = ?").bind(`ghl:${contact.id}:${task.id}:${opportunity.id}`,key).run();
    return 'sent';
  } catch(error) {
    await db.prepare("UPDATE lead_notifications SET status = 'retry', next_attempt_at = ? WHERE id = ? AND status != 'sent'").bind(now+Math.min(3600000,60000*2**Math.min(row.attempts,10)),key).run();
    console.error(JSON.stringify({event:'gapcheck_crm_retry',id:key,phase,httpStatus:error.httpStatus||null}));
    return 'failed';
  }
}

// Remove only our assessment copies. Never delete the shared CRM contact,
// other tasks, correspondence, consent settings, or later assessments.
export async function purgeGhlAssessments(db,env,cutoff){
  const expired=await db.prepare('SELECT id FROM leads WHERE created_at <= ? ORDER BY created_at LIMIT 20').bind(cutoff).all();
  let deleted=0;
  for(const lead of expired.results){
    try {
      const copies=await db.prepare("SELECT provider_id FROM lead_notifications WHERE lead_id = ? AND provider_id LIKE 'ghl:%'").bind(lead.id).all();
      for(const copy of copies.results){
        if(!env.GHL_API_TOKEN)throw new Error('CRM cleanup needs its credential');
        const [,contactId,taskId]=copy.provider_id.split(':');
        const path=`/contacts/${encodeURIComponent(contactId)}`;
        const record=await requestGhl(env,path);
        if(!record.missing && record.contact?.locationId!==env.GHL_LOCATION_ID)throw new Error('CRM cleanup location mismatch');
        if(record.missing)continue;
        const task=await requestGhl(env,`${path}/tasks/${encodeURIComponent(taskId)}`);
        if(!task.missing){
          if(!task.task?.body?.startsWith(`GapCheck ${lead.id}/`))throw new Error('Assessment task has changed');
          await requestGhl(env,`${path}/tasks/${encodeURIComponent(taskId)}`,'DELETE');
          if(!(await requestGhl(env,`${path}/tasks/${encodeURIComponent(taskId)}`)).missing)throw new Error('Assessment task removal not confirmed');
        }
        const field=record.contact?.customFields?.find(f=>f.id===env.GHL_ASSESSMENT_FIELD_ID);
        if(typeof field?.value==='string' && field.value.startsWith(`GapCheck ${lead.id}/`)){
          await requestGhl(env,path,'PUT',{customFields:[{id:env.GHL_ASSESSMENT_FIELD_ID,fieldValue:''}]});
          const saved=await requestGhl(env,path);
          const remaining=saved.contact?.customFields?.find(f=>f.id===env.GHL_ASSESSMENT_FIELD_ID)?.value;
          if(!saved.missing && (saved.contact?.locationId!==env.GHL_LOCATION_ID || (typeof remaining==='string' && remaining.startsWith(`GapCheck ${lead.id}/`))))throw new Error('Assessment field removal not confirmed');
        }
      }
      const removed=await db.batch([
        db.prepare('DELETE FROM lead_notifications WHERE lead_id = ?').bind(lead.id),
        db.prepare('DELETE FROM leads WHERE id = ?').bind(lead.id)
      ]);
      deleted+=removed[1].meta.changes;
    } catch { console.error(JSON.stringify({event:'assessment_retention_retry',id:lead.id})); }
  }
  return deleted;
}
