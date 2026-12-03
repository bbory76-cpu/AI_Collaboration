import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { openStore, roomDir } from './dashboard-store.mjs';
const store = openStore();
const source = readFileSync(join(roomDir,'dist/app.js'),'utf8').split('const messages =')[0];
const seed = runInNewContext(source + '\nJSON.stringify(DASHBOARD_DATA)', {location:{origin:'http://127.0.0.1:43127'}});
const data = JSON.parse(seed);
data.date = data.updatedAt.match(/\d{4}-\d{2}-\d{2}/)[0];
data.sourceLabel = '기존 Day 9 대시보드 수치·수정안 이전 (실측 시각과 지표 기간은 원문 참조)';
const file = join(homedir(),'.connect-ai-marketer/out/day9_dashboard.json');
if (!existsSync(file)) writeFileSync(file,JSON.stringify(data,null,2));
store.syncSources();
// Copy the real in-memory review snapshot before restarting the old server.
try {
  const response = await fetch('http://127.0.0.1:43127/api/live',{headers:{'X-Review-Room':'1'},signal:AbortSignal.timeout(4000)});
  const reader = response.body.getReader();
  let text = '';
  while (!text.includes('\n\n')) { const {value,done} = await reader.read(); if(done) break; text += new TextDecoder().decode(value); }
  await reader.cancel();
  const event = JSON.parse(text.split('\n\n')[0].replace(/^data: /,''));
  for (const run of event.runs || []) store.saveRun(run);
  console.log('실제 검수 기록 이전:', event.runs?.length || 0);
} catch(error) { console.log('검수 이전:',error.message); }
console.log('SQLite 기록:',store.dates());
store.db.close();
