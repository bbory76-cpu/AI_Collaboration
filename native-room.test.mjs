import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {nativeRoomStore} from './native-room-store.mjs';
test('broadcast preserves exact original, deduplicates, and tracks recipients independently',()=>{
 const db=new DatabaseSync(':memory:'),store=nativeRoomStore(db);const input={id:'broadcast-01',sender:'master',to:'both',text:'둘 다 알았지?\n원문 ~~ "그대로"'};
 const result=store.add(input);assert.equal(result.message.text,input.text);assert.equal(result.message.deliveries.length,2);assert.equal(store.add(input).duplicate,true);assert.equal(store.list().length,1);
 assert.throws(()=>store.add({...input,text:'변경된 원문'}));store.mark(input.id,'gemini','signalled');assert.equal(store.get(input.id).deliveries.find(x=>x.recipient==='codex').status,'queued');
 store.mark(input.id,'gemini','responded',{response:'보스의 명령 받았습니다.'});store.mark(input.id,'gemini','signalled');assert.equal(store.get(input.id).deliveries.find(x=>x.recipient==='gemini').status,'responded');
 assert.throws(()=>store.mark(input.id,'stranger','responded',{response:'가짜'}));db.close();
});
test('invalid destinations and spoofed sender names are rejected without storing',()=>{
 const db=new DatabaseSync(':memory:'),store=nativeRoomStore(db);for(const input of [{sender:'system',to:'gemini',text:'x'},{sender:'master',to:'remote',text:'x'},{sender:'master',to:'codex',text:'   '}])assert.throws(()=>store.add(input));assert.equal(store.list().length,0);db.close();
});
