const fs=require('node:fs');const path=require('node:path');const {spawn}=require('node:child_process');
const ORIGIN='http://127.0.0.1:43127';
class ServerController{
 constructor({settings,logPath,fetchImpl=globalThis.fetch,spawnImpl=spawn,wait=ms=>new Promise(r=>setTimeout(r,ms))}){Object.assign(this,{settings,logPath,fetchImpl,spawnImpl,wait});this.child=null;this.starting=null;}
 async json(route,timeout=2500){const r=await this.fetchImpl(ORIGIN+route,{headers:{'X-Review-Room':'1'},signal:AbortSignal.timeout(timeout)});if(!r.ok)throw Error('상태 조회 실패 ('+r.status+')');return r.json();}
 async status(){try{const value=await this.json('/api/status');if(value.protocol!==2||!Number.isInteger(value.pid))throw Error('다른 서버가 포트를 사용 중입니다.');return value;}catch(error){if(error.cause?.code==='ECONNREFUSED'||error.code==='ECONNREFUSED')return null;throw Error('서버 상태가 불확실해 중복 실행하지 않습니다. '+error.message);}}
 async ensure(){
  if(this.starting)return this.starting;
  this.starting=this.start();try{return await this.starting;}finally{this.starting=null;}
 }
 async start(){
  const existing=await this.status();if(existing)return {reused:true,pid:existing.pid};
  const root=this.settings.sourceDirectory,relay=path.join(root||'','relay.mjs');
  if(!root||!fs.existsSync(relay))throw Error('기존 review-dashboard 폴더를 선택해 주세요.');
  for(const name of ['native-chat-bridge.json','codex-app-transport.json','native-room-connection.json'])if(!fs.existsSync(path.join(root,'.openai',name)))throw Error('선택한 폴더에 기존 연결 설정이 없습니다. 운영 중이던 review-dashboard 폴더를 선택해 주세요.');
  const fd=fs.openSync(this.logPath,'a');let child;
  try{child=this.spawnImpl(this.settings.nodePath||'node',[relay],{cwd:root,windowsHide:true,detached:true,stdio:['ignore',fd,fd]});}finally{fs.closeSync(fd);}
  this.child=child;let launchError;
  child.once('error',error=>{launchError=error;});child.once('exit',()=>{if(this.child===child)this.child=null;});child.unref();
  for(let i=0;i<45;i++){if(launchError)throw Error('Node.js 실행 실패: '+launchError.message);const status=await this.status();if(status)return {reused:status.pid!==child.pid,pid:status.pid};await this.wait(200);}
  throw Error('서버 시작을 확인하지 못했습니다. 로그를 확인해 주세요.');
 }
 async stop(){
  const status=await this.status();if(!status)return {stopped:false};
  if(status.running)throw Error('검수 진행 중입니다. 검수가 끝난 뒤 서버를 중지해 주세요.');
  if(!this.child||this.child.pid!==status.pid)throw Error('이미 실행 중이던 서버를 재사용하고 있습니다. 이 앱에서 시작한 서버만 중지할 수 있습니다.');
  this.child.kill();for(let i=0;i<20;i++){if(!await this.status())return {stopped:true};await this.wait(150);}throw Error('서버 종료를 아직 확인하지 못했습니다.');
 }
 async state(){
  const status=await this.status();let health=null;
  if(status)try{health=await this.json('/api/connection-health',6500);}catch{}
  return {server:{connected:!!status,pid:status?.pid||null,owned:!!this.child&&this.child.pid===status?.pid,reviewRunning:!!status?.running},ai:{codex:health?health.codex?.reachable===true:null,gemini:health?health.gemini?.receiverReachable===true:null},checkedAt:new Date().toISOString(),sourceDirectory:this.settings.sourceDirectory||''};
 }
}
module.exports={ServerController,ORIGIN};
