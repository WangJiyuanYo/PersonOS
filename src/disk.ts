import {lstat,mkdir,open,readdir,realpath,rename,unlink,link} from 'node:fs/promises';
import {constants,watch as watchFiles} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {dailyDate,parseDiary,tasks} from './core';
import {makeHost,output,REC,REV,RUN,safe,source,TODO} from './store';
import type {Host} from './types';

type Note={path:string;text:string;exists:boolean};
const conflict=()=>Error('保存冲突，文件已被修改或占用，请重新打开。');
const invalid=()=>Error('未授权的路径或链接');
function valid(path:string){
 return safe(path)&&!/[<>"|?*]/.test(path)&&!path.split('/').some(part=>/^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/i.test(part));
}
function code(e:unknown){return (e as NodeJS.ErrnoException).code}
async function stat(file:string){
 try{return await lstat(file,{bigint:true})}catch(e){if(code(e)!=='ENOENT')throw e}
}
function normal(text:string){return text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')}
function formatted(old:string,next:string,diary:boolean){
 const before=normal(old),after=normal(next);
 const newline=old.match(/\r\n?|\n/)?.[0]??next.match(/\r\n?|\n/)?.[0]??'\n';
 if(diary&&after.startsWith(before)){
  return old+after.slice(before.length).replace(/\n/g,newline);
 }
 return (old.startsWith('\uFEFF')?'\uFEFF':'')+after.replace(/\n/g,newline);
}

export async function createDisk(root:string):Promise<{
 root:string;host:Host;readNote(path:string):Promise<Note>;journal(date:string):Promise<Note>;
 setTodo(previous:string,line:number,done:boolean):Promise<string>;
 addTodo(previous:string|null,title:string):Promise<string>;
 saveDiary(path:string,previous:string|null,next:string):Promise<void>;watch(cb:()=>void):()=>void;
}>{
 if(!root.trim())throw invalid();
 root=resolve(root);
 const base=await stat(root);
 if(!base?.isDirectory()||base.isSymbolicLink())throw invalid();
 root=await realpath(root);
 async function directory(parts:string[],create=false,skipUnsafe=false){
  let dir=root;
  const current=await stat(dir);
  if(!current?.isDirectory()||current.ino!==base!.ino||current.dev!==base!.dev)throw invalid();
  for(const part of parts){
   dir=join(dir,part);
   let info=await stat(dir);
   if(!info&&create){
    try{await mkdir(dir)}catch(e){if(code(e)!=='EEXIST')throw e}
    info=await stat(dir);
   }
   if(!info)return false;
   if(!info.isDirectory()||info.isSymbolicLink()){
    if(skipUnsafe)return false;
    throw invalid();
   }
  }
  return true;
 }
 async function inspect(path:string){
  if(!valid(path)||!(source(path)||output(path)))throw invalid();
  if(!await directory(path.split('/').slice(0,-1)))return;
  const info=await stat(join(root,path));
  if(info&&(!info.isFile()||info.nlink!==1n))throw invalid();
  return info;
 }
 async function readNote(path:string):Promise<Note>{
  const info=await inspect(path);
  if(!info)return {path,text:'',exists:false};
  const file=await open(join(root,path),constants.O_RDONLY|(constants.O_NOFOLLOW??0));
  try{
   const actual=await file.stat({bigint:true});
   if(actual.dev!==info.dev||actual.ino!==info.ino||actual.nlink!==1n)throw invalid();
   const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.readFile());
   return {path,text,exists:true};
  }finally{await file.close()}
 }
 async function list(date?:string){
  const paths:string[]=[];
  async function walk(dir:string){
   if(!await directory(dir.split('/'),false,true))return;
   const candidates:string[]=[];
   for(const entry of await readdir(join(root,dir),{withFileTypes:true})){
    const path=dir+'/'+entry.name;
    if(!valid(path)||entry.isSymbolicLink())continue;
    if(entry.isDirectory())await walk(path);
    else if(entry.isFile()&&(date?dailyDate(path)===date:source(path)||output(path)))candidates.push(path);
   }
   for(let i=0;i<candidates.length;i+=16){
    await Promise.all(candidates.slice(i,i+16).map(async path=>{
     const info=await stat(join(root,path));
     if(info?.isFile()&&info.nlink===1n)paths.push(path);
    }));
   }
  }
  await walk('Daily');
  if(!date){
   await walk(REV.slice(0,-1));await walk(REC.slice(0,-1));
   for(const path of [TODO,RUN]){
    if(!await directory(path.split('/').slice(0,-1),false,true))continue;
    const info=await stat(join(root,path));
    if(info?.isFile()&&info.nlink===1n)paths.push(path);
   }
  }
  return paths.sort();
 }
 async function journal(date:string):Promise<Note>{
  const path=`Daily/${date}.md`;
  if(typeof date!=='string'||dailyDate(path)!==date)throw invalid();
  const matches=await list(date);
  // Within each content tier prefer archived entries, then stable path order.
  matches.sort((a,b)=>Number(b.includes('/',6))-Number(a.includes('/',6)));
  let fallback:Note|undefined;
  for(const p of matches){
   const note=await readNote(p);
   if(!note.exists)continue;
   if(parseDiary(note)?.body.trim())return note;
   fallback??=note;
  }
  return fallback??readNote(path);
 }
 async function setTodo(previous:string,line:number,done:boolean){
  if(typeof previous!=='string'||typeof done!=='boolean'||!Number.isSafeInteger(line)||line<1)throw invalid();
  const task=tasks({path:TODO,text:previous}).find(t=>t.line===line);
  if(!task||task.done===done)throw conflict();
  // Keep the exact original delimiters, including mixed line endings and BOM.
  const parts=previous.split(/(\r\n?|\n)/);
  const index=2*(line-1);
  const marker=/^(\s*(?:[-+*]|\d+[.)])\s+\[)[ xX](?=\])/;
  if(!marker.test(parts[index]))throw conflict();
  parts[index]=parts[index].replace(marker,(_,prefix:string)=>prefix+(done?'x':' '));
  const next=parts.join('');
  await write(TODO,previous,next,false);
  return next;
 }
 async function addTodo(previous:string|null,title:string){
  if(previous!==null&&typeof previous!=='string'||typeof title!=='string'||!title.trim()||/[\r\n\0]/.test(title))throw invalid();
  const original=previous??'';
  const newline=original.match(/\r\n?|\n/)?.[0]??'\n';
  const separator=original&&original!=='\uFEFF'&&!/[\r\n]$/.test(original)?newline:'';
  const next=original+separator+'- [ ] '+title.trim()+newline;
  const last=tasks({path:TODO,text:next}).at(-1);
  if(last?.line!==next.split(/\r\n?|\n/).length-1)throw Error('请先闭合 Todo.md 末尾的代码块');
  await write(TODO,previous,next,false);
  return next;
 }
 async function write(path:string,previous:string|null,next:string,diary:boolean){
  const date=dailyDate(path);
  if(!valid(path)||!(diary?date:output(path)||path===TODO)||typeof next!=='string')throw invalid();
  if(diary&&!next.trim())throw Error('不能保存空白日记');
  if(diary&&previous===null&&path!==`Daily/${date}.md`)throw invalid();
  const parents=path.split('/').slice(0,-1);
  const target=join(root,path);
  if(!await directory(parents,previous===null))throw invalid();
  // Exclusive staging file doubles as a lock across instances and processes.
  const temp=join(dirname(target),'.'+path.split('/').at(-1)+'.myself-os.tmp');
  const info=await inspect(path);
  if(!!info!==(previous!==null))throw conflict();
  const file=await open(temp,'wx',info?Number(info.mode&0o777n):0o600).catch(e=>{throw code(e)==='EEXIST'?conflict():e});
  const staged=await file.stat({bigint:true});
  async function ownsTemp(){
   if(!await directory(parents))return false;
   const current=await stat(temp);
   return current?.isFile()&&current.ino===staged.ino&&current.dev===staged.dev;
  }
  let moved=false;
  try{
   await file.writeFile(previous===null||path===TODO?next:formatted(previous,next,diary),'utf8');
   await file.sync();await file.close();
   if(previous===null){
    if(diary&&date&&(await list(date)).length)throw conflict();
    if(await inspect(path)||!await ownsTemp())throw conflict();
    // Publish without replacing a file created by another editor.
    await link(temp,target);
   }else{
    const current=await readNote(path);
    if(!current.exists||current.text!==previous||!await ownsTemp())throw conflict();
    await rename(temp,target);moved=true;
   }
  }finally{
   await file.close();
   if(!moved&&await ownsTemp())await unlink(temp).catch(e=>{if(code(e)!=='ENOENT')throw e});
  }
 }
 // makeHost remembers its encoded LF text. Keep the exact on-disk version for CAS.
 const saved=new Map<string,{encoded:string;raw:string}>();
 const host=makeHost({list:()=>list(),async read(path){
  const note=await readNote(path);if(!note.exists)throw conflict();return note.text;
 },async write(path,text,previous){
  const last=saved.get(path);
  const old=last&&last.encoded===previous?last.raw:previous??null;
  await write(path,old,text,false);
  saved.set(path,{encoded:text,raw:old===null?text:formatted(old,text,false)});
 },async open(){throw Error('请由宿主打开笔记')},async journal(){throw Error('请由宿主打开日记')}});
 function watch(cb:()=>void){
  let timer:ReturnType<typeof setTimeout>|undefined;
  const watcher=watchFiles(root,{recursive:true,persistent:false},(_,name)=>{
   if(name){
    const path=name.replace(/\\/g,'/');
    if(!valid(path)||!(source(path)||output(path)||path==='Daily'||path.startsWith('Daily/')&&!path.endsWith('.md')||[RUN,REV,REC].some(p=>p.startsWith(path+'/'))))return;
   }
   clearTimeout(timer);timer=setTimeout(cb,180);
  });
  const stop=()=>{clearTimeout(timer);watcher.close()};
  watcher.once('error',()=>{stop();cb()});
  return stop;
 }
 return {root,host,readNote,journal,setTodo,addTodo,saveDiary:(path,previous,next)=>write(path,previous,next,true),watch};
}
