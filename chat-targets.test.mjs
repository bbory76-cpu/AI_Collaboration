import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve,sep} from 'node:path';import {DatabaseSync} from 'node:sqlite';
import targets from './chat-targets.cjs';import receiver from './antigravity-receiver-follow-chat.cjs';
function fixture(t){const root=mkdtempSync(join(tmpdir(),'room-routing-'));t.after(()=>{assert.ok(resolve(root).startsWith(resolve(tmpdir())+sep));rmSync(root,{recursive:true,force:true});});return root;}
test('Codex follows new human-input chats, not AI/background updates; no stale cache',t=>{
 const home=fixture(t),dir=join(home,'.codex');mkdirSync(dir);
 writeFileSync(join(dir,'.codex-global-state.json'),JSON.stringify({'electron-renderer-content-owner':'owner'}));
 const db=new DatabaseSync(join(dir,'.codex-global-state.sqlite'));db.exec('CREATE TABLE settings(scope TEXT,key TEXT,value TEXT)');
 const state=new DatabaseSync(join(dir,'state_5.sqlite'));state.exec('CREATE TABLE threads(id TEXT,title TEXT,archived INTEGER,updated_at INTEGER)');
 state.prepare('INSERT INTO threads VALUES(?,?,0,?)').run('old-chat','Old',999999);state.prepare('INSERT INTO threads VALUES(?,?,0,?)').run('new-chat','New',1);
 const activity=(oldTime,newTime)=>{db.exec('DELETE FROM settings');db.prepare('INSERT INTO settings VALUES(?,?,?)').run('electron-owner-atoms:owner','thread-user-activity-times-v1',JSON.stringify({'["local","old-chat"]':oldTime,'["local","new-chat"]':newTime}));};
 try{
  activity(1000,2000);assert.equal(targets.resolveCodexTarget({home}).id,'new-chat');
  activity(3000,2000);assert.equal(targets.resolveCodexTarget({home}).id,'old-chat');
  state.exec("UPDATE threads SET archived=1 WHERE id='old-chat'");assert.throws(()=>targets.resolveCodexTarget({home}),/보관/);
  activity(2000,2000);assert.throws(()=>targets.resolveCodexTarget({home}),/하나로/);
 }finally{db.close();state.close();}
});
test('Antigravity follows selected chat and fails closed when no chat is known',async t=>{
 const file=join(fixture(t),'state.vscdb'),db=new DatabaseSync(file);db.exec('CREATE TABLE ItemTable(key TEXT PRIMARY KEY,value TEXT)');
 const set=id=>db.prepare('INSERT OR REPLACE INTO ItemTable VALUES(?,?)').run('google.google-antigravity',JSON.stringify({lastConversationId:id}));
 try{set('11111111-1111-1111-1111-111111111111');assert.equal((await targets.resolveAntigravityTarget(file)).id,'11111111-1111-1111-1111-111111111111');set('22222222-2222-2222-2222-222222222222');assert.equal((await targets.resolveAntigravityTarget(file)).id,'22222222-2222-2222-2222-222222222222');set(null);await assert.rejects(targets.resolveAntigravityTarget(file),/確認|확인/);}finally{db.close();}
});
test('Antigravity pins each in-flight response to its send-time conversation',async t=>{
 const root=fixture(t);mkdirSync(join(root,'.openai'));writeFileSync(join(root,'.openai/native-chat-bridge.json'),JSON.stringify({antigravityConversationId:'legacy'}));writeFileSync(join(root,'.openai/native-room-connection.json'),JSON.stringify({token:'fixture-token'}));
 let active='chat-A',release,reportDone;const gate=new Promise(r=>release=r),reported=new Promise(r=>reportDone=r),reads=[],sent=[];
 const rpc={getConversationMetadata:async()=>({numSteps:1}),getCascadeTrajectorySteps:async({cascadeId,stepOffset})=>{if(stepOffset===0)return {steps:[{step:{case:'userInput',value:{userConfig:{model:'fixture'},clientType:1}}}]};reads.push(cascadeId);await gate;return {steps:[{step:{case:'userInput',value:{items:'[실제 공동 대화방 전달 · 메시지 ID routing-test-01]'}}},{status:3,step:{case:'plannerResponse',value:{response:'A reply'}}}]};},sendUserCascadeMessage:async value=>sent.push(value.cascadeId)};
 const instance=await receiver.start({root,rpc,output:{appendLine(){}},port:0,targetResolver:async()=>({id:active,mode:'last-opened-chat'}),reporter:async(endpoint,body)=>reportDone({endpoint,body})});
 t.after(()=>instance.stop());
 const r=await fetch('http://127.0.0.1:'+instance.port+'/deliver',{method:'POST',headers:{Authorization:'Bearer fixture-token','Content-Type':'application/json'},body:JSON.stringify({id:'routing-test-01',text:'test'})});assert.equal(r.status,202);active='chat-B';release();
 const result=await reported;assert.deepEqual(sent,['chat-A']);assert.deepEqual(reads,['chat-A']);assert.equal(result.body.response,'A reply');
 const state=JSON.parse((await import('node:fs')).readFileSync(join(root,'.openai/native-room-receiver-state.json'),'utf8'));assert.equal(state['routing-test-01'].cascadeId,'chat-A');
});
