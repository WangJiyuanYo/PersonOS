import {isMap, isScalar, isSeq, LineCounter, parseDocument} from 'yaml';
import {runDates} from './core';
import type {Data, Evidence, Fact, Period, Range, RecordItem, Review} from './types';

const periods = ['week', 'month', 'quarter', 'year', 'custom'];
const root = 'Life/周期复盘/';
function check(ok:unknown):asserts ok {
  if (!ok) throw new Error('复盘或人生记录格式无效');
}
function validDate(s:unknown):s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(s+'T00:00:00Z');
  return Number.isFinite(+d) && d.toISOString().slice(0,10) === s;
}
// UTC arithmetic keeps calendar dates independent of daylight saving transitions.
export function rangeFor(period:Period,date:string):Range {
  check(periods.includes(period) && validDate(date));
  const start = new Date(date+'T00:00:00Z');
  if (period === 'week') start.setUTCDate(start.getUTCDate() - (start.getUTCDay()+6)%7);
  const months = {month:1,quarter:3,year:12,week:0,custom:0}[period];
  if (months) start.setUTCMonth(Math.floor(start.getUTCMonth()/months)*months,1);
  const end = new Date(start);
  if (months) end.setUTCMonth(start.getUTCMonth()+months,0);
  if (period === 'week') end.setUTCDate(start.getUTCDate()+6);
  const result = {period,start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10)};
  check(validDate(result.start) && validDate(result.end));
  return result;
}

export function reviewPath({period,start,end}:Range):string {
  check(validDate(start) && validDate(end) && start <= end);
  const expected = rangeFor(period,start);
  check(period === 'custom' || (start === expected.start && end === expected.end));
  return `${root}${period}-${start}-${end}.md`;
}

const normalize = (text:string) => text.trim().replace(/\s+/g,' ').toLowerCase();
function runLines(text:string) {
  const lines = text.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
  const end = lines[0].trim() === '---' ? lines.findIndex((s,i) => i > 0 && /^(---|\.\.\.)\s*$/.test(s)) : -1;
  const offset = end < 0 ? 0 : 1;
  const lineCounter = new LineCounter();
  const doc = parseDocument(lines.slice(offset,end < 0 ? undefined : end).join('\n'),{lineCounter,logLevel:'silent'});
  const result = new Map<string,number>();
  function visit(node:unknown) {
    if (isSeq(node)) node.items.forEach(visit);
    else if (isMap(node)) for (const {key,value} of node.items) {
      if (isScalar(key) && validDate(key.value)) visit(key);
      else visit(value);
    }
    else if (isScalar(node) && validDate(node.value) && node.range && !result.has(node.value)) {
      result.set(node.value,offset+lineCounter.linePos(node.range[0]).line);
    }
  }
  if (isMap(doc.contents)) visit(doc.contents.get('runs',true));
  return result;
}

function clip(text:string,term='') {
  if (text.length <= 120) return text;
  const pos = Math.max(0,text.toLowerCase().indexOf(term)-24);
  const start = /[\uDC00-\uDFFF]/.test(text[pos]) ? pos-1 : pos;
  return (start ? '…' : '')+text.slice(start,start+118).replace(/[\uD800-\uDBFF]$/,'')+(start+118 < text.length ? '…' : '');
}
function sample(list:Evidence[],term='') {
  return list.slice(0,3).map(e => ({...e,quote:clip(e.quote,term)}));
}
function brief(f:Fact):Fact {
  return {text:clip(f.text),evidence:sample(f.evidence)};
}

export function makeReview(data:Data,{period,start,end}:Range):Review {
  reviewPath({period,start,end});
  check(validDate(data.today));
  const within = (day:string) => validDate(day) && start <= day && day <= end && day <= data.today;
  const days = new Set<string>();
  const groups = new Map<string,Fact>();
  const seen = new Set<string>();
  function add(text:string,source:Evidence) {
    const key = normalize(text);
    const id = JSON.stringify([key,source.path,source.line,source.date]);
    if (seen.has(id)) return;
    seen.add(id);
    const fact = groups.get(key) ?? {text,evidence:[]};
    fact.evidence.push(source);
    groups.set(key,fact);
  }
  for (const entry of data.entries) {
    if (!within(entry.date) || !entry.body.trim() || entry.path.startsWith('Life/周期复盘/') || entry.path.startsWith('Life/人生规划/')) continue;
    days.add(entry.date);
    for (const {line,text} of entry.lines) if (text.trim()) {
      add(`日记摘录 · ${text.trim()}`,{path:entry.path,line,quote:text,date:entry.date});
    }
  }
  const highlights = [...groups.values()].filter(f => /完成|坚持|收获|突破|学会|值得|开心|感谢|进展|第一次/.test(f.text));
  const suggestions:Fact[] = [];
  const runs:Evidence[] = [];
  if (data.runs) {
    const locations = runLines(data.runs.text);
    for (const date of runDates(data.runs).filter(within)) {
      const line = locations.get(date);
      if (line !== undefined) runs.push({date,line,quote:date,path:data.runs.path});
    }
    for (const e of runs) add(`跑步打卡 · ${runs.length} 天`,e);
    if (runs.length) suggestions.push({text:'回看跑步打卡，是否要为下次跑步预留时间？',evidence:runs});
  }
  const facts = [...groups.values()];
  const excerpt = highlights[0] ?? facts.find(f => f.text.startsWith('日记摘录'));
  if (excerpt) suggestions.push({text:'重读这段日记，有什么值得保留或调整？',evidence:excerpt.evidence});

  const previous = period === 'week' && start <= data.today ? data.reviews
    .filter(r => r.period === 'week' && r.status === 'confirmed' && r.end < start)
    .sort((a,b) => b.end.localeCompare(a.end))[0] : undefined;
  const sources = facts.flatMap(f => f.evidence);
  const follow = (previous?.actions ?? []).map(action => {
    const term = normalize(action.text);
    const evidence = sources.filter(e => term && (normalize(e.quote).includes(term) ||
      (runs.includes(e) && /跑步|晨跑|夜跑/.test(term))));
    return {action:{...action},status:'待确认' as const,evidence:sample(evidence,term)};
  });
  // Apply display budgets only after searching the entire period. Reserve space
  // for each source and distribute diary excerpts across the selected interval.
  const diary = facts.filter(f => f.text.startsWith('日记摘录'));
  const selected = facts.filter(f => f.text.startsWith('跑步打卡'));
  const count = Math.min(diary.length,12);
  for (let i=0;i<count;i++) selected.push(diary[Math.round(i*(diary.length-1)/Math.max(1,count-1))]);
  return {period,start,end,status:'draft',facts:selected.map(brief),highlights:highlights.slice(0,4).map(brief),
    suggestions:suggestions.map(brief),follow,actions:[],notes:'',dropped:'',coverage:days.size,
    ...(previous && {previous:reviewPath(previous)})};
}

function shape(value:unknown,fields:string) {
  check(value && typeof value === 'object' && !Array.isArray(value));
  const allowed = fields.split(' ');
  check(Object.keys(value).every(k => allowed.includes(k)));
}
function filled(value:unknown):value is string {
  return typeof value === 'string' && !!value.trim();
}
function identifier(value:unknown) {
  check(filled(value) && /^[a-zA-Z0-9_-]{1,100}$/.test(value));
}
function validateEvidence(list:Evidence[],range?:Range) {
  check(Array.isArray(list));
  for (const e of list) {
    shape(e,'date path line quote');
    check(validDate(e.date) && filled(e.quote) && Number.isSafeInteger(e.line) && e.line > 0);
    check(!range || (e.date >= range.start && e.date <= range.end));
    check(filled(e.path) && e.path.endsWith('.md') && !/[\\:\x00-\x1f]/.test(e.path));
    check(e.path.split('/').every(p => p && !p.startsWith('.') && !/[. ]$/.test(p)));
    check(!e.path.startsWith(root) && !e.path.startsWith('Life/人生规划/记录/'));
  }
}
function validateActions(actions:Review['actions']) {
  check(Array.isArray(actions) && actions.length <= 3);
  const ids = new Set<string>();
  for (const a of actions) {
    shape(a,'id text goalId');
    identifier(a.id);
    check(filled(a.text) && !ids.has(a.id));
    ids.add(a.id);
    if (a.goalId !== undefined) identifier(a.goalId);
  }
}
function validateReview(r:Review) {
  shape(r,'period start end status coverage facts highlights suggestions follow actions notes dropped previous');
  reviewPath(r);
  check(r.status === 'draft' || r.status === 'confirmed');
  check(typeof r.notes === 'string' && typeof r.dropped === 'string');
  check(Number.isSafeInteger(r.coverage) && r.coverage >= 0 && r.coverage <= 1+(Date.parse(r.end)-Date.parse(r.start))/86400000);
  if (r.previous !== undefined) {
    const match = filled(r.previous) && /^Life\/周期复盘\/week-([\d-]{10})-([\d-]{10})\.md$/.exec(r.previous);
    check(match && r.period === 'week' && match[2] < r.start && reviewPath(rangeFor('week',match[1])) === r.previous);
  }
  for (const list of [r.facts,r.highlights,r.suggestions]) {
    check(Array.isArray(list));
    for (const fact of list) {
      shape(fact,'text evidence');
      check(filled(fact.text));
      validateEvidence(fact.evidence,r);
    }
  }
  validateActions(r.actions);
  check(Array.isArray(r.follow));
  for (const f of r.follow) {
    shape(f,'action status evidence');
    check(['待确认','已完成','进行中','未开始','延后','放弃','需要调整'].includes(f.status));
    validateEvidence(f.evidence,r);
  }
  validateActions(r.follow.map(f => f.action));
}
function validateRecord(r:RecordItem) {
  shape(r,'id kind title body date review status area parentId evidence');
  identifier(r.id);
  if (r.parentId !== undefined) {
    identifier(r.parentId);
    check(r.id !== r.parentId);
  }
  check(['愿景','年度','季度','月度','目标','决策','实验','洞察','章节','来信'].includes(r.kind));
  check(validDate(r.date) && (r.review === '' || validDate(r.review)));
  check(filled(r.title) && filled(r.status) && typeof r.body === 'string' && typeof r.area === 'string');
  validateEvidence(r.evidence);
}

// Neutralize Markdown, HTML and template delimiters in visible text. JSON uses
// reversible escapes so even a pasted fence cannot close the machine block.
function plain(text:string) {
  return text.replace(/[!-/:-@[-`{-~\x00-\x1f\u2028\u2029]/g,c => `&#${c.charCodeAt(0)};`);
}
function machine(kind:string,item:Review|RecordItem) {
  const json = JSON.stringify(item).replace(/"(?:[^"\\]|\\.)*"/g,token =>
    token.replace(/[<>&`!\[\]%~{}\u2028\u2029]/g,c => `\\u${c.charCodeAt(0).toString(16).padStart(4,'0')}`));
  return ['','',`<!-- myself-os:${kind}:1 -->`,'```json',json,'```',''].join('\n');
}
function citations(list:Evidence[]) {
  return list.map(e => `  - ${e.date} · ${plain(e.path)} · L${e.line}　${plain(e.quote)}`);
}
function section(title:string,items:Fact[]) {
  return [`\n## ${title}`,...items.flatMap(f => [`- ${plain(f.text)}`,...citations(f.evidence)])];
}
function paragraphs(text:string) {
  return text.split(/\r\n?|\n/).map(line => `> ${plain(line)}`).join('\n');
}
export function encodeReview(item:Review):string {
  validateReview(item);
  const lines = [`# 周期复盘 · ${item.start} 至 ${item.end}`,
    `${item.status === 'confirmed' ? '已确认' : '草稿'} · 日记覆盖 ${item.coverage} 天`,
    '\n## 周计划回访',...(item.previous ? [item.previous] : []),
    ...item.follow.flatMap(f => [`- ${f.status} · ${plain(f.action.text)}`,...citations(f.evidence)]),
    ...section('事实与原文',item.facts),...section('候选亮点（按日记关键词提取）',item.highlights),
    ...section('下一步建议（待选择）',item.suggestions),
    '\n## 复盘笔记',paragraphs(item.notes),'\n## 主动放下',paragraphs(item.dropped),
    '\n## 行动',...item.actions.map(a => `- ${plain(a.text)}`)];
  return lines.join('\n')+machine('review',item);
}
export function encodeRecord(item:RecordItem):string {
  validateRecord(item);
  return [`# ${item.kind} · ${plain(item.title)}`,`${item.date} · ${plain(item.area)} · ${plain(item.status)}`,
    `回看日期　${item.review || '未指定'}`,'',paragraphs(item.body),'\n## 原文',...citations(item.evidence)].join('\n')+machine('record',item);
}

// Reject divergent generated sections instead of silently overwriting edits.
// Free text appended after the block is carried into notes/body on the next save.
function decode<T extends Review|RecordItem>(text:string,kind:string,encode:(item:T)=>string):T {
  const source = text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const parts = source.split('<!-- myself-os:');
  check(parts.length === 2);
  const lines = parts[1].split('\n');
  check(lines[0] === `${kind}:1 -->` && lines[1] === '```json' && lines[3] === '```');
  const item:T = JSON.parse(lines[2]);
  const [body,block] = encode(item).split('<!-- myself-os:');
  check(block.slice(0,-1) === lines.slice(0,4).join('\n'));
  const original = body.slice(0,-2);
  check(parts[0].startsWith(original+'\n'));
  const extra = [parts[0].slice(original.length),lines.slice(4).join('\n')]
    .map(s => s.trim()).filter(Boolean).join('\n\n');
  if (extra) {
    if ('notes' in item) item.notes = [item.notes,extra].filter(Boolean).join('\n\n');
    else item.body = [item.body,extra].filter(Boolean).join('\n\n');
  }
  return item;
}
export function decodeReview(text:string):Review { return decode(text,'review',encodeReview); }
export function decodeRecord(text:string):RecordItem { return decode(text,'record',encodeRecord); }
