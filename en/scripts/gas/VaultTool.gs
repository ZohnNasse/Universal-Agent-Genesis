/**
 * Genesis vault enforcement for Google Drive (genesis.md 제6장).
 *
 * LLM을 호출하지 않는다. Google Apps Script 프로젝트에 이 파일을 붙여 넣고
 * 스크립트 속성(Project Settings > Script properties)을 채운 뒤
 * installDailyTrigger() 를 한 번 실행한다.
 *
 * 스크립트 속성
 *   SECOND_BRAIN_FOLDER_ID  (필수) 볼트 루트 폴더 ID
 *   VAULT_INDEX_DOC_ID      (선택) Vault-Index 문서 ID. 없으면 루트의 'Vault-Index' 문서를 찾는다.
 *   GENESIS_CONFIG          (선택) genesis.config.json 과 같은 JSON 문자열.
 *                           예: {"taskcode_profile":"month-code","dirs":{"inbox":"0-Inbox"},"daily_layout":"YYYY-MM"}
 *   REPORT_EMAIL            (선택) 보고서 받을 메일. 없으면 스크립트 실행 계정.
 *   TELEGRAM_BOT_TOKEN      (선택) 텔레그램으로도 보내려면 토큰과 채팅 ID를 함께 넣는다.
 *   TELEGRAM_CHAT_ID        (선택)
 *   DAILY_HOUR              (선택) 매일 실행 시각, 기본 3
 *   DAILY_TIMEZONE          (선택) IANA 시간대, 기본 스크립트 시간대
 *
 * 로컬 scripts/vault_tool.py 와 같은 항목을 검사한다.
 * 문서 본문을 읽는 항목은 실행 시간 한도(약 6분) 안에서만 검사하고, 다 못 읽으면 PARTIAL 경고를 남긴다.
 * TaskCode 프로필은 schemas/taskcode.json 과 같은 값을 아래 TASKCODE_PROFILES 에 둔다. 스키마를 바꾸면 같이 바꾼다.
 */

var GENERATED_MARKER = '<!-- generated: scripts/gas/VaultTool.gs buildVaultIndex — do not edit directly -->';
var PY_MARKER_PREFIX = '<!-- generated: scripts/vault_tool.py';
var FALLBACK_MARKER_PREFIX = '<!-- agent-fallback';
var ROLES = ['inbox', 'projects', 'areas', 'resources', 'archive', 'daily'];
var DEFAULT_DIRS = { inbox: '00_Inbox', projects: '01_Projects', areas: '02_Areas', resources: '03_Resources', archive: '04_Archive', daily: 'Daily' };
var ROLE_WORDS = { inbox: 'inbox', projects: 'projects?', areas: 'areas?', resources: 'resources?', archive: 'archives?', daily: 'daily(\\s*notes?)?' };
var SKIP_FOLDERS = { '.git': 1, '.obsidian': 1, '.trash': 1, '_agent-log': 1 };
var CORE_STEMS = { 'README': 1, 'Routing-Table': 1, 'Vault-Index': 1, 'TaskCodes': 1, 'FinishedTasks': 1, 'Storage-Profile': 1, 'Agent-Registry': 1, 'Procedure-Learning': 1, 'Failure-Prevention-Ledger': 1, 'genesis': 1, 'index': 1, 'Dashboard': 1 };
var TEMP_COPY_RE = /([-_ ](temp|tmp|new|backup|bak|old|copy)|사본|복사본|중복구버전)$/i;
var FOLDER_INDEX_RE = /(-Index|인덱스)$/;
var WIKILINK_RE = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;
var DAILY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
var TASKCODE_PROFILES = {
  'date': {
    example: 'T-20261221-a7Q',
    pattern: /^[A-Z]-20[0-9]{2}(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])-[A-Za-z0-9]{3}$/,
    search: /\b[A-Z]-[0-9]{6,8}-[A-Za-z0-9]{2,4}\b/g
  },
  'month-code': {
    example: 'TaSZ-XJN18',
    pattern: /^[A-Z][A-Za-z0-9]{3}-X(JA|FE|MR|AP|MY|JN|JL|AU|SE|OC|NO|DE)(0[1-9]|[12][0-9]|3[01])$/,
    search: /\b[A-Z][A-Za-z0-9]{2,3}-X[A-Z]{2}[0-9]{2}\b/g
  }
};
var DEFAULT_PROFILE = 'date';
var LEDGERS = { open: '03_Resources/TaskCodes', finished: '03_Resources/FinishedTasks' };
var PROCEDURE = { file: '03_Resources/Work-Rules/Procedure-Learning', prefix: '## Trigger:', fields: ['Action', 'Sources', 'Query conditions', 'Destination', 'Format'] };
var DONE_MARKER = '✅';
var BODY_TIME_BUDGET_MS = 240000; // reserve time to persist the health report
var HEALTH_TITLE = 'Genesis-Health';
var HEALTH_MARKER = '<!-- generated: Genesis v1.4 health; do not edit -->';
var VERSION = '1.4';

// ------------------------------------------------------------------ pure core (node 테스트 가능)

function nfc_(s) { return String(s).normalize('NFC'); }
function normalize_(stem) { return nfc_(stem).replace(/[\s\-_]+/g, '').toLowerCase(); }
function stemOf_(path) { var p = path.split('/'); return p[p.length - 1]; }
function parentOf_(path) { var p = path.split('/'); p.pop(); return p.join('/'); }

/** 폴더 역할을 config > 자동 감지 > 기본값 순으로 정한다. dailyChildrenFn(이름) 은 [{name, isFolder}] 를 돌려준다. */
function detectLayout_(topNames, dailyChildrenFn, config) {
  config = config || {};
  var dirs = {}, source = {};
  ROLES.forEach(function (role) {
    if (config.dirs && config.dirs[role]) { dirs[role] = config.dirs[role]; source[role] = 'config'; return; }
    var re = new RegExp('^(\\d+[-_. ]*)?' + ROLE_WORDS[role] + '$', 'i');
    var hits = topNames.filter(function (n) { return re.test(nfc_(n)); }).sort();
    if (hits.length) { dirs[role] = nfc_(hits[0]); source[role] = 'detected'; }
    else { dirs[role] = DEFAULT_DIRS[role]; source[role] = 'default'; }
  });
  var daily = 'YYYY/MM';
  if (['YYYY/MM', 'YYYY-MM', 'flat'].indexOf(config.daily_layout) >= 0) {
    daily = config.daily_layout; source.daily_layout = 'config';
  } else {
    var kids = dailyChildrenFn(dirs.daily) || [];
    if (kids.some(function (k) { return k.isFolder && /^\d{4}$/.test(k.name); })) daily = 'YYYY/MM';
    else if (kids.some(function (k) { return k.isFolder && /^\d{4}-\d{2}$/.test(k.name); })) daily = 'YYYY-MM';
    else if (kids.some(function (k) { return !k.isFolder; })) daily = 'flat';
    source.daily_layout = 'detected';
  }
  return { dirs: dirs, daily_layout: daily, source: source };
}

function dailyPathOk_(path, layout) {
  var d = layout.dirs.daily;
  if (path.indexOf(d + '/') !== 0) return false;
  var parts = path.substring(d.length + 1).split('/');
  var m = DAILY_RE.exec(parts[parts.length - 1]);
  if (!m) return false;
  var dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (dt.getUTCMonth() !== +m[2] - 1 || dt.getUTCDate() !== +m[3]) return false;
  var folders = parts.slice(0, -1).join('/');
  if (layout.daily_layout === 'YYYY/MM') return folders === m[1] + '/' + m[2];
  if (layout.daily_layout === 'YYYY-MM') return folders === m[1] + '-' + m[2];
  return folders === '';
}

function dailyRule_(layout) {
  var d = layout.dirs.daily;
  return { 'YYYY/MM': d + '/YYYY/MM/YYYY-MM-DD', 'YYYY-MM': d + '/YYYY-MM/YYYY-MM-DD', 'flat': d + '/YYYY-MM-DD' }[layout.daily_layout];
}

/** 스키마 기본 경로(03_Resources/...)를 실제 경로로 바꾼다. 없으면 이름이 같은 문서 하나를 찾는다. */
function resolveDoc_(defaultPath, layout, paths, override) {
  if (override) { override=override.replace(/\.md$/,''); return paths.indexOf(override) >= 0 ? override : null; }
  var head = defaultPath.split('/')[0], tail = defaultPath.substring(head.length + 1);
  for (var role in DEFAULT_DIRS) {
    if (DEFAULT_DIRS[role] === head && paths.indexOf(layout.dirs[role] + '/' + tail) >= 0) return layout.dirs[role] + '/' + tail;
  }
  if (paths.indexOf(defaultPath) >= 0) return defaultPath;
  var stem = stemOf_(defaultPath);
  var hits = paths.filter(function (p) { return stemOf_(p) === stem; });
  return hits.length === 1 ? hits[0] : null;
}

function parseLedger_(text) {
  var rows = [];
  text.split('\n').forEach(function (line) {
    var s = line.trim();
    if (s.charAt(0) !== '|') return;
    var cell = s.replace(/^\|/, '').split('|')[0].replace(/[*\\]/g, '').trim();
    if (!cell || /^[:\- ]+$/.test(cell) || cell.toLowerCase() === 'code') return;
    var done = cell.indexOf(DONE_MARKER) === 0;
    var code = cell.split(DONE_MARKER).join('').trim();
    if (code) rows.push({ code: code, done: done });
  });
  return rows;
}

/** Vault-Index 본문. 같은 볼트에 대해 항상 같은 결과를 낸다. */
function renderIndex_(paths, layout) {
  var docs = paths.filter(function (p) { return p !== 'Vault-Index' && p.indexOf(layout.dirs.resources + '/TaskRegistry/') !== 0 && p.indexOf(layout.dirs.resources + '/FollowUps/') !== 0; });
  var groups = {};
  docs.forEach(function (p) {
    var top = p.indexOf('/') >= 0 ? p.split('/')[0] : 'Root';
    (groups[top] = groups[top] || []).push(p);
  });
  var para = ROLES.map(function (r) { return layout.dirs[r]; });
  var order = para.filter(function (g) { return groups[g]; });
  Object.keys(groups).sort().forEach(function (g) {
    if (order.indexOf(g) < 0 && g !== 'Root') order.push(g);
  });
  if (groups.Root) order.push('Root');

  var lines = [GENERATED_MARKER, '# Vault Index', '',
    '- Total documents: ' + docs.length,
    '- This index is generated. Edit the source documents and rerun buildVaultIndex.', ''];
  order.forEach(function (g) {
    var list = groups[g].slice().sort();
    lines.push('## ' + g + ' (' + list.length + ')', '');
    if (g === layout.dirs.daily) {
      var folders = {};
      list.forEach(function (p) { (folders[parentOf_(p)] = folders[parentOf_(p)] || []).push(stemOf_(p)); });
      Object.keys(folders).sort().reverse().forEach(function (k) {
        var names = folders[k].sort();
        lines.push('- ' + k + ' (' + names[0] + ' ~ ' + names[names.length - 1] + ', ' + names.length + ' notes)');
      });
    } else {
      list.forEach(function (p) { lines.push('- [[' + p + ']]'); });
    }
    lines.push('');
  });
  return lines.join('\n').replace(/\s+$/, '') + '\n';
}

/**
 * 린트 본체. paths: 확장자를 뺀 볼트 상대 경로 목록, texts: {path: 본문} (읽지 못한 문서는 빠짐),
 * indexText: Vault-Index 본문 또는 null, config: genesis.config 객체, partial: 본문을 다 읽지 못했는지.
 */
function lintCore_(paths, texts, layout, indexText, config, partial, unread, indexUnread) {
  unread = unread || [];
  var incomplete = partial || unread.length > 0 || indexUnread;
  config = config || {};
  var findings = [];
  function add(code, level, path, msg) { findings.push({ code: code, level: level, path: path, message: msg }); }
  if(texts['Storage-Profile']!==undefined){
    try{storageProfileIssues_(JSON.parse(texts['Storage-Profile']),layout.dirs,layout.daily_layout).forEach(function(msg){add('STORAGE_PROFILE','error','Storage-Profile',msg);});}
    catch(e){add('STORAGE_PROFILE','error','Storage-Profile','Profile is not valid SA-1 JSON');}
  }else if(config.storage_profile_required && paths.indexOf('Storage-Profile')<0&&!incomplete)add('STORAGE_PROFILE','error','Storage-Profile','Required storage profile is absent');
  var agentRegistry=null,agentWriter=null;
  try{if(texts['Storage-Profile']!==undefined)agentWriter=JSON.parse(texts['Storage-Profile']).writer.id;}catch(e){}
  try{if(texts['Agent-Registry']!==undefined)agentRegistry=JSON.parse(texts['Agent-Registry']);}
  catch(e){add('AGENT_REGISTRY','error','Agent-Registry','Invalid Agent-Registry JSON');}
  if(!incomplete||agentRegistry)AgentRegistry.issues(agentRegistry,paths,texts,config.agent_registry_required,agentWriter).forEach(function(x){add(x.code,'error',x.path,x.message);});
  var followupPrefix=layout.dirs.resources+'/FollowUps/', followupFiles=Object.create(null);
  Object.keys(texts).forEach(function(p){if(p.indexOf(followupPrefix)===0)followupFiles[p.slice(followupPrefix.length)]=texts[p];});
  var followupPresent=paths.some(function(p){return p.indexOf(followupPrefix)===0;});
  if(followupPresent&&!config.followup_enabled)add('FP_CONFIG','error',followupPrefix,'Follow-up ledger exists but configuration disabled');
  if(texts['Storage-Profile']!==undefined&&followupFiles['Planner-Header']!==undefined){
    try{if(JSON.parse(texts['Storage-Profile']).writer.id!==JSON.parse(followupFiles['Planner-Header']).writer)add('FP_CONFIG','error',followupPrefix,'Follow-up writer differs from storage profile');}catch(e){}
  }
  if(config.followup_enabled&&!incomplete)FollowupPlanner.check(followupFiles,digest_,Date.now()).issues.forEach(function(x){add(x.code,'error',followupPrefix,x.message);});
  paths=paths.filter(function(p){return p.indexOf(followupPrefix)!==0;});
  var generalTexts=Object.create(null);Object.keys(texts).forEach(function(p){if(p.indexOf(followupPrefix)!==0)generalTexts[p]=texts[p];});texts=generalTexts;
  var registryPrefix = layout.dirs.resources + '/TaskRegistry/';
  var registryFiles = Object.create(null);
  Object.keys(texts).forEach(function(p){if(p.indexOf(registryPrefix)===0)registryFiles[p.slice(registryPrefix.length)]=texts[p];});
  if(texts['Storage-Profile']!==undefined&&registryFiles['Registry-Header']!==undefined){
    try{if(JSON.parse(texts['Storage-Profile']).writer.id!==JSON.parse(registryFiles['Registry-Header']).writer)add('STORAGE_PROFILE','error','Storage-Profile','Storage profile and TaskRegistry writer differ');}
    catch(e){} // invalid profile/header separately reported
  }
  var registryPresent = paths.some(function(p){return p.indexOf(registryPrefix)===0;});
  var permanent = !!(config.task_registry && config.task_registry.mode === 'permanent');
  var registryState = null;
  if(registryPresent && !permanent)add('TASK_CONFIG','error',registryPrefix,'Registry present but permanent mode is not enabled');
  if(permanent && !incomplete){
    var tr = TaskRegistry.check(registryFiles,digest_,agentRegistry);
    tr.issues.forEach(function(x){add(x.code,'error',registryPrefix,x.message);});
    registryState=tr.state;
  }
  var allPaths = paths;
  paths=paths.filter(function(p){return p.indexOf(registryPrefix)!==0;});
  var filteredTexts=Object.create(null);
  Object.keys(texts).forEach(function(p){if(p.indexOf(registryPrefix)!==0)filteredTexts[p]=texts[p];});
  texts=filteredTexts;
  var dailyDir = layout.dirs.daily;

  var stems = {}, byNorm = {}, incoming = {};
  paths.forEach(function (p) {
    var s = stemOf_(p);
    (stems[s] = stems[s] || []).push(p);
    (byNorm[normalize_(s)] = byNorm[normalize_(s)] || []).push(p);
    incoming[p] = 0;
  });

  Object.keys(byNorm).forEach(function (k) {
    var ps = byNorm[k];
    if (ps.length > 1) ps.forEach(function (p) {
      add('DUP_NAME', 'error', p, 'Duplicate document name: ' + ps.filter(function (q) { return q !== p; }).join(', '));
    });
  });
  paths.forEach(function (p) {
    if (TEMP_COPY_RE.test(stemOf_(p))) add('TEMP_COPY', 'warning', p, 'Temporary copy name. Merge into the canonical document and remove only after user approval.');
  });

  Object.keys(texts).forEach(function (p) {
    var text = texts[p], m;
    WIKILINK_RE.lastIndex = 0;
    while ((m = WIKILINK_RE.exec(text)) !== null) {
      var target = nfc_(m[1].trim()).replace(/\.md$/, '');
      var hits = target.indexOf('/') >= 0 ? (paths.indexOf(target) >= 0 ? [target] : []) : (stems[target] || []);
      if (!hits.length) add('BROKEN_LINK', 'error', p, '[[' + m[1].trim() + ']] has no target document.');
      hits.forEach(function (h) { if (h !== p && p !== 'Vault-Index') incoming[h]++; });
    }
  });

  Object.keys(texts).forEach(function (p) {
    var stem = stemOf_(p);
    if (!FOLDER_INDEX_RE.test(stem) || p.split('/').length < 3) return;
    var prefix = parentOf_(p) + '/';
    paths.forEach(function (o) {
      if (o === p || o.indexOf(prefix) !== 0) return;
      if (texts[p].indexOf(stemOf_(o)) >= 0) incoming[o]++;
      else add('FOLDER_INDEX_MISSING', 'error', o, 'Document is missing from folder index ' + p + '.');
    });
  });

  if (!incomplete) {
    Object.keys(incoming).forEach(function (p) {
      var stem = stemOf_(p);
      if (incoming[p] || p.indexOf(dailyDir + '/') === 0 || CORE_STEMS[stem] || FOLDER_INDEX_RE.test(stem) || p.indexOf('proposals/') === 0) return;
      add('ORPHAN', 'warning', p, 'No wikilink or index points to this document.');
    });
  }

  var dailyFiles = [];
  paths.forEach(function (p) {
    if (p.indexOf(dailyDir + '/') !== 0) return;
    if (dailyPathOk_(p, layout)) dailyFiles.push(p);
    else add('DAILY_PATH', 'error', p, 'Expected path ' + dailyRule_(layout) + '(no weekday or copy suffix; date must match folder).');
  });

  if (!permanent) {
  var profileName = config.taskcode_profile || DEFAULT_PROFILE;
  var profile = TASKCODE_PROFILES[profileName];
  if (!profile) add('CONFIG', 'error', 'GENESIS_CONFIG', "taskcode_profile '" + profileName + "': unknown profile.");
  var ledgerCfg = config.ledgers || {};
  var openPath = resolveDoc_(LEDGERS.open, layout, paths, ledgerCfg.open);
  var finPath = resolveDoc_(LEDGERS.finished, layout, paths, ledgerCfg.finished);
  var ledger = {};
  [openPath, finPath].forEach(function (lp) {
    if (!lp || texts[lp] === undefined) return;
    parseLedger_(texts[lp]).forEach(function (row) {
      (ledger[row.code] = ledger[row.code] || []).push({ path: lp, done: row.done });
      if (profile && !profile.pattern.test(row.code)) add('TASKCODE_FORMAT', 'error', lp, 'Invalid code format: ' + row.code + ' (e.g. ' + profile.example + ')');
    });
  });
  Object.keys(ledger).forEach(function (code) {
    var pl = ledger[code];
    var same = pl.every(function (x) { return x.path === pl[0].path; });
    if (pl.length > 1 && !(pl.length===2 && openPath!==finPath && pl.some(function(x){return x.path===openPath&&x.done;}) && pl.some(function(x){return x.path===finPath;}))) add('TASKCODE_DUP', 'error', pl[0].path, 'Duplicate code: ' + code);
  });
  if (profile && openPath && texts[openPath] !== undefined && (!finPath || texts[finPath] !== undefined)) {
    dailyFiles.forEach(function (d) {
      if (texts[d] === undefined) return;
      var found = {};
      (texts[d].match(profile.search) || []).forEach(function (c) { found[c] = 1; });
      Object.keys(found).sort().forEach(function (c) {
        if (!ledger[c]) add('TASKCODE_UNREGISTERED', 'error', d, 'Code not in ledger: ' + c);
      });
    });
    if (dailyFiles.length) {
      var latest = dailyFiles.slice().sort(function (a, b) { return stemOf_(a) < stemOf_(b) ? -1 : 1; }).pop();
      if (texts[latest] !== undefined) {
        Object.keys(ledger).forEach(function (code) {
          var isOpen = ledger[code].some(function (x) { return x.path === openPath && !x.done; });
          var finished = ledger[code].some(function (x) { return x.path === finPath; });
          if (isOpen && !finished && texts[latest].indexOf(code) < 0) add('ROLLOVER_MISSING', 'warning', latest, 'Open ledger code absent from latest Daily note: ' + code);
        });
      }
    }
  }

  } else if (registryState) {
    var known=registryState.tasks;
    dailyFiles.forEach(function(d){
      if(texts[d]===undefined)return;
      var found=(texts[d].match(/\b(?:[A-Z]{4}-[0-9]{8}-A(?:0[1-9]|[1-9][0-9]+)|[A-Z]-[0-9]{8}-[A-Za-z0-9]{3}|[A-Z][A-Za-z0-9]{3}-X[A-Z]{2}[0-9]{2})\b/g)||[]);
      Array.from(new Set(found)).forEach(function(c){if(!known[c])add('TASKCODE_UNREGISTERED','error',d,'Unregistered code: '+c);});
    });
    if(dailyFiles.length){
      var latest=dailyFiles.slice().sort(function(a,b){return stemOf_(a).localeCompare(stemOf_(b));}).pop();
      if(texts[latest]!==undefined)Object.keys(known).forEach(function(c){if(known[c].state==='OPEN'&&texts[latest].indexOf(c)<0)add('ROLLOVER_MISSING','warning',latest,'Open task absent: '+c);});
    }
  }

  var procPath = resolveDoc_(PROCEDURE.file, layout, paths, config.procedure_file);
  if (procPath && texts[procPath] !== undefined) {
    texts[procPath].split(/\n(?=## Trigger:)/).forEach(function (block) {
      block = block.replace(/^\s+/, '');
      if (block.indexOf(PROCEDURE.prefix) !== 0) return;
      var title = block.split('\n')[0].substring(PROCEDURE.prefix.length).trim();
      PROCEDURE.fields.forEach(function (f) {
        var re = new RegExp('^\\s*-\\s*' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:\\s*\\S', 'm');
        if (!re.test(block)) add('PROCEDURE_FIELDS', 'error', procPath, "Trigger '" + title + "': block missing field '" + f + "'.");
      });
    });
  }

  if (indexUnread) {
    // READ_INCOMPLETE below; do not infer a missing index from a failed read.
  } else if (indexText === null || indexText === undefined) {
    add('INDEX_STALE', 'error', 'Vault-Index', 'Vault-Index is missing.');
  } else {
    var cur = indexText.trim();
    if (cur.indexOf(PY_MARKER_PREFIX) === 0) {
      // 로컬 vault_tool.py 가 관리하는 인덱스.
    } else if (cur.indexOf(FALLBACK_MARKER_PREFIX) === 0) {
      add('INDEX_FALLBACK', 'warning', 'Vault-Index', 'Agent fallback index (6.1.1). Run buildVaultIndex to replace it.');
    } else if (cur.indexOf(GENERATED_MARKER) !== 0) {
      add('INDEX_STALE', 'error', 'Vault-Index', 'Missing generated marker; appears to be a manually edited index.');
    } else if (cur !== renderIndex_(paths, layout).trim()) {
      add('INDEX_STALE', 'error', 'Vault-Index', 'Index differs from actual file list.');
    }
  }

  if (partial) add('PARTIAL', 'warning', '(전체)', 'Time limit prevented reading all documents. Findings are partial; ORPHAN check skipped.');

  unread.forEach(function (p) { add('READ_INCOMPLETE', 'warning', p, 'Document could not be read; dependent checks are incomplete.'); });
  if (indexUnread) add('READ_INCOMPLETE', 'warning', 'Vault-Index', 'Index could not be read.');

  findings.sort(function (a, b) {
    return (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1) || a.code.localeCompare(b.code) || a.path.localeCompare(b.path) || a.message.localeCompare(b.message);
  });
  return findings;
}

// ------------------------------------------------------------------ Drive 연결

function props_() { return PropertiesService.getScriptProperties(); }

function config_() {
  var raw = props_().getProperty('GENESIS_CONFIG');
  return raw ? JSON.parse(raw) : {};
}

function rootFolder_() {
  var id = props_().getProperty('SECOND_BRAIN_FOLDER_ID');
  if (!id) throw new Error('Missing script property SECOND_BRAIN_FOLDER_ID.');
  return DriveApp.getFolderById(id);
}

function stemFromName_(name, mime) {
  if (mime && mime.indexOf('application/vnd.google-apps') === 0) return nfc_(name).replace(/\.md$/, '');
  var i = name.lastIndexOf('.');
  return nfc_(i > 0 ? name.substring(0, i) : name);
}

/** 볼트의 문서를 {path, id, mime} 목록으로 모은다. 구글 문서, 마크다운, 텍스트만 문서로 본다. env.* 는 읽지 않는다. */
function collect_(folder, prefix, out) {
  var files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    var mime = f.getMimeType();
    var isDoc = mime === MimeType.GOOGLE_DOCS || mime === 'text/markdown' || mime === 'text/plain' || /\.md$/i.test(f.getName());
    if (!isDoc || /^env\./i.test(f.getName())) continue;
    var stem = stemFromName_(f.getName(), mime);
    if (!prefix && stem === HEALTH_TITLE) continue;
    out.push({ path: prefix ? prefix + '/' + stem : stem, id: f.getId(), mime: mime });
  }
  var subs = folder.getFolders();
  while (subs.hasNext()) {
    var sub = subs.next();
    var name = sub.getName();
    if (SKIP_FOLDERS[name] || name.charAt(0) === '.') continue;
    collect_(sub, prefix ? prefix + '/' + nfc_(name) : nfc_(name), out);
  }
  return out;
}

function layoutFor_(root) {
  var top = [], it = root.getFolders();
  while (it.hasNext()) top.push(it.next().getName());
  return detectLayout_(top, function (dailyName) {
    var kids = [], fs = root.getFoldersByName(dailyName);
    if (!fs.hasNext()) return kids;
    var d = fs.next(), sub = d.getFolders(), files = d.getFiles();
    while (sub.hasNext()) kids.push({ name: sub.next().getName(), isFolder: true });
    if (files.hasNext()) kids.push({ name: files.next().getName(), isFolder: false });
    return kids;
  }, config_());
}

function readText_(item) {
  if (item.mime === MimeType.GOOGLE_DOCS) return DocumentApp.openById(item.id).getBody().getText();
  var raw=DriveApp.getFileById(item.id).getBlob().getDataAsString('UTF-8');if(raw.indexOf('\uFFFD')>=0)throw Error('Unverified UTF-8 decode');return raw;
}

function findIndexDoc_(root) {
  var id = props_().getProperty('VAULT_INDEX_DOC_ID');
  if (id) return DocumentApp.openById(id);
  var it = root.getFilesByName('Vault-Index');
  while (it.hasNext()) {
    var f = it.next();
    if (f.getMimeType() === MimeType.GOOGLE_DOCS) return DocumentApp.openById(f.getId());
  }
  return null;
}

/** Vault-Index 문서를 다시 만든다. 바뀐 내용이 없으면 쓰지 않는다. */
function buildVaultIndex() {
  var root = rootFolder_();
  var layout = layoutFor_(root);
  var text = renderIndex_(collect_(root, '', []).map(function (x) { return x.path; }), layout);
  var doc = findIndexDoc_(root);
  if (!doc) {
    doc = DocumentApp.create('Vault-Index');
    DriveApp.getFileById(doc.getId()).moveTo(root);
    props_().setProperty('VAULT_INDEX_DOC_ID', doc.getId());
  }
  var body = doc.getBody();
  if (body.getText().trim() === text.trim()) return { changed: false };
  body.setText(text);
  doc.saveAndClose();
  return { changed: true };
}

function digest_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}

function lint_(audit) {
  var started = Date.now();
  var root = rootFolder_();
  var layout = layoutFor_(root);
  var items = collect_(root, '', []).filter(function (x) { return x.path !== 'Vault-Index'; });
  var paths = items.map(function (x) { return x.path; });
  var texts = Object.create(null), partial = false, unread = [], readCount = 0;
  var counts = Object.create(null);
  paths.forEach(function (p) { counts[p] = (counts[p] || 0) + 1; });
  var priority = function (x) { return /Routing-Table|TaskCodes|FinishedTasks|Procedure-Learning|-Index$|인덱스$/.test(x.path) ? 0 : 1; };
  items.slice().sort(function (a, b) { return priority(a) - priority(b); }).forEach(function (x) {
    if (partial) return;
    if (Date.now() - started > BODY_TIME_BUDGET_MS) { partial = true; return; }
    if (counts[x.path] > 1) { unread.push(x.path); return; }
    try { texts[x.path] = readText_(x); readCount++; } catch (e) { unread.push(x.path); }
  });
  var indexText = null, indexUnread = false;
  try {
    var doc = findIndexDoc_(root);
    indexText = doc ? doc.getBody().getText() : null;
  } catch (e) { indexUnread = true; }
  if (audit) {
    audit.expected = items.length;
    audit.read = readCount;
    audit.incomplete = partial || unread.length > 0 || indexUnread;
    audit.manifest = Object.create(null);
    if (!audit.incomplete) Object.keys(texts).forEach(function (p) { audit.manifest[p] = digest_(texts[p]); });
  }
  var result=lintCore_(paths, texts, layout, indexText, config_(), partial, unread, indexUnread);
  if(texts['Storage-Profile']!==undefined){
    try{var profile=JSON.parse(texts['Storage-Profile']);if(profile.provider!=='google_drive'||String(profile.root_ref)!==String(props_().getProperty('SECOND_BRAIN_FOLDER_ID')))result.push({code:'STORAGE_PROFILE',level:'error',path:'Storage-Profile',message:'Profile root does not match actual Drive runner root'});}
    catch(e){} // structural issue already reported
  }
  return result;
}

function formatReport_(findings, indexResult) {
  var errors = findings.filter(function (f) { return f.level === 'error'; }).length;
  var lines = ['[Vault lint] ' + errors + ' errors, ' + (findings.length - errors) + ' warnings'];
  if (indexResult) lines.push('Vault-Index: ' + (indexResult.changed ? 'regenerated' : 'unchanged'));
  findings.slice(0, 60).forEach(function (f) {
    lines.push((f.level === 'error' ? 'E ' : 'W ') + f.code + ' ' + f.path + ': ' + f.message);
  });
  if (findings.length > 60) lines.push('... and ' + (findings.length - 60) + ' more');
  return lines.join('\n');
}

function notify_(text) {
  var p = props_();
  var to = p.getProperty('REPORT_EMAIL') || Session.getEffectiveUser().getEmail();
  if (to) MailApp.sendEmail(to, text.split('\n')[0], text);
  var token = p.getProperty('TELEGRAM_BOT_TOKEN');
  var chat = p.getProperty('TELEGRAM_CHAT_ID');
  if (token && chat) {
    UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'post',
      payload: { chat_id: chat, text: text.substring(0, 4000) },
      muteHttpExceptions: true
    });
  }
}

/** 감지한 폴더 구조를 로그로 보여 준다. 틀리면 GENESIS_CONFIG 로 고정한다. */
function showLayout() {
  var layout = layoutFor_(rootFolder_());
  Logger.log(JSON.stringify(layout, null, 2));
  return layout;
}

/** 린트만 실행하고 보고한다. */
function runLint() {
  var audit = {}, findings = lint_(audit);
  var report = (audit.incomplete ? "[INCOMPLETE]\n" : "") + formatReport_(findings, null);
  Logger.log(report);
  notify_(report);
  return report;
}

function healthDocument_(root, create) {
  var files = root.getFilesByName(HEALTH_TITLE), item = null;
  while (files.hasNext()) {
    if (item) throw new Error('Ambiguous Genesis-Health documents');
    item = files.next();
  }
  // A pre-existing Markdown file is not silently replaced by a Google Doc.
  if (root.getFilesByName(HEALTH_TITLE + '.md').hasNext()) throw new Error('Genesis-Health.md exists');
  if (item) {
    if (item.getMimeType() !== MimeType.GOOGLE_DOCS) throw new Error('Genesis-Health is not a Google Doc');
    return DocumentApp.openById(item.getId());
  }
  if (!create) return null;
  var doc = DocumentApp.create(HEALTH_TITLE), id = doc.getId();
  doc.getBody().setText(HEALTH_MARKER + '\n{}');
  doc.saveAndClose();
  DriveApp.getFileById(id).moveTo(root);
  return DocumentApp.openById(id);
}

function readHealth_() {
  var doc = healthDocument_(rootFolder_(), false);
  if (!doc) return {};
  var value = doc.getBody().getText();
  if (value.indexOf(HEALTH_MARKER + '\n') !== 0) throw new Error('Refusing overwrite of non-generated Genesis-Health');
  var state = JSON.parse(value.substring(HEALTH_MARKER.length + 1));
  if (!state || typeof state !== 'object' || Array.isArray(state) ||
      (state.last_complete_manifest && (typeof state.last_complete_manifest !== 'object' || Array.isArray(state.last_complete_manifest))))
    throw new Error('Invalid generated health state');
  return state;
}

function writeHealth_(state) {
  var doc = healthDocument_(rootFolder_(), true);
  if (doc.getBody().getText().indexOf(HEALTH_MARKER + '\n') !== 0) throw new Error('Refusing overwrite of non-generated Genesis-Health');
  doc.getBody().setText(HEALTH_MARKER + '\n' + JSON.stringify(state, null, 2));
  doc.saveAndClose();
}

function publicHealth_(state) {
  var summary = {};
  Object.keys(state).forEach(function (k) { if (k !== 'last_complete_manifest') summary[k] = state[k]; });
  return summary;
}

/** Persist a read-only scan result before any model can claim the vault is healthy. */
function dailyJob() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) { Logger.log('Genesis daily job already running'); return null; }
  try {
    var previous = readHealth_(), baseline = previous.last_complete_manifest || {};
    var state = {version: VERSION, status: 'RUNNING', started_at: new Date().toISOString(),
      last_complete_at: previous.last_complete_at || null, last_complete_manifest: baseline,
      index_status: 'NOT_RUN', required_task_ledgers: previous.required_task_ledgers || [], registry_required: !!previous.registry_required, followup_required: !!previous.followup_required};
    writeHealth_(state); // evidence of an interrupted execution survives a timeout
    var findings = [], indexResult = null;
    try {
      var audit = {};
      findings = lint_(audit);
      state.documents_expected = audit.expected;
      state.documents_read = audit.read;
      if (!audit.incomplete) {
        var before = Object.keys(audit.manifest).sort();
        var after = collect_(rootFolder_(), '', []).filter(function (x) {return x.path !== 'Vault-Index';})
          .map(function (x) {return x.path;}).sort();
        if (JSON.stringify(before) !== JSON.stringify(after)) {
          audit.incomplete = true;
          findings.push({code:'READ_INCOMPLETE', level:'warning', path:'(vault)', message:'Document list changed during scan; retry.'});
        }
      }
      if (!audit.incomplete) {
        ['genesis', 'Routing-Table'].forEach(function (p) {
          if (!Object.prototype.hasOwnProperty.call(audit.manifest, p)) {
            findings.push({code:'CORE_MISSING', level:'error', path:p, message:'Required seed or router is absent.'});
          }
        });
        var manifest = audit.manifest;
        var cfg=config_(),lay=layoutFor_(rootFolder_()),keys=Object.keys(manifest),lc=cfg.ledgers||{};
        if(cfg.task_registry && cfg.task_registry.mode==='permanent')state.registry_required=true;
        state.followup_required=!!previous.followup_required||!!cfg.followup_enabled;
        if(state.followup_required&&!cfg.followup_enabled)findings.push({code:'FP_CONFIG',level:'error',path:'FollowUps',message:'Previously enabled planner config absent'});

        if(state.registry_required && !(cfg.task_registry&&cfg.task_registry.mode==='permanent'))findings.push({code:'TASK_CONFIG',level:'error',path:'TaskRegistry',message:'Previously enabled permanent mode is missing'});
        if(!state.registry_required){
          var op=resolveDoc_(LEDGERS.open,lay,keys,lc.open),fp=resolveDoc_(LEDGERS.finished,lay,keys,lc.finished);
          if(op||fp||lc.open||lc.finished||state.required_task_ledgers.length){
            state.required_task_ledgers=[op||state.required_task_ledgers[0]||lc.open||lay.dirs.resources+'/TaskCodes',fp||state.required_task_ledgers[1]||lc.finished||lay.dirs.resources+'/FinishedTasks'].map(function(p){return p.replace(/\.md$/,'');});
            state.required_task_ledgers.forEach(function(p){if(keys.indexOf(p)<0)findings.push({code:'CORE_MISSING',level:'error',path:p,message:'Required legacy task ledger absent'});});
          }
        }
        if(state.registry_required||state.followup_required){
          var fpPrefix=lay.dirs.resources+'/FollowUps/';
          var prefix=lay.dirs.resources+'/TaskRegistry/';
          var general=Object.create(null);
          Object.keys(manifest).forEach(function(p){if((!state.registry_required||p.indexOf(prefix)!==0)&&(!state.followup_required||p.indexOf(fpPrefix)!==0))general[p]=manifest[p];});
          manifest=general;
        }
        var has = function (obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); };
        var removed = Object.keys(baseline).filter(function (k) { return !has(manifest, k); }).sort();
        var changed = Object.keys(manifest).filter(function (k) { return has(baseline, k) && baseline[k] !== manifest[k]; }).sort();
        var added = Object.keys(manifest).filter(function (k) { return !has(baseline, k); }).sort();
        removed.forEach(function (p) { findings.push({code: 'DOCUMENT_REMOVED', level: 'warning', path: p,
          message: 'Previously scanned document is absent; may have been moved or deleted.'}); });
        state.changes = {added: added, changed: changed, removed: removed};
        state.findings = findings;
        state.errors = findings.filter(function (f) { return f.level === "error"; }).length;
        state.warnings = findings.length - state.errors;
        indexResult = buildVaultIndex();
        state.index_status = indexResult.changed ? 'REGENERATED' : 'UNCHANGED';
        state.last_complete_manifest = manifest;
        state.last_complete_at = new Date().toISOString();
      } else {
        state.index_status = 'SKIPPED_INCOMPLETE';
      }
      state.errors = findings.filter(function (f) { return f.level === 'error'; }).length;
      state.warnings = findings.length - state.errors;
      state.findings = findings;
      state.status = audit.incomplete ? 'INCOMPLETE' : (findings.length ? 'FINDINGS' : 'PASS');
    } catch (e) {
      state.status = 'FAILED';
      state.failure_type = 'SCAN_OR_INDEX_FAILED';
    }
    state.finished_at = new Date().toISOString();
    writeHealth_(state);
    var report = '[Genesis v1.4] ' + state.status + ' | ' +
      (state.documents_read === undefined ? '?' : state.documents_read) + '/' +
      (state.documents_expected === undefined ? '?' : state.documents_expected) + ' documents\n' +
      formatReport_(findings, indexResult);
    Logger.log(report);
    if (state.status !== 'PASS') notify_(report);
    return publicHealth_(state);
  } finally { lock.releaseLock(); }
}

/** Inspect actual trigger ownership and latest persisted result; no state is changed. */
function checkHealth() {
  var state = readHealth_(), age = (Date.now() - Date.parse(state.finished_at || state.started_at || '')) / 3600000;
  var status = (state.version !== VERSION || !isFinite(age) || age < 0 || age > 30) ? 'STALE_OR_UNKNOWN' : state.status;
  var triggers = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'dailyJob'; });
  var result = {health: status, owned_daily_triggers: triggers.length, result: publicHealth_(state)};
  Logger.log(JSON.stringify(result));
  return result;
}

/** Install only one owned dailyJob trigger. Validate before replacing; other owners are not visible. */
function installDailyTrigger() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw new Error('Genesis job or install already running');
  try {
  var raw = props_().getProperty('DAILY_HOUR') || '3';
  if (!/^(?:[0-9]|1[0-9]|2[0-3])$/.test(raw)) throw new Error('DAILY_HOUR must be 0..23');
  var hour = Number(raw), zone = props_().getProperty('DAILY_TIMEZONE') || Session.getScriptTimeZone();
  var old = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'dailyJob'; });
  var created = ScriptApp.newTrigger('dailyJob').timeBased().everyDays(1).atHour(hour).inTimezone(zone).create();
  old.forEach(function (t) { ScriptApp.deleteTrigger(t); });
  var count = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'dailyJob'; }).length;
  if (count !== 1) throw new Error('Expected one owned dailyJob trigger; found ' + count);
  return 'dailyJob installed: ' + hour + ':00–' + hour + ':59 ' + zone + ' (owned triggers: ' + count + ')';
  } finally { lock.releaseLock(); }
}

// BEGIN GENERATED AGENT REGISTRY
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
// END GENERATED AGENT REGISTRY
// BEGIN GENERATED SHARED CORE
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
// END GENERATED SHARED CORE

// --- TaskRegistry Drive adapter (all write operations use this script's one lock).
function registryRootPath_(){return layoutFor_(rootFolder_()).dirs.resources+'/TaskRegistry/';}
function registryDocs_(){
  var p=registryRootPath_(),out=Object.create(null);
  collect_(rootFolder_(),'',[]).forEach(function(x){if(x.path.indexOf(p)!==0)return;var k=x.path.slice(p.length);if(Object.prototype.hasOwnProperty.call(out,k))throw Error('Ambiguous registry document: '+k);out[k]=readText_(x);});
  return out;
}
function registryFolder_(parts,create){
  var f=rootFolder_();parts.forEach(function(n){var it=f.getFoldersByName(n),hit=it.hasNext()?it.next():null;if(it.hasNext())throw Error('Ambiguous folder: '+n);if(!hit){if(!create)throw Error('Registry folder absent');hit=f.createFolder(n);}f=hit;});return f;
}
function registryDoc_(k,create){
  var parts=(registryRootPath_()+k).split('/'),name=parts.pop(),f=registryFolder_(parts,create),items=[];
  [name,name+'.md'].forEach(function(n){var it=f.getFilesByName(n);while(it.hasNext())items.push(it.next());});
  if(items.length>1)throw Error('Ambiguous registry doc');
  if(items.length){if(items[0].getMimeType()!==MimeType.GOOGLE_DOCS)throw Error('Registry writes need Google Docs');return DocumentApp.openById(items[0].getId());}
  if(!create)throw Error('Registry document absent');
  var doc=DocumentApp.create(name),id=doc.getId();doc.saveAndClose();DriveApp.getFileById(id).moveTo(f);return DocumentApp.openById(id);
}
function registryRead_(k){return registryDoc_(k,false).getBody().getText();}
function registryWriteAll_(w){
  if(!Object.keys(w).length)return;
  if(!w['Registry-Status'])throw Error('Missing commit status');
  function write(k,t){var doc=registryDoc_(k,true);doc.getBody().setText(t);doc.saveAndClose();if(registryRead_(k)!==t)throw Error('Read-back failed: '+k);}
  write('Registry-Status',JSON.stringify({status:'RUNNING'}));
  Object.keys(w).filter(function(k){return k!=='Registry-Status';}).sort(function(a,b){return a==='Registry-Audit'?1:b==='Registry-Audit'?-1:0;}).forEach(function(k){write(k,w[k]);});
  write('Registry-Status',w['Registry-Status']);
}
function registryLocked_(fn){var lock=LockService.getScriptLock();if(!lock.tryLock(1000))throw Error('Registry writer busy');try{return fn();}finally{lock.releaseLock();}}
function registryRandom_(){var a='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',s='';for(var i=0;i<3;i++)s+=a.charAt(Math.floor(Math.random()*a.length));return s;}
/** Set TASK_REGISTRY_REQUEST to JSON for an editor run, or invoke with an explicit object in this single authorized script. */
function registryRequest_(r){if(r)return r;var v=props_().getProperty('TASK_REGISTRY_REQUEST');if(!v)throw Error('TASK_REGISTRY_REQUEST required');return JSON.parse(v);}
function registryInit(request){var r=registryRequest_(request);return registryLocked_(function(){
  if(!r.confirm_empty)throw Error('Explicit confirm_empty required');if(config_().task_registry)throw Error('Registry already configured; recover rather than reinitialize');var docs=registryDocs_();if(Object.keys(docs).length)throw Error('Registry already exists');
  var all=collect_(rootFolder_(),'',[]),lay=layoutFor_(rootFolder_()),cfg=config_(),lc=cfg.ledgers||{};
  var paths=all.map(function(x){return x.path;});
  if(resolveDoc_(LEDGERS.open,lay,paths,lc.open)||resolveDoc_(LEDGERS.finished,lay,paths,lc.finished))throw Error('Legacy ledgers exist; migrate first');
  var ap=agentLoad_();if(ap)AgentRegistry.validate(ap,r.writer);registryWriteAll_(TaskRegistry.empty(r.writer,r.aliases,digest_));cfg.task_registry={mode:'permanent'};props_().setProperty('GENESIS_CONFIG',JSON.stringify(cfg));return {initialized:true};
});}

function agentDoc_(create){
  var f=rootFolder_(),items=[];['Agent-Registry','Agent-Registry.md'].forEach(function(n){var it=f.getFilesByName(n);while(it.hasNext())items.push(it.next());});
  if(items.length>1)throw Error('Ambiguous Agent-Registry');
  if(items.length){if(items[0].getMimeType()!==MimeType.GOOGLE_DOCS)throw Error('Agent-Registry requires native Docs');return DocumentApp.openById(items[0].getId());}
  if(!create)return null;
  var d=DocumentApp.create('Agent-Registry'),id=d.getId();d.saveAndClose();DriveApp.getFileById(id).moveTo(f);return DocumentApp.openById(id);
}
function agentLoad_(){var d=agentDoc_(false);if(!d){if(config_().agent_registry_required)throw Error('Required Agent-Registry absent');return null;}return AgentRegistry.validate(JSON.parse(d.getBody().getText()));}
function agentStore_(p,create){var d=agentDoc_(create);if(!d)throw Error('Agent-Registry absent');var t=JSON.stringify(p);d.getBody().setText(t);d.saveAndClose();if(agentDoc_(false).getBody().getText()!==t)throw Error('Agent registry read-back failed');}
function agentExpectedWriter_(){var docs=registryDocs_();if(docs['Registry-Header'])return JSON.parse(docs['Registry-Header']).writer;var found=collect_(rootFolder_(),'',[]).filter(function(x){return x.path==='Storage-Profile';});if(found.length>1)throw Error('Ambiguous storage profile');return found.length?JSON.parse(readText_(found[0])).writer.id:null;}
function agentRegistryInit(request){var r=registryRequest_(request);return registryLocked_(function(){if(!r.confirm_empty||agentDoc_(false)||config_().agent_registry_required)throw Error('Explicit approval and absent registry required');var p=AgentRegistry.initial(r.writer);AgentRegistry.validate(p,agentExpectedWriter_());agentStore_(p,true);var c=config_();c.agent_registry_required=true;props_().setProperty('GENESIS_CONFIG',JSON.stringify(c));Logger.log(JSON.stringify(p));return p;});}
function agentRegistryWrite(request){var r=registryRequest_(request);return registryLocked_(function(){var p=agentLoad_();AgentRegistry.validate(p,agentExpectedWriter_());var n=AgentRegistry.mutate(p,r,new Date().toISOString());agentStore_(n,false);Logger.log(JSON.stringify(n));return n;});}
function agentRegistryList(){var p=agentLoad_();AgentRegistry.validate(p,agentExpectedWriter_());Logger.log(JSON.stringify(p));return p;}

function registryWrite(request){var r=registryRequest_(request);return registryLocked_(function(){if(r.action==='import')throw Error('Use migration');var m=TaskRegistry.mutate(registryDocs_(),r,digest_,registryRandom_,new Date().toISOString(),agentLoad_());registryWriteAll_(m.writes);var out={task:m.task,replayed:m.replayed};Logger.log(JSON.stringify(out));return out;});}
function registryQuery(request){var r=registryRequest_(request);return registryLocked_(function(){var out=TaskRegistry.query(registryRead_,digest_,r);Logger.log(JSON.stringify(out));return out;});}
function registryRebuild(request){var r=registryRequest_(request);return registryLocked_(function(){var f=registryDocs_(),s=TaskRegistry.readState(f,digest_);if(r.actor!==s.header.writer)throw Error('Writer required');registryWriteAll_(TaskRegistry.rebuild(f,digest_));return {rebuilt:true};});}
function registryLegacySources_(){var all=collect_(rootFolder_(),'',[]),paths=all.map(function(x){return x.path;}),lay=layoutFor_(rootFolder_()),lc=config_().ledgers||{};
  function resolve(which){var p=resolveDoc_(LEDGERS[which],lay,paths,lc[which]),hits=all.filter(function(x){return x.path===p;});if(hits.length!==1)throw Error('Missing or ambiguous legacy ledger: '+which);return readText_(hits[0]);}
  return {open:resolve('open'),finished:resolve('finished')};
}
function registryMigrationPlan(){var s=registryLegacySources_(),p=TaskRegistry.legacyPlan(s.open,s.finished,digest_);Logger.log(JSON.stringify(p));return p;}
function registryMigrate(request){var r=registryRequest_(request);return registryLocked_(function(){
  if(!r.approved||config_().task_registry||Object.keys(registryDocs_()).length)throw Error('Approval required or registry already exists');
  var s=registryLegacySources_(),plan=TaskRegistry.legacyPlan(s.open,s.finished,digest_);
  if(TaskRegistry.canon(plan.source_hashes)!==TaskRegistry.canon(r.source_hashes)||plan.issues.some(function(x){return x.code==='TASKCODE_DUP';}))throw Error('Legacy source changed or duplicate');
  if(!Array.isArray(r.records)||r.records.length!==plan.count)throw Error('Migration count mismatch');
  var f=TaskRegistry.empty(r.writer,r.aliases,digest_),records=Object.create(null);r.records.forEach(function(x){records[x.code]=x;});
  plan.rows.forEach(function(row){var rec=records[row.code];if(!rec||row.state!==rec.state||(row.issued_date&&row.issued_date!==rec.issued_date))throw Error('Unresolved legacy identity/state');
    var req=Object.assign({},rec,{action:'import',actor:r.writer,operation_id:'migration:'+row.code,title:rec.title||row.title,context:row.context,owner:row.owner,notes:row.source_row});
    Object.assign(f,TaskRegistry.mutate(f,req,digest_,registryRandom_,new Date().toISOString()).writes);
  });
  if(TaskRegistry.check(f,digest_).issues.length)throw Error('Migration verification failed');
  registryWriteAll_(f);var cfg=config_();cfg.task_registry={mode:'permanent'};props_().setProperty('GENESIS_CONFIG',JSON.stringify(cfg));return {migrated:plan.count,legacy_untouched:true};
});}

function registryRollover(request){var r=registryRequest_(request);return registryLocked_(function(){
  var plan=TaskRegistry.rollover(registryDocs_(),digest_,r),lay=layoutFor_(rootFolder_()),parts=[lay.dirs.daily],d=r.date;
  if(lay.daily_layout==='YYYY/MM')parts.push(d.slice(0,4),d.slice(5,7));else if(lay.daily_layout==='YYYY-MM')parts.push(d.slice(0,7));
  var f=registryFolder_(parts,true),hits=[];[d,d+'.md'].forEach(function(n){var it=f.getFilesByName(n);while(it.hasNext())hits.push(it.next());});
  if(hits.length>1)throw Error('Ambiguous Daily note');
  if(hits.length){var t=readText_({id:hits[0].getId(),mime:hits[0].getMimeType()}),missing=plan.codes.filter(function(c){return t.indexOf(c)<0;});return {created:false,path:parts.join('/')+'/'+d,open_count:plan.count,missing_count:missing.length,missing_sample:missing.slice(0,10)};}
  var doc=DocumentApp.create(d),id=doc.getId();doc.getBody().setText(plan.body);doc.saveAndClose();DriveApp.getFileById(id).moveTo(f);
  return {created:true,path:parts.join('/')+'/'+d,open_count:plan.count,revision:plan.revision};
});}

function storageProfileIssues_(p,dirs,layout){
  var out=[],roles=['inbox','projects','areas','resources','archive','daily'];
  function keys(o,k){return o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k.slice().sort().join('|');}
  function text(x,n){return typeof x==='string'&&x.trim().length>0&&x.length<=n;}
  if(!keys(p,['schema','vault_id','provider','root_ref','representation','dirs','daily_layout','writer','validator']))return ['Profile must contain exactly the SA-1 fields'];
  if(p.schema!=='SA-1')out.push('Unsupported storage schema');
  if(typeof p.vault_id!=='string'||!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(p.vault_id))out.push('Invalid vault UUID');
  if(['google_drive','onedrive','dropbox','box','icloud_drive','local','other'].indexOf(p.provider)<0)out.push('Unknown provider');
  if(!text(p.root_ref,512)||p.root_ref.indexOf('EXAMPLE_ONLY')===0)out.push('Verified root reference required');
  if(['google_docs','markdown_text'].indexOf(p.representation)<0)out.push('Unknown representation');
  if(p.representation==='google_docs'&&p.provider!=='google_drive')out.push('Native Google Docs mode requires Google Drive');
  if(!keys(p.dirs,roles))out.push('Six directory roles required');
  else {var seen=Object.create(null);roles.forEach(function(k){var v=p.dirs[k];if(!text(v,120)||v.charAt(0)==='.'||v.indexOf('/')>=0||v.indexOf('\\')>=0||/[\x00-\x1f]/.test(v)){out.push('Invalid directory role: '+k);return;}var n=v.normalize('NFC').toLowerCase();if(seen[n])out.push('Duplicate directory role: '+k);seen[n]=true;});if(dirs&&roles.some(function(k){return p.dirs[k]!==dirs[k];}))out.push('Storage profile and runtime directory mapping differ');}
  if(['YYYY/MM','YYYY-MM','flat'].indexOf(p.daily_layout)<0)out.push('Unknown daily layout');
  if(layout&&p.daily_layout!==layout)out.push('Storage profile and runtime daily layout differ');
  var w=p.writer;if(!keys(w,['policy','id'])||w.policy!=='single_writer'||!text(w.id,100))out.push('Single designated writer required');
  var v=p.validator;if(!keys(v,['kind','binding','timezone'])||['google_apps_script','local_node_python','unconfigured'].indexOf(v.kind)<0)out.push('Invalid validator configuration');
  else {if(v.timezone!==null&&!text(v.timezone,80))out.push('Invalid timezone');if(v.kind==='unconfigured'){if(v.binding!==null)out.push('Unconfigured validator must not claim a binding');}else if(!text(v.binding,512)||!text(v.timezone,80))out.push('Configured validator needs binding and timezone');if(v.kind==='google_apps_script'&&(p.provider!=='google_drive'||p.representation!=='google_docs'))out.push('Current GAS registry writer requires native Docs');if(v.kind==='local_node_python'&&p.representation!=='markdown_text')out.push('Local writer requires hydrated Markdown/text files');}
  return out;
}

// BEGIN SHARED FOLLOWUP CORE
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
// END SHARED FOLLOWUP CORE

// --- Follow-up planner Drive adapter. Uses verified native scheduler receipts,
// not a built-in LLM/search API. Every writer shares this Apps Script lock.
function followupBase_(){return layoutFor_(rootFolder_()).dirs.resources+'/FollowUps/';}
function followupFiles_(){
 var prefix=followupBase_(),out=Object.create(null);
 collect_(rootFolder_(),'',[]).forEach(function(x){if(x.path.indexOf(prefix)!==0)return;var k=x.path.slice(prefix.length);if(Object.prototype.hasOwnProperty.call(out,k))throw Error('Ambiguous follow-up document');out[k]=readText_(x);});return out;
}
function followupDoc_(key,create){
 var p=(followupBase_()+key).split('/'),n=p.pop(),f=registryFolder_(p,create),hits=[];
 [n,n+'.md'].forEach(function(name){var it=f.getFilesByName(name);while(it.hasNext())hits.push(it.next());});
 if(hits.length>1)throw Error('Ambiguous follow-up document');
 if(hits.length){if(hits[0].getMimeType()!==MimeType.GOOGLE_DOCS)throw Error('Drive planner writer needs native Docs');return DocumentApp.openById(hits[0].getId());}
 if(!create)throw Error('Missing planner document');
 var doc=DocumentApp.create(n),id=doc.getId();doc.saveAndClose();DriveApp.getFileById(id).moveTo(f);return DocumentApp.openById(id);
}
function followupCommit_(w){
 if(!Object.keys(w).length)return;
 function put(k,v){var d=followupDoc_(k,true);d.getBody().setText(v);d.saveAndClose();if(followupDoc_(k,false).getBody().getText()!==v)throw Error('Planner read-back mismatch');}
 put('Planner-Status','{"status":"RUNNING"}');Object.keys(w).filter(function(k){return k!=='Planner-Status';}).sort(function(a,b){return a==='Planner-Audit'?1:b==='Planner-Audit'?-1:0;}).forEach(function(k){put(k,w[k]);});put('Planner-Status',w['Planner-Status']);
}
function followupRequest_(r){if(r)return r;var raw=props_().getProperty('FOLLOWUP_REQUEST');if(!raw)throw Error('FOLLOWUP_REQUEST required');return JSON.parse(raw);}
function followupInit(request){var r=followupRequest_(request);return registryLocked_(function(){var cfg=config_();if(cfg.followup_enabled||Object.keys(followupFiles_()).length||r.confirm_empty!==true)throw Error('Initialization approval required or planner exists');var prof=collect_(rootFolder_(),'',[]).filter(function(x){return x.path==='Storage-Profile';});if(prof.length>1)throw Error('Ambiguous storage profile');if(prof.length===1&&JSON.parse(readText_(prof[0])).writer.id!==r.writer)throw Error('Follow-up writer differs from storage profile');followupCommit_(FollowupPlanner.initial(r.writer,digest_));cfg.followup_enabled=true;props_().setProperty('GENESIS_CONFIG',JSON.stringify(cfg));var o={initialized:true};Logger.log(JSON.stringify(o));return o;});}
function followupTaskEvidence_(r){
  var code=null,expected=null;
  if(r.action==='propose'&&r.plan&&r.plan.trigger&&r.plan.trigger.kind==='watchdog'){code=r.plan.task_code;expected='OPEN';}
  else if(r.action==='watchdog_result'&&r.task_state!=='UNKNOWN'){code=r.task_code;expected=r.task_state;}
  if(expected){var task=TaskRegistry.query(registryRead_,digest_,{action:'get',code:code}).task;if(task.state!==expected||(expected==='CLOSED'&&task.close_kind!==r.close_kind))throw Error('Watchdog TaskRegistry state differs from verified ledger');}
}
function followupWrite(request){var r=followupRequest_(request);return registryLocked_(function(){var f=followupFiles_(),m=FollowupPlanner.apply(f,r,Date.now(),digest_);if(!m.replayed)followupTaskEvidence_(r);followupCommit_(m.writes);var out={record:m.record,replayed:m.replayed};Logger.log(JSON.stringify(out));return out;});}
function followupQuery(request){var r=followupRequest_(request);return registryLocked_(function(){var out=FollowupPlanner.query(followupFiles_(),r,Date.now(),digest_);Logger.log(JSON.stringify(out));return out;});}
function followupCheck(){return registryLocked_(function(){var o=FollowupPlanner.check(followupFiles_(),digest_,Date.now());Logger.log(JSON.stringify(o));return o;});}
