import {packager} from '@electron/packager';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const result=await packager({dir:root,out:path.join(root,'release'),name:'AI Review Desk',executableName:'AI Review Desk',platform:'win32',arch:'x64',asar:true,overwrite:false,prune:true,ignore:file=>{const p=file.replaceAll('\\','/');if(!p)return false;return !(p==='/package.json'||p==='/app'||p.startsWith('/app/')||p==='/node_modules'||p.startsWith('/node_modules/'));}});
console.log(JSON.stringify({artifacts:result}));
