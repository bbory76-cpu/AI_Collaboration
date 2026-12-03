import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {dialogueStore} from './dialogue-store.mjs';
import {answerAndReport} from './direct-report.mjs';
function fixture(){const db=new DatabaseSync(':memory:');const store=dialogueStore(db);const thread=store.create('질문과 직접 보고');store.add(thread,'codex','1+1은 얼마야?',{to:'gemini'});return{db,store,thread};}
test('Gemini answers Codex and then reports to master using the same real-session envelope',async()=>{
 const {db,store,thread}=fixture();let calls=0;
 await answerAndReport(thread,store,{ask:async(prompt,cwd,id)=>{calls++;if(calls===2){assert.equal(id,'session-a');assert.ok(prompt.includes('실제로 보낸 답변: 2입니다.'));}return{text:calls===1?'2입니다.':'마스터님, 코덱스에게 2라고 대답했습니다.',sessionId:'session-a',provenance:{source:'test-only'}};}});
 assert.equal(thread.status,'reported');assert.equal(calls,2);
 assert.deepEqual(thread.messages.map(m=>[m.role,m.to]),[['codex','gemini'],['gemini','codex'],['gemini','master']]);
 assert.equal(thread.messages[2].reportOf,thread.messages[1].id);db.close();
});
test('a different conversation or missing report never produces a fabricated master report',async()=>{
 const {db,store,thread}=fixture();let calls=0;
 await answerAndReport(thread,store,{ask:async()=>({text:'실제 답변',sessionId:++calls===1?'a':'b'})});
 assert.equal(thread.status,'error');assert.equal(thread.messages.some(m=>m.to==='master'),false);db.close();
});
