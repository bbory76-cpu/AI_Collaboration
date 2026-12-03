import {readFileSync} from 'node:fs';import {spawn} from 'node:child_process';import {createInterface} from 'node:readline';import {join} from 'node:path';
export async function signalCodex(root,prompt){
 const config=JSON.parse(readFileSync(join(root,'.openai/native-chat-bridge.json'),'utf8'));const transport=JSON.parse(readFileSync(join(root,'.openai/codex-app-transport.json'),'utf8'));
 const child=spawn(process.execPath,[transport.serverPath],{windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,CODEX_APP_TOOLS_PIPE_PATH:process.env.CODEX_APP_TOOLS_PIPE_PATH||transport.pipePath}});
 const lines=createInterface({input:child.stdout});let nextId=0;const pending=new Map();let stderr='';child.stderr.on('data',x=>{stderr=(stderr+x).slice(-1000);});
 function fail(error){for(const task of pending.values()){clearTimeout(task.timer);task.reject(error);}pending.clear();}
 child.on('error',fail);child.on('exit',()=>fail(new Error('Codex 앱 연결 종료 '+stderr)));
 lines.on('line',line=>{let message;try{message=JSON.parse(line);}catch{return;}const task=pending.get(message.id);if(task){pending.delete(message.id);clearTimeout(task.timer);message.error?task.reject(new Error(message.error.message)):task.resolve(message.result);}});
 const request=(method,params)=>new Promise((resolve,reject)=>{const id=++nextId,timer=setTimeout(()=>{pending.delete(id);reject(new Error('앱 수신 여부 불확실: 전송 시간 초과'));},25000);pending.set(id,{resolve,reject,timer});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');});
 try{
  await request('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'local-dashboard-native-room',version:'1.0.0'}});child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  const result=await request('tools/call',{name:'send_message_to_thread',arguments:{threadId:config.codexThreadId,prompt},_meta:{'openai/threadId':config.codexThreadId}});if(result.isError)throw new Error(JSON.stringify(result.content));return result;
 }finally{lines.close();child.kill();}
}

// Follow the user's latest directly used chat. Original fixed-chat sender retained above.
const {signalCurrentCodex}=await import('./follow-chat-signal.mjs');
signalCodex=signalCurrentCodex;

// User-requested rollback to the original fixed-chat delivery.
const {signalCodex:restoredFixedCodex}=await import('./codex-room-signal-fixed.mjs');
signalCodex=restoredFixedCodex;
