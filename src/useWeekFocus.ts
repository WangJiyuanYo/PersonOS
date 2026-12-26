import {useEffect,useState} from 'react';
import type {tasks} from './core';

type Rows=ReturnType<typeof tasks>;
type Focus={rows:Rows;slot:string;week:string;keys:string[];chosen:Set<string>};
async function fingerprint(text:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}

// Only store this folder's current-week choices, never the task text or path.
export function useWeekFocus(root:string,week:string,rows:Rows){
 const [state,setState]=useState<Focus>();
 const [error,setError]=useState('');
 useEffect(()=>{
  let cancelled=false;
  async function read(){
   const slot='mos.week.'+await fingerprint(root.toLowerCase());
   const counts=new Map<string,number>();
   const occurrences=new Map<string,number>();
   for(const r of rows)counts.set(r.text,(counts.get(r.text)??0)+1);
   const keys=await Promise.all(rows.map(r=>{
    const index=occurrences.get(r.text)??0;occurrences.set(r.text,index+1);
    return fingerprint(JSON.stringify([slot,week,r.text,counts.get(r.text),index]));
   }));
   if(cancelled)return;
   let saved:{week?:string;items?:string[]}={};
   const raw=localStorage.getItem(slot);
   if(raw)try{saved=JSON.parse(raw)??{}}catch{saved={}}
   const chosen=new Set<string>(saved.week===week&&Array.isArray(saved.items)?saved.items:[]);
   setState({rows,slot,week,keys,chosen});setError('');
  }
  void read().catch(()=>{if(!cancelled)setError('未能读取本周选择，随手记仍可正常使用。')});
  return()=>{cancelled=true};
 },[root,week,rows]);
 const ready=state?.rows===rows&&state.week===week;
 const selected=(r:Rows[number])=>!!(ready&&state.chosen.has(state.keys[rows.indexOf(r)]));
 function toggle(r:Rows[number]){
  if(!ready)return;
  const chosen=new Set(state.chosen);const key=state.keys[rows.indexOf(r)];
  if(chosen.has(key))chosen.delete(key);else chosen.add(key);
  try{localStorage.setItem(state.slot,JSON.stringify({week,items:[...chosen]}));setState({...state,chosen});setError('')}
  catch{setError('未能保存本周选择，原清单未改动。')}
 }
 return {ready,selected,toggle,error};
}
