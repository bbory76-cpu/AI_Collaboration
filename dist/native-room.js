(()=>{
 const section=document.createElement('section');section.style.cssText='margin:24px 0;padding:24px;border:1px solid #343d57;border-radius:22px;background:#151a25;color:#eef1ff';
 section.innerHTML='<h2>실제 채팅 연결 방</h2><p>보낸 원문과 각 AI의 실제 수신 답변을 보관합니다.</p><p data-status>연결 확인 중…</p><form style="display:flex;gap:10px;flex-wrap:wrap"><select name="to"><option value="both">둘 다</option><option value="gemini">안티그래비티 제미나이</option><option value="codex">이 코덱스 채팅</option></select><input name="text" required maxlength="10000" placeholder="보스의 전달 내용" style="flex:1;min-width:240px;padding:12px"><button>전달</button></form><p data-error></p><div data-messages></div>';
 const host=document.querySelector('main')||document.body;host.prepend(section);const headers={'X-Review-Room':'1'};
 const labels={queued:'발송 대기',sending:'신호 보내는 중',signalled:'앱 접수 · 실제 답변 대기',responded:'실제 답변 수신',failed:'전송 실패',unknown:'수신 여부 확인 필요'};
 function render(messages){const box=section.querySelector('[data-messages]');box.replaceChildren();for(const message of messages.slice(-30)){
  const article=document.createElement('article');article.style.cssText='margin-top:16px;padding:16px;border-radius:14px;background:#202a40;white-space:pre-wrap;overflow-wrap:anywhere';
  const title=document.createElement('b');title.textContent=message.sender+' → '+message.recipients.join(', ')+' · '+new Date(message.created_at).toLocaleString('ko-KR');article.append(title);
  const original=document.createElement('p');original.textContent=message.text;article.append(original);
  for(const delivery of message.deliveries){const p=document.createElement('p');p.textContent=delivery.recipient+': '+labels[delivery.status]+(delivery.response?'\n'+delivery.response:'')+(delivery.error?'\n'+delivery.error:'');article.append(p);}box.append(article);
 }}
 async function refresh(){const response=await fetch('/api/native-room/messages',{headers});const data=await response.json();render(data.messages||[]);const status=await(await fetch('/api/native-room/status',{headers})).json();section.querySelector('[data-status]').textContent=status.gemini?'안티그래비티 수신기 연결됨 · 코덱스는 전송 시 확인':'안티그래비티 수신기 연결 대기 · 원문은 보존됩니다';}
 section.querySelector('form').onsubmit=async event=>{event.preventDefault();const form=event.currentTarget,button=form.querySelector('button');button.disabled=true;try{const result=await fetch('/api/native-room/messages',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({id:crypto.randomUUID(),sender:'master',to:form.elements.to.value,text:form.elements.text.value}),signal:AbortSignal.timeout(10000)});const data=await result.json();if(!result.ok)throw new Error(data.error);form.elements.text.value='';await refresh();section.querySelector('[data-error]').textContent='';}catch(error){section.querySelector('[data-error]').textContent=error.name==='TimeoutError'?'전송 시간 초과 · 열려 있는 중복 대시보드 탭을 닫고 새로고침해 주세요.':error.message;}finally{button.disabled=false;}};
 // Fetch-based event stream permits the same local request header as other APIs.
 async function listen(){try{const response=await fetch('/api/native-room/events',{headers});const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';for(;;){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let index;while((index=buffer.indexOf('\n\n'))>=0){const event=buffer.slice(0,index);buffer=buffer.slice(index+2);if(event.startsWith('data: '))render(JSON.parse(event.slice(6)).messages);}}}catch{}setTimeout(listen,3000);}
 // Live-view upgrade (original implementation retained above for rollback).
 section.id='native-room';section.classList.add('card');
 section.style.cssText='margin:24px 0;padding:24px;border:1px solid #343d57;border-radius:22px;background:#151a25;color:#eef1ff';
 const dashboardHeader=document.querySelector('.dash-header');if(dashboardHeader)dashboardHeader.after(section);
 const legacyRoom=document.querySelector('#shared-dialogue');
 if(legacyRoom){const archive=document.createElement('details');archive.style.marginBottom='24px';const label=document.createElement('summary');label.textContent='이전 CLI 토론 기록 보기';archive.append(label);legacyRoom.before(archive);archive.append(legacyRoom);}
 const box=section.querySelector('[data-messages]');box.setAttribute('role','log');box.setAttribute('aria-label','실제 앱 메시지와 수신 답변');box.setAttribute('aria-live','polite');
 section.querySelector('select').setAttribute('aria-label','메시지 받을 AI');section.querySelector('input').setAttribute('aria-label','보스의 전달 내용');
 const liveStatus=section.querySelector('[data-status]');let lastView='',streamConnected=false,lastEventAt=0,streamController=null,retryTimer=null,geminiConnected=null,dataRevision=0;
 const roleNames={master:'보스',codex:'코덱스',gemini:'제미나이'};
 const activity=message=>Math.max(Date.parse(message.created_at)||0,...(message.deliveries||[]).map(delivery=>Date.parse(delivery.updated_at)||0));
 function connectionText(){liveStatus.textContent=(streamConnected?'실시간 연결됨':'실시간 재연결 중 · 기록 자동 확인')+(geminiConnected===null?'':geminiConnected?' · 안티그래비티 수신기 연결됨':' · 안티그래비티 수신기 연결 대기');liveStatus.dataset.stream=streamConnected?'connected':'reconnecting';}
 render=messages=>{
  const ordered=[...messages].sort((a,b)=>activity(b)-activity(a)||b.created_at.localeCompare(a.created_at)).slice(0,30);const key=JSON.stringify(ordered);if(key===lastView)return;lastView=key;
  const fragment=document.createDocumentFragment();
  for(const message of ordered){
   const article=document.createElement('article');article.dataset.messageId=message.id;article.style.cssText='margin-top:16px;padding:16px;border-radius:14px;background:#202a40;white-space:pre-wrap;overflow-wrap:anywhere';
   const title=document.createElement('b');title.textContent=(roleNames[message.sender]||message.sender)+' → '+message.recipients.map(role=>roleNames[role]||role).join(', ')+' · '+new Date(activity(message)).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});article.append(title);
   const original=document.createElement('p');original.dataset.original='';original.textContent=message.text;article.append(original);
   for(const delivery of message.deliveries){const response=document.createElement('p');response.dataset.recipient=delivery.recipient;response.dataset.deliveryStatus=delivery.status;response.textContent=(roleNames[delivery.recipient]||delivery.recipient)+': '+(labels[delivery.status]||delivery.status)+(delivery.response?'\n'+delivery.response:'')+(delivery.error?'\n'+delivery.error:'');article.append(response);}fragment.append(article);
  }
  if(!ordered.length){const empty=document.createElement('p');empty.textContent='아직 전달된 메시지가 없습니다.';fragment.append(empty);}box.replaceChildren(fragment);
 };
 async function getJson(path){const response=await fetch(path,{headers,cache:'no-store'});if(!response.ok)throw new Error('대시보드 연결 오류 ('+response.status+')');return response.json();}
 refresh=async()=>{
  const before=dataRevision;try{const data=await getJson('/api/native-room/messages');if(before===dataRevision)render(data.messages||[]);section.querySelector('[data-error]').textContent='';}catch(error){section.querySelector('[data-error]').textContent=error.message+' · 마지막 표시 기록 유지';}
  try{geminiConnected=(await getJson('/api/native-room/status')).gemini;}catch{geminiConnected=null;}connectionText();
 };
 listen=async()=>{
  if(streamController)return;const controller=new AbortController();streamController=controller;clearTimeout(retryTimer);
  try{
   const response=await fetch('/api/native-room/events',{headers,cache:'no-store',signal:controller.signal});if(!response.ok||!response.body)throw new Error('실시간 연결 실패');
   streamConnected=true;lastEventAt=Date.now();connectionText();const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
   for(;;){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});lastEventAt=Date.now();let index;
    while((index=buffer.indexOf('\n\n'))>=0){const event=buffer.slice(0,index);buffer=buffer.slice(index+2);const lines=event.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart());if(lines.length){const data=JSON.parse(lines.join('\n'));if(Array.isArray(data.messages)){dataRevision++;render(data.messages);}}}
   }
  }catch(error){if(error.name!=='AbortError')section.querySelector('[data-error]').textContent='실시간 연결 재시도 중 · 저장된 기록은 유지됩니다.';}
  finally{streamConnected=false;streamController=null;connectionText();retryTimer=setTimeout(listen,1500);void refresh();}
 };
 setInterval(()=>{if(!streamConnected||Date.now()-lastEventAt>20000)void refresh();if(streamConnected&&Date.now()-lastEventAt>35000)streamController?.abort();},2000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){void refresh();if(!streamController)void listen();}});
 window.addEventListener('online',()=>{void refresh();if(!streamController)void listen();});
 void refresh();void listen();
})();

// BEGIN presentation-only debate layout 20261203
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
 #live-debate-log{height:clamp(240px,54vh,680px);overflow-y:auto;overscroll-behavior:contain;padding:24px;display:flex;flex-direction:column;gap:22px;scrollbar-color:#414d68 transparent}
 #live-debate-log .message{max-width:min(88%,1000px);flex-shrink:0;width:auto}#live-debate-log .message.codex{align-self:flex-end}#live-debate-log .message.gemini{align-self:flex-start}
 #live-debate-log .bubble p{font-size:14px;line-height:1.75}.debate-user{align-self:center;max-width:85%;padding:12px 18px;border:1px solid #384259;border-radius:12px;background:#202838;color:#e1e8f8;white-space:pre-wrap;font-size:13px}
 .debate-user header{font-size:11px;color:#9aa9c4;margin-bottom:6px}.debate-pending{font-size:12px;color:#9caac1}.debate-pending.failed,.debate-pending.unknown{color:#ffb29e}
 .debate-review-marker{flex-shrink:0;padding:14px 16px;border:1px solid #374567;border-radius:12px;background:#1c2435;color:#d9e6ff;font-size:13px;white-space:pre-wrap}.debate-review-marker small{display:block;margin-top:5px;color:#a0b5d8;font-size:11px}
 .debate-compose{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:14px 20px!important;margin:0!important;border-top:1px solid #30384c;background:#181d29}
 .debate-compose select,.debate-compose input{border:1px solid #3a465e;border-radius:9px;background:#101722;color:#e5ecfa;min-height:42px;padding:10px!important;font-size:13px}.debate-compose input{flex:1 1 180px;min-width:0!important}.debate-compose button{background:#405fac;color:white;border:0;border-radius:9px;padding:12px 20px;cursor:pointer}.debate-compose button:disabled{opacity:.5}
 #native-room>[data-error]{margin:0;padding:0 20px;color:#ffad9b;font-size:12px}#native-room>[data-error]:empty{display:none}
 .debate-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:10px 20px;color:#94a1ba;font-size:11px;border-top:1px solid #283044}.debate-footer button{background:#253047;color:#d2e1ff;border:1px solid #405171;border-radius:6px;padding:5px 10px;cursor:pointer}
 .legacy-debates{border:1px solid #30394c;border-radius:12px;background:#151b27;margin:0 0 18px;overflow:hidden}.legacy-debates>summary{padding:13px 18px;color:#aebdd7;cursor:pointer;font-size:13px}.legacy-debates .room{height:560px;margin:14px}.legacy-debates #shared-dialogue{margin:14px}.legacy-debates .system.approved p,.legacy-debates .system.held p{display:none}.legacy-debates .legacy-section-title{margin:20px 18px 10px;color:#a9b9d5;font-size:13px}
 .summary-card .sub{font-size:12px}.debate-total{color:#9dadc8}.debate-raw p{font-size:12px!important;color:#abb7cb}.debate-raw{margin-top:10px}
 .summary-card[data-compact=true]>.table-wrap{display:none}.review-results{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px;max-height:700px;overflow:auto;padding:0 16px 18px;scrollbar-color:#414d68 transparent}.review-result{padding:14px;background:#121925;border:1px solid #2e384d;border-radius:12px}.review-result header{display:flex;justify-content:space-between;gap:8px;align-items:start;flex-wrap:wrap}.review-result small{color:#95a9cd;font-size:11px}.review-result h3{font-size:13px;line-height:1.6;margin:9px 0;color:#e7edfa}.review-result p{color:#adbcd5;font-size:12px;line-height:1.65}.review-result .result-scores{color:#c7b3f1;margin:7px 0}.review-result .pill{font-size:10px;white-space:normal}
 @media(max-width:820px){#live-debate-log{padding:16px 12px;gap:18px;height:clamp(220px,50vh,520px)}#live-debate-log .message{max-width:95%}.debate-heading{padding:14px}.debate-heading h2{font-size:16px}.ai-links{gap:7px}.ai-link{padding:7px 10px;font-size:11px}.debate-compose{padding:12px!important}.debate-compose select{flex:1 1 130px}.debate-compose input{flex:1 1 180px}.debate-user{max-width:94%}.debate-layout{margin:15px 0}.debate-footer{padding:9px 12px}}
 @media(max-width:520px){.ai-link small{display:none}.debate-compose select,.debate-compose input{width:100%;flex:1 1 100%}.debate-compose button{width:100%;padding:12px 14px}}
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
 dashboard.append(archive);
 const layout=el('div',null,'debate-layout');
 const dashHeader=document.querySelector('.dash-header');
 const analytics=document.querySelector('.analytics-grid');
 if(analytics&&dashHeader){dashHeader.after(analytics);analytics.after(layout);}else if(dashHeader){dashHeader.after(layout);}
 layout.append(room);
 const summary=document.querySelector('.summary-card');if(summary){
  summary.querySelector('h2').textContent='토론 · 검수 정리';
  const subEl=summary.querySelector('.sub');
  layout.append(summary);summary.dataset.compact='true';
  let scope='today';
  const tabs=el('div',null,'tab-group');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','검수 정리 범위');
  const btnToday=el('button','오늘만','tab active');btnToday.type='button';
  const btnAll=el('button','전체','tab');btnAll.type='button';
  tabs.append(btnToday,btnAll);summary.querySelector('.card-head')?.append(tabs);
  const results=el('div',null,'review-results'),rows=summary.querySelector('tbody');summary.append(results);let previous='';
  const kstDay=v=>v?new Date(new Date(v).getTime()-4*3600000).toLocaleDateString('en-CA',{timeZone:'Asia/Seoul'}):'';
  const summarize=(force=false)=>{
   const allRuns=typeof runsMap!=='undefined'?[...runsMap.values()]:[];
   const today=kstDay(Date.now());
   const key=scope+'|'+today+'|'+rows.textContent+'|'+allRuns.map(r=>r.id+':'+(r.updatedAt||'')+':'+(r.decision?.label||'')).join(',');
   if(!force&&key===previous)return;previous=key;
   let filtered;
   if(scope==='today'){
    const byCh=new Map();
    for(const r of allRuns){if(kstDay(r.updatedAt||r.createdAt)===today)byCh.set(r.channel,r);}
    filtered=[...byCh.values()];
   }else{filtered=allRuns;}
   subEl.textContent=scope==='today'?`오늘(${today}) 채널별 최신 검수 ${filtered.length}건 · 전체 ${allRuns.length}건`:`전체 검수 ${allRuns.length}건 (최신순)`;
   const fragment=document.createDocumentFragment();
   if(!filtered.length){
    fragment.append(el('p',scope==='today'?`오늘(${today}) 완료된 검수가 아직 없습니다. 새 검수가 시작되면 여기에 정리됩니다.`:'아직 완료된 검수가 없습니다.','debate-pending'));
    results.replaceChildren(fragment);return;
   }
   for(const run of [...filtered].reverse()){
    const card=el('article',null,'review-result'),meta=el('header');
    const dayTag=kstDay(run.updatedAt||run.createdAt);
    meta.append(el('small',run.channel+(dayTag?' · '+dayTag:'')));
    const kind=run.decision?.kind||'running',label=run.decision?.label||'토론 진행 중';
    meta.append(el('span',label,'pill '+kind));
    const scoresText=run.scores?.length?run.scores.map(s=>s.round+'회 '+s.score+'점').join(' → '):'채점 중';
    const reason=run.decision?.reason?(run.decision.reason.length>140?run.decision.reason.slice(0,140)+'…':run.decision.reason):'제미나이·코덱스가 초안을 검토하고 있습니다.';
    card.append(meta,el('h3',run.title||''),el('p',scoresText,'result-scores'),el('p',reason));fragment.append(card);
   }results.replaceChildren(fragment);
  };
  btnToday.onclick=()=>{scope='today';btnToday.classList.add('active');btnAll.classList.remove('active');summarize(true);};
  btnAll.onclick=()=>{scope='all';btnAll.classList.add('active');btnToday.classList.remove('active');summarize(true);};
  new MutationObserver(()=>summarize()).observe(rows,{childList:true,subtree:true,characterData:true});summarize(true);
 }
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
  for(const current of reviews){
   const rMsgs=current.messages||[];
   const baseMs=Date.parse(current.updatedAt||current.createdAt||'')||Date.now();
   const markerAt=current.createdAt||new Date(baseMs-(rMsgs.length+2)*1000).toISOString();
   events.push({id:'review:'+current.id+':000',at:markerAt,role:'system',kind:'review-marker',text:(current.state==='running'?'진행 중 콘텐츠 검수':'콘텐츠 검수')+' · '+current.channel,title:current.title,verdict:current.decision?.label});
   rMsgs.forEach((m,i)=>{
    const msgAt=m.at||new Date(baseMs-(rMsgs.length-i)*1000).toISOString();
    events.push({id:'review:'+current.id+':'+String(i+1).padStart(3,'0'),at:msgAt,role:m.role,text:m.text,kind:'review',turn:m.turn,draft:m.draft});
   });
   if(current.state==='running')events.push({id:'review:'+current.id+':999',at:new Date(baseMs).toISOString(),role:current.speaker||'gemini',text:'콘텐츠 검수 답변 대기',kind:'pending',status:'signalled',turn:'진행 중'});
  }
  events.sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id));
  const fragment=document.createDocumentFragment();
  for(const event of events.slice(-150)){
   if(event.kind==='review-marker'){const marker=el('div',event.text,'debate-review-marker');marker.append(el('small',event.title+(event.verdict?' · '+event.verdict:'')));fragment.append(marker);continue;}
   const tClock=event.at?new Date(event.at).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'}):'';
   const time=event.kind==='review'?'콘텐츠 검수 · '+(event.turn||'')+(tClock?' · '+tClock:''):tClock;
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
  const fresh=health&&Date.now()-Date.parse(health.checkedAt)<35000;
  for(const role of ['codex','gemini']){
   const badge=indicators[role],connected=fresh&&(role==='codex'?health.codex.reachable:health.gemini.receiverReachable);
   badge.dataset.state=!fresh?'unknown':connected?'connected':'disconnected';badge.querySelector('small').textContent=!fresh?'미확인':connected?'연결됨':'연결 끊김';
   const target=health?.[role]?.target;badge.title=(role==='codex'?'코덱스 앱 통신':'안티그래비티 수신기 통신')+' · '+(!fresh?'미확인':connected?'응답 확인':'응답 실패')+(target?'\n대상: '+(target.title||target.id)+' (고정)':'')+'\n답변 수신 여부는 말풍선에서 확인합니다.';
  }
 }
 async function checkHealth(){if(checking)return;checking=true;try{const r=await fetch('/api/connection-health',{headers:{'X-Review-Room':'1'},cache:'no-store',signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error();health=await r.json();}catch{health=null;}finally{checking=false;showHealth();}}
 new MutationObserver(()=>void refresh()).observe(source,{childList:true,subtree:true});
 const reviewSource=document.querySelector('#messages');if(reviewSource)new MutationObserver(()=>void refresh()).observe(reviewSource,{childList:true,subtree:true});
 void refresh();void checkHealth();setInterval(()=>void refresh(),20000);setInterval(()=>void checkHealth(),20000);setInterval(showHealth,5000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){void refresh();void checkHealth();}});
})();

// END presentation-only debate layout 20261203
