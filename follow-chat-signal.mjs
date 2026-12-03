import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import targets from './chat-targets.cjs';

export async function signalCurrentCodex(root,prompt,{probe=false}={}){
 // Snapshot once: opening another chat while this send is in progress cannot redirect it.
 const target=targets.resolveCodexTarget();
 const transport=JSON.parse(readFileSync(join(root,'.openai/codex-app-transport.json'),'utf8'));
 const child=spawn(process.execPath,[transport.serverPath],{windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,CODEX_APP_TOOLS_PIPE_PATH:process.env.CODEX_APP_TOOLS_PIPE_PATH||transport.pipePath}});
 const lines=createInterface({input:child.stdout});let nextId=0;const pending=new Map();
 child.stderr.resume();
 function fail(error){for(const task of pending.values()){clearTimeout(task.timer);task.reject(error);}pending.clear();}
 child.on('error',fail);child.stdin.on('error',fail);child.on('exit',()=>fail(Error('코덱스 앱 연결 종료 · 메시지 수신 미확인')));
 lines.on('line',line=>{let value;try{value=JSON.parse(line);}catch{return;}const task=pending.get(value.id);if(!task)return;pending.delete(value.id);clearTimeout(task.timer);value.error?task.reject(Error(value.error.message)):task.resolve(value.result);});
 const request=(method,params)=>new Promise((resolve,reject)=>{const id=++nextId,timer=setTimeout(()=>{pending.delete(id);reject(Error('코덱스 앱 수신 여부 불확실: 전송 시간 초과'));},probe?4000:25000);pending.set(id,{resolve,reject,timer});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');});
 try{
  await request('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'dashboard-follow-user-chat',version:'1.0'}});
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  const name=probe?'read_thread':'send_message_to_thread';
  const args=probe?{threadId:target.id,hostId:target.hostId,includeTurns:false}:{threadId:target.id,hostId:target.hostId,prompt:prompt+'\n수신 기록 도구의 절대 경로: '+join(root,'room-client.mjs')};
  const result=await request('tools/call',{name,arguments:args,_meta:{'openai/threadId':target.id}});
  if(result.isError)throw Error('코덱스 대상 채팅 전송 실패: '+JSON.stringify(result.content));
  return {result,target};
 }finally{lines.close();child.kill();}
}
