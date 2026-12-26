import {expect,it} from 'vitest';
import {parseDiary} from '../src/core';
import type {Data,RecordItem,Review} from '../src/types';
import {decodeRecord,decodeReview,encodeRecord,encodeReview,makeReview,rangeFor,reviewPath} from '../src/review';

const empty:Data = {today:'2025-01-08',entries:[],todo:null,runs:null,reviews:[],records:[],warnings:[]};
const diary = (date:string,text:string,suffix='') => parseDiary({path:`Daily/${date}${suffix}.md`,text})!;
const week = rangeFor('week',empty.today);
const prior = rangeFor('week','2025-01-01');
const confirmed:Review = {...makeReview(empty,prior),status:'confirmed',notes:'不当成计划',actions:[
  {id:'a',text:'跑步两次',goalId:'health'},{id:'b',text:'整理相册'},{id:'c',text:'看展'}]};

it('按日历计算周一至周日、闰月、季度、年度、自定义及稳定路径',() => {
  expect(prior).toEqual({period:'week',start:'2024-12-30',end:'2025-01-05'});
  expect(rangeFor('week',prior.end)).toEqual(prior);
  expect(rangeFor('month','2024-02-29')).toEqual({period:'month',start:'2024-02-01',end:'2024-02-29'});
  expect(rangeFor('quarter','2025-11-30')).toEqual({period:'quarter',start:'2025-10-01',end:'2025-12-31'});
  expect(rangeFor('year','2025-12-31')).toEqual({period:'year',start:'2025-01-01',end:'2025-12-31'});
  expect(rangeFor('custom',prior.start)).toEqual({period:'custom',start:prior.start,end:prior.start});
  expect(reviewPath(confirmed)).toBe(reviewPath(prior));
  expect(reviewPath(prior)).toMatch(/^Life\/周期复盘\/[^/]+\.md$/);
  expect(reviewPath({...prior,period:'custom'})).not.toBe(reviewPath(prior));
  expect(() => rangeFor('week','2025-02-29')).toThrow();
  expect(() => reviewPath({...prior,end:'../../a'})).toThrow();
  expect(() => reviewPath({...prior,period:'custom',end:'2024-01-01'})).toThrow();
});

it('跨年自定义范围按有正文的日期计数，合并重复，截断未来，跑步定位 runs 而非 start',() => {
  const entries = [diary('2024-12-31','完成练习'),diary('2024-12-31','完成练习',' 1'),
    diary('2025-01-01','## 日记'),diary('2025-01-02','完成练习'),diary('2025-01-09','未来日记')];
  const data = {...empty,entries,runs:{path:'Life/打卡/跑步记录.md',text:'---\nstart: 2024-12-31\nruns: [2024-12-31, 2024-12-31, 2025-01-09]\n---'},
    todo:{path:'Todo.md',text:'- [ ] 复习\n- [ ] 复习\n- [x] 练习 2025-01-01\n- [ ] 未来 2025-01-09'}};
  const r = makeReview(data,{period:'custom',start:'2024-12-31',end:'2025-01-10'});
  expect(r.coverage).toBe(2);
  expect(r.facts.filter(f => f.text.includes('完成练习'))).toHaveLength(1);
  expect(r.highlights[0].evidence).toHaveLength(3);
  expect(r.facts.find(f => f.text.includes('跑步'))?.evidence).toEqual([{date:'2024-12-31',path:data.runs.path,line:3,quote:'2024-12-31'}]);
  expect(r.facts.filter(f => f.text.includes('复习'))).toHaveLength(0);
  expect(r.facts.some(f => f.text.includes('已勾选'))).toBe(false);
  expect(r.suggestions.length).toBeGreaterThan(0);
  expect(r.actions).toEqual([]);
  expect(JSON.stringify(r)).not.toMatch(/未来|2025-01-09/);
  expect(decodeReview(encodeReview(r))).toEqual(r);
  expect(makeReview(data,rangeFor('week','2025-01-15')).facts).toEqual([]);
});

it('连续两周仅回访最近已确认周计划，全量匹配后截取，缺证据保持待确认',() => {
  const entries = [diary('2025-01-06',Array.from({length:80},(_,i)=>`笔记${i}`).join('\n')+'\n'+'长'.repeat(400)+'整理相册'),diary('2025-01-10','看展')];
  const reviews = [{...confirmed,...rangeFor('week','2024-12-16'),actions:[]},decodeReview(encodeReview(confirmed)),
    {...confirmed,...rangeFor('month','2024-12-01'),actions:[]},makeReview(empty,week)];
  const data = {...empty,reviews,entries,todo:{path:'Todo.md',text:'- [x] 看展'},runs:{path:'runs.md',text:'runs:\n  2025-01-07: true'}};
  const r = makeReview(data,week);
  expect(r.previous).toBe(reviewPath(confirmed));
  expect(r.follow.map(f => f.action)).toEqual(confirmed.actions);
  expect(r.follow.map(f => f.status)).toEqual(['待确认','待确认','待确认']);
  expect(r.follow[0].evidence[0].line).toBe(2);
  expect(r.follow[1].evidence[0].quote).toContain('整理相册');
  expect(r.follow[2].evidence).toEqual([]);
  expect(r.actions).toEqual([]);
  expect(decodeReview(encodeReview(r))).toEqual(r);
  expect(makeReview({...data,reviews:[{...confirmed,status:'draft'}]},week).follow).toEqual([]);
  expect(makeReview({...data,today:'2025-01-15',reviews:[confirmed,{...r,status:'confirmed'}]},rangeFor('week','2025-01-15')).follow).toEqual([]);
});

it.each(['week','month','quarter','year','custom'] as const)('%s 复盘忽略独立清单的日期和勾选状态，保留日记原文',period => {
  const range = rangeFor(period,empty.today);
  const data = {...empty,entries:[diary(empty.today,'今天完成整理相册')]};
  const todo = {path:'Todo.md',text:'- [ ] 随手记\n- [x] 完成练字\n- [ ] 订票 2025-01-08\n- [x] 整理相册 2025-01-08'};
  const r = makeReview({...data,todo},range);
  expect(r).toEqual(makeReview(data,range));
  expect(r.highlights[0].evidence[0].quote).toBe('今天完成整理相册');
  expect(encodeReview(r)).not.toMatch(/Todo|随手记|练字|订票/);
});

it('同一无日期任务连续三周都不进入复盘',() => {
  const todo = {path:'Todo.md',text:'- [ ] 选购台灯'};
  for (const today of ['2025-01-08','2025-01-15','2025-01-22']) {
    const range = rangeFor('week',today);
    expect(makeReview({...empty,today,todo},range)).toEqual(makeReview({...empty,today},range));
  }
});

it('已确认行动照常回访，同名且有日期的清单条目不提供证据',() => {
  const data = {...empty,reviews:[confirmed]};
  const todo = {path:'Todo.md',text:'- [x] 看展 2025-01-07\n- [ ] 整理相册 2025-01-08'};
  const r = makeReview({...data,todo},week);
  expect(r).toEqual(makeReview(data,week));
  expect(r.follow).toEqual(confirmed.actions.map(action => ({action,status:'待确认',evidence:[]})));
});

it('历史复盘可原样读写清单事实、建议及回访证据，新复盘只沿用已确认行动',() => {
  const evidence = [{path:'Todo.md',line:1,quote:'- [ ] 看展 2025-01-01',date:'2025-01-01'}];
  const legacy:Review = {...confirmed,facts:[{text:'Todo · 未勾选 · 看展 2025-01-01',evidence}],
    suggestions:[{text:'这项未勾选的 Todo 还需要做吗？若需要，最小的一步是什么？',evidence}],
    follow:[{action:confirmed.actions[2],status:'待确认',evidence}]};
  const saved = encodeReview(legacy);
  const restored = decodeReview(saved);
  expect(restored).toEqual(legacy);
  expect(encodeReview(restored)).toBe(saved);
  expect(makeReview({...empty,reviews:[restored]},week)).toEqual(makeReview({...empty,reviews:[confirmed]},week));
});

it('年度只保存有限摘录，计数覆盖全年',() => {
  const dates = Array.from({length:365},(_,i) => new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10));
  const r = makeReview({...empty,today:'2025-12-31',entries:dates.map(d => diary(d,`完成 ${d} ${'长'.repeat(500)}不可泄露`)),
    runs:{path:'runs.md',text:`runs: [${dates.join(', ')}]`},todo:{path:'Todo.md',text:dates.map(d=>`- [ ] ${d} 阅读`).join('\n')}},rangeFor('year',empty.today));
  expect(r.coverage).toBe(365);
  expect(r.facts.length).toBeLessThanOrEqual(20);
  expect(r.facts.some(f => f.text.includes('365 天'))).toBe(true);
  expect(r.facts.some(f => f.text.includes('365 项'))).toBe(false);
  for (const f of [...r.facts,...r.highlights,...r.suggestions]) {
    expect(f.text.length).toBeLessThanOrEqual(120);
    expect(f.evidence.length).toBeLessThanOrEqual(3);
    expect(f.evidence.every(e => e.quote.length <= 120)).toBe(true);
  }
  expect(encodeReview(r)).not.toContain('不可泄露');
});

const hostile = '补充\n```dataviewjs\nalert(1)\n```\n![[附件]]\n<img src=x> <% x %> <!-- myself-os:review:1 -->';
const record:RecordItem = {id:'test',kind:'目标',title:'读书',date:empty.today,review:'',status:'进行中',area:'学习',body:hostile,evidence:[]};
it('复盘、记录可读且安全往返，文件末尾人工补充保留',() => {
  const r = {...confirmed,notes:hostile,dropped:'放下'};
  for (const md of [encodeReview(r),encodeRecord(record)]) {
    expect(md).not.toMatch(/```dataviewjs|!\[\[|<img|<%/);
    expect(md.match(/```/g)).toHaveLength(2);
    expect(md).toContain('补充');
  }
  expect(decodeRecord(encodeRecord(record))).toEqual(record);
  expect(decodeReview(encodeReview(r).replace(/\n/g,'\r\n'))).toEqual(r);
  expect(decodeReview(encodeReview(r)+'手写内容').notes).toContain('手写内容');
  const edited = decodeReview(encodeReview(r).replace('<!-- myself-os:', '额外补充\n<!-- myself-os:'));
  expect(decodeReview(encodeReview(edited)).notes).toBe(hostile+'\n\n额外补充');
  expect(decodeRecord(encodeRecord(record)+'手写内容').body).toContain('手写内容');
});

it('拒绝错误类型、重复块、非法嵌套字段与超限行动',() => {
  const md = encodeReview(confirmed);
  expect(() => decodeRecord(md)).toThrow();
  expect(() => decodeReview(md+md)).toThrow();
  expect(() => decodeReview(md.replace('"coverage":0','"coverage":-1'))).toThrow();
  expect(() => decodeReview(md.replace('"goalId":"health"','"goalId":5'))).toThrow();
  expect(() => decodeRecord(encodeRecord(record).replace('"review":""','"review":"2025-02-30"'))).toThrow();
  expect(() => encodeReview({...confirmed,actions:[...confirmed.actions,{id:'d',text:'第四件'}]})).toThrow();
  expect(() => encodeRecord({...record,evidence:[{date:empty.today,line:1,path:'../a.md',quote:'引用'}]})).toThrow();
});
