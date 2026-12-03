import {readFileSync} from 'node:fs';import {join} from 'node:path';import {probeCodex} from './connection-health.mjs';
export function installFixedChatStatus({server,root,send}){
 const delegates=server.listeners('request');server.removeAllListeners('request');let pending,cached=null,cachedAt=0;
 const check=()=>{
  if(cached&&Date.now()-cachedAt<20000)return Promise.resolve(cached);
  return pending??=(async()=>{
   const config=JSON.parse(readFileSync(join(root,'.openai/native-chat-bridge.json'),'utf8'));
   const codexPromise=probeCodex(root).then(result=>({...result,target:{id:config.codexThreadId,title:config.codexThreadTitle,mode:'fixed-chat'}}));
   let gemini={receiverReachable:false,target:{id:config.antigravityConversationId,mode:'fixed-chat'}};
   try{const {token}=JSON.parse(readFileSync(join(root,'.openai/native-room-connection.json'),'utf8'));const r=await fetch('http://127.0.0.1:43128/status',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(3000)});if(r.ok){const value=await r.json();gemini={receiverReachable:value.connected===true,target:{id:value.cascadeId||config.antigravityConversationId,mode:value.mode||'fixed-chat'}};}}catch{}
   const snapshot={codex:await codexPromise,gemini,checkedAt:new Date().toISOString()};
   cached=snapshot;cachedAt=Date.now();return snapshot;
  })().finally(()=>{pending=null;});
 };
 server.on('request',async(req,res)=>{
  if((req.url||'').split('?')[0]==='/api/connection-health'){
   if(req.method!=='GET'||req.headers.host!=='127.0.0.1:43127'||req.headers['x-review-room']!=='1'||(req.headers.origin&&req.headers.origin!=='http://127.0.0.1:43127'))return send(res,403,{error:'로컬 연결 확인 전용입니다.'});
   res.setHeader('Cache-Control','no-store');return send(res,200,await check());
  }
  for(const handler of delegates)await handler.call(server,req,res);
 });
}
