import { randomUUID } from 'node:crypto';

export function dialogueStore(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS dialogues(id TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS shared_memory(key TEXT PRIMARY KEY, value TEXT NOT NULL, source TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);`);
  const save = thread => {
    thread.updatedAt = new Date().toISOString();
    db.prepare('INSERT INTO dialogues VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,updated_at=excluded.updated_at').run(thread.id,JSON.stringify(thread),thread.updatedAt);
    return thread;
  };
  const get = id => { const row=db.prepare('SELECT body FROM dialogues WHERE id=?').get(id); return row ? JSON.parse(row.body) : null; };
  function remember(key,value,source) {
    const current=db.prepare('SELECT * FROM shared_memory WHERE key=?').get(key);
    if(current?.value===value) return;
    db.prepare('INSERT INTO shared_memory VALUES(?,?,?,1,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,source=excluded.source,revision=shared_memory.revision+1,updated_at=excluded.updated_at').run(key,value,source,new Date().toISOString());
  }
  return {save,get,remember,
    memory:()=>db.prepare('SELECT * FROM shared_memory ORDER BY key').all(),
    list:()=>db.prepare('SELECT body FROM dialogues ORDER BY updated_at DESC').all().map(r=>JSON.parse(r.body)),
    create(topic) { return save({id:randomUUID(),title:topic.slice(0,90),goal:topic,status:'running',messages:[],evidence:[],agreements:{},openQuestions:[],nextAction:'상대가 이해한 내용부터 확인',createdAt:new Date().toISOString()}); },
    add(thread,role,text,extra={}) { thread.messages.push({id:randomUUID(),role,text,at:new Date().toISOString(),...extra}); save(thread); },
    recover() { for(const t of this.list()) if(t.status==='running') { t.status='interrupted'; t.nextAction='서버 재시작으로 중단됨. 이어서 대화하기를 눌러 확인'; t.speaker=null; save(t); } }
  };
}

export function assessAgreement(thread) {
  const replies=thread.messages.filter(m=>m.role==='gemini'||m.role==='codex');
  const last=replies.slice(-2);
  if(last.length!==2 || new Set(last.map(m=>m.role)).size!==2 || !last.every(m=>m.agreement===true && m.evidenceIds?.length)) return {verified:false,reason:'두 에이전트의 근거 확인·합의가 아직 끝나지 않았습니다.'};
  const evidence=new Map(thread.evidence.filter(e=>e.ok).map(e=>[e.id,e]));
  const required=(thread.requiredActions || []).map(action=>thread.evidence.find(e=>e.action===action&&e.ok&&(!thread.cycle||e.cycle===thread.cycle)));
  if(required.some(e=>!e) || !last.every(m=>required.every(e=>m.evidenceIds.includes(e.id)))) return {verified:false,reason:'요청 범위의 필수 실행 근거를 양쪽 모두 확인해야 합니다.'};
  if(!last.every(m=>m.evidenceIds.every(id=>evidence.has(id)))) return {verified:false,reason:'존재하지 않거나 실패한 실행 근거를 인용했습니다.'};
  if(last.some(m=>m.questions?.length)) return {verified:false,reason:'답하지 않은 질문이 있습니다.'};
  return {verified:true,reason:'양쪽이 실제 실행 근거를 확인하고 현재 범위에 합의했습니다.'};
}
