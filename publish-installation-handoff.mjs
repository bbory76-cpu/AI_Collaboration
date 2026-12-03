import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {openStore,roomDir} from './dashboard-store.mjs';
const store=openStore();
const ack=JSON.parse(readFileSync(join(roomDir,'.openai/gemini-last30days-acknowledgement.json'),'utf8'));
if(ack.status!=='SUCCESS' || !ack.conversation_id || !ack.response) throw new Error('제미나이 실제 확인 답변이 없습니다.');
const message=readFileSync(join(roomDir,'.openai/gemini-last30days-message.txt'),'utf8');
const timestamp=new Date().toISOString();
const run={
 id:'installation-handoff-last30days-20261202',type:'handoff',channel:'도구 설치 인계 · 코덱스 → 제미나이',
 title:'last30days 4.8.1 설치 및 다음 소재 조사 적용',state:'complete',speaker:null,scores:[],
 messages:[
  {role:'codex',turn:'설치 완료 · 인계 전달',text:message,createdAt:timestamp},
  {role:'gemini',turn:'수신 확인 · 실제 제미나이 답변',text:ack.response.replace(/\[([^\]]+)\]\(file:\/\/\/[^)]+\)/g,'$1').replaceAll('\\n','\n').trim(),createdAt:timestamp}
 ],
 decision:{kind:'acknowledged',label:'제미나이 수신 확인',reason:'인계 문서를 확인하고 다음 소재 조사 적용 방식을 실제 제미나이 응답으로 확인했습니다. 이 기록은 설치 인계이며 콘텐츠 게시 승인이 아닙니다.'},
 provenance:{source:'Gemini CLI',conversationId:ack.conversation_id,status:ack.status,originalResponseFile:'.openai/gemini-last30days-acknowledgement.json',publishedAt:timestamp}
};
store.saveRun(run);
console.log(JSON.stringify({id:run.id,messages:run.messages.length,geminiStatus:ack.status}));
store.db.close();
