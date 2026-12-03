const $=id=>document.getElementById(id);let busy=false,lastState=null;
function notice(text,error=false){$('notice').textContent=text;$('notice').dataset.error=String(error);}
function show(state){
 lastState=state;
 for(const [id,value]of [['server',state.server.connected],['codex',state.ai.codex],['gemini',state.ai.gemini]]){const el=$(id);el.dataset.state=value===null?'unknown':value?'online':'offline';el.querySelector('b').textContent=value===null?'미확인':value?'통신 확인':'응답 없음';}
 $('start').disabled=busy||state.server.connected;$('stop').disabled=busy||!state.server.owned||state.server.reviewRunning;
 if(state.error)notice(state.error,true);else if(state.server.connected)notice((state.server.reviewRunning?'콘텐츠 검수 진행 중':'서버 연결됨')+' · '+(state.server.owned?'이 앱에서 시작':'기존 서버 재사용')+' · 창을 닫으면 트레이에서 계속 실행됩니다.');else notice('서버가 꺼져 있습니다. 연결 폴더를 확인하고 서버를 켜세요.');
}
async function run(action){if(busy)return;busy=true;let errorText='';try{const result=await action();if(!result.ok)errorText=result.error;else{const state=await window.desk.state();if(state.ok)show(state.value);}}catch(error){errorText=error.message;}finally{busy=false;if(lastState)show(lastState);if(errorText)notice(errorText,true);}}
window.desk.onState(show);window.desk.onError(message=>notice(message,true));
for(const name of ['start','stop','reload','source','logs'])$(name).onclick=()=>run(()=>window.desk[name]());
window.desk.state().then(result=>{if(result.ok)show(result.value);else notice(result.error,true);});
