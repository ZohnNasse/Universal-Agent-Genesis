/* Genesis AR-1 agent membership and provenance. Shared by Node and GAS. */
var AgentRegistry = (function(){
  'use strict';
  function need(x,m){if(!x)throw Error(m);}
  function str(x,n){return typeof x==='string'&&x.trim().length>0&&x.length<=n&&!/[\r\n]/.test(x);}
  function id(x){return typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(x);}
  function slot(n){return 'A'+String(n).padStart(2,'0');}
  function timestamp(x){return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(x)&&!isNaN(Date.parse(x));}
  function validate(p,writer){
    need(p&&p.schema==='AR-1'&&str(p.writer,100)&&(!writer||p.writer===writer)&&Number.isSafeInteger(p.revision)&&p.revision>=0&&Array.isArray(p.agents),'Invalid Agent-Registry or writer mismatch');
    var ids=new Set();
    p.agents.forEach(function(a,i){
      need(a&&a.number===slot(i+1)&&id(a.agent_id)&&!ids.has(a.agent_id.toLowerCase())&&str(a.display_name,60)&&str(a.platform,100)&&timestamp(a.registered_at)&&['ENROLLED','RETIRED'].includes(a.status),'Invalid, duplicated or missing agent number at '+slot(i+1));
      ids.add(a.agent_id.toLowerCase());
    });
    return p;
  }
  function initial(writer){return validate({schema:'AR-1',writer:writer,revision:0,agents:[]});}
  function find(p,number,agentId,active){
    validate(p);var a=p.agents.find(function(x){return x.number===number;});
    need(a&&(!agentId||a.agent_id===agentId)&&(!active||a.status==='ENROLLED'),'Unknown, retired or mismatched agent identity: '+number);
    return a;
  }
  function mutate(p,r,now){
    validate(p);need(r&&r.actor===p.writer&&r.approved===true,'Designated writer and registration approval required');
    need(r.expected_revision===p.revision,'Stale agent registry revision');
    var out=JSON.parse(JSON.stringify(p));
    if(r.action==='register'){
      need(id(r.agent_id)&&!out.agents.some(function(a){return a.agent_id.toLowerCase()===r.agent_id.toLowerCase();}),'Agent identity already registered or invalid');
      out.agents.push({number:slot(out.agents.length+1),agent_id:r.agent_id,display_name:r.display_name,platform:r.platform,registered_at:now,status:'ENROLLED'});
    }else{
      var a=find(out,r.number,r.agent_id,true);
      if(r.action==='retire')a.status='RETIRED';
      else if(r.action==='rename')a.display_name=r.display_name;
      else throw Error('Unknown agent operation');
    }
    out.revision++;return validate(out,p.writer);
  }
  function issues(p,paths,texts,required,writer){
    var out=[];function add(path,message){out.push({code:'AGENT_REGISTRY',path:path,message:message});}
    if(!p){if(required||paths.some(function(path){return /^A[0-9]+--/.test(path.split('/').pop())||String(texts[path]||'').startsWith('<!-- genesis-agent: ');}))add('Agent-Registry','Required agent registry is absent');return out;}
    try{validate(p,writer);}catch(e){add('Agent-Registry',e.message);return out;}
    paths.forEach(function(path){
      var name=path.split('/').pop(),m=/^(A(?:0[1-9]|[1-9]\d+))--(.+)$/.exec(name);
      var t=texts[path],h=typeof t==='string'?/^<!-- genesis-agent: (A(?:0[1-9]|[1-9]\d+)) -->\r?\n/.exec(t):null;
      if(/^A[0-9]+--/.test(name)&&!m||typeof t==='string'&&t.startsWith('<!-- genesis-agent: ')&&!h){add(path,'Invalid agent number or provenance header');return;}
      if(m||h){try{var a=find(p,(m||h)[1],null,false);if(!m||!h||m[1]!==h[1])add(path,'Filename and first-line agent number must match');}catch(e){add(path,e.message);}}
    });
    return out;
  }
  return {validate:validate,initial:initial,find:find,mutate:mutate,issues:issues};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AgentRegistry;
