// VaultTool.gs 의 순수 로직(lintCore_)을 node 에서 실행한다. tests/test_vault_tool.py 가 호출한다.
// 입력(stdin, JSON): {paths, texts, layout, indexText, config}  출력(stdout, JSON): findings
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'gas', 'VaultTool.gs'), 'utf8'), ctx);
const input = JSON.parse(fs.readFileSync(0, 'utf8'));
ctx.__in = input;
const out = vm.runInContext('lintCore_(__in.paths, __in.texts, __in.layout, __in.indexText, __in.config, false)', ctx);
process.stdout.write(JSON.stringify(out));
