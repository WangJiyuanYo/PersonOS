import {useState,useMemo,useEffect,useLayoutEffect,useRef,useDeferredValue,type KeyboardEvent} from 'react';
import {BookMarked,Mail,Compass,Flag,FlaskConical,Signpost,CalendarDays,CalendarRange,CalendarCheck,ShieldCheck,Folder,HardDrive, Plus, ArrowUpRight, Search, X} from 'lucide-react';
import {search} from './core';
import type {Data,Host,RecordItem,Kind,Evidence} from './types';
import {recordPath} from './store';

type Props={page:'方向'|'时间线'|'镜子'|'设置';data:Data;host:Host;reload:()=>Promise<unknown>;onEditing?:(active:boolean)=>void;startGoal?:number};
const plans:Kind[]=['愿景','年度','季度','月度','目标','决策','实验'];
const hints:Partial<Record<Kind,string>>={目标:'为什么想做？怎样算完成？什么情况下值得停下？',决策:'有哪些选项？为什么这样选？预期、风险和实际结果分别是什么？',实验:'想验证什么？准备怎么做？观察什么？有哪些其他解释？',洞察:'我观察到了什么？有什么例外？现在还认同吗？',章节:'这段日子发生了什么？我想留下什么？',来信:'想对未来的自己说些什么？到期前系统会隐藏正文，文件仍是可读的 Markdown。'};
const areas=['身心健康','职业发展','财富管理','关系与情感','学习与认知','创造与项目','生活与体验'];
const labels=['进行中','已完成','延后','放弃','已归档'];
function kindName(kind:Kind){
 return kind==='章节'?'人生阶段':kind==='来信'?'给未来的信':kind;
}
const simple=(s:string)=>s.replace(/\s+/g,' ').slice(0,128);
function excerpt(text:string,query:string){
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 if(!terms.length)return simple(text);
 const lower=text.toLowerCase();
 const start=Math.max(0,lower.indexOf(terms[0])-34);
 const end=Math.min(text.length,start+Math.max(128,terms[0].length+42));
 const term=new RegExp('('+terms.map(word=>word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','giu');
 return <>{start>0&&'…'}{text.slice(start,end).split(term).map((part,i)=>i%2?<mark key={i}>{part}</mark>:part)}{end<text.length&&'…'}</>;
}
function Quote({e,host,query='',timeline=false}:{e:Evidence;host:Host;query?:string;timeline?:boolean}){
 const [error,set]=useState(false);
 return <div className="mos-quote"><button type="button" className="mos-row" title={`${e.path} · 第 ${e.line} 行`} onClick={()=>host.open(e.path,e.line).catch(()=>set(true))}>
  {timeline?<time dateTime={e.date}><span className="date-prefix">{e.date.slice(0,8)}</span>{e.date.slice(8)}<small>周{'日一二三四五六'[new Date(e.date+'T12:00:00').getDay()]}</small></time>:<small>{e.date} · {e.line} 行</small>}
  <span>{excerpt(e.quote,query)}</span><ArrowUpRight size={14}/></button>{error&&<small>原文已移动或不可用</small>}</div>
}
function Editor({start,props,close}:{start:RecordItem;props:Props;close:(saved?:boolean)=>void}){
 const {host,data,reload}=props;const [item,set]=useState(start),[err,error]=useState(''),[busy,lock]=useState(false),[query,find]=useState('');
 const [discard,askDiscard]=useState(false);
 const dirty=JSON.stringify(item)!==JSON.stringify(start);
 const change=(patch:Partial<RecordItem>)=>{askDiscard(false);error('');set(old=>({...old,...patch}))};
 useEffect(()=>{
  if(!dirty)return;
  const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true};
  window.addEventListener('beforeunload',warn);
  return ()=>window.removeEventListener('beforeunload',warn);
 },[dirty]);
 const matches=useMemo(()=>{
  if(!query.trim())return [];
  const used=new Set(item.evidence.map(source=>`${source.path}:${source.line}`));
  return search(data.entries,query).filter(source=>!used.has(`${source.path}:${source.line}`)).slice(0,6);
 },[data.entries,query,item.evidence]);
 const evidenceInput=useRef<HTMLInputElement>(null);
 function addEvidence(source:Evidence){
  change({evidence:[...item.evidence,source]});
  evidenceInput.current?.focus();
  evidenceInput.current?.select();
 }
 const cycle=(id:string)=>{const seen=new Set([item.id]);while(id){if(seen.has(id))return true;seen.add(id);id=data.records.find(x=>x.id===id)?.parentId??''}return false};
 return <form className="mos-editor" onSubmit={async ev=>{ev.preventDefault();if(busy)return;if(!item.title.trim())return error('请写一个标题');if(item.kind==='来信'&&!item.review)return error('请选一个打开日期');lock(true);try{await host.saveRecord({...item,title:item.title.trim()});await reload();close(true)}catch(e){error(String(e))}finally{lock(false)}}}>
 <div className="mos-edit-actions">
   <div className="mos-tools"><strong>{kindName(item.kind)}</strong>
    <button type="submit" className="mos-primary" disabled={busy}>{busy?'正在保存…':'保存记录'}</button>
   <button type="button" disabled={busy} onClick={()=>dirty?askDiscard(true):close()}><X size={14}/>取消</button>
  </div>
  {discard&&<div className="mos-tools" role="alert">修改尚未保存，确定放弃吗？
   <button type="button" disabled={busy} onClick={()=>askDiscard(false)}>继续编辑</button>
    <button type="button" disabled={busy} onClick={()=>close()}>放弃修改</button>
  </div>}
  {err&&<p role="alert">{err}</p>}
 </div>
 <fieldset disabled={busy} className="mos-edit-fields" onInvalid={e=>{
  const section=e.target instanceof Element&&e.target.closest('details');
  if(section)section.open=true;
 }}>
  <label>标题<input autoFocus required value={item.title} placeholder={item.kind==='章节'?'给这段日子起个名字':item.kind==='来信'?'写给一年后的我':'用一句话记下'} onChange={e=>change({title:e.target.value})}/></label>
 <label>想法与后续<textarea rows={5} value={item.body} placeholder={hints[item.kind]??'我想向哪个方向走？下一步是什么？'} onChange={e=>change({body:e.target.value})}/></label>
  {item.kind==='来信'&&<><label>打开日期<input type="date" required value={item.review} onChange={e=>change({review:e.target.value})}/></label><small>到这天，信会在首页提醒你。提前打开 Markdown 文件仍能看到正文。</small></>}
 <details><summary>日期、领域、状态与关联上级</summary>
 <div className="mos-fields"><label>日期<input type="date" required value={item.date} onChange={e=>change({date:e.target.value})}/></label>
 {item.kind!=='来信'&&<label>回看日期<input type="date" value={item.review} onChange={e=>change({review:e.target.value})}/></label>}
 <label>领域<input list={`mos-areas-${props.page}`} value={item.area} onChange={e=>change({area:e.target.value})}/><datalist id={`mos-areas-${props.page}`}>{areas.map(a=><option key={a}>{a}</option>)}</datalist></label>
 <label>状态<select value={item.status} onChange={e=>change({status:e.target.value})}>{Array.from(new Set([item.status,...(item.kind==='洞察'?['待验证','符合','部分符合','不符合','已改变','已归档']:labels)])).map(v=><option key={v}>{v}</option>)}</select></label>
 <label>关联上级<select value={item.parentId??''} onChange={e=>change({parentId:e.target.value||undefined})}><option value="">无</option>{data.records.filter(r=>plans.includes(r.kind)&&!cycle(r.id)).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label></div>
 </details>
 <details><summary>依据与反例 · {item.evidence.length} 条引用</summary>
 <label>添加依据或反例<input ref={evidenceInput} value={query} placeholder="搜索日记中的词句，回车添加首条" onKeyDown={event=>{
  if(event.nativeEvent.isComposing)return;
  if(event.key==='Escape'&&query){event.preventDefault();find('')}
  if(event.key==='Enter'){
   event.preventDefault();
   if(!event.repeat&&matches[0])addEvidence(matches[0]);
  }
 }} onChange={event=>find(event.target.value)}/></label>
 {query.trim()&&!matches.length&&<small role="status">没有更多可添加的日记，试试其他关键词。</small>}
 {matches.map(source=><button key={`${source.path}:${source.line}`} type="button" className="mos-row" onClick={()=>addEvidence(source)}>＋ {source.date}　<span>{excerpt(source.quote,query)}</span></button>)}
 {item.evidence.map((e,i)=><div className="mos-tools" key={i}><Quote host={host} e={e}/><button type="button" onClick={()=>change({evidence:item.evidence.filter((_,j)=>i!==j)})}>移除引用</button></div>)}
 </details></fieldset></form>
}
export function Explore(props:Props){return <Panel key={props.page} {...props}/>}
function Panel(props:Props){
 const {page,data,host}=props;const [editor,edit]=useState<RecordItem>(),[q,setQ]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[echo,toggle]=useState(false),[limit,more]=useState(15);
 const panel=useRef<HTMLElement>(null);
 const searchInput=useRef<HTMLInputElement>(null);
 const results=useRef<HTMLDivElement>(null);
 const returnToRecord=useRef<string>(undefined);
 const [savedMessage,setSavedMessage]=useState('');
 const query=useDeferredValue(q.trim());
 const kinds:Kind[]=page==='方向'?plans:page==='镜子'?['洞察']:['章节','来信'];
 const invalidRange=!!from&&!!to&&from>to;
 const hasFilters=!!(q||from||to||echo);
 const clearDates=()=>{setFrom('');setTo('');toggle(false);more(15);searchInput.current?.focus()};
 const reset=()=>{setQ('');clearDates()};
 const looking=!editor&&(page==='时间线'||page==='镜子');
 const filtered=useMemo(()=>!looking||invalidRange?[]:data.entries.filter(e=>
  e.body.trim()&&e.date<=data.today&&(!from||e.date>=from)&&(!to||e.date<=to)&&
  (!echo||(e.date<data.today&&e.date.slice(5)===data.today.slice(5)))
 ).reverse(),[looking,invalidRange,data.entries,data.today,from,to,echo]);
 const {hits,dateCount}=useMemo(()=>{
  const matches=query?search(filtered,query):filtered.map(e=>({date:e.date,quote:e.lines[0]?.text||e.body,line:e.lines[0]?.line||1,path:e.path}));
  return {hits:matches,dateCount:new Set(matches.map(e=>e.date)).size};
 },[filtered,query]);
 const newest=hits[0],oldest=hits.at(-1);
 const searching=q.trim()!==query;
 function navigateResults(event:KeyboardEvent<HTMLElement>){
  if(event.nativeEvent.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  if(!['Enter','ArrowDown','ArrowUp','Escape'].includes(event.key))return;
  const input=searchInput.current;
  const target=event.target;
  if(!input||!(target instanceof HTMLElement))return;
  const inSearch=target===input;
  if(!inSearch&&!target.matches('.mos-quote > button.mos-row'))return;
  if(event.key==='Escape'){
   event.preventDefault();
   if(inSearch){setQ('');more(15)}
   else input.focus();
   return;
  }
  if(searching||event.key==='Enter'&&!inSearch)return;
  const rows=Array.from(results.current?.querySelectorAll<HTMLButtonElement>('.mos-quote > button.mos-row')??[]);
  if(!rows.length)return;
  event.preventDefault();
  if(event.key==='Enter'){
   if(!event.repeat)rows[0].click();
   return;
  }
  const index=rows.findIndex(row=>row===target);
  if(event.key==='ArrowUp'){
   if(index===0)input.focus();
   else rows[index-1]?.focus();
  }else if(index===rows.length-1&&hits.length>limit){
   more(limit+25);
   requestAnimationFrame(()=>results.current?.querySelectorAll<HTMLButtonElement>('.mos-quote > button.mos-row')[index+1]?.focus());
  }else rows[index+1]?.focus();
 }
 const add=(kind:Kind,evidence:Evidence[]=[])=>edit({kind,id:crypto.randomUUID(),status:kind==='洞察'?'待验证':'进行中',date:data.today,title:'',area:'',review:'',body:'',evidence});
 const {startGoal=0,onEditing}=props;
 const previousGoal=useRef(0);
 useEffect(()=>{
  const increased=startGoal>0&&startGoal>previousGoal.current;
  previousGoal.current=startGoal;
  if(page==='方向'&&increased&&!editor)add('目标');
 },[startGoal,page,editor]);
 const active=!!editor;
 const notify=useRef(onEditing);
 useEffect(()=>{notify.current=onEditing},[onEditing]);
 useEffect(()=>{
  if(!active)return;
  notify.current?.(true);
  return ()=>notify.current?.(false);
 },[active]);
 useLayoutEffect(()=>{
  if(editor||!returnToRecord.current||!panel.current)return;
  const record=Array.from(panel.current.querySelectorAll<HTMLDetailsElement>('details[data-record-id]'))
   .find(el=>el.dataset.recordId===returnToRecord.current);
  returnToRecord.current=undefined;
  if(!record)return;
  record.open=true;
  record.querySelector('summary')?.focus();
 },[editor]);
 useEffect(()=>{
  if(!savedMessage)return;
  const timer=window.setTimeout(()=>setSavedMessage(''),3000);
  return ()=>window.clearTimeout(timer);
 },[savedMessage,editor]);
 function closeEditor(saved?:boolean){
  returnToRecord.current=editor?.id;
  setSavedMessage(saved?page==='时间线'&&editor?.kind==='洞察'?'观察已保存，可在「镜子」查看。':'记录已保存。':'');
  edit(undefined);
 }
 if(page==='设置')return <main className="mos-section mos-preferences"><h1>数据与隐私</h1>
 <div className="mos-stats">{[['日期文件',data.entries.length],['有记录的天数',new Set(data.entries.filter(e=>e.body.trim()).map(e=>e.date)).size],['周期复盘',data.reviews.length],['个人记录',data.records.length]].map(([label,count])=><div key={label}><small>{label}</small><strong>{count}</strong></div>)}</div>
 <section className="day-card"><h2><Folder/>本地资料夹</h2><p>{host.vaultPath}</p><p>读取 Daily 的日期笔记和归档、Todo.md、跑步记录及本应用的复盘和记录。不会沿双链打开其他文件。</p></section>
 <section className="day-card"><h2><HardDrive/>保存位置</h2><p>复盘保存在 Life/周期复盘，目标、实验、洞察等保存在 Life/人生规划/记录。文件中含有用于重新编辑的结构化数据。如果你开启了资料夹同步，新增记录也可能被同步。</p></section>
 <section className="day-card"><h2><ShieldCheck/>分析方式</h2><p>默认在本机提取线索。只有你主动向 Codex 发送复盘请求后，它才会读取指定的材料。随手记和「本周做」不会自动进入复盘。「本周做」只在本机当前资料夹生效，周一自动收回。勾选和取消勾选才会改动 Todo.md。应用不自动打卡，也不执行 Git 操作。</p></section></main>;
 const starters:[Kind,typeof Flag,string][]=[['目标',Flag,'把想做的事变成一个具体的小目标。'],['决策',Signpost,'记下选择和理由，过段时间再回看。'],['实验',FlaskConical,'试一种做法，看看生活会有什么变化。'],['愿景',Compass,'描述几年后想过的生活。'],['年度',CalendarDays,'为这一年挑出最重要的事。'],['季度',CalendarRange,'给接下来的三个月定个重点。'],['月度',CalendarCheck,'这个月，想把时间留给什么？']];
 const timeline=page==='时间线';
 const records=data.records.filter(record=>kinds.includes(record.kind));
 const first=page==='方向'&&!records.length;
 const recordList=records.map(record=>{
  const hidden=record.kind==='来信'&&record.review>data.today;
  const parent=record.parentId&&data.records.find(candidate=>candidate.id===record.parentId);
  return <details className="mos-entry" data-record-id={record.id} key={record.id}>
   <summary>{hidden?'写给未来的信':record.title}　<small>{kindName(record.kind)} · {hidden?`${record.review} 打开`:record.status}{!hidden&&record.review&&' · '+record.review}</small></summary>
   {hidden?<p>等到 {record.review} 再读。仅隐藏显示，不加密原文件。</p>:<>
    <small>{record.date}　{record.area}　{parent?'关联 '+parent.title:''}</small>
    <p style={{whiteSpace:'pre-wrap'}}>{record.body}</p>
    {record.evidence.map((source,index)=><Quote key={index} host={host} e={source}/>)}
    <div className="mos-tools"><button onClick={()=>edit(record)}>编辑与回访</button><button onClick={event=>{const button=event.currentTarget;host.open(recordPath(record)).catch(()=>button.textContent='文件已移动')}}>原文件</button></div>
   </>}
  </details>
 });
 return <main ref={panel} className="mos-section mos-explore" data-page={page}><h1>{page}</h1>
 {!timeline&&!editor&&<p>{page==='方向'?'选一个值得继续的方向，也给自己留一点空白。':'对照不同时候的自己，留意让判断改变的反例。'}</p>}
 {!editor&&savedMessage&&<p role="status" className="mos-record-status">{savedMessage}</p>}
 {!editor&&first&&<div className="mos-starters">{starters.map(([k,Icon,desc])=><button key={k} aria-label={k} onClick={()=>add(k)}><Icon size={22}/><strong>{k}</strong><Plus size={15}/><span>{desc}</span></button>)}</div>}
 {!editor&&!first&&!timeline&&<div className="mos-tools">{kinds.map(k=><button key={k} onClick={()=>add(k)}><Plus size={14}/>{k}</button>)}</div>}
 {editor&&<Editor props={props} start={editor} close={closeEditor}/>}
 {!editor&&!timeline&&recordList}
 {looking&&<div className={timeline?'timeline-layout':'mirror-layout'}>
 <section className="mos-section mos-diary-search" onKeyDown={navigateResults} aria-label="日记检索">
 {!timeline&&<h2><Search/>找一找过去的想法</h2>}
 <div className="mos-fields"><label>关键词<input ref={searchInput} type="search" value={q} placeholder="搜一句话、一个地方…" onChange={e=>{setQ(e.target.value);more(15)}}/></label><label>从<input type="date" aria-invalid={invalidRange} value={from} onChange={e=>{setFrom(e.target.value);more(15)}}/></label><label>到<input type="date" aria-invalid={invalidRange} value={to} onChange={e=>{setTo(e.target.value);more(15)}}/></label></div>
 <div className="mos-tools"><button aria-pressed={echo} onClick={()=>{toggle(!echo);more(15)}}>{echo?'显示全部日期':'那年今日'}</button>
 {q.trim()&&(from||to||echo)&&<button onClick={clearDates}>不限日期</button>}
 {hasFilters&&<button onClick={reset}>清除筛选</button>}
 {!invalidRange&&<small role="status">{searching?'正在检索…':`${dateCount} 个日期 · ${hits.length} 条匹配`}</small>}</div>
 <div ref={results} className="mos-search-results" aria-busy={searching} inert={searching}>
 {invalidRange?<div className="mos-tools" role="alert">开始日期晚于结束日期，请调整日期范围。<button onClick={()=>{setFrom(to);setTo(from);more(15)}}>交换日期</button></div>
 :!hits.length?<p role="status">{hasFilters?'没有匹配的日记，试试更短的关键词或清除筛选。':'还没有可检索的日记。'}</p>
 :page==='镜子'&&!query&&!from&&!to&&!echo?<div className="mos-prompts"><p>想看看自己对什么事改变了想法？</p><div className="mos-tools">{['工作','朋友','睡眠','运动','阅读'].map(x=><button key={x} onClick={()=>setQ(x)}>{x}</button>)}</div></div>:<>{query&&newest&&oldest&&dateCount>1&&<div className="mos-entry"><small>最早 {oldest.date}　最近 {newest.date}</small><button disabled={searching} onClick={()=>add('洞察',[hits.find(h=>h.date===oldest.date)!,newest])}>引用两次记录，写下观察</button></div>}
 {hits.slice(0,limit).map((entry,index)=>{
  const month=entry.date.slice(0,7);
  const showMonth=timeline&&month!==hits[index-1]?.date.slice(0,7);
  return <div className="search-hit" key={entry.path+':'+entry.line}>
   {showMonth&&<h2 className="timeline-month">{Number(month.slice(5))} 月 <small>{month.slice(0,4)}</small></h2>}
   <Quote e={entry} host={host} query={query} timeline={timeline}/>
  </div>
 })}{hits.length>limit&&<button onClick={()=>more(limit+25)}>再看一些</button>}</>}
 </div>
 </section>
 {timeline&&<aside className="timeline-writing" aria-label="人生阶段与信件">
  <div className="timeline-choices">
   <button aria-label="记录人生阶段" onClick={()=>add('章节')}><BookMarked size={21}/><strong>记录人生阶段</strong><small>把一段经历和当时的日记放在一起</small></button>
   <button aria-label="写给未来的自己" onClick={()=>add('来信')}><Mail size={21}/><strong>写给未来的自己</strong><small>选个日子，再读今天写下的信</small></button>
  </div>
  {recordList}
 </aside>}
 </div>}
 </main>
}
