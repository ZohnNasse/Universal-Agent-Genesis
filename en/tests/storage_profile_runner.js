const fs=require('fs'),vm=require('vm'),path=require('path');
const ctx={console};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'../scripts/gas/VaultTool.gs'),'utf8'),ctx);
ctx.input=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(vm.runInContext('storageProfileIssues_(input,null,null)',ctx)));
