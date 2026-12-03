import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {dialogueStore,assessAgreement} from './dialogue-store.mjs';
import {conductDialogue} from './dialogue-workflow.mjs';
import {parseReply} from './dialogue-agents.mjs';

const setup=()=>{const file=join(mkdtempSync(join(tmpdir(),'dialogue-test-')),'room.sqlite');const db=new DatabaseSync(file);return {file,db,store:dialogueStore(db)};};
const response=(fields={})=>({message:'상대에게 실제 확인 범위를 설명합니다.',understood:'사전 점검과 라이브 조사를 구분합니다.',questions:[],evidenceIds:[],agreement:false,proposedNext:'라이브 조사는 별도 진행',...fields});

test('a receipt acknowledgement cannot become verified without required evidence',()=>{
 const thread={evidence:[],requiredActions:['last30days-preflight'],messages:[{role:'codex',agreement:true,evidenceIds:['missing']},{role:'gemini',agreement:true,evidenceIds:['missing']}]};
 assert.equal(assessAgreement(thread).verified,false);
 thread.evidence=[{id:'missing',action:'room-memory-check',ok:true}];
 assert.equal(assessAgreement(thread).verified,false);
 thread.evidence.push({id:'probe',action:'last30days-preflight',ok:true});
 thread.messages.forEach(m=>m.evidenceIds.push('probe'));
 assert.equal(assessAgreement(thread).verified,true);
 thread.messages[1].questions=['아직 답하지 않은 질문'];assert.equal(assessAgreement(thread).verified,false);
  thread.messages[1].questions=[];thread.cycle='new-cycle';assert.equal(assessAgreement(thread).verified,false,'이전 실행 근거를 새 실행으로 인정하지 않음');
});
test('both agents receive previous questions and shared memory, and verified evidence gates durable agreement',async()=>{
 const {db,store}=setup();store.remember('user:updates','자동 업데이트 금지','user');
 const thread=store.create('last30days 설치 확인');thread.requiredActions=['last30days-preflight','room-memory-check'];
 store.add(thread,'user','서로 확인해주세요.');
 let calls=0;
 const seen=[];
 const agent=async(role,ctx)=>{
  seen.push({role,ctx:structuredClone(ctx)});calls++;
  if(calls===1)return response({action:'last30days-preflight',questions:['무엇이 아직 검증되지 않았나요?']});
  if(calls===2)return response({action:'room-memory-check',message:'질문에 답해요. 라이브 조사는 미검증이에요.'});
  return response({agreement:true,evidenceIds:ctx.evidence.map(e=>e.id)});
 };
 await conductDialogue(thread,store,{agent,probe:async action=>({id:action,action,ok:true,scope:action}),maxTurns:6});
 assert.equal(thread.status,'verified');assert.equal(calls,4);
 assert.ok(seen[1].ctx.history.some(m=>m.questions?.includes('무엇이 아직 검증되지 않았나요?')));
 assert.equal(seen[0].ctx.sharedMemory[0].value,'자동 업데이트 금지');
 assert.ok(store.memory().some(m=>m.key==='dialogue:'+thread.id));db.close();
});
test('errors are retained and server restarts preserve history but never silently complete running work',async()=>{
 const {db,store,file}=setup();const t=store.create('대화');
 await conductDialogue(t,store,{agent:async()=>{throw new Error('실제 에이전트 연결 실패');}});
 assert.equal(store.get(t.id).status,'error');assert.equal(store.memory().length,0);
 const active=store.create('중단 시험');store.add(active,'user','기억해야 하는 질문');db.close();
 const next=new DatabaseSync(file);const restored=dialogueStore(next);restored.recover();
 assert.equal(restored.get(active.id).status,'interrupted');assert.equal(restored.get(active.id).messages[0].text,'기억해야 하는 질문');next.close();
});
test('only an actual agent response envelope is accepted',()=>{
 assert.throws(()=>parseReply('{"response":"okay"}','gemini'));
 const raw=JSON.stringify({conversation_id:'real-session',response:JSON.stringify(response())});
 assert.equal(parseReply(raw,'gemini').sessionId,'real-session');
});
