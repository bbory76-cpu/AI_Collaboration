import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';

// Browser-only resource adapter. Existing AI delivery and SSE handlers remain unchanged.
export function installStreamSharing({server,root}){
 // Dashboard work is paused unless its separate activation flag is explicitly enabled.
 try{if(JSON.parse(readFileSync(join(root,'.openai/browser-stream-sharing.json'),'utf8')).enabled!==true)return;}catch{return;}
 const delegates=server.listeners('request');server.removeAllListeners('request');
 server.keepAliveTimeout=1000;
 const activeLegacy=new Map(),streams=new Set(['/api/live','/api/native-room/events']);
 server.on('request',async(req,res)=>{
  const route=(req.url||'').split('?')[0],host='127.0.0.1:'+server.address().port;
  const local=req.headers.host===host&&(!req.headers.origin||req.headers.origin==='http://'+host);
  if(local&&req.method==='GET'&&['/stream-sharing.js','/shared-stream-worker.js'].includes(route)){
   try{const body=await readFile(join(root,'dist',route.slice(1)));res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(body);}
   catch{res.writeHead(500);return res.end('Stream adapter unavailable');}
  }
  if(local&&req.method==='GET'&&['/','/index.html'].includes(route)){
   const end=res.end;res.end=function(chunk,...args){if(chunk&&String(chunk).includes('</head>'))chunk=String(chunk).replace('</head>','<script src="/stream-sharing.js"></script></head>');return end.call(this,chunk,...args);};
  }
  if(local&&streams.has(route)&&req.headers['x-review-room']==='1'&&req.headers['x-review-shared-stream']!=='1'){
   // Retain one original continuous stream per endpoint. Extra old tabs receive
   // the initial snapshot with Connection: close so they never exhaust the 6-socket browser pool.
   const key=(req.headers['user-agent']||'browser')+route;
   if((activeLegacy.get(key)||0)>=1){
    const writeHead=res.writeHead,write=res.write;let scheduled=false;
    res.writeHead=function(status,headers,...rest){
     const next=headers&&typeof headers==='object'&&!Array.isArray(headers)?{...headers,Connection:'close'}:headers;
     return writeHead.call(this,status,next,...rest);
    };
    res.write=function(...args){const ok=write.apply(this,args);if(!scheduled){scheduled=true;setImmediate(()=>{if(!res.writableEnded)res.end();});}return ok;};
   }else{activeLegacy.set(key,1);res.once('close',()=>activeLegacy.delete(key));}
  }
  for(const handler of delegates)await handler.call(server,req,res);
 });
}
