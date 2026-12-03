import {join} from 'node:path';
import {homedir,tmpdir} from 'node:os';
import {mkdtemp} from 'node:fs/promises';
import {runProcess} from './dialogue-agents.mjs';
import {dialogueStore} from './dialogue-store.mjs';

async function geminiText(prompt,cwd,conversationId) {
  const args=['--model',process.env.DIALOGUE_GEMINI_MODEL||'Gemini 4 Neon (Low)','--mode','plan','--disable-slash-commands','--print-timeout','70s','--output-format','json'];
  if(conversationId)args.push('--conversation',conversationId);
  args.push('--print',prompt);
  const result=await runProcess(process.env.REVIEW_GEMINI_BIN||join(homedir(),'.gemini/bin/agy.exe'),args,{cwd,timeout:80000});
  if(result.code!==0)throw new Error('제미나이 실제 응답 실패');
  const envelope=result.stdout.split(/\r?\n/).flatMap(line=>{try{return[JSON.parse(line)];}catch{return[];}}).findLast(e=>typeof e.response==='string');
  if(!envelope?.response?.trim()||!envelope.conversation_id)throw new Error('제미나이 답변 또는 대화 ID를 받지 못했습니다.');
  return {text:envelope.response.trim(),sessionId:envelope.conversation_id,provenance:{source:'actual-gemini-process',agent:'gemini',exitCode:0,sessionId:envelope.conversation_id,receivedAt:new Date().toISOString()}};
}

export async function answerAndReport(thread,store,{cwd,ask=geminiText}={}) {
  try {
    thread.phase='제미나이가 코덱스의 질문을 읽는 중';thread.speaker='gemini';store.save(thread);
    const question=thread.messages[0].text;
    const answer=await ask('당신은 제미나이입니다. 코덱스가 다음 질문을 보냈습니다. 코덱스에게 직접 답해주세요. 도구·파일·게시·설정 변경은 하지 마세요. 지금은 답변만 한국어로 짧게 쓰고, 마스터에게 보고하는 일은 다음 메시지에서 합니다.\n코덱스의 질문: '+question,cwd);
    store.add(thread,'gemini',answer.text,{to:'codex',provenance:answer.provenance});
    thread.phase='제미나이가 마스터에게 직접 보고하는 중';store.save(thread);
    const report=await ask('이제 마스터(사용자)에게 직접 보고하세요. 방금 같은 대화에서 코덱스의 질문에 답했습니다. 실제로 보낸 답을 그대로 인용하고, "마스터님, 코덱스에게 ...라고 대답했습니다"라는 자연스러운 한국어 한 문장으로 보고하세요. 새로운 작업·도구 실행·검증 완료 주장은 하지 마세요.\n코덱스 질문: '+question+'\n실제로 보낸 답변: '+answer.text,cwd,answer.sessionId);
    if(report.sessionId!==answer.sessionId)throw new Error('동일 제미나이 대화의 보고인지 확인하지 못했습니다.');
    store.add(thread,'gemini',report.text,{to:'master',reportOf:thread.messages.at(-1).id,provenance:report.provenance});
    thread.status='reported';thread.phase='제미나이가 마스터에게 직접 보고했습니다';thread.speaker=null;thread.nextAction='마스터의 다음 말씀 기다리는 중';
    store.save(thread);return thread;
  }catch(error){thread.status='error';thread.speaker=null;thread.error=error.message;store.add(thread,'system','직접 보고 흐름을 완료하지 못했습니다. '+error.message);store.save(thread);return thread;}
}

export async function installDirectReport({server,db,send,isBusy,lock,unlock}) {
 const store=dialogueStore(db);const cwd=await mkdtemp(join(tmpdir(),'direct-report-'));let active=null;
 const delegates=server.listeners('request');server.removeAllListeners('request');
 server.on('request',async(req,res)=>{
  try {
   const route=(req.url||'/').split('?')[0];
   const allowed=req.headers.host==='127.0.0.1:43127'&&(!req.headers.origin||req.headers.origin==='http://127.0.0.1:43127')&&req.headers['x-review-room']==='1';
   if(route==='/api/dialogues'&&req.method==='GET'&&allowed&&active)return send(res,200,{threads:store.list(),memory:store.memory(),active});
   if(route==='/api/agent-messages') {
    if(!allowed||req.method!=='POST'||req.headers.origin!=='http://127.0.0.1:43127')return send(res,403,{error:'로컬 공동 작업 방에서 요청하세요.'});
    if(isBusy())return send(res,409,{error:'진행 중인 응답이 끝나면 보내주세요.'});
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>20000)return send(res,413,{error:'메시지가 너무 깁니다.'});chunks.push(chunk);}
    let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(res,400,{error:'메시지 형식 오류'});}
    if(typeof input.message!=='string'||!input.message.trim()||input.message.length>6000)return send(res,400,{error:'질문을 입력하세요.'});
    const thread=store.create('코덱스 질문 → 제미나이 답변 → 마스터 보고');thread.type='direct-report';thread.requiredActions=[];
    store.add(thread,'codex',input.message.trim(),{to:'gemini',provenance:{source:'codex-local-submission',receivedAt:new Date().toISOString()}});
    active=thread.id;lock();send(res,202,thread);
    void answerAndReport(thread,store,{cwd}).finally(()=>{active=null;unlock();}).catch(console.error);return;
   }
   for(const handler of delegates)await handler.call(server,req,res);
  }catch(error){if(!res.headersSent)send(res,500,{error:'직접 보고 연결 오류'});else if(!res.writableEnded)res.end();}
 });
}
