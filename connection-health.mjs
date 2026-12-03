import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';

// Read-only app probe. File presence and the dashboard stream do not prove app connectivity.
export async function probeCodex(root, {timeoutMs=4000}={}) {
 let child,lines,timer;
 try {
  const transport=JSON.parse(readFileSync(join(root,'.openai/codex-app-transport.json'),'utf8'));
  const config=JSON.parse(readFileSync(join(root,'.openai/native-chat-bridge.json'),'utf8'));
  child=spawn(process.execPath,[transport.serverPath],{windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,CODEX_APP_TOOLS_PIPE_PATH:process.env.CODEX_APP_TOOLS_PIPE_PATH||transport.pipePath}});
  lines=createInterface({input:child.stdout});child.stderr.resume();
  await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(new Error('timeout')),timeoutMs);
   child.once('error',reject);child.once('exit',()=>reject(new Error('app disconnected')));
   child.stdin.on('error',reject);
   const write=value=>child.stdin.write(JSON.stringify(value)+'\n');
   lines.on('line',line=>{
    let message;try{message=JSON.parse(line);}catch{return;}
    if(message.error)return reject(new Error('app RPC failed'));
    if(message.id===1){
     write({jsonrpc:'2.0',method:'notifications/initialized'});
     write({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'read_thread',arguments:{threadId:config.codexThreadId,includeTurns:false},_meta:{'openai/threadId':config.codexThreadId}}});
    }
    if(message.id===2){
     if(!message.result||message.result.isError)return reject(new Error('thread unavailable'));
     resolve();
    }
   });
   write({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'dashboard-read-only-health',version:'1.0'}}});
  });
  return {reachable:true};
 }catch{return {reachable:false};}
 finally{clearTimeout(timer);lines?.close();child?.kill();}
}

export function installConnectionHealth({server,root,send}) {
 const delegates=server.listeners('request');server.removeAllListeners('request');
 let pending;
 const health=()=>pending??=(async()=>{
  const codexPromise=probeCodex(root);
  let gemini=false;
  try{
   const {token}=JSON.parse(readFileSync(join(root,'.openai/native-room-connection.json'),'utf8'));
   const r=await fetch('http://127.0.0.1:43128/status',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(2000)});gemini=r.ok;
  }catch{}
  return {codex:await codexPromise,gemini:{receiverReachable:gemini},checkedAt:new Date().toISOString()};
 })().finally(()=>{pending=null;});
 server.on('request',async(req,res)=>{
  const route=(req.url||'').split('?')[0];
  const local=req.headers.host==='127.0.0.1:43127'&&(!req.headers.origin||req.headers.origin==='http://127.0.0.1:43127');
  if(route==='/api/connection-health'){
   if(!local||req.method!=='GET'||req.headers['x-review-room']!=='1')return send(res,403,{error:'로컬 연결 확인 전용입니다.'});
   res.setHeader('Cache-Control','no-store');return send(res,200,await health());
  }
  if(local&&req.method==='GET'&&route==='/connection-health.js'){
   res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
   return res.end(await readFile(join(root,'dist/connection-health.js')));
  }
  if(local&&req.method==='GET'&&['/','/index.html'].includes(route)){
   const end=res.end;res.end=function(chunk,...args){if(chunk&&String(chunk).includes('</head>'))chunk=String(chunk).replace('</head>','<script defer src="/connection-health.js"></script></head>');return end.call(this,chunk,...args);};
  }
  for(const handler of delegates)await handler.call(server,req,res);
 });
}
