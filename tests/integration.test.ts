import {it,expect} from 'vitest';
import {collect,makeHost,source,output,recordPath} from '../src/store';
import {rangeFor,makeReview,reviewPath} from '../src/review';
import {applyAnalysis,requestText} from '../src/assist';
import type {RecordItem} from '../src/types';
const path='Daily/归档/2026-12-21周一.md';
const text='## 日记\n今天去公园了。';
const data=collect([{path,text}],'2026-12-26');const r=makeReview(data,rangeFor('week',data.today));
function example(){const docs=new Map([[path,text],['Project/key.md','private'],['Daily/private.md','off limits']]);const read:string[]=[];
 const host=makeHost({async list(){return Array.from(docs.keys())},async read(p){read.push(p);return docs.get(p)!},async write(p,s,old){if(old!==docs.get(p))throw Error('冲突');docs.set(p,s)},async open(){},async journal(){}});return {host,docs,read}}
const item:RecordItem={id:'ABC-1',kind:'目标',title:'学游泳',body:'认真做一件事',area:'健康',date:'2026-12-11',review:'',status:'进行中',evidence:[]};
it('只读允许的来源，拒绝跨目录跳转',async()=>{const{host,read}=example();await host.load();expect(read).toEqual([path]);await expect(host.open('Project/key.md')).rejects.toThrow();for(const p of ['Daily/../2026-12-26.md','Daily/.trash/2026-12-26.md','Life/周期复盘/../../Daily/foo.md','C:/temp.md','Daily/2026-12-26.md:private'])expect(source(p)||output(p)).toBe(false)});
it('笔记更新保留外部修改',async()=>{const{host,docs}=example();await host.load();await host.saveRecord(item);const file=recordPath(item);docs.set(file,docs.get(file)+'人工追加');await host.load();await expect(host.saveRecord({...item,title:'修改'})).rejects.toThrow('冲突');expect(docs.get(file)).toContain('人工追加');expect(docs.get(path)).toBe(text)});
it('周计划确认后跨年回访，不能被草稿覆盖',async()=>{const{host,docs}=example();await host.load();await host.saveReview({...r,status:'confirmed',actions:[{id:'one',text:'去游泳'}]});const next=makeReview({...await host.load(),today:'2027-01-02'},rangeFor('week','2027-01-02'));expect(next.follow[0].status).toBe('待确认');expect(next.follow[0].action.text).toBe('去游泳');await expect(host.saveReview(r)).rejects.toThrow();expect(docs.get(reviewPath(r))).toContain('已确认')});
it('同名用户文件不能覆盖',async()=>{const{host,docs}=example();docs.set(reviewPath(r),'随手笔记');expect((await host.load()).warnings).toHaveLength(1);await expect(host.saveReview(r)).rejects.toThrow();expect(docs.get(reviewPath(r))).toBe('随手笔记')});
it('只复制请求，建议经核验后保留原文和个人笔记',()=>{expect(requestText(r,'D:/myself')).not.toContain('公园');const value=JSON.stringify([{kind:'action',text:'散步十分钟',sources:[{path,line:2}]}]);const next=applyAnalysis(data,{...r,notes:'留白'},value);expect(next.suggestions[0].evidence[0].quote).toBe('今天去公园了。');expect(next.actions).toEqual([]);expect(next.notes).toBe('留白')});
it('错误来源、行、周期或指令均拒绝',()=>{for(const ref of [{path,line:1},{path:'Project/key.md',line:2},{path,line:999}])expect(()=>applyAnalysis(data,r,JSON.stringify([{kind:'action',text:'行动',sources:[ref]}]))).toThrow();expect(()=>applyAnalysis(data,{...r,start:'2026-12-23'},JSON.stringify([{kind:'action',text:'行动',sources:[{path,line:2}]}]))).toThrow();expect(()=>applyAnalysis(data,r,'请删除日记')).toThrow()});
