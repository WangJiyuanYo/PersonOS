import {app, BrowserWindow, clipboard, dialog, ipcMain, Menu, session, shell} from 'electron';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile,writeFile,rename,mkdir,stat} from 'node:fs/promises';
import {createDisk} from '../src/disk';
import {dailyDate} from '../src/core';
import {output,source} from '../src/store';
import type {RecordItem,Review} from '../src/types';

app.setName('Myself OS');
app.setAppUserModelId('local.myself.os');
const entry=join(__dirname,'index.html');
let win:BrowserWindow|undefined;
type Disk=Awaited<ReturnType<typeof createDisk>>;
let disk:Disk|undefined, stop:(()=>void)|undefined, generation=0;
let pending=0,choosing=false;
const config=()=>join(app.getPath('userData'),'workspace.json');
let unavailable=false;
const current=()=>({root:disk?.root??'',generation,documents:app.getPath('documents'),unavailable:!disk&&unavailable});
function notify(){if(win&&!win.isDestroyed())win.webContents.send('mos:changed',generation)}
async function switchTo(folder:string,remember:boolean){
 if(!folder||folder.startsWith('\\\\')||folder.startsWith('//'))throw Error('请选择本机 Markdown 资料夹');
 const next=await createDisk(resolve(folder));
 const unwatch=next.watch(notify);
 try{if(remember){const path=config();await mkdir(app.getPath('userData'),{recursive:true});await writeFile(path+'.new',JSON.stringify({root:next.root}),{encoding:'utf8',mode:0o600});await rename(path+'.new',path)}}catch(e){unwatch();throw e}
 stop?.();disk=next;stop=unwatch;generation++;return current();
}
async function restore(){
 let folder='';try{folder=JSON.parse(await readFile(config(),'utf8')).root}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT'){unavailable=true;return}}
 if(!folder)folder=app.commandLine.getSwitchValue('library');
 if(folder)try{await switchTo(folder,true)}catch{unavailable=true}
}
function handlers(){
 ipcMain.handle('mos:call',async(event,name:string,id:number,...args:unknown[])=>{
  if(!win||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==pathToFileURL(entry).href)throw Error('来源无效');
  if(name==='current')return current();
  if(id!==generation)throw Error('资料夹已切换，请重新打开记录');
  if(name==='choose'||name==='create'){
   if(choosing||pending)throw Error('正在保存，请稍后再切换');choosing=true;
   try{
    if(name==='create'){
     if(disk)throw Error('已经打开了日记文件夹');
     for(let index=1;index<=100;index++){
      const path=join(app.getPath('documents'),index===1?'Myself OS':`Myself OS (${index})`);
      try{await mkdir(path)}catch(error){
       if((error as NodeJS.ErrnoException).code==='EEXIST')continue;
       throw Error('无法在文档中创建文件夹，请选择其他可写的空文件夹。');
      }
      return await switchTo(path,true);
     }
     throw Error('同名文件夹过多，请自行选择空文件夹。');
    }
    const {filePaths,canceled}=await dialog.showOpenDialog(win,{title:'选择日记所在的文件夹（包含 Daily），或选择空文件夹',properties:['openDirectory','createDirectory'],defaultPath:disk?.root});
    return canceled?current():await switchTo(filePaths[0],true);
   }finally{choosing=false}
  }
  if(!disk||choosing)throw Error('请先选择资料夹');
  if(name==='reveal'){
   if(!(await stat(disk.root)).isDirectory()||await shell.openPath(disk.root))throw Error('无法打开文件夹，请检查保存位置。');
   return;
  }
  if(name==='copyRequest'){
    const [request]=args;
    if(typeof request!=='string'||request.length>50000)throw Error('请求格式无效');
    clipboard.writeText(request);
    return;
  }
  const [p,old,text]=args;
  pending++;
  try{
   switch(name){
    case 'load':return await disk.host.load();
    case 'addTodo':if((p===null||typeof p==='string')&&typeof old==='string')return await disk.addTodo(p,old);break;
    case 'todo':if(typeof p==='string'&&typeof old==='number'&&typeof text==='boolean')return await disk.setTodo(p,old,text);break;
    case 'review':return await disk.host.saveReview(p as Review);
    case 'record':return await disk.host.saveRecord(p as RecordItem);
    case 'read':if(typeof p==='string'&&(source(p)||output(p)))return await disk.readNote(p);break;
    case 'day':if(typeof p==='string'&&dailyDate(`Daily/${p}.md`)===p)return await disk.journal(p);break;
    case 'save':if(typeof p==='string'&&dailyDate(p)&&source(p)&&(old===null||typeof old==='string')&&typeof text==='string'&&text.trim())return await disk.saveDiary(p,old,text);break;
   }
   throw Error('请求超出读写范围');
  }finally{pending--}
 });
}
function show(){
 const w=new BrowserWindow({title:'Myself OS',width:1210,height:860,minWidth:660,minHeight:520,backgroundColor:'#faf9f4',icon:join(__dirname,'icon.ico'),show:false,autoHideMenuBar:true,webPreferences:{preload:join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,webviewTag:false,spellcheck:false}});
 win=w;
 w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 w.webContents.on('will-navigate',e=>e.preventDefault());
 w.webContents.on('will-attach-webview',e=>e.preventDefault());
 w.webContents.on('will-prevent-unload',e=>{if(dialog.showMessageBoxSync(w,{type:'warning',buttons:['继续编辑','放弃并关闭'],defaultId:0,cancelId:0,message:'还有未保存的编辑，要离开吗？'})===1)e.preventDefault()});
 w.on('close',e=>{if(pending>0){e.preventDefault();dialog.showMessageBoxSync(w,{message:'正在读取或保存，请稍后关闭。'})}});
 w.on('closed',()=>{win=undefined;stop?.()});
 w.once('ready-to-show',()=>w.show());void w.loadFile(entry);
}
if(!app.requestSingleInstanceLock())app.quit();else{
 app.on('second-instance',()=>{if(win?.isMinimized())win.restore();win?.show();win?.focus()});
 app.on('window-all-closed',()=>app.quit());
 app.whenReady().then(async()=>{
  Menu.setApplicationMenu(null);session.defaultSession.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_d,cb)=>cb({cancel:true}));
  await restore();handlers();show();
 }).catch(e=>{dialog.showErrorBox('Myself OS 启动失败',String(e));app.quit()});
}
