#!/usr/bin/env node
// Single-writer CLI for a local or synchronized test vault. Sync clients do not share a lock.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const TR=require('./task_registry.js'),AR=require('./agent_registry.js');
const hash=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
const random=()=>Array.from({length:3},()=> 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[crypto.randomInt(62)]).join('');
const [cmd,vault,resources,arg]=process.argv.slice(2);
const root=path.resolve(vault||'.',resources||'03_Resources','TaskRegistry');
if(!vault||!resources||!cmd||path.relative(path.resolve(vault),root).startsWith('..'))throw Error('Usage: task_registry_cli.js CMD VAULT RESOURCES [JSON]');
function checked(p){let f=root;for(const part of (p+'.md').split('/')){if(!part||part==='..'||part==='.')throw Error('Invalid path');f=path.join(f,part);if(fs.existsSync(f)&&fs.lstatSync(f).isSymbolicLink())throw Error('Symlink not allowed');}return f;}
function checkParents(){let p=root;while(p!==path.resolve(vault)){if(fs.existsSync(p)&&fs.lstatSync(p).isSymbolicLink())throw Error('Symlink not allowed');let parent=path.dirname(p);if(parent===p)throw Error('Path escapes vault');p=parent;}}
function read(k){return fs.readFileSync(checked(k),'utf8').replace(/\r\n/g,'\n');}
function all(){const out={};if(!fs.existsSync(root))return out;function visit(d,p){for(const x of fs.readdirSync(d,{withFileTypes:true})){if(x.name.startsWith('.'))continue;if(x.isSymbolicLink())throw Error('Symlink in registry');let k=p+x.name;if(x.isDirectory())visit(path.join(d,x.name),k+'/');else if(x.name.endsWith('.md'))out[k.slice(0,-3)]=read(k.slice(0,-3));}}visit(root,'');return out;}
function write(k,s){let p=checked(k);fs.mkdirSync(path.dirname(p),{recursive:true});let t=p+'.tmp-'+crypto.randomUUID();try{fs.writeFileSync(t,s,{encoding:'utf8',flag:'wx'});fs.renameSync(t,p);}finally{if(fs.existsSync(t))fs.unlinkSync(t);}}
function writeAll(w){
 if(!Object.keys(w).length)return;
 if(!w['Registry-Status'])throw Error('Missing commit status');
 write('Registry-Status',JSON.stringify({status:'RUNNING'}));
 const keys=Object.keys(w).filter(k=>k!=='Registry-Status').sort((a,b)=>a==='Registry-Audit'?1:b==='Registry-Audit'?-1:0);
 for(const k of keys){write(k,w[k]);if(read(k)!==w[k])throw Error('Read-back failed: '+k);}
 write('Registry-Status',w['Registry-Status']);if(read('Registry-Status')!==w['Registry-Status'])throw Error('Commit status read-back failed');
}
function lock(fn){let dir=path.join(path.resolve(vault),'.genesis-task-writer.lock');fs.mkdirSync(dir);try{return fn();}finally{fs.rmdirSync(dir);}}
function jsonArg(){return arg?JSON.parse(arg):JSON.parse(fs.readFileSync(0,'utf8'));}
function setMode(){const f=path.join(vault,'genesis.config.json');if(fs.existsSync(f)&&fs.lstatSync(f).isSymbolicLink())throw Error('Config symlink');const cfg=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):{};cfg.task_registry={mode:'permanent'};const tmp=f+'.tmp-'+crypto.randomUUID();try{fs.writeFileSync(tmp,JSON.stringify(cfg,null,2)+'\n',{flag:'wx'});fs.renameSync(tmp,f);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
function legacyRead(k){let p=path.resolve(vault,k);if(path.relative(path.resolve(vault),p).startsWith('..')||fs.lstatSync(p).isSymbolicLink())throw Error('Legacy path outside vault or symlink');return fs.readFileSync(p,'utf8');}

const agentPath=path.join(path.resolve(vault),'Agent-Registry.md'),cfgPath=path.join(path.resolve(vault),'genesis.config.json');
function safeRead(p){if(fs.lstatSync(p).isSymbolicLink())throw Error('Symlink not allowed');return JSON.parse(fs.readFileSync(p,'utf8'));}
function config(){return fs.existsSync(cfgPath)?safeRead(cfgPath):{};}
function agentLoad(){if(!fs.existsSync(agentPath)){if(config().agent_registry_required)throw Error('Required Agent-Registry absent');return null;}return AR.validate(safeRead(agentPath));}
function agentWrite(p,v){let t=p+'.tmp-'+crypto.randomUUID();try{fs.writeFileSync(t,JSON.stringify(v,null,2)+'\n',{flag:'wx'});fs.renameSync(t,p);if(JSON.stringify(safeRead(p))!==JSON.stringify(v))throw Error('Read-back failed');}finally{if(fs.existsSync(t))fs.unlinkSync(t);}}
function agentWriter(){let p=path.join(path.resolve(vault),'Storage-Profile.md');let w=fs.existsSync(p)?safeRead(p).writer.id:null;if(fs.existsSync(root)){let h=JSON.parse(read('Registry-Header'));if(w&&w!==h.writer)throw Error('Writer mismatch');w=h.writer;}return w;}

function result(x){process.stdout.write(JSON.stringify(x)+'\n');}
try{
checkParents();
if(cmd==='agents-init'){result(lock(()=>{let r=jsonArg();if(!r.confirm_empty||fs.existsSync(agentPath)||config().agent_registry_required)throw Error('Explicit approval and absent registry required');let p=AR.initial(r.writer),w=agentWriter();AR.validate(p,w);agentWrite(agentPath,p);agentWrite(cfgPath,{...config(),agent_registry_required:true});return p;}));}
else if(cmd==='agents-write'){result(lock(()=>{let p=agentLoad();if(!p)throw Error('Agent registry missing');AR.validate(p,agentWriter());let n=AR.mutate(p,jsonArg(),new Date().toISOString());agentWrite(agentPath,n);return n;}));}
else if(cmd==='agents-list'){let p=agentLoad();if(!p)throw Error('Agent registry missing');result(AR.validate(p,agentWriter()));}
else if(cmd==='agents-check'){let q=jsonArg(),p=null;try{p=agentLoad();}catch(e){result({issues:[{code:'AGENT_REGISTRY',path:'Agent-Registry',message:e.message}]});process.exit(1);}let issues=AR.issues(p,q.paths||[],q.texts||{},config().agent_registry_required,q.writer);result({issues});process.exitCode=issues.length?1:0;}
else if(cmd==='check'||cmd==='lint-data'){let r=TR.check(all(),hash,agentLoad());let tasks=r.state?Object.values(r.state.tasks).map(t=>({code:t.code,state:t.state})):[];result({issues:r.issues.slice(0,cmd==='check'?50:r.issues.length),issue_count:r.issues.length,task_count:tasks.length,...(cmd==='lint-data'?{tasks,valid:!!r.state}:{} )});process.exitCode=r.issues.length?1:0;}
else if(cmd==='query'){result(TR.query(read,hash,jsonArg()));}
else if(cmd==='init'){result(lock(()=>{if(fs.existsSync(root))throw Error('Registry already exists; do not recreate');let r=jsonArg();if(!r.confirm_empty)throw Error('Explicit confirm_empty required');const cfgPath=path.join(vault,'genesis.config.json');if(fs.existsSync(cfgPath)){const cfg=JSON.parse(fs.readFileSync(cfgPath,'utf8'));if(cfg.ledgers||cfg.task_registry)throw Error('Existing task configuration; migration/repair required');}for(const n of ['TaskCodes.md','FinishedTasks.md'])if(fs.existsSync(path.join(vault,resources,n)))throw Error('Legacy ledger exists; use migration plan');if(agentLoad())AR.validate(agentLoad(),r.writer);writeAll(TR.empty(r.writer,r.aliases,hash));setMode();return {initialized:true};}));}
else if(cmd==='write'){let r=jsonArg();if(r.action==='import')throw Error('Import requires migration');result(lock(()=>{let m=TR.mutate(all(),r,hash,random,new Date().toISOString(),agentLoad());writeAll(m.writes);return {task:m.task,replayed:m.replayed};}));}
else if(cmd==='rebuild'){result(lock(()=>{let r=jsonArg(),f=all(),s=TR.readState(f,hash);if(r.actor!==s.header.writer)throw Error('Writer required');writeAll(TR.rebuild(f,hash));return {rebuilt:true};}));}
else if(cmd==='rollover'){let r=jsonArg();result(lock(()=>{let plan=TR.rollover(all(),hash,r);let layout=r.daily_layout||'YYYY/MM',d=r.date,folder=r.daily_dir||'Daily';if(!['YYYY/MM','YYYY-MM','flat'].includes(layout)||path.isAbsolute(folder)||folder.split('/').some(x=>!x||x==='..'||x==='.'))throw Error('Invalid daily layout');let base=path.resolve(vault,folder),rel=layout==='flat'?d+'.md':layout==='YYYY-MM'?d.slice(0,7)+'/'+d+'.md':d.slice(0,4)+'/'+d.slice(5,7)+'/'+d+'.md';let f=path.join(base,rel),dir=path.dirname(f);for(let q=f;q!==path.resolve(vault);q=path.dirname(q)){if(fs.existsSync(q)&&fs.lstatSync(q).isSymbolicLink())throw Error('Symlink in daily path');}if(fs.existsSync(f)){let t=fs.readFileSync(f,'utf8');let missing=plan.codes.filter(c=>!t.includes(c));return {created:false,path:path.relative(vault,f),open_count:plan.count,missing_count:missing.length,missing_sample:missing.slice(0,10)};}fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(f,plan.body+'\n',{flag:'wx'});return {created:true,path:path.relative(vault,f),open_count:plan.count,revision:plan.revision};}));}
else if(cmd==='migration-plan'){let r=jsonArg();let p=legacyRead(r.open),q=legacyRead(r.finished);result(TR.legacyPlan(p,q,hash));}
else if(cmd==='migrate'){let r=jsonArg();result(lock(()=>{if(fs.existsSync(root))throw Error('Registry already exists');let cfgPath=path.join(vault,'genesis.config.json');if(fs.existsSync(cfgPath)&&JSON.parse(fs.readFileSync(cfgPath,'utf8')).task_registry)throw Error('Permanent registry configured; recover rather than migrate');if(!r.approved)throw Error('Explicit approved required');let before=TR.legacyPlan(legacyRead(r.open),legacyRead(r.finished),hash);if(TR.canon(before.source_hashes)!==TR.canon(r.source_hashes)||before.issues.some(x=>x.code==='TASKCODE_DUP'))throw Error('Legacy source changed or duplicate');if(!Array.isArray(r.records)||r.records.length!==before.count)throw Error('Migration count mismatch');let f=TR.empty(r.writer,r.aliases,hash),byCode=new Map(r.records.map(x=>[x.code,x]));for(let row of before.rows){let rec=byCode.get(row.code);if(!rec||row.state!==rec.state||(row.issued_date&&row.issued_date!==rec.issued_date))throw Error('Unresolved legacy identity/state');let request={...rec,action:'import',actor:r.writer,operation_id:'migration:'+row.code,title:rec.title||row.title,context:row.context,owner:row.owner,notes:row.source_row};let m=TR.mutate(f,request,hash,random,new Date().toISOString());Object.assign(f,m.writes);}let checked=TR.check(f,hash);if(checked.issues.length)throw Error('Migration validation failed');writeAll(f);setMode();return {migrated:before.count,legacy_untouched:true};}));}
else throw Error('Unknown command');
}catch(e){result({error:e.code||'TASK_OPERATION_FAILED',message:e.message});process.exitCode=2;}
