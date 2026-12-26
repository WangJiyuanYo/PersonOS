// Paths are vault-relative POSIX paths. Dates use local YYYY-MM-DD, inclusive.
export type Doc = {path:string; text:string};
export type Entry = {path:string; date:string; body:string; lines:{line:number;text:string}[]};
export type Evidence = {path:string; line:number; quote:string; date:string};
export type Fact = {text:string; evidence:Evidence[]};
export type Action = {id:string; text:string; goalId?:string};
export type Status = '待确认'|'已完成'|'进行中'|'未开始'|'延后'|'放弃'|'需要调整';
export type Follow = {action:Action; status:Status; evidence:Evidence[]};
export type Period = 'week'|'month'|'quarter'|'year'|'custom';
export type Range = {start:string; end:string; period:Period};
export type Review = Range & {status:'draft'|'confirmed'; facts:Fact[]; highlights:Fact[]; follow:Follow[]; actions:Action[]; suggestions:Fact[]; notes:string; dropped:string; coverage:number; previous?:string};
export type Kind = '愿景'|'年度'|'季度'|'月度'|'目标'|'决策'|'实验'|'洞察'|'章节'|'来信';
export type RecordItem = {id:string;kind:Kind;title:string;body:string;date:string;review:string;status:string;area:string;parentId?:string;evidence:Evidence[]};
export type Data = {today:string; entries:Entry[]; todo:Doc|null; runs:Doc|null; reviews:Review[]; records:RecordItem[]; warnings:string[]};
export interface Host {
 vaultPath?:string;
 copyRequest?(text:string):Promise<void>;
 setTodo?(previous:string,line:number,done:boolean):Promise<string>;
 addTodo?(previous:string|null,title:string):Promise<string>;
 subscribe?(cb:()=>void):()=>void;
 load():Promise<Data>;
 saveReview(item:Review):Promise<void>;
 saveRecord(item:RecordItem):Promise<void>;
 open(path:string,line?:number):Promise<void>;
 journal():Promise<void>;
}
// src/core.ts exports parseDiary(doc:Doc): Entry|null (null if not a diary, empty body for placeholders), dailyDate(path:string):string|null, search(entries:Entry[],query:string):Evidence[], runDates(doc:Doc|null):string[], tasks(doc:Doc|null):{text:string;done:boolean;line:number}[]
// src/review.ts exports rangeFor(period:Period,date:string):Range, makeReview(data:Data,range:Range):Review, reviewPath(item:Range):string, encodeReview(item:Review):string, decodeReview(text:string):Review, encodeRecord(item:RecordItem):string, decodeRecord(text:string):RecordItem. Paths under Life/周期复盘/ and Life/人生规划/记录/.
// src/App.tsx exports function App({host}:{host:Host}); all styles scoped under .mos. No Node or obsidian imports in UI or shared modules.
