const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os'),vm=require('vm'),crypto=require('crypto'),cp=require('child_process');
const root=path.join(__dirname,'..'),AR=require('../scripts/agent_registry.js'),TR=require('../scripts/task_registry.js'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),now='2026-12-29T12:00:00Z';
const gas=fs.readFileSync(path.join(root,'scripts/gas/VaultTool.gs'),'utf8'),ctx={console};vm.createContext(ctx);vm.runInContext(gas,ctx);
const G=ctx.AgentRegistry;
let p=AR.initial('controller'),r=(id,rev)=>({action:'register',actor:'controller',approved:true,expected_revision:rev,agent_id:id,display_name:id,platform:'test'});
p=AR.mutate(p,r('yuna',0),now);p=AR.mutate(p,r('coco',1),now);
assert.equal(p.agents[0].number,'A01');assert.equal(p.agents[1].number,'A02');assert.throws(()=>AR.mutate(p,r('YUNA',2),now),/already registered/);
assert.throws(()=>AR.mutate(p,r('other',1),now),/Stale/);
assert.deepStrictEqual(JSON.parse(JSON.stringify(G.mutate(G.mutate(G.initial('controller'),r('yuna',0),now),r('coco',1),now))),p);
let f=TR.empty('controller',{},hash),q=(number,id,op)=>({action:'issue',actor:'controller',agent_number:number,agent_id:id,operation_id:op,type:'T',title:'same',issued_date:'2026-12-29',keywords:['same']});
let first=TR.mutate(f,q('A01','yuna','1'),hash,()=> 'ABC',now,p);Object.assign(f,first.writes);
let second=TR.mutate(f,q('A02','coco','2'),hash,()=> 'ABC',now,p);Object.assign(f,second.writes);
assert.equal(first.task.code,'TABC-20261229-A01');assert.equal(second.task.code,'TABC-20261229-A02');
assert.equal(TR.query(k=>f[k],hash,{action:'get',code:first.task.code}).task.origin_agent_id,'yuna');
assert.throws(()=>TR.mutate(f,q('A02','yuna','bad'),hash,()=> 'DEF',now,p),/mismatched/);
assert.throws(()=>TR.mutate(f,q('A01','yuna','3'),hash,()=> 'ABC',now,p),/already issued/);
assert.throws(()=>TR.mutate(f,{...q('A01','yuna','missing'),agent_number:undefined},hash,()=> 'ABC',now,p),/registered requesting agent/i);
let close={action:'close',actor:'controller',agent_number:'A02',agent_id:'coco',operation_id:'close',code:first.task.code,previous_revision:first.task.revision,close_kind:'DONE',close_reason:'hand-off'};
Object.assign(f,TR.mutate(f,close,hash,()=> 'DEF',now,p).writes);let x=TR.query(k=>f[k],hash,{action:'get',code:first.task.code}).task;assert.equal(x.origin_agent,'A01');assert.equal(x.request_agent,'A02');assert.equal(TR.check(f,hash,p).issues.length,0);assert.equal(ctx.TaskRegistry.check(f,hash,p).issues.length,0);
p=AR.mutate(p,{action:'retire',actor:'controller',approved:true,expected_revision:2,number:'A01',agent_id:'yuna'},now);p=AR.mutate(p,r('mini',3),now);
assert.equal(p.agents[2].number,'A03');assert.throws(()=>TR.mutate(f,q('A01','yuna','retired'),hash,()=> 'DEF',now,p),/retired/);assert.equal(TR.check(f,hash,p).issues.length,0);
const good='01_Projects/A02--Test',bad='01_Projects/A01--Other';
assert.equal(AR.issues(p,[good],{[good]:'<!-- genesis-agent: A02 -->\n# Test'},true,'controller').length,0);
assert.equal(AR.issues(p,[bad],{[bad]:'<!-- genesis-agent: A02 -->\n# Test'},true,'controller').length,1);
let v=fs.mkdtempSync(path.join(os.tmpdir(),'genesis-ar-'));try{
 fs.writeFileSync(path.join(v,'genesis.md'),'seed');fs.writeFileSync(path.join(v,'Routing-Table.md'),'route');
 function cli(c,r){let z=cp.spawnSync('python3',[path.join(root,'scripts/vault_tool.py'),'task',v,c,...(r?[JSON.stringify(r)]:[])],{encoding:'utf8'});return {status:z.status,data:JSON.parse(z.stdout)};}
 assert.equal(cli('agents-init',{writer:'controller',confirm_empty:true}).status,0);
 assert.equal(cli('agents-write',r('yuna',0)).status,0);assert.equal(cli('agents-write',r('coco',1)).status,0);
 assert.equal(cli('agents-list').data.agents[1].number,'A02');
 assert.equal(cli('init',{writer:'controller',confirm_empty:true}).status,0);
 let t=cli('write',q('A02','coco','live'));assert.equal(t.status,0,JSON.stringify(t));assert.match(t.data.task.code,/^[A-Z]{4}-20261229-A02$/);
 assert.equal(cli('query',{action:'get',code:t.data.task.code}).data.task.origin_agent_id,'coco');assert.equal(cli('check').data.issue_count,0);
 let out=cp.spawnSync('python3',[path.join(root,'scripts/vault_tool.py'),'lint',v,'--json'],{encoding:'utf8'});assert(!out.stdout.includes('AGENT_REGISTRY'),out.stdout);
 fs.writeFileSync(path.join(v,'A02--wrong.md'),'<!-- genesis-agent: A01 -->\n# Test');
 out=cp.spawnSync('python3',[path.join(root,'scripts/vault_tool.py'),'lint',v,'--json'],{encoding:'utf8'});assert(out.stdout.includes('AGENT_REGISTRY'),out.stdout);
}finally{fs.rmSync(v,{recursive:true,force:true});}
console.log('AR-1 registration, two agent collision, hand-off, retirement, local entry point and GAS pure parity PASS');
