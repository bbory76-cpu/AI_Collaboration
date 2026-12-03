const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desk',Object.freeze({
 state:()=>ipcRenderer.invoke('desk:state'),start:()=>ipcRenderer.invoke('desk:start'),stop:()=>ipcRenderer.invoke('desk:stop'),reload:()=>ipcRenderer.invoke('desk:reload'),source:()=>ipcRenderer.invoke('desk:source'),logs:()=>ipcRenderer.invoke('desk:logs'),
 onState:callback=>{ipcRenderer.on('desk:state',(_event,state)=>callback(state));},
 onError:callback=>{ipcRenderer.on('desk:error',(_event,message)=>callback(message));}
}));
