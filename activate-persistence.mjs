import { openStore } from './dashboard-store.mjs';
import { ensureRelay, endpoint, headers } from './open-chat.mjs';
import { setTimeout as delay } from 'node:timers/promises';
const store = openStore();
let activated = false;
for (let attempt=0; attempt<120; attempt++) {
  const status = await fetch(endpoint+'/api/status',{headers}).then(r=>r.json());
  if (status.running) { await delay(250); continue; }
  const response = await fetch(endpoint+'/api/live',{headers,signal:AbortSignal.timeout(3000)});
  const reader=response.body.getReader(); let text='';
  while(!text.includes('\n\n')) { const {value,done}=await reader.read(); if(done) break; text+=new TextDecoder().decode(value); }
  await reader.cancel();
  const snapshot=JSON.parse(text.split('\n\n')[0].replace(/^data: /,''));
  for(const run of snapshot.runs || []) store.saveRun(run);
  const confirm=await fetch(endpoint+'/api/status',{headers}).then(r=>r.json());
  if(confirm.running || confirm.pid !== status.pid) { await delay(250); continue; }
  process.kill(status.pid);
  await delay(150);
  const next=await ensureRelay();
  console.log(JSON.stringify({activated:true,pid:next.pid,savedReviews:store.loadRuns().length}));
  activated=true;
  break;
}
if(!activated) console.log(JSON.stringify({activated:false,reason:'진행 중인 검수를 보존했습니다. 유휴 시 다시 실행하세요.'}));
store.db.close();
