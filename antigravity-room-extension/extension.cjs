const vscode=require('vscode');
const fs=require('node:fs');
const path=require('node:path');
const root=process.env.AI_REVIEW_ROOM_DIR||vscode.workspace.getConfiguration('localAiRoom').get('dashboardDirectory');
exports.activate=async function(context){
 const output=vscode.window.createOutputChannel('Local AI Room Bridge');context.subscriptions.push(output);let receiver;
 if(!root||!fs.existsSync(path.join(root,'relay.mjs'))){output.appendLine('Set localAiRoom.dashboardDirectory to the dashboard source folder and reload the IDE.');return;}
 fs.mkdirSync(path.join(root,'.openai'),{recursive:true});
 async function connect(){
  try{
   const extension=vscode.extensions.getExtension('google.google-antigravity');
   if(!extension)throw new Error('Antigravity extension not found');
   const api=await extension.activate();
   const rpc=await api.getRpcClient();
   const diagnostic={at:new Date().toISOString(),workspace:vscode.workspace.workspaceFolders?.map(x=>x.uri.fsPath),apiKeys:Object.keys(api),rpcMethods:Object.keys(rpc)};
   fs.writeFileSync(path.join(root,'.openai/antigravity-api.json'),JSON.stringify(diagnostic,null,2));
   output.appendLine('Existing Antigravity API connected.');
   if(receiver)await receiver.stop();
   const receiverPath=path.join(root,'antigravity-receiver.cjs');delete require.cache[require.resolve(receiverPath)];
   receiver=await require(receiverPath).start({vscode,context,root,rpc,output});
  }catch(error){fs.writeFileSync(path.join(root,'.openai/antigravity-api.json'),JSON.stringify({error:error.message}));output.appendLine(error.stack||error.message);}
 }
 context.subscriptions.push(vscode.window.registerUriHandler({handleUri:connect}));
 context.subscriptions.push({dispose(){receiver?.stop();}});
 await connect();
};
