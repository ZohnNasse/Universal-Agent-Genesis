const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),vm=require('vm'),cp=require('child_process');
const root=path.join(__dirname,'..'),TR=require(path.join(root,'scripts','task_registry.js')), hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const gas=fs.readFileSync(path.join(root,'scripts','gas','VaultTool.gs'),'utf8'),core=fs.readFileSync(path.join(root,'scripts','task_registry.js'),'utf8');
assert(gas.includes('// BEGIN GENERATED SHARED CORE\n'+core+'// END GENERATED SHARED CORE'));
let ctx={console};vm.createContext(ctx);vm.runInContext(gas,ctx);ctx.digest_=hash;const G=ctx.TaskRegistry;let checks=0;
function test(n,fn){fn();checks++;console.log('PASS '+n);}
const now='2026-12-29T09:00:00Z';let files=TR.empty('controller',{'월 마감':'월마감'},hash),num=0,seq=0;
const r=()=>String(++num).padStart(3,'0');
function req(extra){return Object.assign({action:'issue',actor:'controller',operation_id:'req-'+(++seq),issued_date:'2026-12-29',type:'T',title:'ERP 매입대사',keywords:['ERP','월 마감']},extra||{});}
function commit(q,t=now){let m=TR.mutate(files,q,hash,r,t);Object.assign(files,m.writes);return m;}
const read=k=>{if(!(k in files))throw Error('missing '+k);return files[k];};
test('initial and GAS parity',()=>{assert.equal(TR.check(files,hash).issues.length,0);assert.equal(G.check(files,hash).issues.length,0);assert.equal(TR.canon(TR.empty('controller',{},hash)),TR.canon(G.empty('controller',{},hash)));});
test('invalid date',()=>assert.throws(()=>commit(req({issued_date:'2026-02-31'})),/issuance date/));
const a=req();let task;
test('issue and idempotency',()=>{task=commit(a).task;assert.equal(commit(a).replayed,true);assert.throws(()=>commit({...a,title:'other'}),/reused/);assert.match(task.code,/^T-20261229-/);assert.equal(TR.check(files,hash).issues.length,0);});
test('forced duplicate issuance collision',()=>assert.throws(()=>TR.mutate(files,req(),hash,()=>task.code.slice(-3),now),/already issued/));
test('keyword exact alias and revision',()=>{let x=TR.query(read,hash,{action:'search',keyword:'월 마감'});assert.equal(x.total,1);assert.equal(x.items[0].code,task.code);assert.equal(TR.query(read,hash,{action:'search',keyword:'absent'}).total,0);assert.equal(G.query(read,hash,{action:'search',keyword:'ERP'}).total,1);});
test('cross-month close + all four closure causes',()=>{let t=task;for(const kind of ['DONE','DISCARDED','REMOVED_FROM_WORK','BLOCKED']){let q={action:'close',actor:'controller',operation_id:'close-'+kind,code:t.code,previous_revision:t.revision,close_kind:kind,close_reason:'reason '+kind};assert.throws(()=>TR.mutate(files,{...q,close_reason:''},hash,r,now));let m=commit(q,'2027-01-01T00:00:00Z');assert.equal(m.task.state,'CLOSED');assert.equal(m.task.source,'2026/2026-12');assert.equal(TR.query(read,hash,{action:'get',code:t.code}).task.close_kind,kind);assert.throws(()=>TR.mutate(files,{...q,operation_id:'reopen-'+kind},hash,r,now));if(kind!=='BLOCKED')t=commit(req()).task;}assert.equal(TR.query(read,hash,{action:'active'}).total,0);assert.equal(TR.query(read,hash,{action:'finished'}).total,4);});
test('authorized writer and stale revisions',()=>{let t=commit(req()).task;assert.throws(()=>commit(req({actor:'other'})),/writer/);assert.throws(()=>commit({action:'update',actor:'controller',operation_id:'stale',code:t.code,previous_revision:'bad',change_reason:'edit'}),/revision/);let u=commit({action:'update',actor:'controller',operation_id:'update',code:t.code,previous_revision:t.revision,keywords:['검증','ERP'],change_reason:'clarify'});assert.equal(u.task.state,'OPEN');assert.equal(TR.query(read,hash,{action:'search',keyword:'검증'}).total,1);});
test('permanent deletion and alteration',()=>{let f={...files};delete f['2026/2026-12'];for(let i=0;i<2;i++)assert.equal(TR.check(f,hash).issues[0].code,'TASK_HISTORY_LOST');f={...files,'2026/2026-12':files['2026/2026-12'].split('\n').slice(1).join('\n')};assert.equal(G.check(f,hash).issues[0].code,'TASK_HISTORY_LOST');f={...files};delete f['Registry-Audit'];assert.equal(TR.check(f,hash).issues[0].code,'TASK_CORE_MISSING');});
test('corrupt search and rebuild',()=>{let old=files['Search/Search-Manifest'];files['Search/Search-Manifest']='{}';assert.throws(()=>TR.query(read,hash,{action:'search',keyword:'ERP'}),/hash mismatch/);assert(TR.check(files,hash).issues.some(x=>x.code==='TASK_INDEX_STALE'));Object.assign(files,TR.rebuild(files,hash));assert.equal(files['Search/Search-Manifest'],old);assert.equal(TR.check(files,hash).issues.length,0);});
test('pending status stops queries',()=>{let f={...files,'Registry-Status':'{"status":"RUNNING"}'};assert(TR.check(f,hash).issues.some(x=>x.code==='TASK_STATUS'));assert.throws(()=>TR.query(k=>f[k],hash,{action:'active'}),/incomplete/);});
test('bounded output, exact total and next page',()=>{for(let i=0;i<22;i++)commit(req());let x=TR.query(read,hash,{action:'search',keyword:'ERP'});assert.equal(x.items.length,10);assert.equal(x.next_page,2);assert.equal(TR.query(read,hash,{action:'search',keyword:'ERP',page:2}).items.length,10);assert(x.total>20);});
test('legacy mirror vs conflict',()=>{let p=TR.legacyPlan('| Code | Content |\n| ✅ TaSZ-XJN18 | done |\n| T-20261229-abc | next |','| TaSZ-XJN18 | done |',hash);assert.equal(p.count,2);assert(!p.issues.some(x=>x.code==='TASKCODE_DUP'));assert(p.rows[0].source_row.includes('\n'));assert(TR.legacyPlan('| T-20261229-abc | a |','| T-20261229-abc | b |',hash).issues.some(x=>x.code==='TASKCODE_DUP'));});
test('actual CLI and Python lint',()=>{
 let v=fs.mkdtempSync(path.join(os.tmpdir(),'genesis-registry-'));try{
 fs.writeFileSync(path.join(v,'genesis.md'),'seed');fs.writeFileSync(path.join(v,'Routing-Table.md'),'route');let res='03_Resources';
 function cli(c,r){let x=cp.spawnSync(process.execPath,[path.join(root,'scripts','task_registry_cli.js'),c,v,res,JSON.stringify(r||{})],{encoding:'utf8'});return {status:x.status,data:JSON.parse(x.stdout)};}
 assert.equal(cli('init',{confirm_empty:true,writer:'controller'}).status,0);let m=cli('write',req());assert.equal(m.status,0);assert.equal(cli('query',{action:'get',code:m.data.task.code}).status,0);let viaPython=cp.spawnSync('python3',[path.join(root,'scripts','vault_tool.py'),'task',v,'query',JSON.stringify({action:'search',keyword:'ERP'})],{encoding:'utf8'});assert.equal(viaPython.status,0,viaPython.stderr);assert.equal(JSON.parse(viaPython.stdout).total,1);assert.equal(cli('check').data.issue_count,0);
 let rolled=cli('rollover',{actor:'controller',date:'2026-12-29',sections:{T:'General'}});assert.equal(rolled.status,0);assert.equal(rolled.data.open_count,1);assert.equal(rolled.data.created,true);let dp=path.join(v,rolled.data.path);let saved=fs.readFileSync(dp,'utf8');assert(saved.includes(m.data.task.code));assert.equal(cli('rollover',{actor:'controller',date:'2026-12-29',sections:{T:'General'}}).data.created,false);assert.equal(fs.readFileSync(dp,'utf8'),saved);

 function py(operation){return cp.spawnSync('python3',[path.join(root,'scripts','vault_tool.py'),operation,v],{encoding:'utf8'});}
 py('index');assert.equal(py('daily').status,0);
 let f=path.join(v,res,'TaskRegistry','2026','2026-12.md');fs.unlinkSync(f);assert.equal(py('daily').status,1);assert.equal(py('daily').status,1);
 assert(JSON.parse(fs.readFileSync(path.join(v,'Genesis-Health.md'),'utf8').split('\n').slice(1).join('\n')).findings.some(x=>x.code==='TASK_HISTORY_LOST'));
 }finally{fs.rmSync(v,{recursive:true,force:true});}
});
test('legacy migration actual CLI dry run and no source mutations',()=>{
 let v=fs.mkdtempSync(path.join(os.tmpdir(),'genesis-migrate-'));try{
 let res='03_Resources';fs.mkdirSync(path.join(v,res));let a=res+'/TaskCodes.md',b=res+'/FinishedTasks.md';
 let open='| Code | Content |\n| T-20261229-abc | sample |',fin='| Code | Content |\n| T-20261228-xyz | completed |';
 fs.writeFileSync(path.join(v,a),open);fs.writeFileSync(path.join(v,b),fin);
 function cli(c,r){let x=cp.spawnSync(process.execPath,[path.join(root,'scripts','task_registry_cli.js'),c,v,res,JSON.stringify(r||{})],{encoding:'utf8'});return {status:x.status,data:JSON.parse(x.stdout)};}
 let p=cli('migration-plan',{open:a,finished:b}).data;assert.equal(p.count,2);assert(!fs.existsSync(path.join(v,res,'TaskRegistry')));
 let r={approved:true,writer:'controller',open:a,finished:b,source_hashes:p.source_hashes,records:[{code:'T-20261229-abc',issued_date:'2026-12-29',state:'OPEN',keywords:['ERP']},{code:'T-20261228-xyz',issued_date:'2026-12-28',state:'CLOSED',keywords:['ERP'],close_kind:'DONE',close_reason:'verified legacy',closed_at:'2026-12-28T01:00:00Z'}]};
 assert.equal(cli('migrate',r).status,0);assert.equal(cli('check').data.task_count,2);assert.equal(fs.readFileSync(path.join(v,a),'utf8'),open);assert.equal(fs.readFileSync(path.join(v,b),'utf8'),fin);
 }finally{fs.rmSync(v,{recursive:true,force:true});}
});
test('GAS pure lint permanent mode',()=>{let f={...files},paths=['Routing-Table','genesis'];let texts={'Routing-Table':'','genesis':''};for(let k of Object.keys(f)){paths.push('03_Resources/TaskRegistry/'+k);texts['03_Resources/TaskRegistry/'+k]=f[k];}ctx.__p=paths;ctx.__t=texts;let findings=vm.runInContext("lintCore_(__p,__t,{dirs:{inbox:'00_Inbox',projects:'01_Projects',areas:'02_Areas',resources:'03_Resources',archive:'04_Archive',daily:'Daily'},daily_layout:'YYYY/MM'},'<!-- generated: scripts/vault_tool.py fixture -->',{task_registry:{mode:'permanent'}},false)",ctx);assert.equal(findings.length,0,JSON.stringify(findings));});

// The actual Drive/Docs adapter is exercised against an in-memory API, not live Drive.
test('GAS writer wrapper + mocked Drive folders, Docs, properties and lock',()=>{
 const iter=a=>{let i=0;return {hasNext:()=>i<a.length,next:()=>a[i++]};};
 let all=Object.create(null),id=0,logged=[],held=false,properties={};
 function folder(name){let f={name,files:[],folders:[],getName(){return name;},getFiles(){return iter(this.files);},getFolders(){return iter(this.folders);},getFilesByName(n){return iter(this.files.filter(x=>x.getName()===n));},getFoldersByName(n){return iter(this.folders.filter(x=>x.name===n));},createFolder(n){let g=folder(n);this.folders.push(g);return g;}};return f;}
 const rootf=folder('vault');
 function doc(obj){return {getId:()=>obj.id,getBody:()=>({getText:()=>obj.text,setText:t=>{obj.text=t;}}),saveAndClose(){}};}
 ctx.rootFolder_=()=>rootf;ctx.layoutFor_=()=>({dirs:{resources:'03_Resources',daily:'Daily'},daily_layout:'YYYY/MM'});
 ctx.MimeType={GOOGLE_DOCS:'application/vnd.google-apps.document'};
 ctx.DocumentApp={create:n=>{let obj={id:'d'+(++id),name:n,text:''};all[obj.id]=obj;return doc(obj);},openById:i=>doc(all[i])};
 ctx.DriveApp={getFileById:i=>({moveTo:f=>{let o=all[i];f.files.push({getName:()=>o.name,getMimeType:()=>ctx.MimeType.GOOGLE_DOCS,getId:()=>i});}})};
 ctx.props_=()=>({getProperty:k=>properties[k]||null,setProperty:(k,v)=>{properties[k]=v;}});
 ctx.LockService={getScriptLock:()=>({tryLock:()=>{if(held)return false;held=true;return true;},releaseLock:()=>{held=false;}})};
 ctx.Logger={log:t=>logged.push(t)};
 ctx.req={confirm_empty:true,writer:'controller'};assert(vm.runInContext('registryInit(req).initialized',ctx));ctx.req=req();
 let write=vm.runInContext('registryWrite(req)',ctx);assert.equal(write.task.state,'OPEN');ctx.req={action:'search',keyword:'ERP'};
 assert.equal(vm.runInContext('registryQuery(req).total',ctx),1);
 ctx.req={actor:'controller',date:'2026-12-29',sections:{T:'General'}};assert(vm.runInContext('registryRollover(req).created',ctx));assert(!vm.runInContext('registryRollover(req).created',ctx));
 ctx.req={actor:'other',action:'close',operation_id:'bad',code:write.task.code,previous_revision:write.task.revision,close_kind:'DONE',close_reason:'test'};assert.throws(()=>vm.runInContext('registryWrite(req)',ctx),/writer/);assert.equal(held,false);
 ctx.req={confirm_empty:true,writer:'controller'};assert.equal(vm.runInContext('agentRegistryInit(req).revision',ctx),0);
 for(let n=1;n<=2;n++){ctx.req={action:'register',actor:'controller',approved:true,expected_revision:n-1,agent_id:'agent-'+n,display_name:'Agent '+n,platform:'mock'};assert.equal(vm.runInContext('agentRegistryWrite(req).revision',ctx),n);}
 ctx.registryRandom_=()=> 'ABC';for(let n=1;n<=2;n++){ctx.req=req({agent_number:'A0'+n,agent_id:'agent-'+n});assert.equal(vm.runInContext('registryWrite(req).task.code',ctx),'TABC-20261229-A0'+n);}
 assert.equal(vm.runInContext('agentRegistryList().agents.length',ctx),2);assert.equal(vm.runInContext('TaskRegistry.check(registryDocs_(),digest_,agentRegistryList()).issues.length',ctx),0);
 let bad=Object.values(all).find(o=>o.name==='2026-12');bad.text='';assert.throws(()=>{ctx.req={action:'get',code:write.task.code};vm.runInContext('registryQuery(req)',ctx)},/Partition changed/);
 assert.equal(vm.runInContext('TaskRegistry.check(registryDocs_(),digest_).issues[0].code',ctx),'TASK_HISTORY_LOST');
});

console.log('PASS_COUNT='+checks);
