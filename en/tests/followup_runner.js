const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),vm=require('vm'),cp=require('child_process');
const root=path.join(__dirname,'..'),FP=require('../scripts/followup_planner.js'),hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const gas=fs.readFileSync(path.join(root,'scripts/gas/VaultTool.gs'),'utf8'),core=fs.readFileSync(path.join(root,'scripts/followup_planner.js'),'utf8');assert(gas.includes('// BEGIN SHARED FOLLOWUP CORE\n'+core+'// END SHARED FOLLOWUP CORE'));
const ctx={console};vm.createContext(ctx);vm.runInContext(gas,ctx);ctx.digest_=hash;let G=ctx.FollowupPlanner;
let n=0,count=0,base=Date.parse('2026-12-29T00:00:00Z'),now=base,files=FP.initial('controller',hash);
const iso=x=>new Date(x).toISOString(),mins=x=>base+x*60000;
function test(name,fn){fn();console.log('PASS '+name);count++;}
function proposal(kind='once',name='application',quiet=false){
 return {action:'propose',actor:'controller',operation_id:'op-'+(++n),plan:{purpose:name,source_ref:'synthetic source '+name,source_context:'user asked to watch',task_code:null,check_scope:'Check public status only',alert_when:'verified new result',stop_when:'result announced or deadline',permission:'READ_REPORT_ONLY',authorization_ref:'synthetic user consent',trigger:{kind,timezone:'UTC',first_at:iso(now+60000),expires_at:iso(now+86400000),max_runs:kind==='once'?1:10,interval_minutes:kind==='recurring'?30:null,event_source:kind==='event'?'fixture:mail':null},notification:{consent:true,status:'VERIFIED',channel:'user chat',verification_evidence:'synthetic test receipt',timezone:'UTC',quiet_start:quiet?'00:00':null,quiet_end:quiet?'01:00':null}}};
}
function apply(r,t=now){now=t;let m=FP.apply(files,r,t,hash);Object.assign(files,m.writes);return m;}
function get(id){return FP.query(files,{action:'get',id},now,hash).record;}
function command(id,action,extra={},t=now){let r=get(id);return apply(Object.assign({action,id,actor:'controller',operation_id:'op-'+(++n),previous_revision:r.revision},extra),t).record;}
function bind(id,sch,event_source=null){return command(id,'bind',{scheduler_id:sch,registration_verified:true,binding_evidence:'verified mock scheduler receipt',event_source:event_source});}
function claim(id,sch,exec,t,extra={}){return command(id,'claim',{scheduler_id:sch,execution_id:exec,...extra},t);}
function finish(id,exec,outcome,extra={},t=now){return command(id,'finish',{execution_id:exec,outcome,summary:'synthetic result',...extra},t);}
test('initial, shared GAS core parity',()=>{assert.equal(FP.check(files,hash).issues.length,0);assert.equal(G.check(files,hash).issues.length,0);assert.equal(FP.canon(files),FP.canon(G.initial('controller',hash)));});
let once;
test('proposal, idempotency and duplicate prevention',()=>{let p=proposal();once=apply(p).record.id;assert.equal(get(once).state,'PENDING_SETUP');assert.equal(apply(p).replayed,true);assert.throws(()=>apply({...p,plan:{...p.plan,purpose:'other'}}),/reused/);assert.throws(()=>apply(proposal()),/Existing follow-up/);assert.throws(()=>command(once,'bind',{scheduler_id:'fake'}),/verification required/);});
test('uncertain setup, actual binding and pre-due hold',()=>{assert(command(once,'setup_unknown').setup_unknown);assert.equal(bind(once,'job-1').state,'ACTIVE');assert.equal(FP.query(files,{action:'due'},now,hash).total,0);assert.throws(()=>claim(once,'job-1','early',now),/due time/);});
test('one-off material result, delivery receipt and cancellation',()=>{const due=Date.parse(get(once).next_at);assert.equal(claim(once,'job-1','exec1',due).state,'RUNNING');let done=finish(once,'exec1','MATERIAL_CHANGE',{material_key:'status: accepted',sources:['fixture result']});assert.equal(done.state,'STOPPED');assert(done.cancel_pending);assert.equal(FP.query(files,{action:'alerts'},now,hash).total,1);let a=command(once,'claim_delivery',{alert_id:done.alert.id,current_permission_verified:true});assert.equal(a.alert.state,'SENDING');assert.throws(()=>command(once,'claim_delivery',{alert_id:done.alert.id,current_permission_verified:true}),/pending/);let sent=command(once,'delivery_result',{alert_id:done.alert.id,delivery_status:'SENT',delivery_evidence:'mock accepted'});assert.equal(sent.alert.state,'SENT');assert.equal(command(once,'confirm_cancel',{scheduler_id:'job-1',cancellation_verified:true,cancellation_evidence:'mock removed'}).cancel_pending,false);});
let recurring;
test('recurring quiet hours and stable next due',()=>{let p=proposal('recurring','hackathons',true);recurring=apply(p).record.id;bind(recurring,'job-2');let first=Date.parse(get(recurring).next_at);claim(recurring,'job-2','r1',first);let d=finish(recurring,'r1','MATERIAL_CHANGE',{material_key:'new: abc',sources:['fixture link']});assert.equal(Date.parse(d.next_at),first+30*60000);assert.throws(()=>command(recurring,'claim_delivery',{alert_id:d.alert.id,current_permission_verified:true}),/quiet hours/);let c=command(recurring,'claim_delivery',{alert_id:d.alert.id,current_permission_verified:true},mins(60));assert.equal(c.alert.state,'SENDING');command(recurring,'delivery_result',{alert_id:d.alert.id,delivery_status:'UNKNOWN',delivery_evidence:'mock uncertain'});assert.throws(()=>command(recurring,'claim_delivery',{alert_id:d.alert.id,current_permission_verified:true}),/pending/);});
test('repeat same material result suppressed; missed intervals skipped',()=>{claim(recurring,'job-2','r2',mins(61));let result=finish(recurring,'r2','MATERIAL_CHANGE',{material_key:'NEW: ABC',sources:['fixture link']});assert.equal(result.alert.state,'UNKNOWN');assert.equal(FP.query(files,{action:'alerts'},now,hash).total,0);assert(Date.parse(result.next_at)>now);});
test('quiet and consent revocation prevents sending',()=>{let due=Date.parse(get(recurring).next_at);claim(recurring,'job-2','r3',due);let c=finish(recurring,'r3','MATERIAL_CHANGE',{material_key:'new: def',sources:['fixture']});let updated=command(recurring,'notification_update',{user_authorized:true,notification:{...c.plan.notification,consent:false,status:'DISABLED'}});assert.equal(updated.alert.state,'SUPPRESSED');assert.throws(()=>command(recurring,'claim_delivery',{alert_id:c.alert.id,current_permission_verified:true}),/pending/);});
test('cancel and verified external cancellation',()=>{let stopped=command(recurring,'cancel',{reason:'user withdrew'});assert.equal(stopped.state,'STOPPED');assert(stopped.cancel_pending);assert.throws(()=>claim(recurring,'job-2','r4',now),/Active verified/);assert.throws(()=>command(recurring,'confirm_cancel',{scheduler_id:'job-2'}),/verified scheduler cancellation/i);assert.equal(command(recurring,'confirm_cancel',{scheduler_id:'job-2',cancellation_verified:true,cancellation_evidence:'mock removal'}).cancel_pending,false);});
test('event-triggered job and duplicate event rejection',()=>{let p=proposal('event','mail'),id=apply(p).record.id;assert.throws(()=>bind(id,'job-3','wrong'),/Event source/);bind(id,'job-3','fixture:mail');let when=Date.parse(get(id).next_at);assert.throws(()=>claim(id,'job-3','e1',when,{event_source:'other',event_id:'evt'}),/Matching unique/);claim(id,'job-3','e1',when,{event_source:'fixture:mail',event_id:'evt'});finish(id,'e1','NO_CHANGE');assert.throws(()=>claim(id,'job-3','e2',now,{event_source:'fixture:mail',event_id:'evt'}),/Matching unique/);assert.equal(FP.query(files,{action:'due'},now,hash).total,0);});
test('expiry logically stops and requires real cancel',()=>{let p=proposal('recurring','expiry'),id=apply(p).record.id;bind(id,'job-exp');let t=Date.parse(get(id).plan.trigger.expires_at);let c=claim(id,'job-exp','expired',t);assert.equal(c.state,'STOPPED');assert(c.cancel_pending);});
test('stale revision, unauthorized and bad plan rejected',()=>{let p=proposal('recurring','invalid');assert.throws(()=>apply({...p,actor:'other'}),/writer/);p.plan.trigger.interval_minutes=1;assert.throws(()=>apply(p),/interval/);p=proposal('once','wrong scope');p.plan.permission='SEND_EMAIL';assert.throws(()=>apply(p),/scope/);assert.throws(()=>apply({action:'cancel',actor:'controller',operation_id:'stale',id:once,previous_revision:'old',reason:'x'}),/latest/);});
test('material evidence necessary and no changed result when failed',()=>{let p=proposal('once','missing evidence'),id=apply(p).record.id;bind(id,'job-evidence');claim(id,'job-evidence','abc',Date.parse(get(id).next_at));assert.throws(()=>finish(id,'abc','MATERIAL_CHANGE'),/Material facts/);let x=finish(id,'abc','FAILED');assert.equal(x.state,'STOPPED');assert(!x.alert);});
test('stalled worker recovery needs actual evidence',()=>{let p=proposal('recurring','stalled'),id=apply(p).record.id;bind(id,'job-stalled');let t=Date.parse(get(id).next_at);claim(id,'job-stalled','stalled-run',t);assert.throws(()=>command(id,'recover_run',{worker_stopped_verified:true,reason:'mock stopped'},t),/Stale execution/);let recovered=command(id,'recover_run',{worker_stopped_verified:true,reason:'mock stopped'},t+31*60000);assert.equal(recovered.state,'ACTIVE');assert.equal(recovered.last_result.outcome,'FAILED');});
test('history loss stays non-green, pending writes stop',()=>{let corrupted={...files,'Planner-Events':files['Planner-Events'].split('\n').slice(1).join('\n')};for(let i=0;i<2;i++)assert.equal(FP.check(corrupted,hash).issues[0].code,'FP_HISTORY_LOST');assert.equal(G.check(corrupted,hash).issues[0].code,'FP_HISTORY_LOST');assert.equal(FP.check({...files,'Planner-Status':'{"status":"RUNNING"}'},hash).issues[0].code,'FP_STATUS');});
test('bounded list and hidden internal history',()=>{for(let i=0;i<17;i++)apply(proposal('once','extra '+i));let q=FP.query(files,{action:'list',page:1},now,hash);assert.equal(q.items.length,10);assert(q.total>10);let record=get(once);assert(!('notified_keys' in record));assert.equal(FP.check(files,hash).issues.length,0);});
test('actual Python CLI + persistent lint failure',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'genesis-followup-'));try{
 fs.writeFileSync(path.join(dir,'genesis.md'),'fixture');fs.writeFileSync(path.join(dir,'Routing-Table.md'),'fixture');
 function py(op,r){let args=[path.join(root,'scripts/vault_tool.py'),'followup',dir,op];if(r)args.push(JSON.stringify(r));let x=cp.spawnSync('python3',args,{encoding:'utf8'});return {status:x.status,data:JSON.parse(x.stdout)};}
 assert.equal(py('init',{writer:'controller',confirm_empty:true}).status,0);let p=proposal('once','cli');p.plan.trigger.first_at=iso(Date.now()+60000);p.plan.trigger.expires_at=iso(Date.now()+86400000);assert.equal(py('write',p).status,0);assert.equal(py('query',{action:'list'}).data.total,1);assert.equal(py('check').status,0);
 const run=op=>cp.spawnSync('python3',[path.join(root,'scripts/vault_tool.py'),op,dir],{encoding:'utf8'});
 run('index');assert.equal(run('daily').status,0);
 fs.unlinkSync(path.join(dir,'03_Resources','FollowUps','Planner-Events.md'));assert.equal(run('daily').status,1);assert.equal(run('daily').status,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('GAS pure lint detects missing planner ledger',()=>{ctx.__p=['genesis','Routing-Table'];ctx.__t={genesis:'', 'Routing-Table':''};let f=vm.runInContext("lintCore_(__p,__t,{dirs:{inbox:'00_Inbox',projects:'01_Projects',areas:'02_Areas',resources:'03_Resources',archive:'04_Archive',daily:'Daily'},daily_layout:'YYYY/MM'},'<!-- generated: scripts/vault_tool.py fixture -->',{followup_enabled:true},false)",ctx);assert(f.some(x=>x.code==='FP_CORE_MISSING'));});

// Exercise actual GAS document functions/locking against a synthetic Drive API.
test('GAS planner adapter with mocked Drive and scheduler receipts',()=>{
 const it=a=>{let i=0;return {hasNext:()=>i<a.length,next:()=>a[i++]};};
 let docs={},id=0,props={},held=false;
 function folder(n){return {name:n,files:[],folders:[],getName(){return n;},getFiles(){return it(this.files);},getFolders(){return it(this.folders);},getFilesByName(x){return it(this.files.filter(y=>y.getName()===x));},getFoldersByName(x){return it(this.folders.filter(y=>y.name===x));},createFolder(x){let f=folder(x);this.folders.push(f);return f;}};}
 let rf=folder('fixture');
 function doc(o){return {getId:()=>o.id,getBody:()=>({getText:()=>o.text,setText:t=>{o.text=t;}}),saveAndClose(){}};}
 ctx.rootFolder_=()=>rf;ctx.layoutFor_=()=>({dirs:{resources:'03_Resources',daily:'Daily'},daily_layout:'YYYY/MM'});
 ctx.MimeType={GOOGLE_DOCS:'application/vnd.google-apps.document'};
 ctx.DocumentApp={create:name=>{let o={id:'doc'+(++id),name,text:''};docs[o.id]=o;return doc(o);},openById:k=>doc(docs[k])};
 ctx.DriveApp={getFileById:k=>({moveTo:f=>{let o=docs[k];f.files.push({getId:()=>o.id,getName:()=>o.name,getMimeType:()=>ctx.MimeType.GOOGLE_DOCS});}})};
 ctx.props_=()=>({getProperty:k=>props[k]||null,setProperty:(k,v)=>{props[k]=v;}});
 ctx.LockService={getScriptLock:()=>({tryLock:()=>{if(held)return false;held=true;return true;},releaseLock:()=>{held=false;}})};
 ctx.Logger={log:()=>{}};
 ctx.r={writer:'controller',confirm_empty:true};assert(vm.runInContext('followupInit(r).initialized',ctx));
 let p=proposal('once','mock-drive');p.plan.trigger.first_at=iso(Date.now()-1000);p.plan.trigger.expires_at=iso(Date.now()+86400000);ctx.r=p;
 let record=vm.runInContext('followupWrite(r).record',ctx);assert.equal(record.state,'PENDING_SETUP');
 function write(action,extra){ctx.r={id:record.id,actor:'controller',operation_id:'gas-'+action,previous_revision:record.revision,action,...extra};record=vm.runInContext('followupWrite(r).record',ctx);return record;}
 write('bind',{scheduler_id:'mock-native-job',registration_verified:true,binding_evidence:'mock provider read-back'});
 write('claim',{scheduler_id:'mock-native-job',execution_id:'mock-run'});
 write('finish',{execution_id:'mock-run',outcome:'MATERIAL_CHANGE',summary:'fixture',material_key:'result1',sources:['fixture source']});
 write('claim_delivery',{alert_id:record.alert.id,current_permission_verified:true});
 write('delivery_result',{alert_id:record.alert.id,delivery_status:'DELIVERED',delivery_evidence:'mock verified receipt'});
 write('confirm_cancel',{scheduler_id:'mock-native-job',cancellation_verified:true,cancellation_evidence:'mock cancelled read-back'});
 assert.equal(record.cancel_pending,false);assert.equal(vm.runInContext('followupCheck().issues.length',ctx),0);assert.equal(held,false);
 let eventDoc=Object.values(docs).find(o=>o.name==='Planner-Events');eventDoc.text='';assert.equal(vm.runInContext('followupCheck().issues[0].code',ctx),'FP_HISTORY_LOST');
});

console.log('PASS_COUNT='+count);
