// One pair of HTTP streams per browser, shared by all dashboard tabs.
(()=>{
 if(!window.SharedWorker||window.__reviewStreamSharing)return;
 let worker;try{worker=new SharedWorker('/shared-stream-worker.js','review-dashboard-streams-v1');}catch{return;}
 window.__reviewStreamSharing=true;
 const originalFetch=window.fetch.bind(window),subscriptions=new Map(),encoder=new TextEncoder();
 worker.port.start();
 worker.port.onmessage=({data})=>{
  const entry=subscriptions.get(data.id);if(!entry)return;
  try{if(data.chunk)entry.controller.enqueue(encoder.encode(data.chunk));else if(data.end){entry.controller.close();entry.cleanup();}else if(data.error){entry.controller.error(Error('기록 서버 스트림 재연결 필요'));entry.cleanup();}}catch{entry.cleanup();}
 };
 window.fetch=function(input,options={}){
  const url=new URL(typeof input==='string'?input:input.url,location.href),method=(options.method||input?.method||'GET').toUpperCase();
  if(url.origin!==location.origin||method!=='GET'||!['/api/live','/api/native-room/events'].includes(url.pathname))return originalFetch(input,options);
  const signal=options.signal||input?.signal;if(signal?.aborted)return Promise.reject(new DOMException('Aborted','AbortError'));
  const id=crypto.randomUUID();let entry;
  const cancel=()=>{if(!entry)return;subscriptions.delete(id);worker.port.postMessage({type:'unsubscribe',id});signal?.removeEventListener('abort',abort);};
  const abort=()=>{try{entry.controller.error(new DOMException('Aborted','AbortError'));}catch{}cancel();};
  const body=new ReadableStream({start(controller){entry={controller,cleanup:cancel};subscriptions.set(id,entry);signal?.addEventListener('abort',abort,{once:true});worker.port.postMessage({type:'subscribe',id,path:url.pathname});},cancel});
  return Promise.resolve(new Response(body,{status:200,headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store'}}));
 };
 const stop=()=>{for(const entry of subscriptions.values()){try{entry.controller.close();}catch{}entry.cleanup();}};
 window.addEventListener('pagehide',stop);
})();
