import {isMap, isScalar, isSeq, LineCounter, parseDocument} from 'yaml';
import type {Doc, Entry, Evidence} from './types';

const dated = /^(\d{4}-\d{2}-\d{2})(?:\s*[（(]?(?:星期|周|礼拜)[一二三四五六日天][）)]?)?(?:\s+\d+|\s*[（(]\d+[）)])?$/;
function validDate(value:string) {
  const time = Date.parse(value + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(time) && new Date(time).toISOString().startsWith(value);
}

export function dailyDate(path:string):string|null {
  if (!/^Daily\/(?:[^/]+\/)*[^/]+\.md$/i.test(path) || path.split('/').some(p => p === '..' || p === '.')) return null;
  const date = dated.exec(path.slice(path.lastIndexOf('/') + 1, -3))?.[1];
  return date && validDate(date) ? date : null;
}

function split(text:string) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const end = lines[0].trim() === '---' ? lines.findIndex((s,i) => i > 0 && /^(?:---|\.\.\.)\s*$/.test(s)) : -1;
  return {lines, end};
}

const label = /^(?:归档到|跨天的下一步|记录每一天[，,]就是记录生命本身[。.]?|todo|待办(?:事项)?|日记|正文|记录|随笔|今日总结|今日沉淀|明日聚焦|明日计划|今日计划|今日记录|今日反思|今日收获|今日复盘|今日感悟|今日感恩|今日待办|今日随笔|今日习惯|习惯(?:打卡|追踪)?|(?:今日)?(?:心情|情绪|能量|精力|睡眠|运动|天气)(?:指数|水平|状态|评分|质量|时长)?|入睡时间|起床时间|记录时间|mood|energy|sleep|weather|habits?)$/i;
const metadata = /^(?:date|day|time|created(?:_at)?|updated(?:_at)?|modified|tags?|aliases?|cssclasses?|type|title|id|week|weekday|日期|星期|标题|标签|创建时间|修改时间|记录时间)$/i;
function meaningful(raw:string):boolean {
  const s = raw.replace(/^(?:[>\s#]|[-+*]\s|\d+[.)、]\s*)+/, '').replace(/^\[[ xX]\]\s*/, '')
    .replace(/\{\{.*?\}\}|<%.*?%>|[*_`~\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').trim();
  if (/^#{1,6}\s/.test(raw) || !/[\p{L}\p{N}]/u.test(s) || dated.test(s)) return false;
  if (/^["“]?记录每一天[，,]就是记录生命本身[。.]?["”]?$/.test(s)) return false;
  if (/^(主要任务|优先级|期望成果|类型|时长|感受|质量)\s*[:：]\s*$/.test(s)) return false;
  if (label.test(s) && !/^\s*[-+*]\s+\[[ xX]\]/.test(raw)) return false;
  if (/^(?:记录时间|时间|创建时间|日期|date|time)\s*[:：]+\s*[\d\s年月日./:-]+$/i.test(s)) return false;
  if (/^(?:习惯(?:打卡|追踪)?\s*[:：]?\s*)?(?:\[ \]\s*[^[]+){2,}$/.test(s)) return false;
  if (/^(?:(?:记录|创建|更新)?时间\s*[:：]?\s*)?(?:\d{4}[-年/]\d{1,2}[-月/]\d{1,2}日?\s*)?(?:(?:周|星期)[一二三四五六日天]\s*)?(?:\d{1,2}:\d{2}(?::\d{2})?)?$/.test(s)) return false;
  if (/^(?:今天(?:发生了什么|有什么收获|学到了什么|心情如何)|明天最重要的(?:一件)?事(?:是什么)?|在这里写下今天的日记|请记录今天的心情)[？?。…:：]*$/.test(s)) return false;
  const field = /^([^:：]+?)\s*[:：]+\s*(.*)$/.exec(s);
  if (field && (label.test(field[1]) || metadata.test(field[1]))) {
    const value = field[2];
    if (!/[\p{L}\p{N}]/u.test(value) || /^(?:null|undefined|待填写|请选择|待记录|\[?\s*\/\s*\d+\]?)$/i.test(value)) return false;
    if (/^(?:(?:开心|高兴|平静|一般|难过|低落|焦虑|疲惫|生气|良好|很好|很差|高|中|低)[\s/、|,，]*){3,}$/.test(value)) return false;
  }
  return true;
}

export function parseDiary(doc:Doc):Entry|null {
  const date = dailyDate(doc.path);
  if (!date) return null;
  const {lines,end} = split(doc.text.replace(/<!--[\s\S]*?(?:-->|$)/g, c => c.replace(/[^\r\n]/g,'')));
  const kept:Entry['lines'] = [];
  if (end > 1) {
    const counter = new LineCounter();
    const yaml = parseDocument(lines.slice(1,end).join('\n'), {lineCounter:counter, logLevel:'silent'});
    if (isMap(yaml.contents)) for (const {key,value} of yaml.contents.items) {
      if (!isScalar(key) || !key.range || metadata.test(String(key.value)) || !value) continue;
      const values = isSeq(value) ? value.items : [value];
      const filled = values.map(v => isScalar(v) ? v.value : null)
        .filter(v => v != null && v !== false && /[\p{L}\p{N}]/u.test(String(v)));
      if (!filled.length) continue;
      const text = `${key.value}: ${filled.join(', ')}`;
      if (meaningful(text)) kept.push({line:counter.linePos(key.range[0]).line + 1,text});
    }
  }
  let habits = false;
  for (let i = end + 1; i < lines.length; i++) {
    const text = lines[i].trim();
    if (/^#+\s/.test(text)) habits = /习惯|打卡/.test(text);
    if (habits && /^[-+*]\s+\[ \]/.test(text)) continue;
    if (meaningful(text)) kept.push({line:i+1,text});
  }
  return {path:doc.path,date,lines:kept,body:kept.map(l => l.text).join('\n')};
}

export function search(entries:Entry[], query:string):Evidence[] {
  const terms = query.trim().toLowerCase().split(/\s+/);
  if (!terms[0]) return [];
  const result:Evidence[] = [];
  for (const {path,date,lines} of entries) for (const {line,text} of lines) {
    const lower = text.toLowerCase();
    if (terms.every(term => lower.includes(term))) result.push({path,date,line,quote:text});
  }
  return result.sort((a,b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path) || a.line-b.line);
}

export function runDates(doc:Doc|null):string[] {
  if (!doc) return [];
  const {lines,end} = split(doc.text);
  const yaml = parseDocument(lines.slice(end < 0 ? 0 : 1, end < 0 ? undefined : end).join('\n'), {logLevel:'silent'});
  if (!isMap(yaml.contents)) return [];
  const dates = new Set<string>();
  function visit(node:unknown) {
    if (isSeq(node)) node.items.forEach(visit);
    else if (isMap(node)) for (const {key,value} of node.items) {
      if (!isScalar(key)) continue;
      const name = String(key.value);
      if (validDate(name)) {
        if (!isScalar(value) || !/^(?:false|0|no|否)$/i.test(String(value.value))) dates.add(name);
      } else if (!/^(?:created|updated|modified|title|tags|aliases|创建时间|修改时间)$/i.test(name)) visit(value);
    }
    else if (isScalar(node) && typeof node.value === 'string' && validDate(node.value)) dates.add(node.value);
  }
  visit(yaml.contents.get('runs', true));
  return [...dates].sort();
}

export function tasks(doc:Doc|null):{text:string;done:boolean;line:number}[] {
  if (!doc) return [];
  const {lines,end} = split(doc.text);
  const result = [];
  let fence = '';
  for (let i=end+1; i<lines.length; i++) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(lines[i])?.[1];
    if (marker && (!fence || marker.startsWith(fence))) fence = fence ? '' : marker;
    const match = !fence && /^\s*(?:[-+*]|\d+[.)])\s+\[([ xX])\]\s+(.+?)\s*$/.exec(lines[i]);
    if (match && match[2].trim()) result.push({text:match[2].trim(), done:match[1] !== ' ', line:i+1});
  }
  return result;
}
