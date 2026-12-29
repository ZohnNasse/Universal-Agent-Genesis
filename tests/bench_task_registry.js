// Synthetic ten-year scale test: no user data or live services.
const TR=require('../scripts/task_registry.js'),crypto=require('crypto'),assert=require('assert');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex'),files=TR.empty('test',{},hash);
let begin=Date.now(),n=100000;
for(let i=0;i<n;i++){let mi=Math.floor(i/834),y=2020+Math.floor(mi/12),m=String(mi%12+1).padStart(2,'0'),d=y+'-'+m+'-01',c='T-'+d.replace(/-/g,'')+'-'+(i%834).toString(36).padStart(3,'0'),p=TR.partition(d);
 let e={code:c,issued_date:d,event_type:'ISSUE',event_id:'event-'+i,operation_id:'op-'+i,request_hash:'fixture-'+i,actor:'test',occurred_at:d+'T00:00:00Z',title:'Synthetic task '+i,context:'fixture',owner:'test',notes:'',keywords_original:['ERP'],keywords_normalized:['erp'],state:'OPEN',close_kind:null,close_reason:null,closed_at:null,previous_revision:null};
 files[p]=(files[p]?files[p]+'\n':'')+TR.canon(e);
}
let s=TR.readState(files,hash),v=TR.views(s,hash);s.audit.search_hash=hash(v['Search/Search-Manifest']);files['Registry-Audit']=TR.canon(s.audit);files['Registry-Status']=TR.canon({status:'READY',revision:s.audit.revision});Object.assign(files,v);
let built=Date.now(),check=TR.check(files,hash);assert.equal(check.issues.length,0);assert.equal(Object.keys(check.state.tasks).length,n);
let reads=0,bytes=0;const read=k=>{reads++;bytes+=Buffer.byteLength(files[k]);return files[k];};
let start=Date.now(),r=TR.query(read,hash,{action:'search',keyword:'erp',page:10000});assert.equal(r.items.length,10);assert.equal(r.total,n);assert.equal(r.next_page,null);assert.equal(new Set(r.items.map(x=>x.code)).size,10);
console.log(JSON.stringify({synthetic_tasks:n,months:Object.keys(s.audit.partitions).length,generated_docs:Object.keys(v).length,build_ms:built-begin,check_ms:start-built,query_ms:Date.now()-start,query_docs_read:reads,query_machine_bytes:bytes,response_bytes:Buffer.byteLength(JSON.stringify(r)),returned:r.items.length}));
