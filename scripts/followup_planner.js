/* Genesis FP-1 durable follow-up planner. No provider API calls: actual scheduler,
 * worker and delivery are supplied by an authorized adapter. Shared with GAS.
 */
var FollowupPlanner=(function(){
 'use strict';
 var V=1, LIMIT=10, PAGE=10;
 function fail(code,msg){var e=new Error(msg);e.code=code;throw e;}
 function need(v,c,m){if(!v)fail(c,m);}
 function obj(v){return v&&typeof v==='object'&&!Array.isArray(v);}
 function own(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
 function can(o){if(Array.isArray(o))return '['+o.map(can).join(',')+']';if(obj(o))return '{'+Object.keys(o).sort().map(function(k){return JSON.stringify(k)+':'+can(o[k]);}).join(',')+'}';return JSON.stringify(o);}
 function str(v,n){return typeof v==='string'&&v.trim().length>0&&v.length<=n;}
 function norm(s){return String(s).normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();}
 function stamp(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString()===s.replace(/Z$/,s.indexOf('.')<0?'.000Z':'Z');}
 function millis(s){need(stamp(s),'FP_TIME','UTC ISO timestamp required');return Date.parse(s);}
 function tz(s){if(!str(s,80))return false;try{new Intl.DateTimeFormat('en',{timeZone:s}).format(new Date(0));return true;}catch(e){return false;}}
 function clock(s){return typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);}
 function quiet(n,now){
  if(!n.quiet_start)return false;
  var f=new Intl.DateTimeFormat('en-GB',{timeZone:n.timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),t=f.format(new Date(now));
  return n.quiet_start<n.quiet_end?t>=n.quiet_start&&t<n.quiet_end:t>=n.quiet_start||t<n.quiet_end;
 }
 function json(s,code){try{return JSON.parse(s);}catch(e){fail(code,'Malformed planner JSON');}}
 function lines(s){return s===''?[]:s.replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');}
 function notification(n){need(obj(n)&&typeof n.consent==='boolean'&&['VERIFIED','DISABLED','UNVERIFIED','UNSUPPORTED'].indexOf(n.status)>=0&&tz(n.timezone),'FP_NOTIFY','Explicit notification consent/status/timezone required');
   need((n.channel==null||str(n.channel,120))&&(n.verification_evidence==null||str(n.verification_evidence,500)),'FP_NOTIFY','Invalid channel or verification evidence');
   need(n.status!=='VERIFIED'||(n.consent&&str(n.channel,120)&&str(n.verification_evidence,500)),'FP_NOTIFY','Verified delivery needs consent, channel and evidence');
   need((n.quiet_start==null&&n.quiet_end==null)||(clock(n.quiet_start)&&clock(n.quiet_end)&&n.quiet_start!==n.quiet_end),'FP_NOTIFY','Quiet hours invalid');
   return {consent:n.consent,status:n.status,channel:n.channel||null,verification_evidence:n.verification_evidence||null,timezone:n.timezone,quiet_start:n.quiet_start||null,quiet_end:n.quiet_end||null};
 }
 function validatePlan(r,now,hash){
  var p=r.plan;need(obj(p)&&str(p.purpose,500)&&str(p.source_ref,1000)&&str(p.check_scope,2000)&&str(p.alert_when,1000)&&str(p.stop_when,1000),'FP_FIELDS','Purpose/source/scope/alert/stop required');
  need(str(p.source_context,1000)&&str(p.authorization_ref,500)&&p.permission==='READ_REPORT_ONLY'&&!/^EXAMPLE_ONLY/.test(p.authorization_ref)&&!/^EXAMPLE_ONLY/.test(p.source_ref),'FP_SCOPE','Authorized read/report scope and context required');
  need(p.task_code==null||str(p.task_code,100),'FP_FIELDS','Invalid linked code');
  var t=p.trigger;need(obj(t)&&['once','recurring','event','watchdog'].indexOf(t.kind)>=0&&tz(t.timezone),'FP_TIME','Invalid trigger/timezone');
  var first=millis(t.first_at),expires=millis(t.expires_at);
  need(expires>now&&expires>first&&first>=now-60000&&expires-now<=366*86400000,'FP_TIME','Bounded future trigger and expiration required');
  var runs=t.max_runs;need(Number.isInteger(runs)&&runs>=1&&runs<=366,'FP_TIME','Bounded run count (1-366) required');
  if(t.kind==='once')need(runs===1,'FP_TIME','One-off must run once');
  if(t.kind==='recurring')need(Number.isInteger(t.interval_minutes)&&t.interval_minutes>=15&&t.interval_minutes<=525600,'FP_TIME','Recurring interval >=15 min required');
  if(t.kind==='event')need(str(t.event_source,300),'FP_TIME','Verified event source needed at binding');
  if(t.kind==='watchdog'){
   need(str(p.task_code,100)&&str(p.checkpoint_ref,1000)&&str(p.completion_criteria,2000),'FP_WATCHDOG','TaskCode, durable checkpoint and completion criteria required');
   need(Number.isInteger(t.interval_minutes)&&t.interval_minutes>=1&&t.interval_minutes<=1440,'FP_TIME','Watchdog interval 1–1440 min required');
  }
  var k=hash(can(t.kind==='watchdog'?['watchdog',p.task_code]:[norm(p.purpose),norm(p.source_ref),norm(p.check_scope),p.task_code||null,t.kind]));
  var out={purpose:p.purpose,source_ref:p.source_ref,source_context:p.source_context,task_code:p.task_code||null,check_scope:p.check_scope,
    alert_when:p.alert_when,stop_when:p.stop_when,permission:p.permission,authorization_ref:p.authorization_ref,trigger:{kind:t.kind,timezone:t.timezone,first_at:new Date(first).toISOString(),expires_at:new Date(expires).toISOString(),max_runs:runs,interval_minutes:['recurring','watchdog'].indexOf(t.kind)>=0?t.interval_minutes:null,event_source:t.kind==='event'?t.event_source:null},notification:notification(p.notification),dedup_key:k};
  if(t.kind==='watchdog'){out.checkpoint_ref=p.checkpoint_ref;out.completion_criteria=p.completion_criteria;}return out;
 }
 function end(s,reason){s.state='STOPPED';s.stop_reason=reason;s.next_at=null;s.cancel_pending=!!s.scheduler&&!s.scheduler.cancelled;s.run=null;return s;}
 function isWatch(s){return s.plan.trigger.kind==='watchdog';}
 function watchdogAlert(s,summary,sources,kind,hash){
  if(!s.plan.notification.consent||s.plan.notification.status!=='VERIFIED')return;
  var key=hash(s.id+'|watchdog|'+kind);
  if(s.notified_keys.indexOf(key)<0)s.alert={id:'AL-'+hash(s.id+'|'+key).slice(0,24),state:'PENDING',fingerprint:key,channel:s.plan.notification.channel,summary:summary,sources:sources};
 }
 function watchdogStop(s,reason,summary,sources,kind,hash){
  watchdogAlert(s,summary,sources,kind,hash);return end(s,reason);
 }
 function watchdogFinish(s,r,now,hash){
  need(s.state==='RUNNING'&&s.run&&r.execution_id===s.run.execution_id,'FP_RUN','Matching claimed watchdog execution required');
  need(r.task_code===s.plan.task_code&&['COMPLETE','INCOMPLETE','BLOCKED','UNKNOWN'].indexOf(r.task_status)>=0&&str(r.summary,1500)&&Array.isArray(r.sources)&&r.sources.length>=1&&r.sources.length<=10&&r.sources.every(function(x){return str(x,500);}), 'FP_WATCHDOG','Matching task, assessment and evidence required');
  need(['OPEN','CLOSED','UNKNOWN'].indexOf(r.task_state)>=0,'FP_WATCHDOG','Actual task ledger state required');
  if(r.task_state==='CLOSED')need(['DONE','DISCARDED','REMOVED_FROM_WORK','BLOCKED'].indexOf(r.close_kind)>=0,'FP_WATCHDOG','Actual closure kind required');
  if(r.task_status==='COMPLETE')need(r.task_state==='CLOSED'&&r.close_kind==='DONE'&&r.completion_verified===true&&str(r.completion_evidence,1000),'FP_WATCHDOG','Verified completion evidence and CLOSED/DONE required');
  if(r.task_status==='INCOMPLETE'||r.task_status==='UNKNOWN')need(str(r.next_step,1000),'FP_WATCHDOG','Checkpoint next step required');
  if(r.task_status==='BLOCKED')need(str(r.block_reason,1000),'FP_WATCHDOG','Actionable blocker required');
  var t=s.plan.trigger,mode=s.scheduler.mode;
  if(mode==='ONE_SHOT'&&r.scheduler_consumed_verified===true){
    need(str(r.scheduler_consumed_evidence,500),'FP_CANCEL','One-shot consumption evidence required');
    s.scheduler.cancelled=true;s.scheduler.cancellation_evidence=r.scheduler_consumed_evidence;
  }
  s.runs++;s.last_result={outcome:r.task_status==='COMPLETE'?'MATERIAL_CHANGE':r.task_status==='BLOCKED'?'BLOCKED':r.task_status==='UNKNOWN'?'FAILED':'NO_CHANGE',task_status:r.task_status,task_state:r.task_state,close_kind:r.close_kind||null,completion_verified:r.completion_verified===true,completion_evidence:r.completion_evidence||null,summary:r.summary,sources:r.sources,next_step:r.next_step||null,block_reason:r.block_reason||null,checked_at:new Date(now).toISOString(),execution_id:r.execution_id};
  if(r.task_status==='COMPLETE')return watchdogStop(s,'verified completion',r.summary,r.sources,'COMPLETE',hash);
  if(r.task_status==='BLOCKED'||(r.task_state==='CLOSED'&&r.close_kind!=='DONE'))return watchdogStop(s,'blocked or closed without verified completion',r.summary,r.sources,'BLOCKED',hash);
  var delta=t.interval_minutes*60000,due=millis(s.run.due_at),next=mode==='RECURRING'?due+Math.max(1,Math.floor((now-due)/delta)+1)*delta:now+delta;
  if(s.runs>=t.max_runs||next>=millis(t.expires_at))return watchdogStop(s,'incomplete: watchdog limit or expiration', 'Task remains unverified/incomplete: '+r.summary.slice(0,1400),r.sources,'LIMIT',hash);
  s.next_at=new Date(next).toISOString();s.run=null;
  if(mode==='ONE_SHOT'){s.cancel_pending=!s.scheduler.cancelled;s.state='PENDING_SETUP';s.setup_unknown=false;}
  else s.state='ACTIVE';
  return s;
 }
 function transition(records,r,now,hash){
  var id=r.id,s=records[id],a=r.action;
  if(a==='propose'){
   need(/^FP-[a-f0-9]{24}$/.test(id||'')&&!s,'FP_ID','Unique follow-up ID required');
   var p=validatePlan(r,now,hash);
   Object.keys(records).forEach(function(k){var x=records[k];if((x.state!=='STOPPED'||x.cancel_pending||x.setup_unknown||(x.alert&&['PENDING','SENDING'].indexOf(x.alert.state)>=0))&&x.plan.dedup_key===p.dedup_key)fail('FP_DUPLICATE','Existing follow-up: '+k);});
   var initial={id:id,plan:p,state:'PENDING_SETUP',scheduler:null,setup_unknown:false,next_at:p.trigger.first_at,runs:0,run:null,alert:null,last_result:null,last_delivered_key:null,notified_keys:[],seen_executions:[],seen_events:[],stop_reason:null,cancel_pending:false};
   if(p.trigger.kind==='watchdog')initial.watchdog={scheduler_ids:[]};return initial;
  }
  need(s&&s.revision===r.previous_revision,'FP_CONFLICT','Read latest follow-up revision');
  s=json(can(s),'FP_RECORD');
  if(a==='setup_unknown'){need(s.state==='PENDING_SETUP','FP_STATE','Not awaiting setup');s.setup_unknown=true;}
  else if(a==='watchdog_setup_absent'){
   need(isWatch(s)&&s.state==='PENDING_SETUP'&&s.setup_unknown&&r.absence_verified===true&&str(r.evidence,500),'FP_BIND','Verify actual scheduler has no matching job before retry');s.setup_unknown=false;
  }else if(a==='watchdog_shift_due'){
   need(isWatch(s)&&s.state==='PENDING_SETUP'&&!s.setup_unknown&&!s.cancel_pending&&(!s.scheduler||s.scheduler.cancelled)&&str(r.reason,500),'FP_BIND','No outstanding or uncertain scheduler registration allowed');
   var shifted=millis(r.next_at);need(shifted>=now&&shifted>=millis(s.next_at)&&shifted<millis(s.plan.trigger.expires_at),'FP_TIME','Later future due time within original deadline required');s.next_at=new Date(shifted).toISOString();
  }else if(a==='bind'){
   need(s.state==='PENDING_SETUP'&&str(r.scheduler_id,250)&&str(r.binding_evidence,500)&&r.registration_verified===true,'FP_BIND','Actual scheduler ID and verification required');
   need(r.event_source===s.plan.trigger.event_source||s.plan.trigger.kind!=='event','FP_BIND','Event source not verified');
   need(now<=millis(s.plan.trigger.expires_at),'FP_EXPIRED','Plan already expired');
   if(isWatch(s)){
    need(!s.cancel_pending&&(!s.scheduler||s.scheduler.cancelled),'FP_CANCEL','Previous one-shot must be consumed or cancelled before rearming');
    need(['ONE_SHOT','RECURRING'].indexOf(r.binding_mode)>=0&&millis(r.scheduled_at)===millis(s.next_at),'FP_BIND','Verified watchdog mode and exact next due required');
    if(r.binding_mode==='RECURRING')need(r.interval_minutes===s.plan.trigger.interval_minutes,'FP_BIND','Verified recurring interval required');
    need(s.watchdog.scheduler_ids.indexOf(r.scheduler_id)<0,'FP_DUPLICATE','Watchdog scheduler ID cannot be reused');
    s.watchdog.scheduler_ids.push(r.scheduler_id);
   }
   Object.keys(records).forEach(function(k){var x=records[k];if(k!==id&&((x.scheduler&&!x.scheduler.cancelled&&x.scheduler.id===r.scheduler_id)||(isWatch(s)&&x.watchdog&&x.watchdog.scheduler_ids.indexOf(r.scheduler_id)>=0)))fail('FP_DUPLICATE','Scheduler ID already bound');});
   s.scheduler={id:r.scheduler_id,evidence:r.binding_evidence,cancelled:false};if(isWatch(s))s.scheduler.mode=r.binding_mode;s.state='ACTIVE';s.setup_unknown=false;
  }else if(a==='claim'){
   need(s.state==='ACTIVE'&&s.scheduler&&!s.scheduler.cancelled&&r.scheduler_id===s.scheduler.id,'FP_RUN','Active verified scheduler required');
   if(now>=millis(s.plan.trigger.expires_at)||s.runs>=s.plan.trigger.max_runs)return isWatch(s)?watchdogStop(s,'incomplete: run limit or expiration','No verified completion before watchdog deadline',[s.plan.checkpoint_ref],'LIMIT',hash):end(s,'run limit or expiration');
   need(!s.alert||['SENT','DELIVERED','UNKNOWN','REJECTED','SUPPRESSED'].indexOf(s.alert.state)>=0,'FP_ALERT_PENDING','Resolve pending alert before a new run');
   need(str(r.execution_id,160)&&s.seen_executions.indexOf(r.execution_id)<0,'FP_DUPLICATE','Execution already seen');
   need(now>=millis(s.next_at),'FP_NOT_DUE','Wait until verified due time');
   if(s.plan.trigger.kind==='event'){
    need(r.event_source===s.plan.trigger.event_source&&str(r.event_id,250)&&s.seen_events.indexOf(r.event_id)<0,'FP_EVENT','Matching unique provider event required');s.seen_events.push(r.event_id);
   }
   s.seen_executions.push(r.execution_id);s.run={execution_id:r.execution_id,started_at:new Date(now).toISOString(),due_at:s.next_at};s.state='RUNNING';
  }else if(a==='watchdog_recover_schedule'){
   need(isWatch(s)&&s.state==='ACTIVE'&&s.scheduler&&r.scheduler_id===s.scheduler.id&&now>=millis(s.next_at)+5*60000&&r.worker_stopped_verified===true&&r.cancellation_verified===true&&str(r.cancellation_evidence,500)&&str(r.reason,500),'FP_RECOVERY','Overdue schedule, confirmed stopped execution and cancellation evidence required');
   s.scheduler.cancelled=true;s.scheduler.cancellation_evidence=r.cancellation_evidence;s.cancel_pending=false;s.runs++;
   var next=now+s.plan.trigger.interval_minutes*60000;
   if(s.runs>=s.plan.trigger.max_runs||next>=millis(s.plan.trigger.expires_at))return watchdogStop(s,'incomplete: missed scheduler and limit','Watchdog did not execute; completion unverified',[s.plan.checkpoint_ref],'LIMIT',hash);
   s.state='PENDING_SETUP';s.setup_unknown=false;s.next_at=new Date(next).toISOString();s.last_result={outcome:'FAILED',task_status:'UNKNOWN',summary:r.reason,sources:[s.plan.checkpoint_ref],checked_at:new Date(now).toISOString()};
  }else if(a==='watchdog_result'){
   need(isWatch(s),'FP_WATCHDOG','Not a watchdog plan');return watchdogFinish(s,r,now,hash);
  }else if(a==='finish'){
   need(!isWatch(s),'FP_WATCHDOG','Use watchdog_result with actual completion evidence');
   need(s.state==='RUNNING'&&s.run&&r.execution_id===s.run.execution_id,'FP_RUN','Matching claimed execution required');
   need(['NO_CHANGE','MATERIAL_CHANGE','BLOCKED','FAILED'].indexOf(r.outcome)>=0&&str(r.summary,1500),'FP_RESULT','Outcome and summary required');
   need(r.sources==null||(Array.isArray(r.sources)&&r.sources.length<=10&&r.sources.every(function(x){return str(x,500);})),'FP_RESULT','Invalid source evidence');
   if(r.outcome==='MATERIAL_CHANGE')need(str(r.material_key,500)&&Array.isArray(r.sources)&&r.sources.length>=1&&r.sources.length<=10&&r.sources.every(function(x){return str(x,500);}), 'FP_RESULT','Material facts key and sources required');
   if(r.stop===true)need(str(r.stop_reason,500),'FP_STOP','Stop reason required');
   var fingerprint=r.outcome==='MATERIAL_CHANGE'?hash(norm(r.material_key)):null;
   s.last_result={outcome:r.outcome,summary:r.summary,sources:r.sources||[],fingerprint:fingerprint,checked_at:new Date(now).toISOString(),execution_id:r.execution_id};
   s.runs++;
   if(r.outcome==='MATERIAL_CHANGE'&&s.notified_keys.indexOf(fingerprint)<0&&s.plan.notification.consent&&s.plan.notification.status==='VERIFIED'){
      s.alert={id:'AL-'+hash(id+'|'+fingerprint).slice(0,24),state:'PENDING',fingerprint:fingerprint,channel:s.plan.notification.channel,summary:r.summary,sources:r.sources};
   }
   var t=s.plan.trigger;
   if(r.stop===true||t.kind==='once'||s.runs>=t.max_runs||now>=millis(t.expires_at))return end(s,r.stop===true?r.stop_reason:t.kind==='once'?'one-off finished':'limit or expiry');
   if(t.kind==='recurring'){
     var delta=t.interval_minutes*60000,due=millis(s.run.due_at),next=due+Math.max(1,Math.floor((now-due)/delta)+1)*delta;
     if(next>=millis(t.expires_at))return end(s,'next run beyond expiry');
     s.next_at=new Date(next).toISOString();
   }else s.next_at=t.first_at;
   s.run=null;s.state='ACTIVE';
  }else if(a==='recover_run'){
   need(s.state==='RUNNING'&&s.run&&now-millis(s.run.started_at)>=30*60000&&r.worker_stopped_verified===true&&str(r.reason,500),'FP_RECOVERY','Stale execution and verified stopped-worker evidence required');
   if(isWatch(s))return watchdogFinish(s,Object.assign({},r,{task_code:s.plan.task_code,task_status:r.stop===true?'BLOCKED':'UNKNOWN',task_state:'UNKNOWN',execution_id:s.run.execution_id,summary:r.reason,sources:[s.plan.checkpoint_ref],next_step:'Re-read checkpoint and reconcile actual worker/result before resuming',block_reason:r.reason}),now,hash);
   return transition(records,Object.assign({},r,{action:'finish',execution_id:s.run.execution_id,outcome:'FAILED',summary:r.reason,sources:[],stop:r.stop===true,stop_reason:r.stop===true?r.reason:null}),now,hash);
  }else if(a==='claim_delivery'){
   need(s.alert&&s.alert.state==='PENDING'&&r.alert_id===s.alert.id,'FP_DELIVERY','No pending unique alert');
   need(s.plan.notification.consent&&s.plan.notification.status==='VERIFIED'&&s.alert.channel===s.plan.notification.channel&&r.current_permission_verified===true,'FP_NOTIFY','Current user permission/channel must still be verified');
   need(!quiet(s.plan.notification,now),'FP_QUIET','Wait until quiet hours end');
   s.alert.state='SENDING';s.alert.claimed_at=new Date(now).toISOString();s.notified_keys.push(s.alert.fingerprint); // uncertain send is NOT retried automatically
  }else if(a==='delivery_result'){
   need(s.alert&&s.alert.state==='SENDING'&&r.alert_id===s.alert.id,'FP_DELIVERY','Delivery must have been claimed');
   need(['SENT','DELIVERED','UNKNOWN','REJECTED'].indexOf(r.delivery_status)>=0&&str(r.delivery_evidence,500),'FP_DELIVERY','Provider evidence/status required');
   s.alert.state=r.delivery_status;s.alert.delivery_evidence=r.delivery_evidence;if(['SENT','DELIVERED'].indexOf(r.delivery_status)>=0)s.last_delivered_key=s.alert.fingerprint;
  }else if(a==='suppress_alert'){
   need(s.alert&&s.alert.state==='PENDING'&&str(r.reason,500),'FP_DELIVERY','Only pending alerts may be suppressed');s.alert.state='SUPPRESSED';s.alert.reason=r.reason;
  }else if(a==='cancel'){
   need(str(r.reason,500),'FP_STOP','Cancellation reason required');
   if(s.alert&&s.alert.state==='PENDING'){s.alert.state='SUPPRESSED';s.alert.reason=r.reason;}
   return end(s,r.reason);
  }else if(a==='expire'){
   need(now>=millis(s.plan.trigger.expires_at),'FP_TIME','Not expired');
   if(isWatch(s)){need(s.state!=='STOPPED','FP_STATE','Watchdog already stopped');return watchdogStop(s,'incomplete: expired','No verified completion before watchdog deadline',[s.plan.checkpoint_ref],'LIMIT',hash);}
   if(s.alert&&s.alert.state==='PENDING'){s.alert.state='SUPPRESSED';s.alert.reason='expired';}
   return end(s,'expired');
  }else if(a==='confirm_cancel'){
   need((s.state==='STOPPED'||(isWatch(s)&&s.state==='PENDING_SETUP'))&&s.cancel_pending&&s.scheduler&&r.scheduler_id===s.scheduler.id&&r.cancellation_verified===true&&str(r.cancellation_evidence,500),'FP_CANCEL','Verified scheduler cancellation required');
   s.scheduler.cancelled=true;s.scheduler.cancellation_evidence=r.cancellation_evidence;s.cancel_pending=false;
  }else if(a==='notification_update'){need(r.user_authorized===true,'FP_SCOPE','User authorization required');s.plan.notification=notification(r.notification);if((!s.plan.notification.consent||s.plan.notification.status!=='VERIFIED'||(s.alert&&s.alert.channel!==s.plan.notification.channel))&&s.alert&&s.alert.state==='PENDING'){s.alert.state='SUPPRESSED';s.alert.reason='notification permission changed';}}
  else fail('FP_ACTION','Unsupported planner action');
  return s;
 }
 function initial(writer,hash){
  need(str(writer,100),'FP_WRITER','Writer required');var h={version:V,writer:writer},a={version:V,header_hash:hash(can(h)),count:0,hash:hash('')};
  return {'Planner-Header':can(h),'Planner-Events':'','Planner-Audit':can(a),'Planner-Status':can({status:'READY',revision:a.hash})};
 }
 function inspect(files,hash){
  ['Planner-Header','Planner-Events','Planner-Audit','Planner-Status'].forEach(function(k){need(own(files,k),'FP_CORE_MISSING',k+' missing');});
  var h=json(files['Planner-Header'],'FP_HEADER'),a=json(files['Planner-Audit'],'FP_AUDIT'),st=json(files['Planner-Status'],'FP_STATUS'),ls=lines(files['Planner-Events']);
  need(h.version===V&&str(h.writer,100)&&a.version===V&&a.header_hash===hash(can(h))&&Number.isInteger(a.count)&&a.count>=0&&ls.length>=a.count&&hash(ls.slice(0,a.count).join('\n'))===a.hash,'FP_HISTORY_LOST','Follow-up history or audit changed');
  need(ls.length===a.count&&st.status==='READY'&&st.revision===a.hash,'FP_STATUS','Incomplete planner commit; review before writing');
  var records=Object.create(null),ops=Object.create(null),events=[];
  ls.forEach(function(l){
   var e=json(l,'FP_EVENT');need(obj(e)&&e.actor===h.writer&&str(e.operation_id,160)&&!own(ops,e.operation_id)&&stamp(e.at)&&e.request_hash===hash(can(e.request)),'FP_EVENT','Invalid or duplicate event');
   var r=e.request;need(r.actor===h.writer&&r.operation_id===e.operation_id,'FP_EVENT','Event actor mismatch');if(events.length)need(millis(e.at)>=millis(events[events.length-1].at),'FP_TIME','Event timestamp went backwards');
   var state=transition(records,r,millis(e.at),hash);state.revision=hash(can({request:r,at:e.at}));need(state.id===e.id&&hash(can(state))===e.state_hash,'FP_EVENT','State differs from replay');
   records[state.id]=state;ops[e.operation_id]=e;events.push(e);
  });
  return {header:h,audit:a,records:records,ops:ops,events:events};
 }
 function apply(files,r,now,hash){
   var s=inspect(files,hash);need(obj(r)&&r.actor===s.header.writer&&str(r.operation_id,160),'FP_WRITER','Designated writer and operation ID required');
   var req=Object.assign({},r);
   if(req.action==='propose'&&!req.id)req.id='FP-'+hash(req.operation_id).slice(0,24);
   var rh=hash(can(req));
   if(own(s.ops,req.operation_id)){var old=s.ops[req.operation_id];need(old.request_hash===rh,'FP_CONFLICT','Operation ID reused with different request');return {writes:{},record:publicRecord(s.records[old.id]),replayed:true};}
   if(s.events.length)need(now>=millis(s.events[s.events.length-1].at),'FP_TIME','Event timestamp went backwards');var n=transition(s.records,req,now,hash);n.revision=hash(can({request:req,at:new Date(now).toISOString()}));
   var ev=can({actor:req.actor,operation_id:req.operation_id,request:req,request_hash:rh,at:new Date(now).toISOString(),id:n.id,state_hash:hash(can(n))});
   var hist=files['Planner-Events']?lines(files['Planner-Events']).join('\n')+'\n'+ev:ev;
   var a={version:V,header_hash:s.audit.header_hash,count:s.audit.count+1,hash:hash(hist)};
   return {writes:{'Planner-Events':hist,'Planner-Audit':can(a),'Planner-Status':can({status:'READY',revision:a.hash})},record:publicRecord(n),replayed:false};
 }
 function check(files,hash,now){try{var s=inspect(files,hash),issues=[];if(Number.isFinite(now))Object.keys(s.records).forEach(function(id){var x=s.records[id];if(!isWatch(x)||x.state==='STOPPED')return;
  if(((x.state==='ACTIVE'||x.state==='PENDING_SETUP')&&now>=millis(x.next_at)+5*60000)||(x.state==='RUNNING'&&x.run&&now>=millis(x.run.started_at)+30*60000)||now>=millis(x.plan.trigger.expires_at))issues.push({code:'FP_WATCHDOG_OVERDUE',message:id+': task '+x.plan.task_code+' response check overdue; reconcile actual scheduler and worker'});
 });return {issues:issues,count:Object.keys(s.records).length};}catch(e){return {issues:[{code:e.code||'FP_INCOMPLETE',message:e.code?e.message:'Planner state unreadable'}]};}}
 function publicRecord(r){var o=Object.assign({},r);delete o.seen_events;delete o.seen_executions;delete o.notified_keys;return o;}
 function query(files,r,now,hash){
   var s=inspect(files,hash),page=Number(r.page||1);need(Number.isInteger(page)&&page>0,'FP_FIELDS','Positive page required');
   if(r.action==='get'){need(own(s.records,r.id),'FP_ID','Follow-up not found');return {record:publicRecord(s.records[r.id])};}
   var vals=Object.keys(s.records).sort().map(function(k){return s.records[k];});
   if(r.action==='due')vals=vals.filter(function(x){return x.state==='ACTIVE'&&x.plan.trigger.kind!=='event'&&now>=millis(x.next_at)&&now<millis(x.plan.trigger.expires_at);});
   else if(r.action==='alerts')vals=vals.filter(function(x){return x.alert&&x.alert.state==='PENDING';});
   else if(r.action==='maintenance')vals=vals.filter(function(x){return x.cancel_pending||(isWatch(x)&&((x.state==='PENDING_SETUP')||(x.state==='ACTIVE'&&now>=millis(x.next_at)+5*60000)||(x.state==='STOPPED'&&x.alert&&x.alert.state==='PENDING')))||(x.state!=='STOPPED'&&now>=millis(x.plan.trigger.expires_at))||x.setup_unknown||(x.state==='RUNNING'&&x.run&&now-millis(x.run.started_at)>=30*60000)||(x.alert&&x.alert.state==='SENDING');});
   else need(r.action==='list','FP_ACTION','Unsupported query');
   var items=vals.slice((page-1)*PAGE,page*PAGE).map(function(x){return {id:x.id,purpose:x.plan.purpose,state:x.state,next_at:x.next_at,expires_at:x.plan.trigger.expires_at,scheduler_id:x.scheduler?x.scheduler.id:null,revision:x.revision,cancel_pending:x.cancel_pending,setup_unknown:x.setup_unknown,alert_id:x.alert?x.alert.id:null,alert_state:x.alert?x.alert.state:null};});
   return {items:items,total:vals.length,page:page,next_page:page*PAGE<vals.length?page+1:null};
 }
 return {initial:initial,inspect:inspect,apply:apply,check:check,query:query,canon:can};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=FollowupPlanner;
