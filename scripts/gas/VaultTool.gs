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
 *   REPORT_EMAIL            (선택) 보고서 받을 메일. 없으면 스크립트 실행 계정.
 *   TELEGRAM_BOT_TOKEN      (선택) 텔레그램으로도 보내려면 토큰과 채팅 ID를 함께 넣는다.
 *   TELEGRAM_CHAT_ID        (선택)
 *   DAILY_HOUR              (선택) 매일 실행 시각, 기본 6
 *
 * 검사 항목: DUP_NAME, TEMP_COPY, DAILY_PATH, INDEX_STALE.
 * 문서 본문이 필요한 나머지 항목은 드라이브를 로컬로 동기화한 뒤 scripts/vault_tool.py lint 로 검사한다.
 */

var GENERATED_MARKER = '<!-- generated: scripts/gas/VaultTool.gs buildVaultIndex — 직접 수정 금지 -->';
var PARA_ORDER = ['00_Inbox', '01_Projects', '02_Areas', '03_Resources', '04_Archive', 'Daily'];
var SKIP_FOLDERS = { '.git': 1, '.obsidian': 1, '.trash': 1, '_agent-log': 1 };
var TEMP_COPY_RE = /([-_ ](temp|tmp|new|backup|bak|old|copy)|사본|복사본|중복구버전)$/i;
var DAILY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function props_() {
  return PropertiesService.getScriptProperties();
}

function rootFolder_() {
  var id = props_().getProperty('SECOND_BRAIN_FOLDER_ID');
  if (!id) throw new Error('스크립트 속성 SECOND_BRAIN_FOLDER_ID 가 없다.');
  return DriveApp.getFolderById(id);
}

function stem_(name, mime) {
  if (mime && mime.indexOf('application/vnd.google-apps') === 0) return name;
  var i = name.lastIndexOf('.');
  return i > 0 ? name.substring(0, i) : name;
}

function normalize_(stem) {
  return stem.normalize('NFC').replace(/[\s\-_]+/g, '').toLowerCase();
}

/** 볼트의 모든 파일을 {path, stem, id, mime} 목록으로 모은다. */
function collect_(folder, prefix, out) {
  var files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    var mime = f.getMimeType();
    var stem = stem_(f.getName(), mime);
    out.push({ path: prefix ? prefix + '/' + stem : stem, stem: stem, id: f.getId(), mime: mime });
  }
  var subs = folder.getFolders();
  while (subs.hasNext()) {
    var sub = subs.next();
    var name = sub.getName();
    if (SKIP_FOLDERS[name] || name.charAt(0) === '.') continue;
    collect_(sub, prefix ? prefix + '/' + name : name, out);
  }
  return out;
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

/** Vault-Index 본문을 만든다. 같은 볼트에 대해 항상 같은 결과를 낸다. */
function renderIndex_(items) {
  var docs = items.filter(function (x) { return x.path !== 'Vault-Index'; });
  var groups = {};
  docs.forEach(function (x) {
    var top = x.path.indexOf('/') >= 0 ? x.path.split('/')[0] : 'Root';
    (groups[top] = groups[top] || []).push(x.path);
  });
  var order = PARA_ORDER.filter(function (g) { return groups[g]; });
  Object.keys(groups).sort().forEach(function (g) {
    if (order.indexOf(g) < 0 && g !== 'Root') order.push(g);
  });
  if (groups.Root) order.push('Root');

  var lines = [GENERATED_MARKER, '# Vault Index', '',
    '- 총 문서 수: ' + docs.length,
    '- 이 문서는 스크립트가 만든다. 내용을 고치려면 해당 문서를 고치고 buildVaultIndex 를 다시 실행한다.', ''];
  order.forEach(function (g) {
    var list = groups[g].slice().sort();
    lines.push('## ' + g + ' (' + list.length + ')', '');
    if (g === 'Daily') {
      var months = {};
      list.forEach(function (p) {
        var parts = p.split('/');
        var key = parts.length >= 4 ? parts.slice(0, 3).join('/') : parts.slice(0, -1).join('/') || 'Daily';
        (months[key] = months[key] || []).push(parts[parts.length - 1]);
      });
      Object.keys(months).sort().reverse().forEach(function (k) {
        var names = months[k].sort();
        lines.push('- ' + k + ' (' + names[0] + ' ~ ' + names[names.length - 1] + ', ' + names.length + '건)');
      });
    } else {
      list.forEach(function (p) { lines.push('- [[' + p + ']]'); });
    }
    lines.push('');
  });
  return lines.join('\n').replace(/\s+$/, '') + '\n';
}

/** Vault-Index 문서를 다시 만든다. 바뀐 내용이 없으면 쓰지 않는다. */
function buildVaultIndex() {
  var root = rootFolder_();
  var text = renderIndex_(collect_(root, '', []));
  var doc = findIndexDoc_(root);
  if (!doc) {
    doc = DocumentApp.create('Vault-Index');
    DriveApp.getFileById(doc.getId()).moveTo(root);
    props_().setProperty('VAULT_INDEX_DOC_ID', doc.getId());
  }
  var body = doc.getBody();
  if (body.getText().trim() === text.trim()) return { changed: false, text: text };
  body.setText(text);
  doc.saveAndClose();
  return { changed: true, text: text };
}

/** 드라이브에서 할 수 있는 린트. 결과 목록을 돌려준다. */
function lint_() {
  var root = rootFolder_();
  var items = collect_(root, '', []);
  var findings = [];
  function add(code, level, path, msg) { findings.push({ code: code, level: level, path: path, message: msg }); }

  var byNorm = {};
  items.forEach(function (x) { (byNorm[normalize_(x.stem)] = byNorm[normalize_(x.stem)] || []).push(x.path); });
  Object.keys(byNorm).forEach(function (k) {
    var paths = byNorm[k];
    if (paths.length > 1) paths.forEach(function (p) {
      add('DUP_NAME', 'error', p, '이름이 같은 문서가 있다: ' + paths.filter(function (q) { return q !== p; }).join(', '));
    });
  });

  items.forEach(function (x) {
    if (TEMP_COPY_RE.test(x.stem)) add('TEMP_COPY', 'warning', x.path, '임시 사본 이름이다. 정본에 합치고 지운다(사용자 승인 후).');
    if (x.path.indexOf('Daily/') === 0) {
      var parts = x.path.split('/');
      var m = DAILY_RE.exec(parts[parts.length - 1]);
      var ok = parts.length === 4 && m && parts[1] === m[1] && parts[2] === m[2];
      if (!ok) add('DAILY_PATH', 'error', x.path, '경로는 Daily/YYYY/MM/YYYY-MM-DD 이어야 한다(요일·사본 금지).');
    }
  });

  var doc = findIndexDoc_(root);
  if (!doc) {
    add('INDEX_STALE', 'error', 'Vault-Index', 'Vault-Index 문서가 없다.');
  } else {
    var current = doc.getBody().getText().trim();
    if (current.indexOf(GENERATED_MARKER) !== 0) {
      add('INDEX_STALE', 'error', 'Vault-Index', '생성 머리말이 없다. 손으로 쓴 인덱스로 보인다.');
    } else if (current !== renderIndex_(items).trim()) {
      add('INDEX_STALE', 'error', 'Vault-Index', '실제 파일 목록과 다르다.');
    }
  }
  findings.sort(function (a, b) {
    return (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1) || a.code.localeCompare(b.code) || a.path.localeCompare(b.path);
  });
  return findings;
}

function formatReport_(findings, indexResult) {
  var errors = findings.filter(function (f) { return f.level === 'error'; }).length;
  var lines = ['[Vault 린트] 오류 ' + errors + '건, 경고 ' + (findings.length - errors) + '건'];
  if (indexResult) lines.push('Vault-Index: ' + (indexResult.changed ? '다시 만들었다' : '변경 없음'));
  findings.slice(0, 50).forEach(function (f) {
    lines.push((f.level === 'error' ? 'E ' : 'W ') + f.code + ' ' + f.path + ': ' + f.message);
  });
  if (findings.length > 50) lines.push('... 외 ' + (findings.length - 50) + '건');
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

/** 린트만 실행하고 보고한다. */
function runLint() {
  var report = formatReport_(lint_(), null);
  Logger.log(report);
  notify_(report);
  return report;
}

/**
 * 매일 잡: 먼저 린트로 그날의 문제(인덱스가 어긋났는지 포함)를 기록한 뒤
 * Vault-Index를 다시 만든다. 문제가 없고 인덱스도 그대로면 알리지 않는다.
 */
function dailyJob() {
  var findings = lint_();
  var indexResult = buildVaultIndex();
  var report = formatReport_(findings, indexResult);
  Logger.log(report);
  if (findings.length || indexResult.changed) notify_(report);
}

/** dailyJob 트리거를 (다시) 설치한다. */
function installDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyJob') ScriptApp.deleteTrigger(t);
  });
  var hour = parseInt(props_().getProperty('DAILY_HOUR') || '6', 10);
  ScriptApp.newTrigger('dailyJob').timeBased().everyDays(1).atHour(hour).create();
  return 'dailyJob 트리거 설치: 매일 ' + hour + '시';
}
