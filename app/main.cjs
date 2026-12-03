const {app,BrowserWindow,WebContentsView,ipcMain,Menu,Tray,nativeImage,dialog,shell}=require('electron');
const fs=require('node:fs');const path=require('node:path');const {pathToFileURL}=require('node:url');
const {ServerController,ORIGIN}=require('./server-controller.cjs');
app.setName('AI Review Desk');app.setPath('userData',path.join(app.getPath('appData'),'AI Review Desk'));app.setAppUserModelId('local.ai.review.desk');
if(!app.requestSingleInstanceLock()){app.quit();}else{
 let win,view,tray,controller,settings,settingsPath,lastState=null,refreshing=null,loaded=false,quitting=false;
 const uiFile=path.join(__dirname,'index.html');
 function icon(){const size=32,b=Buffer.alloc(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,d=(x-15.5)**2+(y-15.5)**2;if(d<225){b[i]=246;b[i+1]=148;b[i+2]=55;b[i+3]=255;}if(((x-11)**2+(y-15)**2<16)||((x-21)**2+(y-15)**2<16)){b[i]=255;b[i+1]=255;b[i+2]=255;b[i+3]=255;}}return nativeImage.createFromBitmap(b,{width:size,height:size});}
 function show(){if(win){win.show();win.focus();}}
 function layout(){if(!win||!view)return;const [width,height]=win.getContentSize();view.setBounds({x:0,y:104,width,height:lastState?.server.connected?Math.max(0,height-104):0});}
 function localUrl(url){try{return new URL(url).origin===ORIGIN;}catch{return false;}}
 async function refresh(){
  if(refreshing)return refreshing;
  refreshing=(async()=>{
   try{lastState=await controller.state();}catch(error){lastState={server:{connected:false,owned:false},ai:{codex:null,gemini:null},error:error.message,sourceDirectory:settings.sourceDirectory||''};}
   layout();
   if(lastState.server.connected&&!loaded){try{await view.webContents.loadURL(ORIGIN+'/#native-room');loaded=true;}catch(error){lastState.error=error.message;}}
   if(!lastState.server.connected)loaded=false;
   if(win&&!win.isDestroyed())win.webContents.send('desk:state',lastState);
   return lastState;
  })();try{return await refreshing;}finally{refreshing=null;}
 }
 const trusted=event=>win&&event.sender===win.webContents&&event.senderFrame?.url===pathToFileURL(uiFile).href;
 function handle(name,action){ipcMain.handle(name,async(event,...args)=>{if(!trusted(event))throw Error('앱 제어 화면에서만 사용할 수 있습니다.');try{return {ok:true,value:await action(...args)};}catch(error){return {ok:false,error:error.message};}});}
 app.on('second-instance',show);
 app.whenReady().then(async()=>{
  const dataDir=app.getPath('userData');fs.mkdirSync(dataDir,{recursive:true});settingsPath=path.join(dataDir,'settings.json');
  try{settings=JSON.parse(fs.readFileSync(settingsPath,'utf8'));}catch{settings={sourceDirectory:'',nodePath:'node'};}
  controller=new ServerController({settings,logPath:path.join(dataDir,'server.log')});
  win=new BrowserWindow({width:1440,height:960,minWidth:760,minHeight:600,title:'AI Review Desk',backgroundColor:'#0d1320',icon:icon(),webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.setMenuBarVisibility(false);
  view=new WebContentsView({webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,partition:'persist:review-desk-dashboard'}});win.contentView.addChildView(view);layout();
  view.webContents.on('will-navigate',(event,url)=>{if(!localUrl(url))event.preventDefault();});
  view.webContents.setWindowOpenHandler(({url})=>{if(/^https?:\/\//i.test(url))void shell.openExternal(url);return {action:'deny'};});
  view.webContents.session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',(event,url)=>{if(url!==pathToFileURL(uiFile).href)event.preventDefault();});
  win.on('resize',layout);win.on('close',event=>{if(!quitting){event.preventDefault();win.hide();}});
  win.on('closed',()=>{if(view&&!view.webContents.isDestroyed())view.webContents.close();});
  tray=new Tray(icon());tray.setToolTip('AI Review Desk · 창을 닫아도 서버 연결 유지');tray.on('double-click',show);
  tray.setContextMenu(Menu.buildFromTemplate([{label:'대시보드 열기',click:show},{label:'연결 상태 확인',click:()=>{show();void refresh();}},{type:'separator'},{label:'앱 종료 (서버 유지)',click:()=>{quitting=true;app.quit();}}]));
  handle('desk:state',refresh);
  handle('desk:start',async()=>{const result=await controller.ensure();await refresh();return result;});
  handle('desk:stop',async()=>{const result=await controller.stop();await refresh();return result;});
  handle('desk:reload',async()=>{loaded=false;return refresh();});
  handle('desk:source',async()=>{
   const selected=await dialog.showOpenDialog(win,{title:'기존 review-dashboard 폴더 선택',properties:['openDirectory']});if(selected.canceled)return null;
   const root=selected.filePaths[0];if(!fs.existsSync(path.join(root,'relay.mjs')))throw Error('relay.mjs가 있는 review-dashboard 폴더를 선택해 주세요.');
   settings.sourceDirectory=root;fs.writeFileSync(settingsPath,JSON.stringify(settings,null,2));return refresh();
  });
  handle('desk:logs',()=>shell.openPath(dataDir));
  await win.loadFile(uiFile);
  await refresh();
  if(!lastState.server.connected&&settings.sourceDirectory){try{await controller.ensure();await refresh();}catch(error){win.webContents.send('desk:error',error.message);}}
  setInterval(()=>void refresh(),12000);
 });
 app.on('before-quit',()=>{quitting=true;});
 app.on('window-all-closed',()=>{if(quitting)app.quit();});
}
