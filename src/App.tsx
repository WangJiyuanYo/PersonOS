import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Today } from './Today';
import { ArrowLeft, Search, PanelsTopLeft, ArrowRight, CalendarRange, ChevronLeft, ChevronRight, Compass, Eclipse, FolderOpen, Footprints, History, NotebookPen, RefreshCw, Settings2, Sparkles, Sun, Target } from 'lucide-react';
import type { Data, Host, Range, RecordItem } from './types';
import { tasks } from './core';
import { rangeFor } from './review';
import { recordPath, TODO } from './store';
import { Explore } from './Explore';
import { ReviewView } from './ReviewView';

const navigation = [
  ['此刻', Sun], ['复盘', CalendarRange], ['方向', Compass], ['镜子', Sparkles],
  ['时间线', History], ['设置', Settings2],
] as const;
type Page = typeof navigation[number][0];

type Desktop = {
  root: string;
  nickname: string;
  settings: (data:Data) => React.ReactNode;
  choose: () => void;
  toggleTheme: () => void;
  openDay: (date: string) => void;
  dirty?: (count: number) => void;
};
type AppProps = {host: Host; desktop?: Desktop};

export function App(props: AppProps) {
  return <Workspace key={props.desktop?.root} {...props}/>;
}

function Workspace({host, desktop}: AppProps) {
  const [visited, setVisited] = useState<Set<Page>>(() => new Set());
  const shell = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Data>();
  const [page, setPage] = useState<Page>('此刻');
  const [range, setRange] = useState<Range>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [dirty, setDirty] = useState(0);
  const request = useRef(0);
  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setError('');
    try {
      const next = await host.load();
      if (id === request.current) {
        setData(next);
        setRange(current => current ?? rangeFor('week', next.today));
        return true;
      }
      return false;
    } catch (e) {
      if (id === request.current) setError(`读取失败，请重新加载。${String(e)}`);
      return false;
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [host]);
  const reload = useCallback(async () => { await load(); }, [load]);
  useEffect(() => {
    void reload();
    const stop=host.subscribe?.(()=>void reload());
    return () => { request.current++; stop?.() };
  }, [reload]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const notifyDirty = desktop?.dirty;
  useEffect(() => { notifyDirty?.(dirty); }, [dirty, notifyDirty]);
  const [startGoal,setGoal]=useState(0);
  const [trail,setTrail]=useState<Page[]>([]);
  const [editing,setEditing]=useState<Partial<Record<Page,boolean>>>({});
  const bind=useMemo(()=>Object.fromEntries(navigation.map(([name])=>[name,(active:boolean)=>setEditing(prev=>prev[name]===active?prev:{...prev,[name]:active})])),[]);
  const positions=useRef<Partial<Record<Page,number>>>({});
  const previous=trail.at(-1);
  const [hint,inform]=useState('');
  useEffect(()=>{if(!hint)return;const t=window.setTimeout(()=>inform(''),3000);return()=>clearTimeout(t)},[hint]);
  useLayoutEffect(()=>{if(desktop&&shell.current)shell.current.scrollTop=positions.current[page]??0},[page,desktop]);
  function navigate(next:Page,back=false){
    if(!visited.has(next))setVisited(v=>new Set(v).add(next));
    if(desktop&&next!==page){
      positions.current[page]=shell.current?.scrollTop??0;
      setTrail(t=>back?t.slice(0,-1):[...t.slice(-19),page]);
    }
    setPage(next);
  }
  function goGoal(){
    navigate('方向');
    if(!editing['方向'])setGoal(n=>n+1);else inform('已回到正在编辑的记录，保存或取消后可新建目标。');
    requestAnimationFrame(()=>{if(shell.current)shell.current.scrollTop=0});
  }
  function showRecord(r:RecordItem){
    const next=r.kind==='洞察'?'镜子':r.kind==='章节'||r.kind==='来信'?'时间线':'方向';
    navigate(next);
    requestAnimationFrame(()=>{
      const el=Array.from(shell.current?.querySelectorAll<HTMLDetailsElement>('details[data-record-id]')??[]).find(d=>d.dataset.recordId===r.id);
      if(!el){inform('请先保存或取消正在编辑的记录。');return}
      el.open=true;el.scrollIntoView({block:'center'});el.querySelector('summary')?.focus({preventScroll:true});
    });
  }
  function startReview(next: Range) {
    setRange({period: next.period, start: next.start, end: next.end});
    navigate('复盘');
    if(desktop)requestAnimationFrame(()=>{if(shell.current)shell.current.scrollTop=0});
  }
  const nav = <nav aria-label="主导航">{navigation.map(([name, Icon]) =>
    <button key={name} title={name} aria-label={name} aria-current={page === name ? 'page' : undefined} onClick={() => navigate(name)}>
      <Icon size={desktop ? 18 : 16}/><span>{name}</span>{(name==='复盘'?dirty>0:editing[name])&&<i className="mos-dot" title="有编辑尚未结束"/>}
    </button>)}</nav>;
  const [compact,collapse]=useState(()=>!!desktop&&localStorage.getItem('mos.sidebar')==='compact');
  function search(){
    navigate('时间线');
    requestAnimationFrame(()=>{
      const input=shell.current?.querySelector<HTMLInputElement>('[data-page="时间线"] input[type=search]');
      if(!input){inform('请先保存或取消时间线中的编辑。');return}
      input.scrollIntoView({block:'center'});input.focus({preventScroll:true});input.select();
    });
  }
  useEffect(()=>{
    if(!desktop)return;
    function key(e:KeyboardEvent){
      if(e.isComposing||e.defaultPrevented||document.querySelector('dialog[open]'))return;
      if(e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='s'){
        e.preventDefault();
        if(e.repeat)return;
        const form=shell.current?.querySelector<HTMLFormElement>('div:not([hidden]) > main.mos-explore > form.mos-editor');
        if(form?.getClientRects().length)form.requestSubmit();
        else if(page==='复盘'){
          const draft=shell.current?.querySelector<HTMLButtonElement>('button[data-save-draft]');
          if(draft&&!draft.disabled)draft.click();
          else if(!draft)inform('这份复盘已经确认。修改后请手动再次确认。');
          else if(draft.dataset.locked)inform('这份复盘原先已确认。请手动再次确认，已有版本会保留到那时。');
        }
      }
      if(e.ctrlKey&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
      if(e.ctrlKey&&e.key.toLowerCase()==='n'&&data&&!e.repeat){e.preventDefault();desktop?.openDay(data.today)}
      if(e.altKey&&e.key==='ArrowLeft'&&previous){e.preventDefault();navigate(previous,true)}
    }
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  });
  return <div className={desktop ? 'mos mos-desktop'+(compact?' is-compact':'') : 'mos'}>
    {desktop && <aside className="mos-sidebar">
      <div className="mos-brand"><svg aria-hidden="true" width="34" height="34" viewBox="0 0 36 36"><rect x="1" y="1" width="34" height="34" rx="11" fill="var(--brand)"/><path d="M7 11L17 14V28L7 25ZM19 14L29 11V25L19 28Z" fill="#fff7ed"/><circle cx="18" cy="8" r="2.8" fill="#ffc47c"/></svg><b>Myself OS</b></div>
      {nav}
      <button className="mos-search" onClick={search} title="搜索日记 · Ctrl K" aria-label="搜索日记"><Search size={16}/><span>搜索日记</span><kbd>Ctrl K</kbd></button>
      <div className="mos-utilities">
        <button onClick={desktop.toggleTheme} aria-label="切换主题" title="切换主题"><Eclipse size={17}/><span>切换主题</span></button>
        <button className="mos-folder" title={desktop.root} onClick={desktop.choose} aria-label="切换目录"><FolderOpen size={17}/><b>{desktop.root.split(/[\\/]/).filter(Boolean).at(-1) || desktop.root}</b></button>
      </div>
    </aside>}
    <div className="mos-shell" ref={shell}>
      <header className="mos-bar">
        {desktop ? <div className="mos-crumb"><button title={compact?'显示导航文字':'精简导航'} aria-label="精简导航" aria-pressed={compact} onClick={()=>{localStorage.setItem('mos.sidebar',compact?'wide':'compact');collapse(!compact)}}><PanelsTopLeft size={17}/></button>{previous&&<button className="mos-back" aria-label="返回上一页" title={'返回'+previous+' · Alt + ←'} onClick={()=>navigate(previous,true)}><ArrowLeft size={16}/>{previous}</button>}</div> : nav}
        {desktop&&page!=='此刻'&&data&&<button className="quick-journal" title="写今天的日记 · Ctrl + N" onClick={()=>desktop.openDay(data.today)}><NotebookPen size={15}/>写几句</button>}
        <button className="mos-refresh" aria-label="重新加载" title="重新加载" disabled={loading} onClick={reload}><RefreshCw size={15}/>{desktop && (loading?'更新中':'刷新')}</button>
      </header>
      {hint&&<div className="toast" role="status">{hint}</div>}
      {error && <p role="alert" className="mos-warning">{error}</p>}
      {!data && loading && <p role="status">正在整理日记…</p>}
      {data && range && <>
        {data.warnings.length > 0 && <details className="mos-warning"><summary>有 {data.warnings.length} 条读取提示</summary>
          {data.warnings.map((warning, i) => <p key={i}>{warning}</p>)}</details>}
        {desktop ? <Today nickname={desktop.nickname} startGoal={goGoal} showRecord={showRecord} updated={(before,after)=>setData(d=>d&&(d.todo?.text??null)===before?{...d,todo:{path:TODO,text:after}}:d)} hidden={page!=='此刻'} calendar={<Calendar data={data} desktop={desktop}/>} go={navigate} openDay={desktop.openDay} data={data} host={host} review={startReview} report={setError}/> : page==='此刻' && <Home hidden={page !== '此刻'} data={data} host={host} review={startReview} report={setError}/>}
        {visited.has('复盘')&&<div hidden={page !== '复盘'}><ReviewView data={data} host={host} reload={load} range={range} select={startReview} onDirty={setDirty} notify={desktop?inform:undefined}/></div>}
        {navigation.map(([name]) => name !== '此刻' && name !== '复盘' && visited.has(name) &&
          <div key={name} hidden={page !== name}>{desktop&&name==='设置'?desktop.settings(data):<Explore onEditing={bind[name]} startGoal={name==='方向'?startGoal:0} page={name} data={data} host={host} reload={reload}/>}</div>)}
      </>}
    </div>
  </div>;
}

function Calendar({data, desktop}: {data: Data; desktop: Desktop}) {
  const [selected, select] = useState<string>();
  const month = selected ?? data.today.slice(0, 7);
  const first = new Date(`${month}-01T00:00:00Z`);
  const offset = (first.getUTCDay() + 6) % 7;
  const next = new Date(first);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const days = (next.getTime() - first.getTime()) / 86400000;
  const written = useMemo(() => new Set(data.entries.filter(e => e.date.startsWith(month + '-') && e.body.trim()).map(e => e.date)), [data.entries, month]);
  function move(delta: number) {
    const target = new Date(first);
    target.setUTCMonth(target.getUTCMonth() + delta);
    if(target.getUTCFullYear()>=1&&target.getUTCFullYear()<=9999)select(target.toISOString().slice(0, 7));
  }
  return <section className="mos-calendar day-card" aria-label="日记日历">
    <div className="mos-month">
      <label className="month-label" title="跳转到其他月份"><span aria-live="polite">{first.getUTCFullYear()} 年 {first.getUTCMonth() + 1} 月</span><svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path d="m2 4 4 4 4-4" stroke="currentColor" fill="none"/></svg><input aria-label="选择月份" type="month" min="0001-01" max="9999-12" value={month} onChange={e=>{const m=e.target.value;if(m&&m.length===7&&e.target.validity.valid)select(m)}}/></label>
      <button onClick={() => select(undefined)}>本月</button>
      <button aria-label="上个月" onClick={() => move(-1)}><ChevronLeft size={16}/></button>
      <button aria-label="下个月" onClick={() => move(1)}><ChevronRight size={16}/></button>
    </div>
    <div className="mos-days">
      {Array.from('一二三四五六日', day => <small key={day}>{day}</small>)}
      {Array.from({length: days}, (_, index) => {
        const date = `${month}-${String(index + 1).padStart(2, '0')}`;
        const marked = written.has(date);
        return <button key={date} style={index === 0 ? {gridColumnStart: offset + 1} : undefined}
          aria-label={date + (marked ? '，有正文' : '')} aria-current={date === data.today ? 'date' : undefined}
          title={marked?'打开这天的日记':'记录这一天'} onClick={() => desktop.openDay(date)}>{index + 1}{marked && <span className="mos-dot"/>}</button>;
      })}
    </div>
    <small><span className="mos-dot"/>{month===data.today.slice(0,7)?'本月':first.getUTCMonth()+1+' 月'}有 {written.size} 天写了日记</small>
  </section>;
}

function Home({data, host, review, report, desktop, hidden}: AppProps & {
  hidden: boolean;
  data: Data; review: (range: Range) => void; report: (error: string) => void;
}) {
  const {today, records, entries, todo} = data;
  const week = rangeFor('week', today);
  const weekly = data.reviews.find(r => r.period === 'week' && r.start === week.start && r.end === week.end);
  const recent = entries.filter(e => e.date <= today && e.body.trim()).sort((a,b) => b.date.localeCompare(a.date)).slice(0, 7);
  const active = records.filter(r => !['已完成','已归档','放弃','已放弃','取消','已取消'].includes(r.status));
  const due = active.filter(r => r.review && r.review <= today).sort((a,b) => a.review.localeCompare(b.review));
  const directions = active.filter(r => ['愿景','年度','季度','月度','目标'].includes(r.kind));
  const plan = data.reviews.filter(r => r.status === 'confirmed' && r.period === 'week' && r.start <= today)
    .sort((a,b) => b.start.localeCompare(a.start))[0];
  const pending = tasks(todo).filter(t => !t.done);
  const open = (job: Promise<void>) => void job.catch(e => report(`打开失败。${String(e)}`));
  const date = new Date(`${today}T12:00:00`);
  return <main className="mos-home" hidden={hidden}>
    <section className="mos-hero">
      <div className="mos-kicker">{date.toLocaleDateString('zh-CN', {year:'numeric', month:'long', day:'numeric', weekday:'long'})}</div>
      <h1>此刻</h1>
      <p>{recent[0]?.date === today ? '今天已经留下了脚印。还有什么想记下？' : '今天，想记住什么？'}</p>
      <div className="mos-tools">
        <button className="mos-primary" onClick={() => desktop ? desktop.openDay(today) : open(host.journal())}><NotebookPen size={17}/>{desktop ? '写几句' : recent[0]?.date === today ? '继续写日记' : '写日记'}</button>
        <button onClick={() => review(week)}>{weekly ? weekly.status === 'draft' ? '继续本周复盘' : '查看本周复盘' : '本周复盘'}<ArrowRight size={16}/></button>
      </div>
    </section>
    {desktop && <Calendar data={data} desktop={desktop}/>}
    <section className="mos-section">
      <h2><Footprints/>近期脚印</h2>
      {recent.length ? <div className="mos-tools">{recent.map(entry => <button key={entry.path} title={entry.date} onClick={() => open(host.open(entry.path))}>
        {entry.date === today ? '今天' : entry.date.slice(5).replace('-', '/')}</button>)}</div> : <p>写下第一篇日记后，这里会留下日期。</p>}
    </section>
    <div className="mos-columns">
      <section className="mos-section"><h2><Target/>行动</h2>
        {plan && <button className="mos-link" onClick={() => review(plan)}>{plan.start} 周复盘 · 已确认<ArrowRight size={14}/></button>}
        {plan?.actions.map(a => <div className="mos-row" key={a.id}>{a.text}</div>)}
        {todo && pending.slice(0,5).map(t => <button className="mos-row" key={t.line} onClick={() => open(host.open(todo.path, t.line))}>{t.text}</button>)}
        {!pending.length && !plan?.actions.length && <p>暂无行动，可以在复盘时写下下一步。</p>}
        {todo && <button className="mos-link" onClick={() => open(host.open(todo.path))}>打开待办清单 · {pending.length}</button>}
      </section>
      <div>
        <section className="mos-section"><h2><CalendarRange/>到期回看</h2>
          {!due.length && <p>今天没有到期的记录。</p>}
          {due.map(r => <button key={r.id} className="mos-row" title="打开记录" onClick={()=>open(host.open(recordPath(r)))}>{r.title}<small>{r.review}</small></button>)}
        </section>
        <section className="mos-section"><h2><Compass/>当前方向</h2>
          {!directions.length && <p>去「方向」写下想靠近的目标。</p>}
          {directions.slice(0,5).map(r => <button key={r.id} className="mos-row" title="打开记录" onClick={()=>open(host.open(recordPath(r)))}>{r.title}<small>{r.kind}</small></button>)}
        </section>
      </div>
    </div>
  </main>;
}
