const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');

function database(file){const {DatabaseSync}=require('node:sqlite');return new DatabaseSync(file,{readOnly:true});}
function readAntigravityTarget(file){
 const db=database(file);
 try{
  const row=db.prepare("SELECT value FROM ItemTable WHERE key='google.google-antigravity'").get();
  const id=JSON.parse(row?.value||'{}').lastConversationId;
  if(typeof id!=='string'||!/^[-a-f0-9]{36}$/i.test(id))throw Error('안티그래비티에서 사용 중인 채팅을 확인하지 못했습니다. 먼저 새 채팅에 한 번 입력해 주세요.');
  return {id,mode:'last-opened-chat'};
 }finally{db.close();}
}
function resolveCodexTarget({home=os.homedir()}={}){
 const state=JSON.parse(fs.readFileSync(path.join(home,'.codex/.codex-global-state.json'),'utf8'));
 const owner=state['electron-renderer-content-owner'];
 if(!owner)throw Error('현재 코덱스 사용자 연결을 확인하지 못했습니다.');
 const db=database(path.join(home,'.codex/.codex-global-state.sqlite'));
 let entries;
 try{
  const row=db.prepare("SELECT value FROM settings WHERE scope=? AND key='thread-user-activity-times-v1'").get('electron-owner-atoms:'+owner);
  entries=Object.entries(JSON.parse(row?.value||'{}')).map(([key,time])=>{
   const identity=JSON.parse(key);return {hostId:identity[0],id:identity[1],time};
  }).filter(x=>typeof x.id==='string'&&Number.isFinite(x.time)).sort((a,b)=>b.time-a.time);
 }finally{db.close();}
 if(!entries.length||entries[0].time===entries[1]?.time)throw Error('최근 사용자가 입력한 코덱스 채팅을 하나로 확인하지 못했습니다.');
 const target=entries[0];
 if(target.hostId!=='local')throw Error('최근 코덱스 채팅이 다른 호스트에 있습니다. 로컬 수신 대상으로 임의 변경하지 않습니다.');
 const threads=database(path.join(home,'.codex/state_5.sqlite'));
 try{
  const row=threads.prepare('SELECT title,archived FROM threads WHERE id=?').get(target.id);
  if(!row||row.archived)throw Error('최근 코덱스 채팅이 없거나 보관된 상태입니다.');
  return {id:target.id,hostId:target.hostId,title:row.title,mode:'last-human-input',lastHumanInputAt:new Date(target.time).toISOString()};
 }finally{threads.close();}
}
async function resolveAntigravityTarget(file){
 try{return readAntigravityTarget(file);}catch(error){
  // Older extension-host runtimes do not bundle node:sqlite. Use the installed Node runtime.
  if(!['ERR_UNKNOWN_BUILTIN_MODULE','MODULE_NOT_FOUND'].includes(error.code))throw error;
  const {execFile}=require('node:child_process');
  const executable=path.join(process.env.ProgramFiles||'C:/Program Files','nodejs/node.exe');
  return new Promise((resolve,reject)=>execFile(executable,[__filename,'antigravity',file],{windowsHide:true,timeout:5000},(err,stdout)=>{
   if(err)return reject(Error('안티그래비티 현재 채팅 정보를 읽지 못했습니다.'));
   try{resolve(JSON.parse(stdout));}catch{reject(Error('안티그래비티 채팅 정보 형식 오류'));}
  }));
 }
}
module.exports={resolveCodexTarget,resolveAntigravityTarget,readAntigravityTarget};
if(require.main===module){
 try{console.log(JSON.stringify(process.argv[2]==='antigravity'?readAntigravityTarget(process.argv[3]):resolveCodexTarget()));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
