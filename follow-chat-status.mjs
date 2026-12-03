import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {signalCurrentCodex} from './follow-chat-signal.mjs';

export function installFollowingStatus({server,root,send}){
 const delegates=server.listeners('request');server.removeAllListeners('request');let pending;
 const check=()=>pending??=(async()=>{
  const codexPromise=signalCurrentCodex(root,null,{probe:true}).then(({target})=>({reachable:true,target})).catch(()=>({reachable:false}));
  let gemini={receiverReachable:false};
  try{
   const {token}=JSON.parse(readFileSync(join(root,'.openai/native-room-connection.json'),'utf8'));
   const r=await fetch('http://127.0.0.1:43128/status',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(3000)});
   if(r.ok){const info=await r.json();gemini={receiverReachable:info.connected===true,target:{id:info.cascadeId,mode:info.mode||'fixed-chat'}};}
  }catch{}
  return {codex:await codexPromise,gemini,checkedAt:new Date().toISOString()};
 })().finally(()=>{pending=null;});
 server.on('request',async(req,res)=>{
  if((req.url||'').split('?')[0]==='/api/connection-health'){
   const local=req.headers.host==='127.0.0.1:43127'&&(!req.headers.origin||req.headers.origin==='http://127.0.0.1:43127');
   if(!local||req.method!=='GET'||req.headers['x-review-room']!=='1')return send(res,403,{error:'로컬 연결 확인 전용입니다.'});
   res.setHeader('Cache-Control','no-store');return send(res,200,await check());
  }
  for(const handler of delegates)await handler.call(server,req,res);
 });
}
