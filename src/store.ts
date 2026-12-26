import {dailyDate,parseDiary} from './core';
import {decodeRecord,decodeReview,encodeRecord,encodeReview,reviewPath} from './review';
import type {Data,Doc,Entry,Host,Review,RecordItem} from './types';

export const REV='Life/周期复盘/', REC='Life/人生规划/记录/', TODO='Todo.md', RUN='Life/打卡/跑步记录.md';
export function safe(path:string){return !/[\\:\x00-\x1f]/.test(path)&&path.split('/').every(p=>p&&!p.startsWith('.')&&!/[. ]$/.test(p))}
export function source(path:string){return safe(path)&&(path===TODO||path===RUN||!!dailyDate(path))}
export function output(path:string){return safe(path)&&path.endsWith('.md')&&(path.startsWith(REV)||path.startsWith(REC))}
export function today(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function recordPath(r:RecordItem){if(!/^[a-zA-Z0-9_-]{1,100}$/.test(r.id))throw Error('无效记录编号');return REC+r.id+'.md'}
export function collect(docs:Doc[],date=today()):Data{
 return assemble(docs,date,parseDiary);
}
function assemble(docs:Doc[],date:string,parse:(doc:Doc)=>Entry|null):Data{
 const data:Data={today:date,entries:[],todo:null,runs:null,reviews:[],records:[],warnings:[]};
 for(const doc of docs){const {path,text}=doc;
  try{
   if(source(path)){
    if(path===TODO)data.todo=doc;
    else if(path===RUN)data.runs=doc;
    else {const entry=parse(doc);if(entry)data.entries.push(entry)}
   }else if(output(path)){
    if(path.startsWith(REV)){const item=decodeReview(text);if(reviewPath(item)!==path)throw Error();data.reviews.push(item)}
    else {const item=decodeRecord(text);if(recordPath(item)!==path)throw Error();data.records.push(item)}
   }
  }catch{data.warnings.push('跳过无法识别或已移动的文件 · '+path)}
 }
 data.entries.sort((a,b)=>a.date.localeCompare(b.date)||a.path.localeCompare(b.path));
 data.reviews.sort((a,b)=>b.end.localeCompare(a.end));data.records.sort((a,b)=>b.date.localeCompare(a.date));return data;
}
export type IO={list():Promise<string[]>;read(path:string):Promise<string>;write(path:string,text:string,previous:string|undefined):Promise<void>;open:Host['open'];journal:Host['journal']};
export function makeHost(io:IO):Host{
 const known=new Map<string,string>();const blocked=new Set<string>();const busy=new Set<string>();
 let diaries=new Map<string,{text:string;entry:Entry}>();
 async function save(path:string,text:string){
  if(!output(path)||busy.has(path)||blocked.has(path))throw Error('文件被占用或未能解析，已停止写入。');
  busy.add(path);try{await io.write(path,text,known.get(path));known.set(path,text)}finally{busy.delete(path)}
 }
 return {
  async load(){const docs:Doc[]=[];const warnings:string[]=[];const paths=(await io.list()).filter(p=>source(p)||output(p));
   for(let i=0;i<paths.length;i+=16){await Promise.all(paths.slice(i,i+16).map(async path=>{try{const text=await io.read(path);docs.push({path,text});if(output(path)&&!known.has(path))known.set(path,text)}catch{warnings.push('无法读取 · '+path);if(output(path))blocked.add(path)}}))}
   // Always read current bytes. Reuse parsed lines only when the text and path match.
   const nextDiaries=new Map<string,{text:string;entry:Entry}>();
   const data=assemble(docs,today(),doc=>{
    const cached=diaries.get(doc.path);
    if(cached?.text===doc.text){nextDiaries.set(doc.path,cached);return cached.entry}
    const entry=parseDiary(doc);
    if(entry)nextDiaries.set(doc.path,{text:doc.text,entry});
    return entry;
   });
   diaries=nextDiaries;
   const ok=new Set([...data.reviews.map(reviewPath),...data.records.map(recordPath)]);for(const d of docs)if(output(d.path)&&!ok.has(d.path))blocked.add(d.path);
   data.warnings.push(...warnings);return data;
  },
  async saveRecord(r:RecordItem){const encoded=encodeRecord(r);decodeRecord(encoded);await save(recordPath(r),encoded)},
  async saveReview(r:Review){if(r.actions.length>3)throw Error('最多三件行动');const path=reviewPath(r);const before=known.get(path);if(before&&decodeReview(before).status==='confirmed'&&r.status==='draft')throw Error('已确认的回顾不能用草稿覆盖');const encoded=encodeReview(r);decodeReview(encoded);await save(path,encoded)},
  async open(p,l){if(!source(p)&&!output(p))throw Error('未授权的路径');await io.open(p,l)},journal:()=>io.journal()
 };
}
