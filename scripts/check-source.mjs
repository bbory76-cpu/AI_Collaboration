import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'..');let count=0,failed=0;
function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){if(entry.name.startsWith('.')||['node_modules','release'].includes(entry.name))continue;const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(/\.(?:mjs|cjs|js)$/.test(entry.name)){const r=spawnSync(process.execPath,['--check',file],{encoding:'utf8',windowsHide:true});count++;if(r.status!==0){failed++;console.error(path.relative(root,file),r.stderr);}}}}
walk(root);console.log(JSON.stringify({checked:count,syntaxFailures:failed}));process.exitCode=failed?1:0;
