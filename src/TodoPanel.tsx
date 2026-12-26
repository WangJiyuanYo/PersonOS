import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,CheckCheck,ChevronRight,Flag,ListChecks,Plus,Search,Undo2,X} from 'lucide-react';
import {tasks} from './core';
import {useWeekFocus} from './useWeekFocus';
import type {Doc,Host,Range,Review} from './types';

type Task = ReturnType<typeof tasks>[number];
type Props = {
  todo: Doc|null; week:string; plan?:Review; host:Host; review:(r:Range)=>void;
  open:(p:string,line?:number)=>void; updated:(before:string|null,after:string)=>void;
};
function caption(t:Task){return t.text.replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g,'$2')}

export function TodoPanel({todo,week,plan,host,review,open,updated}:Props){
 const [expanded,expand]=useState(false);
 const [draft,setDraft]=useState('');
 const [added,setAdded]=useState('');
 const [query,setQuery]=useState<string|null>(null);
 const field=useRef<HTMLInputElement>(null);
 const [busy,lock]=useState(false);
 const [error,fail]=useState('');
 const [undo,setUndo]=useState<{text:string;items:Task[]}>();
 const latest=undo?.text===todo?.text?undo?.items.at(-1):undefined;
 const saving=useRef(false);
 const rows=useMemo(()=>tasks(todo),[todo?.text]);
 const focus=useWeekFocus(host.vaultPath??'',week,rows);
 const pending=rows.filter(t=>!t.done), done=rows.filter(t=>t.done);
 const active=pending.filter(focus.selected), inbox=pending.filter(t=>!focus.selected(t));
 const keyword=query?.trim().toLowerCase();
 const matches=keyword?[...active,...inbox,...done].filter(item=>item.text.toLowerCase().includes(keyword)):[];
 function switchMode(){
  setAdded('');
  setQuery(query===null?'':null);
  field.current?.focus();
 }
 async function add(){
  if(!host.addTodo||saving.current||!draft.trim())return;
  const before=todo?.text??null;
  saving.current=true;lock(true);fail('');setAdded('');
  field.current?.focus();
  try{
   const after=await host.addTodo(before,draft);
   updated(before,after);
   if(undo&&undo.text===before)setUndo({...undo,text:after});
   setAdded(draft.trim());setDraft('');expand(true);
  }catch(error){
   const message=String(error);
   fail(message.includes('冲突')?'清单已变更，输入已保留。刷新后请重试。':message.includes('代码块')?'请先闭合 Todo.md 末尾的代码块。':'添加失败，输入已保留。请检查 Todo.md 是否可写。');
  }finally{saving.current=false;lock(false)}
 }
 useEffect(()=>{
  if(!undo||busy)return;
  if(undo.text!==todo?.text){setUndo(undefined);return}
  const id=window.setTimeout(()=>setUndo(undefined),8000);
  return ()=>window.clearTimeout(id);
 },[undo,busy,todo?.text]);
 async function change(t:Task,revert=false){
  if(!todo||!host.setTodo||saving.current)return;
  saving.current=true; lock(true); fail('');setAdded('');
  try{
   const after=await host.setTodo(todo.text,t.line,!t.done);
   updated(todo.text,after);
   const history=undo?.text===todo.text?undo.items:[];
   const items=revert?history.slice(0,-1):[...history.slice(-19),{...t,done:!t.done}];
   setUndo(items.length?{text:after,items}:undefined);
  }catch(e){
   fail(String(e).includes('冲突')?'清单已在其他地方修改，未覆盖。请刷新后重新勾选。':'未能更新 Todo.md，请检查文件是否可写，刷新后重试。');
  }finally{saving.current=false;lock(false)}
 }
 function row(t:Task){const title=caption(t),pinned=focus.selected(t);return <div key={t.line} className="day-line todo-line">
   <label className="todo-check" title={t.done?'标为未完成':'标为完成'}>
    <input type="checkbox" aria-label={title} checked={t.done} disabled={busy||!host.setTodo} onChange={()=>void change(t)}/>
   </label>
   <button className="todo-title" title="查看原文" onClick={()=>open(todo!.path,t.line)}><span>{title}</span><ChevronRight size={15}/></button>
   {!t.done&&<button className="quiet todo-pin" disabled={!focus.ready||busy} aria-label={(pinned?'移回随手记':'本周做')+' · '+title} title={pinned?'从首页移回随手记':'只在本周展示，周一自动收回'} onClick={()=>focus.toggle(t)}>{pinned?'收起':'本周做'}</button>}
 </div>}
 return <section className="day-card todo-panel" aria-label="手头的事">
  <header><h2><ListChecks/>手头的事</h2>{todo&&<button className="quiet" onClick={()=>open(todo.path)}>查看原文 <ArrowUpRight size={14}/></button>}</header>
  {host.addTodo&&<form className="todo-tools" onSubmit={event=>{event.preventDefault();if(query===null)void add()}}>
   <input ref={field} aria-label={query===null?'新增待办':'搜索待办'} placeholder={query===null?'记一件事，回车添加':'搜索待办和已完成项'}
    value={query??draft} readOnly={busy&&query===null}
    onChange={event=>{setAdded('');if(query===null)setDraft(event.target.value);else setQuery(event.target.value)}}
    onKeyDown={event=>{if(event.nativeEvent.isComposing)return;if(event.key==='Escape'&&query!==null){event.preventDefault();switchMode()}}}/>
   {query===null&&<button type="submit" aria-label="添加待办" title="添加到随手记" disabled={busy||!draft.trim()}><Plus size={17}/></button>}
   {(rows.length>0||query!==null)&&<button type="button" aria-label={query===null?'查找待办':'退出搜索'} title={query===null?'查找待办':'退出搜索 (Esc)'} onClick={switchMode}>{query===null?<Search size={16}/>:<X size={16}/>}</button>}
  </form>}
  {added&&inbox.some(item=>item.text===added)&&<small className="todo-added" role="status">已添加到随手记 · {added}</small>}
  {keyword?<div className="todo-results">
   <small role="status">{matches.length?`找到 ${matches.length} 条 · 含已完成项`:'没有匹配的待办'}</small>
   {matches.map(row)}
  </div>:<>
  {plan?.actions.map(a=><button key={a.id} className="day-line" onClick={()=>review(plan)}><Flag size={15}/><span>{a.text}</span><small>周计划</small></button>)}
  {active.map(row)}
  {!active.length&&!plan?.actions.length&&!inbox.length&&<div className="day-empty"><CheckCheck size={18}/>暂时没有待办，享受这一点空闲。</div>}
  {inbox.length>0&&<div className="todo-inbox">
    <button className="quiet todo-disclose" aria-expanded={expanded} onClick={()=>expand(v=>!v)}><ChevronRight size={15}/>随手记<small aria-hidden="true">{expanded?'收起':`${inbox.length} 条`}</small></button>
    {expanded&&<><small>点「本周做」，这条待办就会显示在上方，周一自动收回。</small>{inbox.map(row)}</>}
  </div>}
  </>}
  {focus.error&&<p role="alert">{focus.error}</p>}
  {error&&<p role="alert">{error}</p>}
  {latest&&<div className="todo-undo" role="status"><span>{latest.done?'已完成':'已恢复'} · {caption(latest)}</span><button disabled={busy} onClick={()=>void change(latest,true)}><Undo2 size={14}/>撤销</button></div>}
  {done.length>0&&<details hidden={!!keyword} className="todo-completed"><summary>已完成 · {done.length}</summary>{done.map(row)}</details>}
 </section>
}
