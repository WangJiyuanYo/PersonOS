import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, ChevronLeft, ChevronRight, ExternalLink, Feather, Flag, History, Plus, Save, Sparkles, Trash2, Undo2 } from 'lucide-react';
import type { Action, Data, Evidence, Fact, Host, Period, Range, Review, Status } from './types';
import { applyAnalysis, requestText } from './assist';
import { makeReview, rangeFor, reviewPath } from './review';

const periods: Record<Period,string> = {week:'周', month:'月', quarter:'季', year:'年', custom:'自定义'};
const statuses: Status[] = ['待确认','已完成','进行中','未开始','延后','放弃','需要调整'];
const label = (r: Range) => `${periods[r.period]}复盘 · ${r.start} — ${r.end}`;
const same = (a: Range, b: Range) => a.period === b.period && a.start === b.start && a.end === b.end;
const keyOf = (r: Range) => `${r.period}/${r.start}/${r.end}`;
function dates({start,end}: Range) {
  const [year,month,day] = start.split('-');
  const [toYear,toMonth,toDay] = end.split('-');
  const first = `${year}年${+month}月${+day}日`;
  if (start === end) return first;
  const last = `${year !== toYear ? toYear+'年' : ''}${year !== toYear || month !== toMonth ? +toMonth+'月' : ''}${+toDay}日`;
  return `${first} – ${last}`;
}
function adjacent(range: Range, step: number) {
  const date = new Date(`${step < 0 ? range.start : range.end}T12:00:00`);
  date.setDate(date.getDate() + step);
  return rangeFor(range.period, `${date.getFullYear().toString().padStart(4,'0')}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`);
}

type Props = {
  data: Data; host: Host; reload: () => Promise<boolean>; range: Range;
  select: (range: Range) => void; onDirty: (count: number) => void;
  notify?: (message:string) => void;
};
type RemovedAction = {action: Action; index: number};
type Edit = {base: Review | undefined; item: Review; removed: RemovedAction[]};

function ReviewAssist({data,host,item,busy,change}: Pick<Props,'data'|'host'> & {
  item: Review; busy: boolean; change: (patch: Partial<Review>) => void;
}) {
  const [paste,setPaste] = useState('');
  const [copy,setCopy] = useState<'idle'|'pending'|'done'|'failed'>('idle');
  const [feedback,setFeedback] = useState('');
  const [error,setError] = useState('');
  const request = host.vaultPath ? requestText(item,host.vaultPath) : '';
  async function copyRequest() {
    if (!host.vaultPath) return;
    setCopy('pending');
    try {
      if (host.copyRequest) await host.copyRequest(request);
      else await navigator.clipboard.writeText(request);
      setCopy('done');
    } catch {
      setCopy('failed');
    }
  }
  function preview() {
    try {
      change(applyAnalysis(data,item,paste));
      setPaste('');
      setError('');
      setFeedback('已核对引用位置。请检查内容，再决定是否保存。');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  return <details className="mos-section review-assist">
    <summary><Sparkles size={16}/>用 Codex 复盘 · 复制请求，再导入回复</summary>
    {request && <>
      <h3>1　复制请求</h3>
      <p>请求包含资料夹路径、日期和读取授权。发送后，Codex 会按请求读取本期日记。</p>
      <button disabled={busy || copy === 'pending'} onClick={copyRequest}>复制复盘请求</button>
      {copy === 'done' && <p role="status">已复制，去 Codex 粘贴并发送。</p>}
      {copy === 'failed' && <p role="alert">点击下方请求全文，按 Ctrl+C 复制。</p>}
      <details key={copy} open={copy === 'failed'}>
        <summary>查看请求全文</summary>
        <textarea aria-label="复盘请求全文" readOnly rows={5} value={request} onClick={event=>event.currentTarget.select()}/>
      </details>
      <h3>2　在 Codex 里发送</h3>
      <p>在能访问这份日记资料夹的本机 Codex 中新建对话，粘贴请求，核对日期和路径后发送。</p>
    </>}
    <h3>{request && '3　'}粘贴 Codex 回复</h3>
    <p>复制回复中从 [ 到 ] 的完整内容。导入会替换本期 AI 观察和建议，保留笔记和已选计划。</p>
    <textarea aria-label="导入 AI 复盘" rows={3} readOnly={busy} placeholder="在这里粘贴 Codex 返回的 JSON" value={paste}
      onChange={e => { setPaste(e.target.value); setFeedback(''); setError(''); }}/>
    <button disabled={!paste.trim() || busy} onClick={preview}>核对引用并导入草稿</button>
    {error && <p role="alert">{error}</p>}
    {feedback && <p role="status">{feedback}</p>}
  </details>;
}

export function ReviewView({data, host, reload, range, select, onDirty, notify}: Props) {
  const [edits, setEdits] = useState<Record<string,Edit>>({});
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [blankAction, setBlankAction] = useState<string>();
  const actionFields = useRef(new Map<string,HTMLTextAreaElement>());
  const focusAction = useRef<string>(undefined);
  const [discard, setDiscard] = useState(false);
  const [custom, setCustom] = useState<Range>({...range, period:'custom'});
  const [assistVersion,setAssistVersion] = useState(0);
  const [picking, setPicking] = useState(false);
  const key = keyOf(range);
  const edit = edits[key];
  const removed = edit?.removed ?? [];
  const lastRemoved = removed.at(-1);
  const feedback = useRef<HTMLDivElement>(null);
  const history = useMemo(() => [...data.reviews].sort((a,b) => b.end.localeCompare(a.end) || b.start.localeCompare(a.start)), [data]);
  const saved = history.find(r => same(r, range));
  const item = useMemo(() => edit?.item ?? saved ?? makeReview(data, {period:range.period,start:range.start,end:range.end}), [edit,saved,data,range]);
  useEffect(() => {
    if (!focusAction.current) return;
    actionFields.current.get(focusAction.current)?.focus();
    focusAction.current = undefined;
  }, [item.actions]);
  const locked = item.status === 'confirmed';
  const goals = data.records.filter(r => r.kind === '目标');
  const count = Object.keys(edits).length;
  useEffect(() => onDirty(count), [count,onDirty]);
  useEffect(() => {
    setPicking(false);
    setDiscard(false);
    setMessage('');
    setError('');
    setBlankAction(undefined);
  }, [key]);
  useEffect(() => {
    if (error && feedback.current?.getClientRects().length) feedback.current.scrollIntoView({block:'nearest'});
  }, [error]);
  function change(patch: Partial<Review>, history = removed) {
    if (saving.current) return;
    setMessage('');
    setError('');
    if (patch.actions) setBlankAction(undefined);
    setDiscard(false);
    setEdits(prev => ({...prev, [key]: {base: edit ? edit.base : saved, item: {...item,...patch}, removed:history}}));
  }
  function forget() {
    setAssistVersion(v => v+1);
    setMessage('');
    setError('');
    setBlankAction(undefined);
    setEdits(prev => {
      const next = {...prev};
      delete next[key];
      return next;
    });
    setDiscard(false);
  }
  function add(text = '', goalId?: string) {
    if (item.actions.length >= 3 || locked) return;
    const action: Action = {id: crypto.randomUUID(), text};
    if (goalId) action.goalId = goalId;
    if (!text) focusAction.current = action.id;
    change({actions:[...item.actions,action]});
  }
  function updateAction(index: number, patch: Partial<Action>) {
    change({actions:item.actions.map((a,i) => {
      if (i !== index) return a;
      const next = {...a,...patch};
      if (!next.goalId) delete next.goalId;
      return next;
    })});
  }
  function removeAction(index:number) {
    const actions = [...item.actions];
    const [action] = actions.splice(index,1);
    const nextRemoved = action.text.trim() || action.goalId ? [...removed,{action,index}] : removed;
    change({actions},nextRemoved);
  }
  function restoreAction() {
    if (!lastRemoved || item.actions.length >= 3 || locked || busy) return;
    const actions = [...item.actions];
    actions.splice(lastRemoved.index,0,lastRemoved.action);
    focusAction.current = lastRemoved.action.id;
    change({actions},removed.slice(0,-1));
  }
  async function save(status: Review['status']) {
    if (saving.current || locked) return;
    setMessage('');
    setError('');
    const blank = item.actions.find(a => !a.text.trim());
    if (blank) {
      setBlankAction(blank.id);
      actionFields.current.get(blank.id)?.focus();
      return;
    }
    if (item.actions.length > 3) {
      setError('下一步最多可以留三条计划。');
      return;
    }
    const base = edit ? edit.base : saved;
    saving.current = true;
    setBusy(true);
    try {
      const fresh = await host.load();
      const matches = fresh.reviews.filter(r => same(r,range) || reviewPath(r) === reviewPath(range));
      if (matches.length > 1 || JSON.stringify(matches[0]) !== JSON.stringify(base)) {
        setError('该复盘在别处有变动，已停止写入。请保留需要的内容，重新加载后核对，再放弃本地修改或手动合并。');
        return;
      }
      await host.saveReview({...item,status});
      if (!await reload()) {
        setError('已写入，暂时无法刷新。本地修改已保留，请重新加载并核对文件。');
        return;
      }
      forget();
      const success = status === 'confirmed' ? '复盘已确认。下一周期可回访这些计划。' : '草稿已保存。';
      const bounds = feedback.current?.getBoundingClientRect();
      if (notify && bounds && bounds.height && (bounds.top < 0 || bounds.bottom > window.innerHeight)) notify(success);
      else setMessage(success);
    } catch (e) {
      setError(`未能完成保存，请核对文件后重试。${String(e)}`);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  function open(path: string, line?: number) {
    void host.open(path,line).catch(e => setError(`打开失败。${String(e)}`));
  }
  function evidence(list: Evidence[]) {
    return list.length > 0 && <details className="mos-evidence">
      <summary>查看原文 · {list.length}</summary>
      {list.map((e,i) => <button className="mos-quote" title={e.path} key={i} onClick={() => open(e.path,e.line)}>
        <small>{e.date} <ExternalLink size={12}/></small>{e.quote}
      </button>)}
    </details>;
  }
  function convert(text: string, goalId?: string) {
    const included = item.actions.some(a => a.text.trim() === text.trim());
    return !locked && <button className="mos-link" disabled={busy || included || !text.trim() || item.actions.length >= 3} onClick={() => add(text,goalId)}>
      <Plus size={14}/>{included ? '已加入' : item.actions.length >= 3 ? '计划已满' : '转为行动'}
    </button>;
  }
  function facts(list: Fact[], candidates = false) {
    return list.map((fact,i) => <div className="mos-fact" key={i}>
      {fact.text} {candidates && convert(fact.text.replace(/^AI 待核对 · /,''))}{evidence(fact.evidence)}
    </div>);
  }
  const days = useMemo(() => {
    const grouped = new Map<string, Data['entries']>();
    for (const entry of data.entries) {
      if (entry.date < range.start || entry.date > range.end || entry.date > data.today || !entry.body.trim()) continue;
      const entries = grouped.get(entry.date) ?? [];
      entries.push(entry);
      grouped.set(entry.date, entries);
    }
    return [...grouped].sort(([a],[b]) => a.localeCompare(b));
  }, [data.entries, data.today, range.start, range.end]);
  function memory([date, entries]: typeof days[number]) {
    const day = new Date(`${date}T12:00:00`);
    const year = range.start.slice(0,4) === range.end.slice(0,4) ? '' : `${day.getFullYear()}年`;
    return <article className={entries.length === 1 ? 'review-memory single-note' : 'review-memory'} key={date}>
      <time dateTime={date}>{year}{day.getMonth()+1}月{day.getDate()}日 · 周{'日一二三四五六'[day.getDay()]}</time>
      {entries.map(entry => <div key={entry.path}>
        <p>{entry.body.slice(0,300)}{entry.body.length > 300 && '…'}</p>
        <button className="mos-link" title={entry.path} onClick={()=>open(entry.path,entry.lines[0]?.line)}>
          查看原文<ExternalLink size={12}/>
        </button>
      </div>)}
    </article>;
  }
  const observations = [...item.highlights,...item.facts].filter(fact=>!fact.text.startsWith('日记摘录 · '));
  const archived = saved ? item.facts.filter(fact=>fact.text.startsWith('日记摘录 · ')) : [];
  const valid = custom.start.length === 10 && custom.end.length === 10 && custom.start <= custom.end;
  const current = rangeFor(range.period === 'custom' ? 'week' : range.period,data.today);
  const state = busy ? '保存中' : locked ? '已确认' : edit ? '未保存' : saved ? '草稿' : '新复盘';
  function go(next: Range) {
    if (saving.current) return;
    setPicking(false);
    setDiscard(false);
    select(next);
  }
  return <main className="mos-review">
    <div className="mos-heading">
      <h1>{same(range,current)&&'本'}{periods[range.period]}复盘</h1>
      <details className="mos-history"><summary><History size={16}/>复盘历史 · {history.length}</summary>
        <div className="review-history-list">
          {!history.length && <p>还没有复盘。保存草稿或确认后，可在这里按日期回看。</p>}
          {history.map((r,i) => <button key={i} className="mos-row" disabled={busy} aria-current={same(r,range) ? 'true' : undefined}
            aria-label={`${label(r)} ${r.status === 'draft' ? '草稿' : '已确认'}`} onClick={e => {
              e.currentTarget.closest('details')?.removeAttribute('open'); go(r);
            }}><span>{periods[r.period]}复盘 · {dates(r)}</span><small>{edits[keyOf(r)] && '有修改 · '}{r.status === 'draft' ? '草稿' : '已确认'}</small></button>)}
        </div>
      </details>
    </div>
    <div className="review-toolbar">
    <div className="review-nav">
      <div className="mos-tools" role="group" aria-label="复盘周期">
        {(Object.keys(periods) as Period[]).map(p => <button key={p} disabled={busy} aria-pressed={p === range.period}
          aria-expanded={p === 'custom' ? picking : undefined} onClick={() => {
            if (p === 'custom') { setCustom({...range,period:p}); setPicking(!picking); }
            else go(rangeFor(p,data.today));
          }}>{periods[p]}</button>)}
      </div>
      {!same(range,current) && <button className="mos-link" disabled={busy} onClick={() => go(current)}>
        <Undo2 size={14}/>{range.period === 'custom' ? '回到本周' : '回到本期'}
      </button>}
    </div>
    <div className="mos-tools review-step">
      {range.period !== 'custom' && <button aria-label="上一期" disabled={busy} onClick={() => go(adjacent(range,-1))}><ChevronLeft size={16}/></button>}
      <strong aria-live="polite" title={label(range)}>{dates(range)}</strong>
      {range.period !== 'custom' && <button aria-label="下一期" disabled={busy} onClick={() => go(adjacent(range,1))}><ChevronRight size={16}/></button>}
    </div>
    </div>
    {picking && <div className="mos-tools mos-dates">
      <label>从<input type="date" max="9999-12-31" disabled={busy} value={custom.start} onChange={e => setCustom({...custom,start:e.target.value})}/></label>
      <label>至<input type="date" max="9999-12-31" disabled={busy} value={custom.end} onChange={e => setCustom({...custom,end:e.target.value})}/></label>
      <button disabled={busy || !valid} onClick={() => go(custom)}>查看</button>
      <button disabled={busy} onClick={() => setPicking(false)}>取消选择</button>
      <small>{valid ? '点击「查看」后切换，下方仍是原区间。' : '请填写有效日期，结束日期不能早于开始日期。'}</small>
    </div>}
    {count > 0 && <details className="mos-unsaved"><summary>{count} 份本地修改 · 关闭页面前请保存</summary>
      {Object.values(edits).map(({item:r}) => <button key={keyOf(r)} className="mos-row" disabled={busy} aria-label={label(r)} aria-current={same(r,range) ? 'true' : undefined}
        onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); go(r); }}>{periods[r.period]}复盘 · {dates(r)}</button>)}
    </details>}
    <div key={key} className="review-blocks">
      <div className="review-reading">
      {!locked && <ReviewAssist key={`${key}/${assistVersion}`} data={data} host={host} item={item} busy={busy} change={change}/>}
      <section className="mos-section review-memories">
        <h2><BookOpen/>每日回顾<small>{days.length} 天日记</small></h2>
        {days.slice(0,7).map(memory)}
        {!days.length && <p>这段时间还没有日记。可以从想记住的一件事写起。</p>}
        {days.length > 7 && <details key={key}><summary>其余 {days.length-7} 天</summary>{days.slice(7).map(memory)}</details>}
        {archived.length > 0 && <details><summary>保存时的摘录</summary>{facts(archived)}</details>}
      </section>
      {observations.length > 0 && <section className="mos-section"><h2>本期观察</h2>{facts(observations)}</section>}
      {(item.previous||item.follow.length>0)&&<section className="mos-section"><h2><History/>上期计划回访</h2>
        {item.previous && <button className="mos-link" onClick={() => open(item.previous!)}>查看上期原文<ExternalLink size={13}/></button>}
        {!item.follow.length && <p>没有待回访的计划。</p>}
        {item.follow.map((f,i) => <div className="mos-fact" key={f.action.id}>
          <div className="mos-row"><span>{f.action.text}</span>
            <select aria-label={`回访状态 ${i+1}`} disabled={locked || busy} value={f.status} onChange={e => change({follow:item.follow.map((v,j) => i === j ? {...v,status:e.target.value as Status} : v)})}>
              {statuses.map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
          {evidence(f.evidence)}{f.status === '延后' && convert(f.action.text,f.action.goalId)}
        </div>)}
      </section>}
      </div>
      <div className="review-writing">
      <section className="mos-section review-notes"><h2><Feather/>复盘笔记<small>{state}</small></h2>
        <textarea aria-label="复盘笔记" rows={3} readOnly={locked || busy} placeholder={locked ? '未填写笔记' : '哪些事值得继续？有什么想换个做法？'} value={item.notes} onChange={e => change({notes:e.target.value})}/>
        <label>主动放下<textarea rows={2} readOnly={locked || busy} placeholder={locked ? '未填写' : '暂时不再投入的事…'} value={item.dropped} onChange={e => change({dropped:e.target.value})}/></label>
      </section>
      <section className="mos-section review-plans"><h2><Flag/>下一步 <small>{item.actions.length} / 3</small></h2>
        {item.suggestions.length > 0 && <details className="review-suggestions"><summary>候选行动 · {item.suggestions.length}</summary>{facts(item.suggestions,true)}</details>}
         {!item.actions.length && locked && <p>本期没有安排计划。</p>}
         {item.actions.map((a,i) => <div className="mos-action" key={a.id}>
           <textarea rows={2} aria-label={`计划 ${i+1}`} aria-invalid={blankAction===a.id || undefined} aria-describedby={blankAction===a.id ? 'review-blank-action' : undefined}
             ref={el=>{if(el)actionFields.current.set(a.id,el);else actionFields.current.delete(a.id)}}
             readOnly={locked || busy} value={a.text} placeholder="写下具体行动" onChange={e => updateAction(i,{text:e.target.value})}/>
          <select aria-label={`计划 ${i+1} 关联目标`} disabled={locked || busy} value={a.goalId ?? ''} onChange={e => updateAction(i,{goalId:e.target.value})}>
            <option value="">不关联目标</option>
            {a.goalId && !goals.some(g => g.id === a.goalId) && <option value={a.goalId}>原目标 · {a.goalId}</option>}
            {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
           {!locked && <button disabled={busy} aria-label={`删除计划 ${i+1}`} onClick={() => removeAction(i)}><Trash2 size={16}/></button>}
           {blankAction===a.id && <p id="review-blank-action" className="review-action-error" role="alert">写下这一步想做什么，或删掉这条空计划。</p>}
        </div>)}
         {!locked && item.actions.length < 3 && <button className="review-add" disabled={busy} onClick={() => add()}><Plus size={16}/>添加计划</button>}
         {!locked && lastRemoved && <div className="mos-tools review-undo">
           <small role="status">已删除「{lastRemoved.action.text.trim() || '空计划'}」{item.actions.length>=3 && '，腾出一个位置后可恢复。'}</small>
           <button disabled={busy || item.actions.length>=3} onClick={restoreAction}><Undo2 size={15}/>撤销删除</button>
         </div>}
      </section>
      </div>
    </div>
    <footer className="mos-save">
       <div className="review-feedback" ref={feedback}>
         <small><b>{state}</b> · {dates(range)}</small>
         {saved && <button className="mos-link" onClick={() => open(reviewPath(saved))}>打开文件<ExternalLink size={13}/></button>}
        {error && <p className="mos-warning" role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </div>
      <div className="mos-tools">
        {locked ? <button disabled={busy} onClick={() => change({status:'draft'})}><Undo2 size={16}/>重新编辑</button> : <>
          {saved?.status==='confirmed'&&<small>修改后需再次确认，原版会保留到确认时。</small>}
          <button data-save-draft="true" data-locked={saved?.status==='confirmed'?'true':undefined} title="保存草稿 · Ctrl + S" disabled={busy||saved?.status==='confirmed'} onClick={() => save('draft')}><Save size={16}/>{busy ? '正在保存…' : '保存草稿'}</button>
          <button disabled={busy} className="mos-primary" onClick={() => save('confirmed')}><Check size={16}/>确认复盘</button>
        </>}
        {edit && <button disabled={busy} onClick={() => discard ? forget() : setDiscard(true)}>{discard ? '确定放弃本期修改' : '放弃修改'}</button>}
        {discard && <button onClick={() => setDiscard(false)}>取消</button>}
      </div>
    </footer>
  </main>;
}
