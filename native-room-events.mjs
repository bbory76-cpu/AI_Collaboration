export function nativeRoomEvents(readMessages,{heartbeatMs=15000}={}){
 const clients=new Set();let revision=0;
 const frame=()=>`id: ${revision}\ndata: ${JSON.stringify({revision,messages:readMessages()})}\n\n`;
 function attach(req,res){
  res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();req.socket?.setNoDelay(true);clients.add(res);res.write(frame());
  const timer=setInterval(()=>{if(!res.destroyed)res.write(': keepalive\n\n');},heartbeatMs);timer.unref?.();
  res.on('close',()=>{clearInterval(timer);clients.delete(res);});
 }
 function publish(){revision++;const data=frame();for(const res of clients){if(res.destroyed||res.writableEnded){clients.delete(res);continue;}try{res.write(data);}catch{clients.delete(res);res.destroy();}}}
 return{attach,publish};
}
