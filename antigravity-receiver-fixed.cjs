// Original configured chat; retain prior model/permissions when history grows.
const http=require('node:http');const fs=require('node:fs');const path=require('node:path');
exports.start=async function({root,rpc,output}){
 const config=JSON.parse(fs.readFileSync(path.join(root,'.openai/native-chat-bridge.json'),'utf8'));
 const connection=JSON.parse(fs.readFileSync(path.join(root,'.openai/native-room-connection.json'),'utf8'));
 const cascadeId=config.antigravityConversationId;
 const statePath=path.join(root,'.openai/native-room-receiver-state.json');let deliveries={};try{deliveries=JSON.parse(fs.readFileSync(statePath,'utf8'));}catch{}
 let stopped=false;const observers=new Set();
 const save=()=>fs.writeFileSync(statePath,JSON.stringify(deliveries,null,2));
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function report(endpoint,body){const response=await fetch('http://127.0.0.1:43127/api/native-room/'+endpoint,{method:'POST',headers:{Authorization:'Bearer '+connection.token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(5000)});if(!response.ok)throw new Error('Dashboard response '+response.status);}
 async function observe(id){
  if(observers.has(id))return;observers.add(id);const delivery=deliveries[id];
  try{
   for(let attempt=0;attempt<240&&!stopped;attempt++){
    const result=await rpc.getCascadeTrajectorySteps({cascadeId,stepOffset:delivery.offset});const steps=result.steps||[];
    const inputIndex=steps.findIndex(step=>step.step?.case==='userInput'&&JSON.stringify(step.step.value.items).includes('[실제 공동 대화방 전달 · 메시지 ID '+id+']'));
    if(inputIndex>=0){
     const following=steps.slice(inputIndex+1);const nextInput=following.findIndex(step=>step.step?.case==='userInput');const turn=nextInput>=0?following.slice(0,nextInput):following;
     const responseStep=turn.findLast(step=>step.step?.case==='plannerResponse'&&step.status===3&&!(step.step.value.toolCalls?.length)&&(step.step.value.response||step.step.value.modifiedResponse));
     if(responseStep){const text=responseStep.step.value.modifiedResponse||responseStep.step.value.response;delivery.status='responded';delivery.response=text;save();await report('ack',{id,recipient:'gemini',response:text});return;}
    }
    await pause(1500);
   }
   if(!stopped){delivery.status='unknown';save();await report('delivery-error',{id,recipient:'gemini',error:'제미나이 실제 답변을 제한 시간 안에 확인하지 못했습니다.'});}
  }catch(error){output.appendLine('Reply observation: '+error.message);delivery.status='unknown';save();try{await report('delivery-error',{id,recipient:'gemini',error:error.message});}catch{}}
  finally{observers.delete(id);}
 }
 function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body,(_,value)=>typeof value==='bigint'?value.toString():value));}
 async function snapshot(){return rpc.getCascadeTrajectory({cascadeId});}
 const server=http.createServer(async(req,res)=>{
  try{
   if(req.headers.host!=='127.0.0.1:43128'||req.headers.authorization!=='Bearer '+connection.token)return json(res,403,{error:'Local room authorization required'});
   if(req.method==='GET'&&req.url==='/status')return json(res,200,{connected:true,cascadeId,mode:'fixed-chat'});
   if(req.method==='GET'&&req.url==='/snapshot'){
    const result=await snapshot();const steps=result.trajectory?.steps||[];
    return json(res,200,{status:result.status,numTotalSteps:result.numTotalSteps,steps:steps.slice(-8).map(step=>({type:step.type,status:step.status,kind:step.step?.case,text:step.step?.case==='plannerResponse'?step.step.value.response:step.step?.case==='userInput'?step.step.value.items?.filter(x=>x.chunk?.case==='text').map(x=>x.chunk.value).join('\n'):undefined}))});
   }
   if(req.method==='POST'&&req.url==='/deliver'){
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>22000)return json(res,413,{error:'Message too long'});chunks.push(chunk);}const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!/^[\w-]{4,100}$/.test(body.id||'')||typeof body.text!=='string'||body.text.length>16000)return json(res,400,{error:'Invalid envelope'});
    if(deliveries[body.id])return json(res,200,{accepted:true,duplicate:true,status:deliveries[body.id].status});
    const metadata=await rpc.getConversationMetadata({conversationId:cascadeId});let offset=metadata.numSteps;
    if(!Number.isInteger(offset))throw new Error('Existing conversation step count unavailable');
    const previous=await require('./existing-chat-config.cjs').findExistingConfig(rpc,cascadeId,offset);
    if(!previous?.userConfig)throw new Error('Existing model and permission configuration unavailable');
    deliveries[body.id]={status:'sending',offset,createdAt:new Date().toISOString()};save();
    json(res,202,{accepted:true,cascadeId});
    void (async()=>{
     try{
      // Wait for an active turn (status===2) to finish so Antigravity does not silently drop non-blocking delivery.
      for(let w=0;w<80&&!stopped;w++){const snap=await snapshot();if(snap?.status!==2){offset=snap?.numTotalSteps??offset;deliveries[body.id].offset=Math.max(0,offset-1);break;}await pause(1500);}
      if(stopped)return;
      await rpc.sendUserCascadeMessage({cascadeId,items:[{chunk:{case:'text',value:body.text}}],cascadeConfig:previous.userConfig,clientType:previous.clientType,deliveryStrategy:2,blocking:false});
      deliveries[body.id].status='signalled';save();
      void observe(body.id);
     }catch(error){
      deliveries[body.id].status='unknown';save();
      try{await report('delivery-error',{id:body.id,recipient:'gemini',error:error.message});}catch{}
     }
    })();
    return;
   }
   json(res,404,{error:'Unknown route'});
  }catch(error){output.appendLine(error.message);json(res,500,{error:error.message});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(43128,'127.0.0.1',resolve);});
 output.appendLine('Native room receiver listening on loopback.');
 for(const [id,delivery] of Object.entries(deliveries))if(['sending','signalled'].includes(delivery.status))void observe(id);
 return{stop:()=>{stopped=true;return new Promise(resolve=>server.close(resolve));}};
};

