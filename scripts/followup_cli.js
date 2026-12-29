#!/usr/bin/env node
// Durable local planner control plane; no scheduler or messaging side effects.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),FP=require('./followup_planner.js'),TR=require('./task_registry.js');
const hash=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
const [cmd,vault,resources,raw]=process.argv.slice(2);
if(!cmd||!vault||!resources)throw Error('Usage: followup_cli CMD VAULT RESOURCES [JSON]');
const base=path.resolve(vault),root=path.resolve(base,resources,'FollowUps');
if(path.relative(base,root).startsWith('..'))throw Error('Planner outside vault');
function verify(p){for(let q=p;q!==base;q=path.dirname(q)){if(fs.existsSync(q)&&fs.lstatSync(q).isSymbolicLink())throw Error('Symlink path');if(q===path.dirname(q))throw Error('Outside vault');}}
function file(k){const p=path.join(root,k+'.md');verify(p);return p;}
function all(){let o={};for(const k of ['Planner-Header','Planner-Events','Planner-Audit','Planner-Status'])if(fs.existsSync(file(k)))o[k]=fs.readFileSync(file(k),'utf8');return o;}
function write(k,v){let p=file(k);fs.mkdirSync(path.dirname(p),{recursive:true});let t=p+'.tmp-'+crypto.randomUUID();try{fs.writeFileSync(t,v,{flag:'wx',encoding:'utf8'});fs.renameSync(t,p);}finally{if(fs.existsSync(t))fs.unlinkSync(t);}if(fs.readFileSync(p,'utf8')!==v)throw Error('Read-back mismatch');}
function commit(w){if(!Object.keys(w).length)return;write('Planner-Status','{"status":"RUNNING"}');for(const k of Object.keys(w).filter(k=>k!=='Planner-Status').sort((a,b)=>a==='Planner-Audit'?1:b==='Planner-Audit'?-1:0))write(k,w[k]);write('Planner-Status',w['Planner-Status']);}
function lock(fn){let d=path.join(base,'.genesis-followup.lock');fs.mkdirSync(d);try{return fn();}finally{fs.rmdirSync(d);}}
function req(){return raw?JSON.parse(raw):JSON.parse(fs.readFileSync(0,'utf8'));}
function taskEvidence(r){
 let code=null,expected=null;
 if(r.action==='propose'&&r.plan?.trigger?.kind==='watchdog'){code=r.plan.task_code;expected='OPEN';}
 else if(r.action==='watchdog_result'&&r.task_state!=='UNKNOWN'){code=r.task_code;expected=r.task_state;}
 if(!expected)return;
 const task=TR.query(k=>{let p=path.resolve(base,resources,'TaskRegistry',k+'.md');verify(p);return fs.readFileSync(p,'utf8');},hash,{action:'get',code}).task;
 if(task.state!==expected||(expected==='CLOSED'&&task.close_kind!==r.close_kind))throw Error('Watchdog TaskRegistry state differs from verified ledger');
}
function output(x){console.log(JSON.stringify(x));}
try{
verify(root);
if(cmd==='init'){output(lock(()=>{let r=req();let cfgp=path.join(base,'genesis.config.json');verify(cfgp);let cfg=fs.existsSync(cfgp)?JSON.parse(fs.readFileSync(cfgp,'utf8')):{};let sp=path.join(base,'Storage-Profile.md');verify(sp);if(fs.existsSync(sp)&&JSON.parse(fs.readFileSync(sp,'utf8')).writer.id!==r.writer)throw Error('Follow-up writer differs from storage profile');if(cfg.followup_enabled||fs.existsSync(root)||r.confirm_empty!==true)throw Error('Initialization approval required or planner exists');verify(cfgp);commit(FP.initial(r.writer,hash));cfg.followup_enabled=true;let t=cfgp+'.tmp-'+crypto.randomUUID();try{fs.writeFileSync(t,JSON.stringify(cfg,null,2)+'\n',{flag:'wx'});fs.renameSync(t,cfgp);}finally{if(fs.existsSync(t))fs.unlinkSync(t);}return {initialized:true};}));}
else if(cmd==='write'){output(lock(()=>{let q=req(),r=FP.apply(all(),q,Date.now(),hash);if(!r.replayed)taskEvidence(q);commit(r.writes);return {record:r.record,replayed:r.replayed};}));}
else if(cmd==='query'){output(lock(()=>FP.query(all(),req(),Date.now(),hash)));}
else if(cmd==='check'){let r=lock(()=>FP.check(all(),hash,Date.now()));output(r);process.exitCode=r.issues.length?1:0;}
else throw Error('Unsupported command');
}catch(e){output({error:e.code||'FP_OPERATION_FAILED',message:e.message});process.exitCode=2;}
