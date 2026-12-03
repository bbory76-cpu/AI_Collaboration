// Automatic chat routing; legacy receiver is retained in antigravity-receiver.cjs.
const http=require('node:http');const fs=require('node:fs');const path=require('node:path');
exports.start=async function({root,rpc,output,context,targetResolver,port=43128,reporter}){
 const config=JSON.parse(fs.readFileSync(path.join(root,'.openai/native-chat-bridge.json'),'utf8'));
 const connection=JSON.parse(fs.readFileSync(path.join(root,'.openai/native-room-connection.json'),'utf8'));
 const {resolveAntigravityTarget}=require('./chat-targets.cjs');
 const stateDb=context?.storageUri?.fsPath?path.join(path.dirname(context.storageUri.fsPath),'state.vscdb'):null;
 const resolveTarget=targetResolver||(()=>{if(!stateDb)throw Error('현재 안티그래비티 작업공간을 확인하지 못했습니다.');return resolveAntigravityTarget(stateDb);});
 const statePath=path.join(root,'.openai/native-room-receiver-state.json');let deliveries={};try{deliveries=JSON.parse(fs.readFileSync(statePath,'utf8'));}catch{}
 let stopped=false;const observers=new Set();
 const save=()=>fs.writeFileSync(statePath,JSON.stringify(deliveries,null,2));
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const report=reporter||async function(endpoint,body){const response=await fetch('http://127.0.0.1:43127/api/native-room/'+endpoint,{method:'POST',headers:{Authorization:'Bearer '+connection.token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(5000)});if(!response.ok)throw new Error('Dashboard response '+response.status);};
 async function observe(id){
  if(observers.has(id))return;observers.add(id);const delivery=deliveries[id];const cascadeId=delivery.cascadeId||config.antigravityConversationId;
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
 async function snapshot(){const {id:cascadeId}=await resolveTarget();return rpc.getCascadeTrajectory({cascadeId});}
 const server=http.createServer(async(req,res)=>{
  try{
   if(req.headers.host!=='127.0.0.1:'+server.address().port||req.headers.authorization!=='Bearer '+connection.token)return json(res,403,{error:'Local room authorization required'});
   if(req.method==='GET'&&req.url==='/status'){const target=await resolveTarget();await rpc.getConversationMetadata({conversationId:target.id});return json(res,200,{connected:true,cascadeId:target.id,mode:target.mode});}
   if(req.method==='GET'&&req.url==='/snapshot'){
    const result=await snapshot();const steps=result.trajectory?.steps||[];
    return json(res,200,{status:result.status,numTotalSteps:result.numTotalSteps,steps:steps.slice(-8).map(step=>({type:step.type,status:step.status,kind:step.step?.case,text:step.step?.case==='plannerResponse'?step.step.value.response:step.step?.case==='userInput'?step.step.value.items?.filter(x=>x.chunk?.case==='text').map(x=>x.chunk.value).join('\n'):undefined}))});
   }
   if(req.method==='POST'&&req.url==='/deliver'){
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>22000)return json(res,413,{error:'Message too long'});chunks.push(chunk);}const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!/^[\w-]{4,100}$/.test(body.id||'')||typeof body.text!=='string'||body.text.length>16000)return json(res,400,{error:'Invalid envelope'});
    if(deliveries[body.id])return json(res,200,{accepted:true,duplicate:true,status:deliveries[body.id].status});
    const {id:cascadeId}=await resolveTarget();
    const metadata=await rpc.getConversationMetadata({conversationId:cascadeId});const offset=metadata.numSteps;
    if(!Number.isInteger(offset))throw new Error('Existing conversation step count unavailable');
    const tail=await rpc.getCascadeTrajectorySteps({cascadeId,stepOffset:Math.max(0,offset-100)});
    const previous=tail.steps?.findLast(step=>step.step?.case==='userInput'&&step.step.value.userConfig)?.step.value;
    if(!previous?.userConfig)throw new Error('Existing model and permission configuration unavailable');
    deliveries[body.id]={status:'sending',cascadeId,offset,createdAt:new Date().toISOString()};save();
    try{await rpc.sendUserCascadeMessage({cascadeId,items:[{chunk:{case:'text',value:body.text}}],cascadeConfig:previous.userConfig,clientType:previous.clientType,deliveryStrategy:2,blocking:false});deliveries[body.id].status='signalled';save();}
    catch(error){deliveries[body.id].status='unknown';save();throw error;}
    json(res,202,{accepted:true,cascadeId});void observe(body.id);return;
   }
   json(res,404,{error:'Unknown route'});
  }catch(error){output.appendLine(error.message);json(res,500,{error:error.message});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 output.appendLine('Native room receiver listening on loopback.');
 for(const [id,delivery] of Object.entries(deliveries))if(['sending','signalled'].includes(delivery.status))void observe(id);
 return{port:server.address().port,stop:()=>{stopped=true;return new Promise(resolve=>server.close(resolve));}};
};
