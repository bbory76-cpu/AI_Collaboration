import {readFileSync} from 'node:fs';import {dirname,join,resolve} from 'node:path';import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));const {token}=JSON.parse(readFileSync(join(root,'.openai/native-room-connection.json'),'utf8'));const [command,...args]=process.argv.slice(2);
let endpoint='/messages',method='GET',body;
if(command==='send'){body=JSON.parse(readFileSync(resolve(args[0]),'utf8').replace(/^\uFEFF/,''));method='POST';}
else if(command==='say'){const [sender,to,...words]=args;body={sender,to,text:words.join(' ')};method='POST';}
else if(command==='ack'){const [id,recipient,...words]=args;body={id,recipient,response:words.join(' ')};method='POST';endpoint='/ack';}
else if(command!=='list')throw new Error('사용법: room-client.mjs send 원문.json | say gemini codex 전달본문 | ack 메시지ID codex 실제답변 | list');
const result=await fetch('http://127.0.0.1:43127/api/native-room'+endpoint,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const data=await result.json();if(!result.ok)throw new Error(data.error);console.log(JSON.stringify(data));
