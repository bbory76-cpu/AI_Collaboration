// Additive status correction: keep the original dashboard scripts for rollback.
(()=>{
 const badge=document.querySelector('#connection'),legacy=document.querySelector('#native-room [data-status]');
 if(!badge||!legacy)return;
 legacy.hidden=true;
 const status=document.createElement('p');status.id='ai-connection-status';status.setAttribute('aria-live','polite');legacy.after(status);
 let health=null,messages=[],server=false,busy=false;
 const label=badge.querySelector('span');
 function render(){
  const fresh=health&&Date.now()-Date.parse(health.checkedAt)<35000;
  const codex=fresh?(health.codex.reachable?'app':'offline'):'unknown';
  const gemini=fresh?(health.gemini.receiverReachable?'receiver':'offline'):'unknown';
  const complete=server&&codex==='app'&&gemini==='receiver';
  const summary=!server?'기록 서버 연결 확인 중':!fresh?'AI 연결 확인 중':complete?'AI 통신 점검 정상':'AI 연결 확인 필요';
  if(label.textContent!==summary)label.textContent=summary;
  const state=complete?'online':'offline';if(badge.dataset.state!==state)badge.dataset.state=state;
  badge.title='AI 앱·수신기의 통신 상태입니다. 실제 답변 수신 여부는 각 메시지에서 확인합니다.';
  const recent=role=>{
   const deliveries=messages.flatMap(m=>m.deliveries||[]).filter(d=>d.recipient===role).sort((a,b)=>b.updated_at.localeCompare(a.updated_at));
   const d=deliveries[0];if(!d)return '아직 답변 기록 없음';
   return ({responded:'최근 메시지 답변 수신',failed:'최근 메시지 전송 실패',unknown:'최근 메시지 수신 미확인',queued:'최근 메시지 발송 대기',sending:'최근 메시지 전송 중',signalled:'최근 메시지 앱 접수 · 답변 대기'})[d.status]||'답변 미확인';
  };
  const text=[server?'기록 서버: 응답함':'기록 서버: 응답 미확인',
   '코덱스: '+(codex==='app'?'앱 통신 확인':codex==='offline'?'앱 연결 실패':'연결 미확인')+' · '+recent('codex'),
   '제미나이: '+(gemini==='receiver'?'수신기 응답 확인':gemini==='offline'?'수신기 연결 실패':'연결 미확인')+' · '+recent('gemini'),
   '통신 점검은 답변 완료를 뜻하지 않습니다. 실제 답변은 메시지별 수신 상태로 확인합니다.'].join('\n');
  status.style.whiteSpace='pre-line';if(status.textContent!==text)status.textContent=text;
 }
 // Legacy scripts continue updating their server badge. Keep its meaning precise.
 new MutationObserver(render).observe(badge,{childList:true,subtree:true,attributes:true,attributeFilter:['data-state']});
 const headers={'X-Review-Room':'1'};
 async function json(path){const r=await fetch(path,{headers,cache:'no-store',signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('unreachable');return r.json();}
 async function check(){
  if(busy)return;busy=true;
  const results=await Promise.allSettled([json('/api/connection-health'),json('/api/native-room/messages')]);
  health=results[0].status==='fulfilled'?results[0].value:null;
  server=results[1].status==='fulfilled';if(server)messages=results[1].value.messages||[];
  busy=false;render();
 }
 render();void check();setInterval(()=>{render();void check();},20000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void check();});
})();

// Show fixed existing-chat routing accurately without extra polling spam.
(()=>{
 const section=document.querySelector('#native-room');if(!section)return;
 const info=document.createElement('p');info.id='chat-routing-status';info.style.cssText='white-space:pre-line;color:#c7d4f7';
 section.querySelector('form').before(info);
 let busy=false;
 async function update(){
  if(busy)return;busy=true;
  try{
   const r=await fetch('/api/connection-health',{headers:{'X-Review-Room':'1'},cache:'no-store',signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error();const data=await r.json();
   const c=data.codex.target,g=data.gemini.target;
   info.textContent='고정 채팅 연결 대상\n코덱스: '+(c?(c.title||c.id)+' · '+c.id.slice(-8)+' (고정 채팅)':'대상 미확인 · 전송 중단')+'\n제미나이: '+(g?g.id.slice(-8)+' (기존 고정 채팅)':'대상 미확인 · 전송 중단')+'\n새 채팅을 자동 추적하지 않고 설정된 기존 고정 채팅으로만 전달합니다.';
  }catch{info.textContent='고정 채팅 대상 확인 실패 · 연결 확인 후 전송해 주세요.';}
  finally{busy=false;}
 }
 void update();setInterval(update,20000);
})();
