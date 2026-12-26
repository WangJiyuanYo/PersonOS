import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {ArrowRight,BookOpen,ChevronRight,Clock3,Compass,Feather,NotebookPen} from 'lucide-react';
import {Lake} from './Lake';
import {TodoPanel} from './TodoPanel';

import {rangeFor} from './review';
import type {Data,Host,Range,RecordItem} from './types';

function greeting(){const h=new Date().getHours();return h<5?'夜深了':h<11?'早上好':h<14?'中午好':h<18?'下午好':'晚上好'}
export function Today({nickname,startGoal,showRecord,updated,data,host,review,report,hidden,calendar,openDay,go}:{nickname:string;startGoal:()=>void;showRecord:(r:RecordItem)=>void;updated:(before:string|null,after:string)=>void;data:Data;host:Host;review:(r:Range)=>void;report:(msg:string)=>void;hidden:boolean;calendar:ReactNode;openDay:(date:string)=>void;go:(p:'方向'|'时间线')=>void}){
 const [hello,setHello]=useState(greeting);useEffect(()=>{const t=setInterval(()=>setHello(greeting()),60000);return()=>clearInterval(t)},[]);
 const {today,records,todo}=data;
 const date=new Date(today+'T12:00:00');const week=rangeFor('week',today);
 const weekly=data.reviews.find(r=>r.period==='week'&&r.start===week.start);
 const last=weekly?.status==='confirmed'?weekly:undefined;
 const active=records.filter(r=>!['已完成','已归档','放弃','已放弃','取消','已取消'].includes(r.status));
 const due=active.filter(r=>r.review&&r.review<=today).sort((a,b)=>a.review.localeCompare(b.review));
 const goals=active.filter(r=>['目标','愿景','年度','季度','月度'].includes(r.kind));
 const open=(path:string,line?:number)=>host.open(path,line).catch(e=>report(String(e)));
 const recent=useMemo(()=>{
  const result:Data['entries']=[];
  for(let i=data.entries.length-1;i>=0&&result.length<4;i--){
   const entry=data.entries[i];
   if(entry.date<=today&&entry.body.trim())result.push(entry);
  }
  return result;
 },[data.entries,today]);
 const dayName=(d:string)=>new Date(d+'T12:00:00').toLocaleDateString('zh-CN',{weekday:'short'});
 return <main className="mos-home today" hidden={hidden}>
  <section className="day-cover"><Lake/><div className="day-intro">
   <div className="day-date">{date.getFullYear()} 年 {date.getMonth()+1} 月 {date.getDate()} 日 <i/> 星期{'日一二三四五六'[date.getDay()]}</div>
   <h1>{hello}{nickname&&`，${nickname}`}</h1><p>{!recent.length?'点「写几句」，从第一篇日记开始。':recent[0].date===today?'今天还有什么想留给以后的自己？':'今天，有什么想记住的？'}</p>
   <div className="mos-tools"><button className="mos-primary" title="写今天的日记 · Ctrl + N" onClick={()=>openDay(today)}><Feather size={16}/>写几句</button><button onClick={()=>review(week)}>{weekly?weekly.status==='draft'?'继续本周复盘':'查看本周复盘':'本周复盘'}<ArrowRight size={15}/></button></div>
  </div></section>
  <div className="day-grid"><div className="day-stack">
   <TodoPanel week={week.start} todo={todo} plan={last} host={host} review={review} open={open} updated={updated}/>
   <section className="day-card recent-list"><header><h2><BookOpen/>最近日记</h2><button className="quiet" onClick={()=>go('时间线')}>查看全部 <ArrowRight size={14}/></button></header>
   {recent.map(e=><button key={e.path} className="day-line" onClick={()=>open(e.path)}>
    <NotebookPen size={16}/><span className="recent-copy">
     <strong>{e.date===today?'今天':(e.date.slice(0,4)!==today.slice(0,4)?e.date.slice(0,4)+' 年 ':'')+Number(e.date.slice(5,7))+' 月 '+Number(e.date.slice(8))+' 日'} <small>{dayName(e.date)}</small></strong>
     <span className="recent-preview">{e.lines[0]?.text.slice(0,160)}</span>
    </span><small>{Array.from(e.body.replace(/\s/g,'')).length} 字</small><ChevronRight size={15}/>
   </button>)}
   {!recent.length&&<p>写下第一篇日记后，这里会留下日期。</p>}</section>
  </div><div className="day-stack">{calendar}
   {due.length>0&&<section className="day-card"><header><h2><Clock3/>到期回看</h2></header>{due.map(r=><button className="day-line" key={r.id} onClick={()=>showRecord(r)}><span>{r.title}</span><small>{r.review.slice(5)}</small></button>)}</section>}
   <section className="day-card"><header><h2><Compass/>当前方向</h2><button className="quiet" aria-label="管理方向" onClick={()=>go('方向')}><ArrowRight size={16}/></button></header>
   {goals.slice(0,4).map(r=><button className="day-line" key={r.id} onClick={()=>showRecord(r)}><span>{r.title}</span><small>{r.kind}</small></button>)}
   {!goals.length&&<button className="day-new" onClick={startGoal}>＋　写下一个想做的目标</button>}</section>
  </div></div>
 </main>
}
