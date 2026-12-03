import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {endpoint,headers,ensureRelay} from './open-chat.mjs';
const inputFile=process.argv[2];
if(!inputFile)throw new Error('사용법: node submit-dialogue.mjs 요청.json (message, 선택 threadId)');
const body=JSON.parse((await readFile(inputFile,'utf8')).replace(/^\uFEFF/,''));
await ensureRelay();
const route=body.threadId?'/api/dialogues/'+encodeURIComponent(body.threadId)+'/messages':'/api/dialogues';
const response=await fetch(endpoint+route,{method:'POST',headers,body:JSON.stringify({message:body.message})});
let thread=await response.json();if(!response.ok)throw new Error(thread.error);
console.error('공동 대화 ID '+thread.id+' · '+endpoint+'/#shared-dialogue');
const deadline=Date.now()+12*60*1000;
while(thread.status==='running') {
 if(Date.now()>deadline)throw new Error('대화는 방에서 계속 진행 중입니다. 완료로 보고하지 않았습니다.');
 await delay(2000);thread=await fetch(endpoint+'/api/dialogues/'+thread.id,{headers}).then(r=>r.json());
}
console.log(JSON.stringify(thread,null,2));
if(thread.status!=='verified')process.exitCode=2;
