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
var CORE_STEMS = { 'README': 1, 'Routing-Table': 1, 'Vault-Index': 1, 'TaskCodes': 1, 'FinishedTasks': 1, 'Procedure-Learning': 1, 'Failure-Prevention-Ledger': 1, 'genesis': 1, 'index': 1, 'Dashboard': 1 };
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
  if (override) return paths.indexOf(override) >= 0 ? override : null;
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
  var docs = paths.filter(function (p) { return p !== 'Vault-Index'; });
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
    if (pl.length > 1 && same) add('TASKCODE_DUP', 'error', pl[0].path, 'Duplicate code: ' + code);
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
  return DriveApp.getFileById(item.id).getBlob().getDataAsString('UTF-8');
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
  return lintCore_(paths, texts, layout, indexText, config_(), partial, unread, indexUnread);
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
      index_status: 'NOT_RUN'};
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
