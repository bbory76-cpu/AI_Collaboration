import {createHash,randomUUID} from 'node:crypto';
export function nativeRoomStore(db){
 db.exec(`CREATE TABLE IF NOT EXISTS native_room_messages(id TEXT PRIMARY KEY,sender TEXT NOT NULL,recipients TEXT NOT NULL,text TEXT NOT NULL,reply_to TEXT,created_at TEXT NOT NULL,hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS native_room_deliveries(message_id TEXT NOT NULL,recipient TEXT NOT NULL,status TEXT NOT NULL,response TEXT,error TEXT,updated_at TEXT NOT NULL,PRIMARY KEY(message_id,recipient));`);
 function get(id){const row=db.prepare('SELECT * FROM native_room_messages WHERE id=?').get(id);return row?{...row,recipients:JSON.parse(row.recipients),deliveries:db.prepare('SELECT * FROM native_room_deliveries WHERE message_id=?').all(id)}:null;}
 function add(input){
  const id=input.id||randomUUID(),sender=input.sender,recipients=[...new Set(input.to==='both'?['codex','gemini']:Array.isArray(input.to)?input.to:[input.to])].sort();
  if(!/^[\w-]{4,100}$/.test(id)||!['master','codex','gemini'].includes(sender)||!recipients.length||recipients.some(x=>!['codex','gemini'].includes(x))||typeof input.text!=='string'||!input.text.trim()||input.text.length>10000)throw new Error('발신자·수신자·메시지 원문을 확인하세요.');
  const hash=createHash('sha256').update(JSON.stringify({sender,recipients,text:input.text,replyTo:input.replyTo||null})).digest('hex');const old=get(id);
  if(old){if(old.hash!==hash)throw new Error('동일 메시지 id에 다른 내용을 사용할 수 없습니다.');return{message:old,duplicate:true};}
  const now=new Date().toISOString();db.exec('BEGIN IMMEDIATE');
  try{db.prepare('INSERT INTO native_room_messages VALUES(?,?,?,?,?,?,?)').run(id,sender,JSON.stringify(recipients),input.text,input.replyTo||null,now,hash);for(const role of recipients)db.prepare('INSERT INTO native_room_deliveries VALUES(?,?,?,NULL,NULL,?)').run(id,role,'queued',now);db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
  return{message:get(id),duplicate:false};
 }
 function mark(id,role,status,{response=null,error=null}={}){
  if(!['queued','sending','signalled','responded','failed','unknown'].includes(status))throw new Error('Invalid delivery status');
  const old=get(id)?.deliveries.find(x=>x.recipient===role);if(!old)throw new Error('알 수 없는 수신 대상');
  if(old.status==='responded')return get(id);
  db.prepare('UPDATE native_room_deliveries SET status=?,response=COALESCE(?,response),error=?,updated_at=? WHERE message_id=? AND recipient=?').run(status,response,error,new Date().toISOString(),id,role);return get(id);
 }
 return{get,add,mark,list:()=>db.prepare('SELECT id FROM native_room_messages ORDER BY rowid DESC LIMIT 100').all().reverse().map(x=>get(x.id)),queued:()=>db.prepare("SELECT message_id,recipient FROM native_room_deliveries WHERE status='queued'").all()};
}
