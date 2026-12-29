/* Genesis permanent TaskCode registry. Pure JS shared by local node and Apps Script.
 * Storage paths omit .md (Drive document titles); all writes require a single writer.
 */
var TaskRegistry = (function () {
  'use strict';
  var AR=typeof AgentRegistry!=='undefined'?AgentRegistry:require('./agent_registry.js');
  var V=1, PAGE=10, CHUNK=500, KINDS=['DONE','DISCARDED','REMOVED_FROM_WORK','BLOCKED'];
  function fail(code,msg){var e=new Error(msg);e.code=code;throw e;}
  function need(ok,code,msg){if(!ok) fail(code,msg);}
  function object(x){return x && typeof x==='object' && !Array.isArray(x);}
  function own(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
  function canon(o){if(Array.isArray(o))return '['+o.map(canon).join(',')+']';if(object(o))return '{'+Object.keys(o).sort().map(function(k){return JSON.stringify(k)+':'+canon(o[k]);}).join(',')+'}';return JSON.stringify(o);}
  function norm(s){return String(s).normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();}
  function string(s,max){return typeof s==='string' && s.trim().length>0 && s.length<=max;}
  function date(s){if(!/^20\d{2}-\d{2}-\d{2}$/.test(s||''))return false;var d=new Date(s+'T00:00:00Z');return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;}
  function codeDate(c){var m=/^[A-Z]-(20\d{2})(\d{2})(\d{2})-[A-Za-z0-9]{3}$/.exec(c||'');if(!m)m=/^[A-Z]{4}-(20\d{2})(\d{2})(\d{2})-A(?:0[1-9]|[1-9]\d+)$/.exec(c||'');return m&&m.slice(1,4).join('-');}
  function agentNumber(c){var m=/^[A-Z]{4}-20\d{6}-(A(?:0[1-9]|[1-9]\d+))$/.exec(c||'');return m&&m[1];}
  function codeOK(c,day){var d=codeDate(c);return date(day)&&(d?d===day:/^[A-Z][A-Za-z0-9]{3}-X(JA|FE|MR|AP|MY|JN|JL|AU|SE|OC|NO|DE)(0[1-9]|[12][0-9]|3[01])$/.test(c||'')&&['JA','FE','MR','AP','MY','JN','JL','AU','SE','OC','NO','DE'][Number(day.slice(5,7))-1]===c.slice(-4,-2)&&day.slice(-2)===c.slice(-2));}
  function month(day){return day.slice(0,7);}
  function partition(day){return day.slice(0,4)+'/'+month(day);}
  function base(resources){return resources+'/TaskRegistry/';}
  function pathOK(p){return /^20\d{2}\/20\d{2}-(0[1-9]|1[0-2])$/.test(p)&&p.slice(0,4)===p.slice(5,9);}
  function lines(text){return text===''?[]:text.replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');}
  function parse(s,code){try{return JSON.parse(s);}catch(e){fail(code,'Invalid JSON');}}
  function ts(s){return typeof s==='string' && /^\d{4}-\d{2}-\d{2}T/.test(s)&&!isNaN(Date.parse(s));}
  function header(writer,aliases){need(string(writer,100),'TASK_WRITER','Writer required');aliases=aliases||{};need(object(aliases),'TASK_CONFIG','Aliases must be an object');var out={};Object.keys(aliases).sort().forEach(function(k){need(string(k,100)&&string(aliases[k],100),'TASK_CONFIG','Invalid alias');out[norm(k)]=norm(aliases[k]);});Object.keys(out).forEach(function(k){need(!own(out,out[k])||out[k]===k,'TASK_CONFIG','Aliases must point directly to canonical keywords');});return {version:V,writer:writer,aliases:out};}
  function keywords(input,h){need(Array.isArray(input)&&input.length>0&&input.length<=20&&input.every(function(x){return string(x,100);}), 'TASK_FIELDS','1–20 keywords required');var orig=Array.from(new Set(input.map(function(x){return x.trim();})));return {original:orig,normalized:Array.from(new Set(orig.map(function(x){var k=norm(x);return own(h.aliases,k)?h.aliases[k]:k;}))).sort()};}
  function summary(t){return {code:t.code,title:t.title.slice(0,180),state:t.state,issued_date:t.issued_date,keywords:t.keywords_original.slice(0,8),close_kind:t.close_kind||null,close_reason:(t.close_reason||'').slice(0,180),revision:t.event_id,source:partition(t.issued_date)};}
  function readState(files,hash){
    need(own(files,'Registry-Header')&&own(files,'Registry-Audit'),'TASK_CORE_MISSING','Registry header or audit is absent');
    var h=parse(files['Registry-Header'],'TASK_CONFIG'),a=parse(files['Registry-Audit'],'TASK_AUDIT');
    need(object(h)&&h.version===V&&canon(h)===canon(header(h.writer,h.aliases)), 'TASK_CONFIG','Invalid registry header');
    need(object(a)&&a.version===V&&object(a.partitions)&&a.header_hash===hash(canon(h))&&a.revision===hash(canon(a.partitions)), 'TASK_AUDIT','Invalid audit or changed header');
    var parts={}, tasks=Object.create(null),ops=Object.create(null), events=Object.create(null), newAppend=false;
    Object.keys(a.partitions).forEach(function(p){need(pathOK(p)&&own(files,p),'TASK_HISTORY_LOST','Recorded partition absent: '+p);});
    Object.keys(files).forEach(function(p){need(!/^20\d{2}\//.test(p)||pathOK(p),'TASKCODE_FORMAT','Invalid partition path: '+p);});
    Object.keys(files).filter(function(p){return pathOK(p);}).sort().forEach(function(p){
      var ls=lines(files[p]); need(ls.length>0,'TASK_HISTORY_LOST','Empty month: '+p);
      if(own(a.partitions,p)){var old=a.partitions[p];need(Number.isInteger(old.count)&&old.count>0&&ls.length>=old.count&&hash(ls.slice(0,old.count).join('\n'))===old.hash,'TASK_HISTORY_LOST','Recorded lines removed or modified: '+p);if(ls.length!==old.count)newAppend=true;}
      else newAppend=true;
      parts[p]={count:ls.length,hash:hash(ls.join('\n'))};
      ls.forEach(function(line){
        var e=parse(line,'TASK_EVENT');need(object(e)&&codeOK(e.code,e.issued_date)&&partition(e.issued_date)===p,'TASKCODE_FORMAT','Invalid code/date or partition: '+p);
        need(string(e.event_id,160)&&string(e.operation_id,160)&&string(e.request_hash,128)&&ts(e.occurred_at)&&e.actor===h.writer,'TASK_FIELDS','Invalid event metadata: '+e.code);
        need(!own(events,e.event_id)&&!own(ops,e.operation_id),'TASKCODE_DUP','Duplicate event/operation: '+e.code);
        need(string(e.title,1000)&&typeof e.context==='string'&&e.context.length<=2000&&typeof e.owner==='string'&&e.owner.length<=200&&typeof e.notes==='string'&&e.notes.length<=10000,'TASK_FIELDS','Invalid task fields: '+e.code);
        var kw=keywords(e.keywords_original,h);need(canon(kw.normalized)===canon(e.keywords_normalized),'TASK_FIELDS','Keyword mismatch: '+e.code);
        need(e.state==='OPEN'||e.state==='CLOSED','TASK_STATE','Invalid state: '+e.code);
        if(e.state==='CLOSED')need(KINDS.indexOf(e.close_kind)>=0&&string(e.close_reason,2000)&&ts(e.closed_at),'TASK_CLOSE_REASON','Closure details required: '+e.code);
        else need(e.close_kind===null&&e.close_reason===null&&e.closed_at===null,'TASK_STATE','OPEN cannot carry closure fields');
        var prev=tasks[e.code],an=agentNumber(e.code);
        if(an)need(e.origin_agent===an&&string(e.origin_agent_id,64)&&(!prev||prev.origin_agent_id===e.origin_agent_id)&&string(e.request_agent,32)&&string(e.request_agent_id,64)&&(!prev?e.request_agent===an&&e.request_agent_id===e.origin_agent_id:true),'TASK_AGENT','Agent origin mismatch: '+e.code);
        if(e.event_type==='ISSUE'||e.event_type==='IMPORT'){
          need(!prev&&!e.previous_revision,'TASKCODE_DUP','Code already issued: '+e.code);
          need(e.event_type==='IMPORT'||(e.state==='OPEN'&&!!codeDate(e.code)),'TASK_STATE','New issues must use date profile and OPEN');
        }else{
          need(prev&&prev.event_id===e.previous_revision&&prev.issued_date===e.issued_date,'TASK_CONFLICT','Stale or missing prior event: '+e.code);
          need(Date.parse(e.occurred_at)>=Date.parse(prev.occurred_at),'TASK_CONFLICT','Event time went backwards: '+e.code);
          need(prev.state==='OPEN','TASK_STATE','CLOSED is terminal; create a linked new task');
          if(e.event_type==='CLOSE')need(e.state==='CLOSED'&&e.closed_at===e.occurred_at,'TASK_STATE','Invalid closure');
          else need(e.event_type==='UPDATE'&&e.state==='OPEN'&&string(e.change_reason,2000),'TASK_FIELDS','Update reason required');
        }
        tasks[e.code]=e;events[e.event_id]=true;ops[e.operation_id]=e;
      });
    });
    var audit={version:V,header_hash:hash(canon(h)),partitions:parts,revision:hash(canon(parts))};
    return {header:h,audit:audit,tasks:tasks,ops:ops,uncommitted:newAppend};
  }
  function views(s,hash){
    var files={},byKey=Object.create(null),active=[],closed=[],finished=0,legacy={};
    Object.keys(s.tasks).sort(function(a,b){return s.tasks[a].issued_date.localeCompare(s.tasks[b].issued_date)||a.localeCompare(b);}).forEach(function(c){var t=s.tasks[c],row=summary(t);if(t.state==='OPEN')active.push(row);else {finished++;closed.push(row);}if(!codeDate(c))legacy[c]=partition(t.issued_date);
      t.keywords_normalized.forEach(function(k){(byKey[k]||(byKey[k]=[])).push(row);});
    });
    var pages={};function addPages(prefix,items){
      var out=[];for(var i=0;i<items.length;i+=CHUNK){var name=prefix+'-'+(i/CHUNK+1);files[name]=canon({items:items.slice(i,i+CHUNK)});out.push(hash(files[name]));}
      return {total:items.length,hashes:out,chunk_size:CHUNK};
    }
    pages.active=addPages('Search/Active',active);pages.finished=addPages('Search/Finished',closed);
    Object.keys(byKey).sort().forEach(function(k){var kh=hash(k);pages[kh]=addPages('Search/K-'+kh,byKey[k]);});
    files['Search/Search-Manifest']=canon({version:V,revision:s.audit.revision,keywords:Object.keys(byKey).length,active:active.length,finished:finished,pages:pages,legacy:legacy});
    files.ActiveTasks=canon({generated:true,revision:s.audit.revision,count:active.length,query:'task active (page 1..n)'});
    return files;
  }
  function check(files,hash,agents){
    try{var s=readState(files,hash),issues=[];
      if(agents)AR.validate(agents,s.header.writer);
      Object.values(s.tasks).forEach(function(t){if(agentNumber(t.code)){try{AR.find(agents,t.origin_agent,t.origin_agent_id,false);}catch(e){issues.push({code:'TASK_AGENT',message:t.code+': '+e.message});}}});
      if(s.uncommitted)issues.push({code:'TASK_AUDIT_PENDING',message:'Unanchored append; explicit recovery review required'});
      var status=own(files,'Registry-Status')?parse(files['Registry-Status'],'TASK_STATUS'):null;if(!status||status.status!=='READY'||status.revision!==s.audit.revision)issues.push({code:'TASK_STATUS',message:'Writer not ready or current revision unverified'});var expected=views(s,hash);if(parse(files['Registry-Audit'],'TASK_AUDIT').search_hash!==hash(expected['Search/Search-Manifest']))issues.push({code:'TASK_INDEX_STALE',message:'Search manifest not anchored'});Object.keys(expected).forEach(function(p){if(files[p]!==expected[p])issues.push({code:'TASK_INDEX_STALE',message:p+' missing or changed'});});
      return {issues:issues,state:s};
    }catch(e){return {issues:[{code:e.code||'TASK_READ_INCOMPLETE',message:e.code?e.message:'Could not verify registry'}],state:null};}
  }
  function empty(writer,aliases,hash){
    var h=header(writer,aliases),a={version:V,header_hash:hash(canon(h)),partitions:{},revision:hash(canon({}))},f={'Registry-Header':canon(h),'Registry-Audit':canon(a)};
    var s=readState(f,hash),v=views(s,hash);a.search_hash=hash(v['Search/Search-Manifest']);f['Registry-Audit']=canon(a);f['Registry-Status']=canon({status:'READY',revision:a.revision});Object.assign(f,v);return f;
  }
  function mutate(files,r,hash,random,now,agents){
    var s=readState(files,hash);need(!s.uncommitted,'TASK_AUDIT_PENDING','Review unanchored changes before new writes');var status=parse(files['Registry-Status'],'TASK_STATUS');need(status.status==='READY'&&status.revision===s.audit.revision,'TASK_STATUS','Writer recovery required');
    need(object(r)&&r.actor===s.header.writer,'TASK_WRITER','Only the configured writer may commit');
    need(string(r.operation_id,160),'TASK_FIELDS','operation_id required');
    var fingerprint=hash(canon(r));if(own(s.ops,r.operation_id)){var old=s.ops[r.operation_id];need(old.request_hash===fingerprint,'TASK_CONFLICT','operation_id was reused with different request');return {writes:{},task:summary(s.tasks[old.code]),replayed:true};}
    var prior=r.code?s.tasks[r.code]:null,e,requester=null;
    if(agents&&r.action!=='import'){
      AR.validate(agents,s.header.writer);
      need(string(r.agent_number,32)&&string(r.agent_id,64),'TASK_AGENT','Registered requesting agent required');
      requester=AR.find(agents,r.agent_number,r.agent_id,true);
    }else if(r.action!=='import')need(!r.agent_number&&!r.agent_id&&!Object.keys(s.tasks).some(agentNumber),'TASK_AGENT','Agent registry unavailable');
    if(r.action==='issue'||r.action==='import'){
      var day=r.issued_date;need(date(day),'TASKCODE_FORMAT','Actual issuance date required');
      var code=r.code,origin=null;
      if(r.action==='issue'){
        need(!r.code&&/^[A-Z]$/.test(r.type||'T'),'TASKCODE_FORMAT','Issue uses type, not a supplied code');
        origin=requester;
        for(var i=0;i<100;i++){var x=random();code=origin?(r.type||'T')+x.toUpperCase().replace(/[0-9]/g,function(d){return String.fromCharCode(65+Number(d));})+'-'+day.replace(/-/g,'')+'-'+origin.number:(r.type||'T')+'-'+day.replace(/-/g,'')+'-'+x;if(!own(s.tasks,code))break;}
      }
      need(codeOK(code,day)&&!own(s.tasks,code),'TASKCODE_DUP','Invalid or already issued code');var kw=keywords(r.keywords,s.header);
      e={code:code,issued_date:day,title:r.title,owner:r.owner||'',context:r.context||'',notes:r.notes||'',keywords_original:kw.original,keywords_normalized:kw.normalized,state:r.action==='import'&&r.state==='CLOSED'?'CLOSED':'OPEN',previous_revision:null,close_kind:null,close_reason:null,closed_at:null,event_type:r.action==='import'?'IMPORT':'ISSUE'};
      if(origin){e.origin_agent=origin.number;e.origin_agent_id=origin.agent_id;}
      if(e.state==='CLOSED'){e.close_kind=r.close_kind;e.close_reason=r.close_reason;e.closed_at=r.closed_at;}
    }else{
      need(prior&&prior.event_id===r.previous_revision,'TASK_CONFLICT','Read latest revision first');
      need(prior.state==='OPEN','TASK_STATE','Closed code is never reopened');
      e=Object.assign({},prior,{previous_revision:prior.event_id,event_type:r.action==='close'?'CLOSE':'UPDATE'});
      if(r.action==='close'){e.state='CLOSED';e.close_kind=r.close_kind;e.close_reason=r.close_reason;e.closed_at=now;}
      else{need(r.action==='update'&&string(r.change_reason,2000),'TASK_FIELDS','Update needs reason');e.change_reason=r.change_reason;['title','owner','context','notes'].forEach(function(k){if(own(r,k))e[k]=r[k];});if(own(r,'keywords')){var u=keywords(r.keywords,s.header);e.keywords_original=u.original;e.keywords_normalized=u.normalized;}}
    }
    if(requester){e.request_agent=requester.number;e.request_agent_id=requester.agent_id;}
    e.event_id='E-'+hash(r.operation_id);e.operation_id=r.operation_id;e.request_hash=fingerprint;e.occurred_at=now;e.actor=r.actor;
    var p=partition(e.issued_date),fresh=Object.assign({},files);fresh[p]=(files[p]?lines(files[p]).join('\n')+'\n':'')+canon(e);
    var verified=readState(fresh,hash);var generated=views(verified,hash),writes={};verified.audit.search_hash=hash(generated['Search/Search-Manifest']);fresh['Registry-Audit']=canon(verified.audit);writes[p]=fresh[p];writes['Registry-Audit']=fresh['Registry-Audit'];writes['Registry-Status']=canon({status:'READY',revision:verified.audit.revision});Object.keys(generated).forEach(function(k){if(files[k]!==generated[k])writes[k]=generated[k];});
    return {writes:writes,task:summary(verified.tasks[e.code]),replayed:false};
  }
  function rebuild(files,hash){var s=readState(files,hash);need(!s.uncommitted,'TASK_AUDIT_PENDING','Unanchored append; do not auto-approve');var v=views(s,hash);need(parse(files['Registry-Audit'],'TASK_AUDIT').search_hash===hash(v['Search/Search-Manifest']),'TASK_AUDIT','Index manifest could not be verified against anchor');v['Registry-Status']=canon({status:'READY',revision:s.audit.revision});return v;}
  function query(read,hash,r){
    var h=parse(read('Registry-Header'),'TASK_CONFIG'),a=parse(read('Registry-Audit'),'TASK_AUDIT');
    need(a.header_hash===hash(canon(h))&&a.revision===hash(canon(a.partitions)),'TASK_AUDIT','Invalid audit');
    var raw=read('Search/Search-Manifest');need(hash(raw)===a.search_hash,'TASK_INDEX_STALE','Search manifest hash mismatch');var status=parse(read('Registry-Status'),'TASK_STATUS');need(status.status==='READY'&&status.revision===a.revision,'TASK_STATUS','Registry write incomplete or stale');var m=parse(raw,'TASK_INDEX_STALE');need(m.revision===a.revision,'TASK_INDEX_STALE','Search revision mismatch');
    if(r.action==='get'){
      var d=codeDate(r.code),p=d&&date(d)?partition(d):m.legacy[r.code];need(p&&own(a.partitions,p),'TASK_NOT_FOUND','Not found in indexed registry');
      var ls=lines(read(p)),v=a.partitions[p];need(ls.length===v.count&&hash(ls.join('\n'))===v.hash,'TASK_HISTORY_LOST','Partition changed since audit');
      var ev=ls.map(function(line){return parse(line,'TASK_EVENT');}).filter(function(e){return e.code===r.code;});need(ev.length,'TASK_NOT_FOUND','Code absent from verified partition');return {task:ev[ev.length-1],source:p,revision:a.revision};
    }
    var page=Number(r.page||1);need(Number.isInteger(page)&&page>=1,'TASK_FIELDS','page must be positive integer');
    var key='active',prefix='Search/Active';if(r.action==='search'){need(string(r.keyword,100),'TASK_FIELDS','Keyword required');var k=norm(r.keyword);if(own(h.aliases,k))k=h.aliases[k];key=hash(k);prefix='Search/K-'+key;}else if(r.action==='finished'){key='finished';prefix='Search/Finished';}else need(r.action==='active','TASK_FIELDS','Unknown query');
    var info=m.pages[key];if(!info)return {items:[],total:0,page:page,revision:a.revision};
    var offset=(page-1)*PAGE;if(offset>=info.total)return {items:[],total:info.total,page:page,revision:a.revision};
    need(info.chunk_size===CHUNK,'TASK_INDEX_STALE','Invalid chunk size');
    var chunk=Math.floor(offset/CHUNK),start=offset%CHUNK;
    var body=read(prefix+'-'+(chunk+1));need(hash(body)===info.hashes[chunk],'TASK_INDEX_STALE','Chunk hash mismatch');
    var result=parse(body,'TASK_INDEX_STALE');need(Array.isArray(result.items),'TASK_INDEX_STALE','Invalid chunk body');
    return {items:result.items.slice(start,start+PAGE),total:info.total,page:page,next_page:offset+PAGE<info.total?page+1:null,revision:a.revision};
  }
  function rollover(files,hash,r){
    var s=readState(files,hash),status=parse(files['Registry-Status'],'TASK_STATUS');
    need(!s.uncommitted&&status.status==='READY'&&status.revision===s.audit.revision,'TASK_STATUS','Registry unverified');
    need(r.actor===s.header.writer,'TASK_WRITER','Only configured writer may generate rollover');
    need(date(r.date)&&object(r.sections),'TASK_FIELDS','Date and explicit section mapping required');
    var sections=Object.create(null),order=[],codes=[];
    Object.keys(r.sections).forEach(function(k){var name=r.sections[k];need(string(name,100)&&!/[\r\n]/.test(name),'TASK_FIELDS','Invalid section');if(!own(sections,name)){sections[name]=[];order.push(name);}});
    Object.keys(s.tasks).sort().forEach(function(c){var t=s.tasks[c];if(t.state!=='OPEN')return;var name=r.sections[c[0]];need(own(sections,name),'TASK_FIELDS','Missing section for type '+c[0]);sections[name].push('- [ ] '+c+' '+t.title.replace(/[\r\n]+/g,' '));codes.push(c);});
    var body=['# '+r.date,''].join('\n')+'\n';order.forEach(function(n){body+='## '+n+'\n'+sections[n].join('\n')+'\n\n';});
    return {body:body.trimEnd(),codes:codes,count:codes.length,revision:s.audit.revision};
  }
  function legacyPlan(open,finished,hash){
    var seen=Object.create(null),rows=[],issues=[];
    [['OPEN',open],['CLOSED',finished]].forEach(function(a){a[1].split(/\r?\n/).forEach(function(line){
      if(!/^\s*\|/.test(line))return;var cells=line.trim().replace(/^\||\|$/g,'').split('|').map(function(s){return s.trim();});var c=cells[0].replace(/[*\\✅]/g,'').trim();if(!c||/^[-: ]+$/.test(c)||c.toLowerCase()==='code')return;
      var d=codeDate(c);if(!date(d))issues.push({code:'ISSUANCE_DATE_REQUIRED',task:c});
      var state=a[0]==='CLOSED'||cells[0].indexOf('✅')>=0?'CLOSED':'OPEN';
      if(state==='CLOSED')issues.push({code:'CLOSURE_REASON_REQUIRED',task:c});
      var row={code:c,issued_date:date(d)?d:null,title:cells[1]||'',state:state,source_row:line,context:a[0]==='OPEN'?(cells[2]||''):'',owner:a[0]==='OPEN'?(cells[3]||''):''};
      if(own(seen,c)){
        var old=seen[c];
        if(a[0]==='CLOSED'&&old.source==='OPEN'&&old.row.state==='CLOSED'&&old.row.title===row.title&&!old.mirrored){old.row.source_row+='\n'+line;old.mirrored=true;}
        else issues.push({code:'TASKCODE_DUP',task:c});
      } else {rows.push(row);seen[c]={source:a[0],row:row,mirrored:false};}});});
    return {source_hashes:{open:hash(open),finished:hash(finished)},count:rows.length,rows:rows,issues:issues};
  }
  return {base:base,canon:canon,norm:norm,empty:empty,check:check,mutate:mutate,rebuild:rebuild,query:query,legacyPlan:legacyPlan,readState:readState,summary:summary,codeDate:codeDate,partition:partition,pathOK:pathOK,views:views,rollover:rollover};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=TaskRegistry;
