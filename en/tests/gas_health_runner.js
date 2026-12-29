// Execute the real Drive lint_ wrapper, lintCore_, dailyJob and trigger installer with mock services.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const ctx = {
  console,
  Logger: {log() {}},
  LockService: {getScriptLock: () => ({tryLock: () => true, releaseLock() {}})},
  Utilities: {DigestAlgorithm: {SHA_256: 'sha256'}, Charset: {UTF_8: 'utf8'},
    computeDigest: (_, text) => [...crypto.createHash('sha256').update(text).digest()]},
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'gas', 'VaultTool.gs'), 'utf8'), ctx);
const run = s => vm.runInContext(s, ctx);
const originalReadHealth = run('readHealth_'), originalWriteHealth = run('writeHealth_');
const docs = {
  'genesis': 'Synthetic seed fixture',
  'Routing-Table': '[[missing-target]]',
  'README': '[[Routing-Table]]',
  '03_Resources/TaskCodes': '| Code | Task |\n| BAD | invalid |',
  '03_Resources/FinishedTasks': '| Code | Task |\n| T-20261221-a7Q | finished |',
  'Daily/2026/12/2026-12-21': 'T-20261221-a7Q',
};
ctx.sourceDocs = docs;
ctx.failPaths = [];
ctx.notifications = [];
ctx.indexRuns = 0;
ctx.health = {};
ctx.indexFails = false;
run(`
  rootFolder_ = function() {return {};};
  config_ = function() {return {};};
  layoutFor_ = function() {return {dirs: DEFAULT_DIRS, daily_layout: 'YYYY/MM'};};
  collect_ = function() {return Object.keys(sourceDocs).map(function(p) {return {path:p};});};
  readText_ = function(x) {if (failPaths.indexOf(x.path) >= 0) throw new Error('private text'); return sourceDocs[x.path];};
  findIndexDoc_ = function() {if (indexFails) throw new Error('private index'); return {getBody: function() {return {getText: function() {return renderIndex_(Object.keys(sourceDocs), layoutFor_());}};}};};
  readHealth_ = function() {return JSON.parse(JSON.stringify(health));};
  writeHealth_ = function(s) {health = JSON.parse(JSON.stringify(s));};
  buildVaultIndex = function() {indexRuns++; return {changed:false};};
  notify_ = function(t) {notifications.push(t);};
`);
let passed = 0;
let f = run('lint_()');
assert(f.some(x => x.code === 'BROKEN_LINK') && f.some(x => x.code === 'TASKCODE_FORMAT')); passed++;
ctx.failPaths = ['Routing-Table','03_Resources/TaskCodes'];
f = run('lint_()');
assert.equal(f.filter(x => x.code === 'READ_INCOMPLETE').length, 2);
assert(!f.some(x => x.code === 'ORPHAN' || x.code === 'TASKCODE_UNREGISTERED')); passed++;
ctx.failPaths = ['03_Resources/FinishedTasks'];
f = run('lint_()');
assert(f.some(x => x.code === 'READ_INCOMPLETE') && !f.some(x => x.code === 'TASKCODE_UNREGISTERED'));
assert(f.some(x => x.code === 'BROKEN_LINK')); passed++;
ctx.failPaths = []; ctx.indexFails = true;
f = run('lint_()');
assert(f.some(x => x.code === 'READ_INCOMPLETE' && x.path === 'Vault-Index') && !f.some(x => x.code === 'INDEX_STALE')); passed++;
ctx.indexFails = false;
run('dailyJob()');
assert.equal(ctx.health.status, 'FINDINGS');
assert.equal(ctx.health.documents_read, ctx.health.documents_expected);
assert.equal(ctx.indexRuns, 1); passed++;
const baseline = JSON.stringify(ctx.health.last_complete_manifest);
ctx.failPaths = ['Routing-Table'];
run('dailyJob()');
assert.equal(ctx.health.status, 'INCOMPLETE');
assert.equal(ctx.health.index_status, 'SKIPPED_INCOMPLETE');
assert.equal(ctx.indexRuns, 1);
assert.equal(JSON.stringify(ctx.health.last_complete_manifest), baseline);
assert(ctx.notifications.at(-1).includes('INCOMPLETE')); passed++;
ctx.failPaths = []; delete docs.README;
run('dailyJob()');
assert(ctx.health.changes.removed.includes('README'));
assert(ctx.health.findings.some(x => x.code === 'DOCUMENT_REMOVED')); passed++;
// Clean a separate fixture: PASS still persists, no notification.
ctx.sourceDocs = {'README': '', 'genesis': 'fixture', 'Routing-Table': ''}; ctx.health = {}; ctx.notifications = [];
run('dailyJob()');
assert.equal(ctx.health.status, 'PASS');
assert.equal(ctx.notifications.length, 0); passed++;
// Time-budget interruption remains distinct from ordinary read failure.
run('BODY_TIME_BUDGET_MS = -1');
f = run('lint_()');
assert(f.some(x => x.code === 'PARTIAL') && !f.some(x => x.code === 'ORPHAN')); passed++;
run('BODY_TIME_BUDGET_MS = 240000');
// First run missing the seed must not be green.
delete ctx.sourceDocs.genesis;
run('dailyJob()');
assert.equal(ctx.health.status, 'FINDINGS');
assert(ctx.health.findings.some(x => x.code === 'CORE_MISSING')); passed++;
// Fatal/failed reads preserve non-green evidence and send a non-green result.
run("readText_ = function() {throw new Error('secret');};");
run('dailyJob()');
assert.equal(ctx.health.status, 'INCOMPLETE');
assert(!JSON.stringify(ctx.health).includes('secret')); passed++;
// Trigger install validates and replaces only the owned daily job.
ctx.triggers = [{getHandlerFunction: () => 'dailyJob'}, {getHandlerFunction: () => 'other'}];
ctx.hour = '3';
ctx.props_ = () => ({getProperty: k => k === 'DAILY_HOUR' ? ctx.hour : null});
ctx.Session = {getScriptTimeZone: () => 'Asia/Seoul'};
ctx.ScriptApp = {
  getProjectTriggers: () => ctx.triggers.slice(),
  newTrigger: name => {
    const builder = {timeBased: () => builder, everyDays: () => builder,
      atHour: h => {assert.equal(h, 3); return builder;},
      inTimezone: z => {assert.equal(z, 'Asia/Seoul'); return builder;},
      create: () => {const t = {getHandlerFunction: () => name}; ctx.triggers.push(t); return t;}};
    return builder;
  },
  deleteTrigger: t => {ctx.triggers = ctx.triggers.filter(x => x !== t);}
};
run('installDailyTrigger()'); run('installDailyTrigger()');
assert.equal(ctx.triggers.length, 2); passed++;
ctx.hour = '25';
assert.throws(() => run('installDailyTrigger()'));
assert.equal(ctx.triggers.length, 2); passed++;
const status = run('checkHealth()');
assert.equal(status.owned_daily_triggers, 1);
assert.equal(status.health, 'INCOMPLETE'); passed++;

// Exercise actual Google Doc lookup/create/update/protection (mock Drive/DocumentApp APIs).
const files = [], objects = {};
const iterator = values => {let i=0; return {hasNext:()=>i<values.length, next:()=>values[i++]};};
ctx.rootFolder_ = () => ({getFilesByName: name => iterator(files.filter(x=>x.name===name))});
ctx.MimeType = {GOOGLE_DOCS:'document'};
function docFor(id) { const obj=objects[id]; return {getId:()=>id, getBody:()=>({
  getText:()=>obj.text, setText:t=>{obj.text=t;}}), saveAndClose(){}}; }
ctx.DocumentApp = {
  create: name=>{const id='id'+Object.keys(objects).length; objects[id]={name,text:''}; return docFor(id);},
  openById: docFor,
};
ctx.DriveApp = {getFileById: id=>({moveTo:()=>files.push({name:objects[id].name,
   getMimeType:()=> 'document', getId:()=>id})})};
ctx.readHealth_ = originalReadHealth; ctx.writeHealth_ = originalWriteHealth;
assert.deepEqual(JSON.parse(JSON.stringify(run('readHealth_()'))), {}); passed++;
run("writeHealth_({version:'1.4',status:'PASS'})");
assert.equal(files.length,1); assert.equal(run('readHealth_().status'),'PASS');
run("writeHealth_({version:'1.4',status:'FAILED'})");
assert.equal(files.length,1); assert.equal(run('readHealth_().status'),'FAILED'); passed++;
objects[files[0].getId()].text='user-created text';
assert.throws(()=>run("writeHealth_({status:'PASS'})"));
assert.equal(objects[files[0].getId()].text,'user-created text'); passed++;
process.stdout.write(JSON.stringify({passed}));
