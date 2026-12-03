import {spawn} from 'node:child_process';import {existsSync} from 'node:fs';import {join} from 'node:path';import {homedir} from 'node:os';
export async function openEldoDashboard(url){
 const cab=join(homedir(),'.connect-ai/connect-ai-browser/0.7.19/bin/cab.mjs');
 if(!existsSync(cab))throw new Error('설치된 ELDO 실행 경로를 확인해 주세요.');
 async function run(args){return new Promise((resolve,reject)=>{const child=spawn(process.execPath,[cab,...args],{windowsHide:true,stdio:['ignore','pipe','pipe']});let output='',error='';child.stdout.on('data',chunk=>{output=(output+chunk).slice(-20000);});child.stderr.on('data',chunk=>{error=(error+chunk).slice(-2000);});child.once('error',reject);child.once('close',code=>code===0?resolve(output):reject(new Error('ELDO 연결 실패: '+error)));});}
 let running=false;try{running=JSON.parse(await run(['status','--json'])).running===true;}catch{}
 if(!running)await run(['start']);
 try{
  const s=await fetch('http://127.0.0.1:43127/api/status',{headers:{'X-Review-Room':'1'},signal:AbortSignal.timeout(800)});
  if(s.ok){const info=await s.json();if(Number(info.liveClients)>0&&!process.argv.includes('--force-open'))return;}
 }catch{}
 await run(['open',url]);
}
