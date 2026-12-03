(() => {
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const panel=el('section',null,'card dialogue-panel');panel.id='shared-dialogue';
 const head=el('div',null,'dialogue-head');head.append(el('h2','코덱스 ↔ 제미나이 공동 작업 방'));
 const status=el('span','연결 확인 중','dialogue-status');head.append(status);panel.append(head);
 panel.append(el('p','상대의 이해와 질문을 확인하고, 실제 실행 근거를 대조합니다. 이 방의 대화와 합의는 다음 대화에도 전달됩니다.','sub'));
 const controls=el('div',null,'dialogue-controls');const select=el('select');select.setAttribute('aria-label','공동 작업 대화 선택');
 const fresh=el('button','새 대화');fresh.type='button';controls.append(select,fresh);panel.append(controls);
 const log=el('div',null,'dialogue-log');log.setAttribute('role','log');log.setAttribute('aria-label','실제 코덱스 제미나이 대화');log.setAttribute('aria-live','polite');panel.append(log);
 const summary=el('div',null,'dialogue-summary');panel.append(summary);
 const form=el('form',null,'dialogue-form');const input=el('textarea');input.rows=3;input.maxLength=6000;input.placeholder='둘이 함께 확인할 일을 적어주세요. 예: last30days 설치 상태를 서로 질문하고 실제 점검 근거로 검증해 줘.';input.setAttribute('aria-label','두 에이전트에게 보낼 메시지');
 const submit=el('button','둘에게 보내기');submit.type='submit';form.append(input,submit);panel.append(form);
 const memoryDetails=el('details');memoryDetails.append(el('summary','공유 기억 · 이전 합의 보기'));const memory=el('div',null,'dialogue-memory');memoryDetails.append(memory);panel.append(memoryDetails);
 document.querySelector('.dash-header').after(panel);
 let selected=null,threads=[],busy=false,lastRender='',userSelected=false;
 const cacheKey='shared-dialogue-last-view-v1';
 const labels={running:'대화 진행 중',reported:'제미나이 → 마스터 직접 보고 완료',verified:'현재 범위 근거 확인 · 합의 저장',unverified:'실행 검증 전', 'needs-clarification':'추가 질문·검증 필요',error:'오류 · 완료 아님',interrupted:'중단 · 이어서 확인 필요'};
 const names={user:'사용자',master:'마스터',codex:'코덱스',gemini:'제미나이',tool:'실제 실행 근거',system:'방 기록'};
 async function request(path,options={}) {const r=await fetch(path,{...options,headers:{'X-Review-Room':'1','Content-Type':'application/json'},cache:'no-store'});const data=await r.json();if(!r.ok)throw new Error(data.error||'대화 연결 실패');return data;}
 function draw(thread) {
  const key=JSON.stringify(thread);if(key===lastRender)return;lastRender=key;
  const bottom=log.scrollHeight-log.scrollTop-log.clientHeight<100;
  log.replaceChildren();
  if(!thread){log.append(el('p','아직 대화가 없습니다. 아래에 요청을 적으면 둘이 실제로 주고받습니다.'));summary.replaceChildren();status.textContent='대화 대기';return;}
  status.textContent=labels[thread.status]||thread.status;status.dataset.state=thread.status;
  for(const m of thread.messages) {
    const row=el('article',null,'dialogue-message '+m.role+(m.to==='master'?' master-report':''));const meta=el('header',names[m.role]+(m.to?' → '+names[m.to]:'')+' · '+new Date(m.at).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'}));row.append(meta,el('p',m.text));
    if(m.understood){const d=el('details');d.append(el('summary','내가 이해한 내용'),el('p',m.understood));row.append(d);}
    if(m.questions?.length)row.append(el('p','상대에게 묻는 것: '+m.questions.join(' / '),'dialogue-question'));
    if(m.evidenceIds?.length)row.append(el('small','대조한 근거 '+m.evidenceIds.map(id=>id.slice(0,8)).join(', ')));
    if(m.provenance)row.append(el('small','실제 '+names[m.role]+' 응답 · '+(m.provenance.sessionId?'대화 ID '+m.provenance.sessionId.slice(0,8):'실행 응답 수신')));
    log.append(row);
  }
  if(thread.speaker)log.append(el('p',(names[thread.speaker]||thread.speaker)+' 확인·답변 중…','dialogue-working'));
  summary.replaceChildren(el('strong',thread.phase||'이해 확인'),el('p','다음 행동: '+thread.nextAction));
  for(const evidence of thread.evidence) {
    const d=el('details',null,'dialogue-evidence');d.append(el('summary',(evidence.ok?'✓ ':'✕ ')+evidence.scope+' · '+new Date(evidence.at).toLocaleString('ko-KR')));
    d.append(el('p',evidence.limitation),el('pre',JSON.stringify(evidence.data,null,2)));summary.append(d);
  }
  if(bottom)log.scrollTop=log.scrollHeight;
 }
 async function refresh() {
  try {
    const data=await request('/api/dialogues');threads=data.threads;busy=!!data.active;
    if(!selected&&threads.length)selected=threads[0].id;
    if(!userSelected&&data.active)selected=data.active;
    const previous=selected;select.replaceChildren();
    for(const t of threads){const o=el('option',t.title);o.value=t.id;select.append(o);}select.value=previous||'';
    draw(threads.find(t=>t.id===selected));
    submit.disabled=busy;fresh.disabled=busy;
    memory.replaceChildren();for(const item of data.memory){const box=el('div');let value=item.value;try{if(item.key.startsWith('dialogue:')){const m=JSON.parse(value);value='대화 목적: '+m.goal+'\n확인한 범위: '+m.confirmedScope.join(', ')+'\n다음 행동: '+m.nextAction;}}catch{}const names={'user:updates':'업데이트 원칙','user:separation':'프로젝트 분리 원칙','user:communication':'소통 원칙'};box.append(el('strong',names[item.key]||'이전 대화 합의'),el('p',value),el('small','수정 '+item.revision+' · '+new Date(item.updated_at).toLocaleString('ko-KR')));memory.append(box);}
    try{localStorage.setItem(cacheKey,JSON.stringify({thread:threads.find(t=>t.id===selected),memory:data.memory}));}catch{}
  }catch(error){status.textContent=error.message+' · 마지막 표시 기록 유지';submit.disabled=true;}
 }
 select.addEventListener('change',()=>{selected=select.value;userSelected=true;lastRender='';draw(threads.find(t=>t.id===selected));});
 fresh.addEventListener('click',()=>{selected='new';userSelected=true;lastRender='';draw(null);input.focus();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(!input.value.trim()||busy)return;
  submit.disabled=true;
  try {const path=selected&&selected!=='new'?'/api/dialogues/'+selected+'/messages':'/api/dialogues';const thread=await request(path,{method:'POST',body:JSON.stringify({message:input.value})});selected=thread.id;input.value='';await refresh();}catch(error){status.textContent=error.message;submit.disabled=false;}
 });
 try{const cached=JSON.parse(localStorage.getItem(cacheKey)||'null');if(cached?.thread){cached.thread.speaker=null;draw(cached.thread);status.textContent='마지막 저장 대화 · 연결 확인 중';}}catch{}
 refresh();setInterval(refresh,2000);
})();
