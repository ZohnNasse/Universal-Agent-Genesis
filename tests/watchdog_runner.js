const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),vm=require('vm'),cp=require('child_process');
const root=path.join(__dirname,'..'),FP=require('../scripts/followup_planner.js'),hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const ctx={console};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'scripts/gas/VaultTool.gs'),'utf8'),ctx);
const G=ctx.FollowupPlanner,base=Date.parse('2026-12-29T00:00:00Z'),iso=x=>new Date(x).toISOString();
let now=base,seq=0,files=FP.initial('controller',hash);
const code='TABC-20261229-A01';
function proposal(task=code,first=now+60000,max=4){return {action:'propose',actor:'controller',operation_id:'wd-'+(++seq),plan:{task_code:task,purpose:'Finish task',source_ref:'TaskRegistry',source_context:'original user task',check_scope:'read actual evidence',alert_when:'verified completion or blocker',stop_when:'completion or bounded expiration',permission:'READ_REPORT_ONLY',authorization_ref:'test user authorization',checkpoint_ref:'A01--checkpoint.md',completion_criteria:'verified artifact',trigger:{kind:'watchdog',timezone:'UTC',first_at:iso(first),expires_at:iso(first+120*60000),interval_minutes:5,max_runs:max},notification:{consent:true,status:'VERIFIED',channel:'chat',verification_evidence:'fixture receipt',timezone:'UTC'}}};}
function apply(q,t=now){let a=FP.apply(files,q,t,hash),b=G.apply(files,q,t,hash);assert.equal(FP.canon(a),FP.canon(b));Object.assign(files,a.writes);now=t;return a.record;}
function get(id){return FP.query(files,{action:'get',id},now,hash).record;}
function cmd(id,action,extra={},t=now){let q={id,action,actor:'controller',operation_id:'wd-'+(++seq),previous_revision:get(id).revision,...extra};return apply(q,t);}
function bind(id,job,mode='ONE_SHOT'){return cmd(id,'bind',{scheduler_id:job,binding_mode:mode,scheduled_at:get(id).next_at,interval_minutes:5,registration_verified:true,binding_evidence:'mock read-back'});}
function claim(id,job,execution,t=Date.parse(get(id).next_at)){return cmd(id,'claim',{scheduler_id:job,execution_id:execution},t);}
function result(id,execution,extra={}){return cmd(id,'watchdog_result',{execution_id:execution,task_code:get(id).plan.task_code,task_status:'INCOMPLETE',task_state:'OPEN',summary:'not ready',sources:['fixture status'],next_step:'check artifact',scheduler_consumed_verified:true,scheduler_consumed_evidence:'mock one-shot consumed',...extra});}
let id=apply(proposal()).id;
assert.throws(()=>apply({...proposal(),plan:{...proposal().plan,purpose:'different wording'}}),/Existing follow-up/);
assert.equal(FP.query(files,{action:'maintenance'},now,hash).total,1);
assert.throws(()=>cmd(id,'bind',{scheduler_id:'fake',registration_verified:true,binding_evidence:'fixture'}),/mode/);
bind(id,'job1');claim(id,'job1','run1');
assert.throws(()=>cmd(id,'finish',{execution_id:'run1',outcome:'MATERIAL_CHANGE',summary:'done',material_key:'done',sources:['verbal claim']}),/watchdog_result/);
assert.throws(()=>result(id,'run1',{task_status:'COMPLETE',completion_verified:true,completion_evidence:'claim'}),/CLOSED/);
let pending=result(id,'run1',{scheduler_consumed_verified:false,scheduler_consumed_evidence:null});assert.equal(pending.state,'PENDING_SETUP');assert(pending.cancel_pending);assert(!pending.alert);
assert.throws(()=>bind(id,'job2'),/consumed or cancelled/);
cmd(id,'confirm_cancel',{scheduler_id:'job1',cancellation_verified:true,cancellation_evidence:'mock absent'});
cmd(id,'setup_unknown');assert.throws(()=>cmd(id,'watchdog_shift_due',{next_at:iso(now+7*60000),reason:'delay'}),/uncertain/);
cmd(id,'watchdog_setup_absent',{absence_verified:true,evidence:'verified no matching job'});
cmd(id,'watchdog_shift_due',{next_at:iso(now+7*60000),reason:'provider minimum'});
assert.throws(()=>bind(id,'job1'),/cannot be reused/);
bind(id,'job2');assert.throws(()=>claim(id,'job1','old-callback'),/Active verified/);
claim(id,'job2','run2');let done=result(id,'run2',{task_status:'COMPLETE',task_state:'CLOSED',close_kind:'DONE',completion_verified:true,completion_evidence:'verified artifact checksum and acceptance test',summary:'verified output'});
assert.equal(done.state,'STOPPED');assert.equal(done.stop_reason,'verified completion');assert(done.alert);assert(!done.cancel_pending);
assert.throws(()=>claim(id,'job2','again',now),/Active verified/);
let alert=cmd(id,'claim_delivery',{alert_id:done.alert.id,current_permission_verified:true});cmd(id,'delivery_result',{alert_id:alert.alert.id,delivery_status:'DELIVERED',delivery_evidence:'mock receipt'});
let missed=apply(proposal('TXYZ-20261229-A02')).id;bind(missed,'missed-job');let late=Date.parse(get(missed).next_at)+5*60000;
assert(FP.check(files,hash,late).issues.some(x=>x.code==='FP_WATCHDOG_OVERDUE'));
assert.throws(()=>cmd(missed,'watchdog_recover_schedule',{scheduler_id:'missed-job',worker_stopped_verified:false,cancellation_verified:true,cancellation_evidence:'mock no job',reason:'missed'},late),/confirmed stopped/);
let recovered=cmd(missed,'watchdog_recover_schedule',{scheduler_id:'missed-job',worker_stopped_verified:true,cancellation_verified:true,cancellation_evidence:'mock no job',reason:'missed'},late);assert.equal(recovered.state,'PENDING_SETUP');bind(missed,'new-job');claim(missed,'new-job','stalled');
let rec=cmd(missed,'recover_run',{worker_stopped_verified:true,reason:'verified stopped'},now+31*60000);assert.equal(rec.state,'PENDING_SETUP');assert(rec.cancel_pending);
let limit=apply(proposal('TAAA-20261229-A01',now+60000,1)).id;bind(limit,'limit-job');claim(limit,'limit-job','limit-run');let end=result(limit,'limit-run');assert.equal(end.state,'STOPPED');assert(end.stop_reason.includes('incomplete'));assert(end.alert.summary.includes('incomplete'));
let recur=apply(proposal('TBBB-20261229-A02')).id;bind(recur,'fixed-job','RECURRING');claim(recur,'fixed-job','fixed-run');let active=result(recur,'fixed-run');assert.equal(active.state,'ACTIVE');assert.equal(active.scheduler.id,'fixed-job');assert(!active.cancel_pending);
claim(recur,'fixed-job','fixed-run2');let unverified=result(recur,'fixed-run2',{task_status:'UNKNOWN',task_state:'CLOSED',close_kind:'DONE',summary:'artifact not verified'});assert.equal(unverified.state,'ACTIVE');assert(!unverified.alert);
assert.equal(FP.check(files,hash).issues.length,0);
// Actual Python entry points use a real fixture TaskRegistry to reject fabricated CLOSED/DONE.
let v=fs.mkdtempSync(path.join(os.tmpdir(),'genesis-watchdog-'));try{
 fs.writeFileSync(path.join(v,'genesis.md'),'seed');fs.writeFileSync(path.join(v,'Routing-Table.md'),'route');
 function py(area,action,q){let a=[path.join(root,'scripts/vault_tool.py'),area,v,action];if(q)a.push(JSON.stringify(q));let x=cp.spawnSync('python3',a,{encoding:'utf8'});return {status:x.status,data:JSON.parse(x.stdout)};}
 assert.equal(py('task','init',{writer:'controller',confirm_empty:true}).status,0);
 let t=py('task','write',{action:'issue',actor:'controller',operation_id:'task1',issued_date:'2026-12-29',title:'fixture',keywords:['test']}).data.task;
 assert.equal(py('followup','init',{writer:'controller',confirm_empty:true}).status,0);
 let p=proposal(t.code,Date.now()-1000);assert.equal(py('followup','write',{...p,plan:{...p.plan,task_code:'T-20261229-zzz'}}).status,2);
 let z=py('followup','write',p);assert.equal(z.status,0,JSON.stringify(z));let r=z.data.record;
 function wc(action,extra){let o=py('followup','write',{id:r.id,action,actor:'controller',operation_id:'local-'+(++seq),previous_revision:r.revision,...extra});if(o.status===0)r=o.data.record;return o;}
 assert.equal(wc('bind',{scheduler_id:'real-fixture-job',binding_mode:'ONE_SHOT',scheduled_at:r.next_at,registration_verified:true,binding_evidence:'fixture receipt'}).status,0);
 assert.equal(wc('claim',{scheduler_id:'real-fixture-job',execution_id:'fixture-run'}).status,0);
 let f={execution_id:'fixture-run',task_code:t.code,task_status:'COMPLETE',task_state:'CLOSED',close_kind:'DONE',completion_verified:true,completion_evidence:'artifact test',summary:'done',sources:['fixture artifact'],scheduler_consumed_verified:true,scheduler_consumed_evidence:'fixture consumed'};
 assert.equal(wc('watchdog_result',f).status,2);
 assert.equal(py('task','write',{action:'close',actor:'controller',operation_id:'close1',code:t.code,previous_revision:t.revision,close_kind:'DONE',close_reason:'actual test verified'}).status,0);
 assert.equal(wc('watchdog_result',f).status,0);assert.equal(r.state,'STOPPED');assert.equal(py('followup','check').status,0);
}finally{fs.rmSync(v,{recursive:true,force:true});}
console.log('LR-1: rearm, verified completion, duplicate protection, missed job, stalled worker, bounded failure, recurring fallback, actual ledger verification and GAS parity PASS');
