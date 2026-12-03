const states=new Map();
const allowed=new Set(['/api/live','/api/native-room/events']);
function stateFor(path){if(!states.has(path))states.set(path,{path,subscribers:new Map(),running:false,cache:null,snapshot:null,controller:null});return states.get(path);}
function emit(state,message){for(const [id,port]of state.subscribers){try{port.postMessage({id,...message});}catch{state.subscribers.delete(id);}}}
function remember(state,frame){
 const data=frame.split('\n').filter(s=>s.startsWith('data:')).map(s=>s.slice(5).trimStart()).join('\n');if(!data)return;
 try{
  const value=JSON.parse(data);
  if(state.path==='/api/live'){
   if(value.type==='snapshot')state.snapshot=value;
   else if(value.type==='review'&&state.snapshot){const runs=new Map(state.snapshot.runs.map(r=>[r.id,r]));runs.set(value.run.id,value.run);state.snapshot={...state.snapshot,runs:[...runs.values()]};}
   if(state.snapshot)state.cache='data: '+JSON.stringify(state.snapshot)+'\n\n';
  }else state.cache=frame+'\n\n';
 }catch{}
}
async function run(state){
 if(state.running||!state.subscribers.size)return;state.running=true;state.controller=new AbortController();
 try{
  const response=await fetch(state.path,{headers:{'X-Review-Room':'1','X-Review-Shared-Stream':'1'},cache:'no-store',signal:state.controller.signal});
  if(!response.ok||!response.body)throw Error('Stream unavailable');
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  for(;;){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let index;while((index=buffer.indexOf('\n\n'))>=0){const frame=buffer.slice(0,index);buffer=buffer.slice(index+2);remember(state,frame);emit(state,{chunk:frame+'\n\n'});}}
  emit(state,{end:true});
 }catch{emit(state,{error:true});}
 finally{state.running=false;state.controller=null;state.subscribers.clear();}
}
onconnect=event=>{
 const port=event.ports[0];port.start();
 port.onmessage=({data})=>{
  if(data.type==='subscribe'&&allowed.has(data.path)&&typeof data.id==='string'){
   const state=stateFor(data.path);state.subscribers.set(data.id,port);if(state.cache)port.postMessage({id:data.id,chunk:state.cache});void run(state);
  }else if(data.type==='unsubscribe'){
   for(const state of states.values()){state.subscribers.delete(data.id);if(!state.subscribers.size)state.controller?.abort();}
  }
 };
};
