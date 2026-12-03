import {readFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {callAgent,runProcess} from './dialogue-agents.mjs';
import {assessAgreement} from './dialogue-store.mjs';

export async function executeProbe(action,store) {
  const base={id:randomUUID(),action,at:new Date().toISOString()};
  if(action==='room-memory-check') {
    const memory=store.memory();
    return {...base,ok:true,scope:'SQLite의 공유 기억 실제 재조회',data:memory,limitation:'다른 앱의 개인 대화나 모델 내부 기억까지 동기화한 것은 아닙니다.'};
  }
  if(action!=='last30days-preflight') throw new Error('허용되지 않은 실행 요청입니다.');
  const skill=join(homedir(),'.gemini/config/skills/last30days');
  const root=await readFile(join(skill,'SKILL.md'),'utf8');
  const runtime=await readFile(join(skill,'references/runtime.md'),'utf8');
  if(!runtime.includes('Runtime Preflight')) throw new Error('실행 지침을 읽지 못했습니다.');
  const python=process.env.AI_REVIEW_PYTHON||'python';
  const version=await runProcess(python,['-I','-c','import sys; print(sys.version.split()[0]); raise SystemExit(0 if sys.version_info >= (3,12) else 1)'],{timeout:10000});
  if(version.code!==0) throw new Error('Python 버전 요구사항에 맞지 않습니다.');
  const result=await runProcess(python,[join(skill,'scripts/last30days.py'),'--preflight'],{cwd:skill,timeout:30000});
  return {...base,ok:result.code===0,scope:'설치 파일·버전·Python·엔진 사전 점검',
    data:{skillDir:skill,version:root.match(/^version:\s*"?([^"\r\n]+)/m)?.[1],sha256:createHash('sha256').update(root).digest('hex'),pythonVersion:version.stdout.trim(),command:[python,join(skill,'scripts/last30days.py'),'--preflight'],exitCode:result.code,stdout:result.stdout,stderr:result.stderr,readDocuments:[{path:join(skill,'SKILL.md'),sha256:createHash('sha256').update(root).digest('hex')},{path:join(skill,'references/runtime.md'),sha256:createHash('sha256').update(runtime).digest('hex')}]},
    limitation:'주제 조사·로그인 세션·유료 API·자동 업데이트는 실행하지 않았습니다. 플랫폼 실제 수집은 아직 검증하지 않았습니다.'};
}

export async function conductDialogue(thread,store,{cwd,agent=callAgent,probe=executeProbe,maxTurns=6,onChange=()=>{}}={}) {
  const persist=()=>{store.save(thread);onChange(thread);};
  thread.status='running'; thread.agreements={}; thread.cycle=randomUUID(); persist();
  try {
    for(let turn=0;turn<maxTurns;turn++) {
      const role=turn%2===0?'codex':'gemini';
      thread.speaker=role;thread.phase=turn<2?'서로 이해한 내용 확인':'질문·실행 근거 대조';persist();
      const context={goal:thread.goal,request:thread.messages.findLast(m=>m.role==='user')?.text,cycle:thread.cycle,phase:thread.phase,history:thread.messages.slice(-20),sharedMemory:store.memory(),evidence:thread.evidence,requiredActions:thread.requiredActions,openQuestions:thread.openQuestions,turn:turn+1,remainingTurns:maxTurns-turn};
      const reply=await agent(role,context,{cwd});
      const referenced=new Set(thread.evidence.map(e=>e.id));
      if(reply.evidenceIds.some(id=>!referenced.has(id))) {reply.agreement=false;reply.questions.push('없는 근거 ID를 인용했습니다. 실제 근거를 다시 확인해 주세요.');}
      if(turn<2) reply.agreement=false;
      store.add(thread,role,reply.message,{understood:reply.understood,questions:reply.questions,evidenceIds:reply.evidenceIds,agreement:reply.agreement,provenance:reply.provenance,memoryProposal:reply.memoryProposal});
      thread.openQuestions=reply.questions;thread.nextAction=reply.proposedNext || '상대의 질문에 답변';thread.agreements[role]=reply.agreement;
      if(reply.action) {
        if(!['last30days-preflight','room-memory-check'].includes(reply.action)) throw new Error('허용 범위를 벗어난 실행은 보류했습니다: '+reply.action);
        if(!thread.evidence.some(e=>e.action===reply.action&&e.cycle===thread.cycle)) {
          thread.speaker='tool';persist();
          const evidence=await probe(reply.action,store);evidence.cycle=thread.cycle;thread.evidence.push(evidence);
          store.add(thread,'tool',`${evidence.scope}: ${evidence.ok?'점검 통과':'점검 실패'}\n${evidence.limitation}`,{evidenceId:evidence.id});
        }
      }
      persist();
      const assessment=assessAgreement(thread);
      if(assessment.verified && turn>=3) {
        thread.status='verified';thread.phase='현재 범위 검증·상호 합의';thread.speaker=null;
        thread.nextAction=reply.proposedNext || '사용자와 다음 실행 범위 확인';
        const last=thread.messages.filter(m=>m.role==='gemini'||m.role==='codex').slice(-2);
        store.remember('dialogue:'+thread.id,JSON.stringify({goal:thread.goal,confirmedScope:thread.evidence.filter(e=>e.ok).map(e=>e.scope),codex:last.find(m=>m.role==='codex')?.understood,gemini:last.find(m=>m.role==='gemini')?.understood,nextAction:thread.nextAction}),thread.id);
        store.add(thread,'system','양쪽이 실행 근거를 대조했습니다. 이 대화에서 확인한 범위만 공유 기억에 저장했습니다.\n다음 행동: '+thread.nextAction);
        persist();return thread;
      }
    }
    thread.status=thread.evidence.length?'needs-clarification':'unverified';thread.phase='미해결 질문·실행 검증 보류';thread.speaker=null;
    store.add(thread,'system','말로 동의했더라도 두 에이전트의 근거 대조가 끝나지 않아 완료 처리하지 않았습니다. 사용자 답변 또는 추가 대화가 필요합니다.');
  } catch(error) {
    thread.status='error';thread.speaker=null;thread.error=error.message;
    store.add(thread,'system','대화가 중단됐습니다. 확인되지 않은 내용을 완료로 처리하지 않았습니다.\n'+error.message);
  }
  persist();return thread;
}
