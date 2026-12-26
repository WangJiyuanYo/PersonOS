import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,CheckCheck,ChevronRight,Flag,ListChecks,Undo2} from 'lucide-react';
import {tasks} from './core';
import {useWeekFocus} from './useWeekFocus';
import type {Doc,Host,Range,Review} from './types';

type Task = ReturnType<typeof tasks>[number];
type Props = {
  todo: Doc|null; week:string; plan?:Review; host:Host; review:(r:Range)=>void;
  open:(p:string,line?:number)=>void; updated:(before:string,after:string)=>void;
};
function caption(t:Task){return t.text.replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g,'$2')}

export function TodoPanel({todo,week,plan,host,review,open,updated}:Props){
 const [expanded,expand]=useState(false);
 const [busy,lock]=useState(false);
 const [error,fail]=useState('');
 const [undo,setUndo]=useState<{text:string;item:Task}>();
 const saving=useRef(false);
 const rows=useMemo(()=>tasks(todo),[todo?.text]);
 const focus=useWeekFocus(host.vaultPath??'',week,rows);
 const pending=rows.filter(t=>!t.done), done=rows.filter(t=>t.done);
 const active=pending.filter(focus.selected), inbox=pending.filter(t=>!focus.selected(t));
 useEffect(()=>{
  if(!undo)return;
  const id=window.setTimeout(()=>setUndo(undefined),8000);
  return ()=>window.clearTimeout(id);
 },[undo]);
 async function change(t:Task,revert=false){
  if(!todo||!host.setTodo||saving.current)return;
  saving.current=true; lock(true); fail('');
  try{
   const after=await host.setTodo(todo.text,t.line,!t.done);
   updated(todo.text,after);
   setUndo(revert?undefined:{text:after,item:{...t,done:!t.done}});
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
  {plan?.actions.map(a=><button key={a.id} className="day-line" onClick={()=>review(plan)}><Flag size={15}/><span>{a.text}</span><small>周计划</small></button>)}
  {active.map(row)}
  {!active.length&&!plan?.actions.length&&!inbox.length&&<div className="day-empty"><CheckCheck size={18}/>暂时没有待办，享受这一点空闲。</div>}
  {inbox.length>0&&<div className="todo-inbox">
    <button className="quiet todo-disclose" aria-expanded={expanded} onClick={()=>expand(v=>!v)}><ChevronRight size={15}/>随手记<small aria-hidden="true">{expanded?'收起':`${inbox.length} 条`}</small></button>
    {expanded&&<><small>点「本周做」，这条待办就会显示在上方，周一自动收回。</small>{inbox.map(row)}</>}
  </div>}
  {focus.error&&<p role="alert">{focus.error}</p>}
  {error&&<p role="alert">{error}</p>}
  {undo&&undo.text===todo?.text&&<div className="todo-undo" role="status"><span>{undo.item.done?'已完成':'已恢复'} · {caption(undo.item)}</span><button disabled={busy} onClick={()=>void change(undo.item,true)}><Undo2 size={14}/>撤销</button></div>}
  {done.length>0&&<details className="todo-completed"><summary>已完成 · {done.length}</summary>{done.map(row)}</details>}
 </section>
}
