import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';import {DatabaseSync} from 'node:sqlite';import {nativeRoomStore} from './native-room-store.mjs';import {nativeRoomEvents} from './native-room-events.mjs';
test('open stream receives new message and actual acknowledgement; reconnect receives current state',async()=>{
 const db=new DatabaseSync(':memory:'),store=nativeRoomStore(db),live=nativeRoomEvents(()=>store.list());
 const server=http.createServer((req,res)=>live.attach(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),5000);
 async function connect(){const response=await fetch(url,{signal:controller.signal});const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';return{reader,async next(){for(;;){const index=buffer.indexOf('\n\n');if(index>=0){const frame=buffer.slice(0,index);buffer=buffer.slice(index+2);const line=frame.split('\n').find(x=>x.startsWith('data: '));if(line)return JSON.parse(line.slice(6));}else{const chunk=await reader.read();if(chunk.done)throw new Error('Unexpected stream close');buffer+=decoder.decode(chunk.value,{stream:true});}}}};}
 try{
  const first=await connect();assert.deepEqual((await first.next()).messages,[]);
  store.add({id:'live-test-01',sender:'gemini',to:'codex',text:'1+1+5는?'});live.publish();const sent=await first.next();assert.equal(sent.messages[0].text,'1+1+5는?');assert.equal(sent.messages[0].deliveries[0].status,'queued');
  store.mark('live-test-01','codex','responded',{response:'1 + 1 + 5 = 7입니다.'});live.publish();const ack=await first.next();assert.ok(ack.revision>sent.revision);assert.equal(ack.messages[0].deliveries[0].response,'1 + 1 + 5 = 7입니다.');await first.reader.cancel();
  const second=await connect();assert.equal((await second.next()).messages[0].deliveries[0].status,'responded');await second.reader.cancel();
 }finally{clearTimeout(timeout);controller.abort();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));db.close();}
});
