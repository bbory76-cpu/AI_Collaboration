import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {endpoint,headers,ensureRelay} from './open-chat.mjs';
const input=JSON.parse(await readFile(process.argv[2],'utf8'));await ensureRelay();
const r=await fetch(endpoint+'/api/agent-messages',{method:'POST',headers,body:JSON.stringify({message:input.message})});
let t=await r.json();if(!r.ok)throw new Error(t.error);
console.error('직접 문답·보고 ID '+t.id);let shown=0;
while(t.status==='running'){
 if(t.messages.length>shown){for(const m of t.messages.slice(shown))console.error(m.role+' → '+(m.to||'방')+': '+m.text);shown=t.messages.length;}
 await delay(500);t=await fetch(endpoint+'/api/dialogues/'+t.id,{headers}).then(r=>r.json());
}
console.log(JSON.stringify(t,null,2));if(t.status!=='reported')process.exitCode=2;
