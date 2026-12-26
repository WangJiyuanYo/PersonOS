import {contextBridge,ipcRenderer} from 'electron';
import type {Review,RecordItem,Data} from '../src/types';
export interface Library {root:string;generation:number;documents:string;unavailable:boolean}
export interface Note {path:string;text:string;exists:boolean}
const call=<T>(name:string,id:number,...args:unknown[]):Promise<T>=>ipcRenderer.invoke('mos:call',name,id,...args);
const bridge={
 current:()=>call<Library>('current',0),choose:(id:number)=>call<Library>('choose',id),
 create:(id:number)=>call<Library>('create',id),reveal:(id:number)=>call<void>('reveal',id),
 todo:(id:number,previous:string,line:number,done:boolean)=>call<string>('todo',id,previous,line,done),
 addTodo:(id:number,previous:string|null,title:string)=>call<string>('addTodo',id,previous,title),
 copyRequest:(id:number,text:string)=>call<void>('copyRequest',id,text),
 load:(id:number)=>call<Data>('load',id),
 record:(id:number,r:RecordItem)=>call<void>('record',id,r),review:(id:number,r:Review)=>call<void>('review',id,r),
 read:(id:number,path:string)=>call<Note>('read',id,path),day:(id:number,date:string)=>call<Note>('day',id,date),
 save:(id:number,path:string,old:string|null,text:string)=>call<void>('save',id,path,old,text),
 listen:(id:number,cb:()=>void)=>{const fn=(_:unknown,g:number)=>{if(g===id)cb()};ipcRenderer.on('mos:changed',fn);return ()=>{ipcRenderer.off('mos:changed',fn)}}
};
contextBridge.exposeInMainWorld('myself',bridge);
declare global{interface Window{myself:typeof bridge}}
