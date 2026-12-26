import {useState,useEffect,useCallback,useMemo,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {BookOpen,Check,FolderOpen,X} from 'lucide-react';
import {App} from '../src/App';
import type {Host} from '../src/types';
import type {Library,Note} from './preload';
import {today} from '../src/store';
import {dailyDate} from '../src/core';
const api=window.myself;
type Active=Note & {line?:number;editing:boolean};
const message=(e:unknown)=>String(e).replace(/^.*Error: /,'');
function Editor({note,id,close,changed,paths,turn}:{note:Active;id:number;close:()=>void;changed:()=>void;paths:string[];turn:(path:string)=>Promise<void>}){
 const pos=paths.indexOf(note.path);
 async function flip(direction:number){
  const path=paths[pos+direction];if(pos<0||!path||busy||editing)return;
  setBusy(true);fail('');
  try{await turn(path)}catch{fail('这篇日记可能已移动，请关闭后刷新。');setBusy(false)}
 }
 const [editing,edit]=useState(note.editing);const [busy,setBusy]=useState(false);const [error,fail]=useState('');
 const initial=useMemo(()=>note.text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'),[note.text]);
 const [draft,write]=useState(initial);
 const [discard,ask]=useState<'close'|'edit'>();
 const box=useRef<HTMLDialogElement>(null),area=useRef<HTMLTextAreaElement>(null);const day=dailyDate(note.path);
 const dirty=draft!==initial;
 function leaveEditor(){
  if(note.editing){close();return}
  write(initial);
  ask(undefined);
  fail('');
  edit(false);
 }
 const leave=()=>{if(!busy){if(dirty)ask('close');else close()}};
 const cancelEdit=()=>{if(dirty)ask('edit');else leaveEditor()};
 useEffect(()=>{const dialog=box.current!;dialog.showModal();return()=>dialog.close()},[]);
 useEffect(()=>{
  if(editing&&area.current){
   const el=area.current;el.focus();
   const lines=el.value.split('\n');
   if(note.line&&lines[note.line-1]!==undefined){
    const at=lines.slice(0,note.line).join('\n').length;
    el.setSelectionRange(at,at);
    const mirror=document.createElement('div');
    const style=getComputedStyle(el);
    Object.assign(mirror.style,{position:'absolute',visibility:'hidden',whiteSpace:'pre-wrap',overflowWrap:'anywhere',width:`${el.clientWidth}px`,boxSizing:'border-box',font:style.font,padding:style.padding,lineHeight:style.lineHeight,letterSpacing:style.letterSpacing});
    mirror.textContent=el.value.slice(0,at)+'\u200b';box.current?.append(mirror);el.scrollTop=Math.max(0,mirror.offsetHeight-el.clientHeight/2);mirror.remove();
   }else{el.setSelectionRange(el.value.length,el.value.length);el.scrollTop=el.scrollHeight}
   }else{box.current?.querySelector('article')?.focus({preventScroll:true});box.current?.querySelector('mark')?.scrollIntoView({block:'center'})}
 },[editing,note.line]);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 async function save(){if(busy||!draft.trim()||!dirty)return;setBusy(true);fail('');
  try{const newline=note.text.includes('\r\n')?'\r\n':'\n';const next=(note.text.startsWith('\uFEFF')?'\uFEFF':'')+draft.replace(/\n/g,newline);await api.save(id,note.path,note.exists?note.text:null,next);changed();close()}
  catch(e){fail(message(e)+'。当前文字仍保留在此，可先复制再重新打开。');setBusy(false)}
 }
 const weekday=day?'星期'+'日一二三四五六'[new Date(day+'T00:00:00').getDay()]:'';
 const status=!editing?'只读预览':busy?'保存中…':error?'保存失败':dirty||!note.exists?'未保存':'已保存至本机';
 return <dialog className="note-sheet" ref={box} aria-labelledby="note-title" onCancel={e=>{e.preventDefault();if(busy)return;if(discard){ask(undefined);area.current?.focus()}else if(editing)cancelEdit();else leave()}} onKeyDown={e=>{if(e.nativeEvent.isComposing)return;if(!editing&&pos>=0&&e.target instanceof HTMLElement&&e.target.tagName==='ARTICLE'&&!e.shiftKey&&!window.getSelection()?.toString()&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();void flip(e.key==='ArrowLeft'?-1:1)}if(e.ctrlKey&&e.key.toLowerCase()==='s'){e.preventDefault();if(editing)void save()}}}>
  <header>
   <div className="note-heading">
    <small><BookOpen size={15} aria-hidden="true"/>{day?(editing?'写日记':'日记原文'):'原始记录'}{day&&<span>{day===today()?'今天 · ':''}{weekday}</span>}</small>
    <h2 id="note-title">{day||note.path.split('/').pop()?.replace(/\.md$/,'')}</h2>
   </div>
   <span role="status" className={error?'failed':dirty||busy?'pending':''}>{status}</span>
   <button aria-label="关闭记录" onClick={leave} disabled={busy}><X size={18} aria-hidden="true"/></button>
  </header>
   {editing?<textarea ref={area} aria-label="日记正文" value={draft} onChange={e=>{write(e.target.value);ask(undefined)}} placeholder="今天，想记住什么？写几句就好。" disabled={busy} spellCheck={false} autoComplete="off"/>:
    <article tabIndex={0}>{initial.split('\n').map((line,i)=>i+1===note.line?<mark key={i}>{line||' '}</mark>:<div key={i}>{line||' '}</div>)}</article>}
  {error&&<p role="alert">{error}</p>}
  <footer>
   {discard?<>
    <span>尚未保存这次修改</span>
     <button disabled={busy} onClick={()=>{ask(undefined);area.current?.focus()}}>继续编辑</button>
     <button disabled={busy} className="discard" onClick={discard==='close'?close:leaveEditor}>放弃修改</button>
   </>:editing?<>
    <span><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></svg>{Array.from(draft.replace(/\s/g,'')).length} 字 <kbd>Ctrl + S</kbd></span>
     <button disabled={busy} onClick={cancelEdit}>取消</button>
    <button className="emphasis" onClick={save} disabled={busy||!dirty||!draft.trim()}><Check size={16} aria-hidden="true"/>保存日记</button>
   </>:<>
    <span>{note.line?'原文第 '+note.line+' 行':'只读预览'}<small className="note-path">{note.path}</small></span>
    {day&&pos>=0&&<><button disabled={busy||pos===0} aria-label="上一篇日记" title="上一篇日记 · ←" onClick={()=>void flip(-1)}>←</button><button disabled={busy||pos===paths.length-1} aria-label="下一篇日记" title="下一篇日记 · →" onClick={()=>void flip(1)}>→</button></>}
    {day&&<button disabled={busy} className="emphasis" onClick={()=>{fail('');edit(true)}}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 16 12-12a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/></svg>编辑日记</button>}
    <button onClick={leave}>关闭</button>
   </>}
  </footer>
 </dialog>
}
function Workspace(){
 const [library,setLibrary]=useState<Library>();const [active,activate]=useState<Active>();const [error,fail]=useState('');const [saved,showSaved]=useState(false);
 const [dark,setDark]=useState(()=>localStorage.getItem('theme')?localStorage.getItem('theme')==='dark':matchMedia('(prefers-color-scheme:dark)').matches);
 const paths=useRef<string[]>([]),opening=useRef(false),returnFocus=useRef<HTMLElement>(undefined);
 const unsaved=useRef(0);const refresh=useRef<()=>void>(()=>{});
 const id=library?.generation??0;
 useEffect(()=>{api.current().then(setLibrary).catch(e=>fail(message(e)))},[]);
 useEffect(()=>{document.body.classList.toggle('theme-dark',dark);localStorage.setItem('theme',dark?'dark':'light')},[dark]);
 useEffect(()=>{if(saved){const t=setTimeout(()=>showSaved(false),2600);return()=>clearTimeout(t)}},[saved]);
 const choose=useCallback(async()=>{if(unsaved.current||document.querySelector('.mos-editor')){fail('请先保存或取消当前编辑，再切换资料夹。');return}try{const lib=await api.choose(id);if(lib.generation!==id){activate(undefined);setLibrary(lib);fail('')}}catch(e){fail(message(e))}},[id]);
 const rememberFocus=useCallback(()=>{
  const focused=document.activeElement;
  if(focused instanceof HTMLElement&&!focused.closest('.note-sheet'))returnFocus.current=focused;
 },[]);
 const closeNote=()=>{
  activate(undefined);
  const trigger=returnFocus.current;
  returnFocus.current=undefined;
  requestAnimationFrame(()=>{if(trigger?.isConnected)trigger.focus({preventScroll:true})});
 };
 const openDay=useCallback(async(date:string)=>{if(opening.current)return;opening.current=true;rememberFocus();try{const note=await api.day(id,date);fail('');activate({...note,editing:true})}catch(e){fail(message(e))}finally{opening.current=false}},[id,rememberFocus]);
 const read=useCallback(async(p:string,line?:number)=>{if(opening.current)return;opening.current=true;rememberFocus();try{const note=await api.read(id,p);if(!note.exists)throw Error('文件已移动，请刷新后重试。');fail('');activate({...note,line,editing:false})}finally{opening.current=false}},[id,rememberFocus]);
 const host=useMemo<Host>(()=>({vaultPath:library?.root,setTodo:(previous,line,done)=>api.todo(id,previous,line,done),load:async()=>{const data=await api.load(id);paths.current=data.entries.filter(e=>e.body.trim()).map(e=>e.path);return data},saveReview:r=>api.review(id,r),saveRecord:r=>api.record(id,r),
  open:read,journal:()=>openDay(today()),
  subscribe:cb=>{refresh.current=cb;let last=today();const timer=setInterval(()=>{if(today()!==last){last=today();cb()}},30000);const stop=api.listen(id,cb);return()=>{clearInterval(timer);stop()}}
 }),[id,library,openDay,read]);
 const desktop=useMemo(()=>({root:library?.root||'',choose,toggleTheme:()=>setDark(d=>!d),openDay,dirty:(n:number)=>{unsaved.current=n}}),[library,choose,openDay]);
 return <>{library?.root?<App key={id} host={host} desktop={desktop}/>:<main className="start"><BookOpen size={36}/><h1>Myself OS</h1><p>选择包含 Daily 的目录，也可以从空文件夹开始。</p><button className="emphasis" disabled={!library} onClick={choose}><FolderOpen size={17}/>选择资料夹</button></main>}
 {active&&<Editor key={active.path} paths={paths.current} turn={read} note={active} id={id} close={closeNote} changed={()=>{showSaved(true);refresh.current()}}/>}
 {(error||saved)&&<div className="toast" role="status" onClick={()=>{fail('');showSaved(false)}}>{error||'日记已保存在本机'}</div>}</>
}
createRoot(document.getElementById('root')!).render(<Workspace/>);
