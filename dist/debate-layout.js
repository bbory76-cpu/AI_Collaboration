// Presentation adapter only. Existing message transports and stored records remain in place.
(()=>{
 if(document.querySelector('#live-debate-log'))return;
 const room=document.querySelector('#native-room'),source=room?.querySelector('[data-messages]'),dashboard=document.querySelector('.dashboard');
 if(!room||!source||!dashboard)return;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const style=el('style');style.textContent=`
 #connection,#ai-connection-status,#chat-routing-status,#native-room>[data-status],#native-room>[data-messages],#native-room>h2,#native-room>p:not([data-error]){display:none!important}
 #native-room{margin:0!important;padding:0!important;border:1px solid #30384c!important;background:#10151f!important;overflow:hidden}
 .debate-layout{display:grid;gap:20px;margin:22px 0}
 .debate-layout>.summary-card{margin:0}
 .debate-heading{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:17px 22px;background:#181d29;border-bottom:1px solid #30384c;flex-wrap:wrap}
 .debate-heading h2{font-size:18px;margin:0}.debate-meta{display:flex;gap:10px;align-items:center;color:#97a4bd;font-size:12px}
 .ai-links{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.ai-link{display:flex;gap:9px;align-items:center;border:1px solid #343f55;border-radius:999px;padding:9px 13px;color:#cdd7eb;font-size:12px;background:#171e2b}
 .ai-link i{width:8px;height:8px;border-radius:50%;background:#778196;flex:none}.ai-link[data-state=connected] i{background:#4c9bff;box-shadow:0 0 0 4px #4c9bff15,0 0 12px #4c9bff66}.ai-link[data-state=disconnected] i{background:#d58c73}.ai-link small{font-size:11px;color:#8e9bb2}
 #live-debate-log{height:clamp(380px,65vh,760px);overflow-y:auto;overscroll-behavior:contain;padding:24px;display:flex;flex-direction:column;gap:22px;scrollbar-color:#414d68 transparent}
 #live-debate-log .message{max-width:min(88%,1000px);flex-shrink:0;width:auto}#live-debate-log .message.codex{align-self:flex-end}#live-debate-log .message.gemini{align-self:flex-start}
 #live-debate-log .bubble p{font-size:14px;line-height:1.75}.debate-user{align-self:center;max-width:85%;padding:12px 18px;border:1px solid #384259;border-radius:12px;background:#202838;color:#e1e8f8;white-space:pre-wrap;font-size:13px}
 .debate-user header{font-size:11px;color:#9aa9c4;margin-bottom:6px}.debate-pending{font-size:12px;color:#9caac1}.debate-pending.failed,.debate-pending.unknown{color:#ffb29e}
 .debate-review-marker{flex-shrink:0;padding:14px 16px;border:1px solid #374567;border-radius:12px;background:#1c2435;color:#d9e6ff;font-size:13px;white-space:pre-wrap}.debate-review-marker small{display:block;margin-top:5px;color:#a0b5d8;font-size:11px}
 .debate-compose{display:flex;gap:10px;align-items:center;padding:14px 20px!important;margin:0!important;border-top:1px solid #30384c;background:#181d29}
 .debate-compose select,.debate-compose input{border:1px solid #3a465e;border-radius:9px;background:#101722;color:#e5ecfa;min-height:42px;padding:10px!important;font-size:13px}.debate-compose input{flex:1;min-width:160px!important}.debate-compose button{background:#405fac;color:white;border:0;border-radius:9px;padding:12px 20px;cursor:pointer}.debate-compose button:disabled{opacity:.5}
 #native-room>[data-error]{margin:0;padding:0 20px;color:#ffad9b;font-size:12px}#native-room>[data-error]:empty{display:none}
 .debate-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 20px;color:#94a1ba;font-size:11px;border-top:1px solid #283044}.debate-footer button{background:#253047;color:#d2e1ff;border:1px solid #405171;border-radius:6px;padding:5px 10px;cursor:pointer}
 .legacy-debates{border:1px solid #30394c;border-radius:12px;background:#151b27;margin:0 0 18px;overflow:hidden}.legacy-debates>summary{padding:13px 18px;color:#aebdd7;cursor:pointer;font-size:13px}.legacy-debates .room{height:560px;margin:14px}.legacy-debates #shared-dialogue{margin:14px}.legacy-debates .system.approved p,.legacy-debates .system.held p{display:none}.legacy-debates .legacy-section-title{margin:20px 18px 10px;color:#a9b9d5;font-size:13px}
 .summary-card .sub{font-size:12px}.debate-total{color:#9dadc8}.debate-raw p{font-size:12px!important;color:#abb7cb}.debate-raw{margin-top:10px}
 .summary-card[data-compact=true]>.table-wrap{display:none}.review-results{display:grid;gap:12px;max-height:700px;overflow:auto;padding:0 16px 18px;scrollbar-color:#414d68 transparent}.review-result{padding:14px;background:#121925;border:1px solid #2e384d;border-radius:12px}.review-result header{display:flex;justify-content:space-between;gap:8px;align-items:start;flex-wrap:wrap}.review-result small{color:#95a9cd;font-size:11px}.review-result h3{font-size:13px;line-height:1.6;margin:9px 0;color:#e7edfa}.review-result p{color:#adbcd5;font-size:12px;line-height:1.65}.review-result .result-scores{color:#c7b3f1;margin:7px 0}.review-result .pill{font-size:10px;white-space:normal}
 @media(min-width:1600px){.debate-layout{grid-template-columns:minmax(0,1.8fr) minmax(420px,1fr);align-items:start}.debate-layout>.summary-card{position:sticky;top:18px}.debate-layout .summary-table{min-width:670px}.debate-layout .table-wrap{overflow:auto}}
 @media(max-width:650px){#live-debate-log{padding:16px 10px;gap:18px;height:62vh;min-height:360px}#live-debate-log .message{max-width:95%}.debate-heading{padding:14px}.debate-heading h2{font-size:16px}.ai-links{gap:7px}.ai-link{padding:7px 10px;font-size:11px}.ai-link small{display:none}.debate-compose{padding:12px!important;flex-wrap:wrap}.debate-compose select{width:100%}.debate-compose input{width:0}.debate-compose button{padding:12px 14px}.debate-user{max-width:94%}.debate-layout{margin:15px 0}.debate-footer{padding:9px 12px}}
 `;document.head.append(style);
 const links=el('div',null,'ai-links');links.setAttribute('aria-label','AI별 실제 연결 상태');
 const indicators={};
 for(const [role,name]of [['codex','코덱스'],['gemini','안티그래비티']]){
  const badge=el('div',null,'ai-link');badge.dataset.state='unknown';badge.dataset.ai=role;badge.setAttribute('role','status');
  const dot=el('i');dot.setAttribute('aria-hidden','true');badge.append(dot,el('span',name+' 연결'),el('small','확인 중'));links.append(badge);indicators[role]=badge;
 }
 document.querySelector('.header-right')?.append(links);
 const heading=el('header',null,'debate-heading');heading.append(el('h2','실시간 토론'));
 const count=el('span','대화 불러오는 중','debate-total');heading.append(count);room.prepend(heading);
 const log=el('div');log.id='live-debate-log';log.setAttribute('role','log');log.setAttribute('aria-label','코덱스와 안티그래비티 실시간 토론');log.setAttribute('aria-live','polite');log.setAttribute('tabindex','0');heading.after(log);
 const composer=room.querySelector('form');composer.classList.add('debate-compose');composer.removeAttribute('style');composer.querySelector('input').placeholder='대화에 참여하려면 메시지를 입력하세요';composer.querySelector('button').textContent='보내기';room.append(composer);
 const error=room.querySelector('[data-error]');room.append(error);
 const footer=el('footer',null,'debate-footer'),stream=el('span','실제 앱 답변을 기다리고 있습니다'),jump=el('button','새 답변 보기 ↓');jump.type='button';jump.hidden=true;footer.append(stream,jump);room.append(footer);
 jump.onclick=()=>{log.scrollTop=log.scrollHeight;jump.hidden=true;};log.addEventListener('scroll',()=>{if(log.scrollHeight-log.scrollTop-log.clientHeight<100)jump.hidden=true;},{passive:true});
 // Move the existing CLI views, preserving their nodes, handlers and live review state.
 const archive=el('details',null,'legacy-debates');archive.id='legacy-debates';archive.append(el('summary','이전 CLI 토론 기록'));
 const shared=document.querySelector('#shared-dialogue');if(shared){const wrapper=shared.parentElement;archive.append(el('h3','이전 공동 작업 대화','legacy-section-title'),shared);if(wrapper?.tagName==='DETAILS')wrapper.remove();}
 const oldRoom=document.querySelector('main.room');if(oldRoom)archive.append(el('h3','CLI 콘텐츠 검수 대화','legacy-section-title'),oldRoom);
 dashboard.prepend(archive);
 const layout=el('div',null,'debate-layout');document.querySelector('.dash-header').after(layout);layout.append(room);
 const summary=document.querySelector('.summary-card');if(summary){
  summary.querySelector('h2').textContent='토론 · 검수 정리';summary.querySelector('.sub').textContent='최근 검수부터 점수 · 판정 · 수정사항을 정리합니다.';layout.append(summary);summary.dataset.compact='true';
  const results=el('div',null,'review-results'),rows=summary.querySelector('tbody');summary.append(results);let previous='';
  const summarize=()=>{
   const key=rows.textContent;if(key===previous)return;previous=key;const fragment=document.createDocumentFragment();
   for(const row of [...rows.querySelectorAll('tr')].reverse()){
    const cells=[...row.querySelectorAll('td')];if(cells.length!==5){fragment.append(el('p',row.textContent));continue;}
    const card=el('article',null,'review-result'),meta=el('header');meta.append(el('small',cells[0].textContent));const verdict=cells[3].firstElementChild?.cloneNode(true);if(verdict)meta.append(verdict);
    card.append(meta,el('h3',cells[1].textContent),el('p',cells[2].textContent,'result-scores'),el('p',cells[4].textContent));fragment.append(card);
   }results.replaceChildren(fragment);
  };new MutationObserver(summarize).observe(rows,{childList:true,subtree:true,characterData:true});summarize();
 }
 const analytics=document.querySelector('.analytics-grid');if(analytics)layout.after(analytics);
 const names={master:'사용자',codex:'코덱스',gemini:'안티그래비티'},icons={codex:'⌘',gemini:'✦'};
 const statusNames={queued:'전송 대기',sending:'전송 중',signalled:'앱 접수 · 답변 대기',failed:'전송 실패',unknown:'수신 여부 미확인'};
 let signature='',initial=true,loading=false,dirty=false,health=null,checking=false;
 function cleanResponse(text){
  const cleaned=text.split('\n').filter(line=>!/^\s*(?:[-*]\s*)?\*{0,2}전달 원문/.test(line)&&!/^\s*전달받았습니다[!.]?\s*$/.test(line)&&!/^\s*추가 작업이나 재전송 없이/.test(line)).join('\n').trim();
  return (cleaned||text).replace(/\*\*([^*]+)\*\*/g,'$1').replace(/`([^`]+)`/g,'$1');
 }
 function draw(messages){
  const reviews=typeof runsMap!=='undefined'?[...runsMap.values()].slice(-3):[],review=reviews.at(-1);
  const key=JSON.stringify({messages,reviews});if(key===signature)return;signature=key;
  const follow=initial||log.scrollHeight-log.scrollTop-log.clientHeight<100,previousTop=log.scrollTop;
  const events=[];
  for(const m of messages){
   events.push({id:m.id+':original',at:m.created_at,role:m.sender,text:m.text,to:m.recipients,kind:'original'});
   for(const d of m.deliveries||[])events.push({id:m.id+':'+d.recipient,at:d.updated_at,role:d.recipient,text:d.response||statusNames[d.status]||d.status,kind:d.status==='responded'?'reply':'pending',status:d.status,error:d.error,to:[m.sender]});
  }
  events.sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id));
  // Current content-review turns have no timestamps in the existing protocol.
  // Keep their supplied turn order in a labelled group instead of inventing times.
  for(const current of reviews){
   events.push({id:'review:'+current.id,role:'system',kind:'review-marker',text:(current.state==='running'?'진행 중 콘텐츠 검수':'최근 콘텐츠 검수')+' · '+current.channel,title:current.title,verdict:current.decision?.label});
   (current.messages||[]).forEach((m,i)=>events.push({id:'review:'+current.id+':'+i,role:m.role,text:m.text,kind:'review',turn:m.turn,draft:m.draft}));
   if(current.state==='running')events.push({id:'review:'+current.id+':pending',role:current.speaker||'gemini',text:'콘텐츠 검수 답변 대기',kind:'pending',status:'signalled',turn:'진행 중'});
  }
  const fragment=document.createDocumentFragment();
  for(const event of events.slice(-150)){
   if(event.kind==='review-marker'){const marker=el('div',event.text,'debate-review-marker');marker.append(el('small',event.title+(event.verdict?' · '+event.verdict:'')));fragment.append(marker);continue;}
   const time=event.at?new Date(event.at).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'}):'콘텐츠 검수 · '+(event.turn||'');
   if(event.role==='master'){
    const original=el('article',null,'debate-user');original.dataset.eventId=event.id;original.append(el('header','사용자 → '+event.to.map(x=>names[x]||x).join(', ')+' · '+time),el('p',event.text));fragment.append(original);continue;
   }
   const row=el('article',null,'message '+event.role);row.dataset.eventId=event.id;row.dataset.kind=event.kind;
   const avatar=el('span',icons[event.role]||'·','avatar '+event.role);avatar.setAttribute('aria-hidden','true');
   const body=el('div',null,'body'),meta=el('header');meta.append(el('strong',names[event.role]||event.role),el('span',(event.kind==='original'?'→ '+event.to.map(x=>names[x]||x).join(', ')+' · ':'')+time));
   const bubble=el('div',null,'bubble');
   if(event.kind==='pending'){
    bubble.append(el('p',event.text,'debate-pending '+event.status));if(event.error){const details=el('details');details.append(el('summary','오류 상세'),el('p',event.error));bubble.append(details);}
   }else{
    const text=event.kind==='reply'?cleanResponse(event.text):event.text;bubble.append(el('p',text));
    if(event.draft){const draft=el('details',null,'debate-raw');draft.append(el('summary','검수 문구 펼치기'),el('p',event.draft));bubble.append(draft);}
    if(event.kind==='reply'&&text!==event.text){const details=el('details',null,'debate-raw');details.append(el('summary','답변 원문'),el('p',event.text));bubble.append(details);}
   }
   body.append(meta,bubble);row.append(avatar,body);fragment.append(row);
  }
  if(!events.length)fragment.append(el('p','아직 대화가 없습니다. 두 AI가 주고받는 메시지와 실제 답변이 여기에 표시됩니다.','debate-pending'));
  log.replaceChildren(fragment);count.textContent=review?.state==='running'?'콘텐츠 검수 진행 중':messages.length+'개 대화';
  const waiting=messages.flatMap(m=>m.deliveries||[]).filter(d=>['queued','sending','signalled'].includes(d.status));stream.textContent=review?.state==='running'?'콘텐츠 검수 진행 중 · '+(names[review.speaker]||'AI')+' 응답 대기':waiting.length?waiting.map(d=>(names[d.recipient]||d.recipient)+' 답변 대기').filter((x,i,a)=>a.indexOf(x)===i).join(' · '):'실제 수신한 메시지와 답변';
  if(follow){log.scrollTop=log.scrollHeight;jump.hidden=true;}else{log.scrollTop=previousTop;jump.hidden=false;}initial=false;
 }
 async function refresh(){
  if(loading){dirty=true;return;}loading=true;
  try{const r=await fetch('/api/native-room/messages',{headers:{'X-Review-Room':'1'},cache:'no-store',signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error();draw((await r.json()).messages||[]);}catch{stream.textContent='기록 연결 재확인 중 · 마지막 대화 유지';}
  finally{loading=false;if(dirty){dirty=false;void refresh();}}
 }
 function showHealth(){
  const fresh=health&&Date.now()-Date.parse(health.checkedAt)<15000;
  for(const role of ['codex','gemini']){
   const badge=indicators[role],connected=fresh&&(role==='codex'?health.codex.reachable:health.gemini.receiverReachable);
   badge.dataset.state=!fresh?'unknown':connected?'connected':'disconnected';badge.querySelector('small').textContent=!fresh?'미확인':connected?'연결됨':'연결 끊김';
   const target=health?.[role]?.target;badge.title=(role==='codex'?'코덱스 앱 통신':'안티그래비티 수신기 통신')+' · '+(!fresh?'미확인':connected?'응답 확인':'응답 실패')+(target?'\n대상: '+(target.title||target.id):'')+'\n답변 수신 여부는 말풍선에서 확인합니다.';
  }
 }
 async function checkHealth(){if(checking)return;checking=true;try{const r=await fetch('/api/connection-health',{headers:{'X-Review-Room':'1'},cache:'no-store',signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error();health=await r.json();}catch{health=null;}finally{checking=false;showHealth();}}
 new MutationObserver(()=>void refresh()).observe(source,{childList:true,subtree:true});
 const reviewSource=document.querySelector('#messages');if(reviewSource)new MutationObserver(()=>void refresh()).observe(reviewSource,{childList:true,subtree:true});
 void refresh();void checkHealth();setInterval(()=>void refresh(),10000);setInterval(()=>void checkHealth(),5000);setInterval(showHealth,1000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){void refresh();void checkHealth();}});
})();
