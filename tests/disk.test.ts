import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {link,mkdir,mkdtemp,readFile,readdir,rename,rm,stat,symlink,utimes,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {createDisk} from '../src/disk';
import {makeReview,rangeFor,reviewPath} from '../src/review';
import type {RecordItem} from '../src/types';

const date='2026-12-21',path=`Daily/${date}.md`,archive=`Daily/归档/${date}周一.md`;
let tmp:string,root:string,disk:Awaited<ReturnType<typeof createDisk>>;
beforeEach(async()=>{
 tmp=await mkdtemp(join(process.cwd(),'.disk-test-'));
 root=join(tmp,'vault');await mkdir(root);disk=await createDisk(root);
});
afterEach(async()=>{await rm(tmp,{recursive:true,force:true,maxRetries:3})});
async function put(p:string,text:string){
 const file=join(root,p);await mkdir(dirname(file),{recursive:true});await writeFile(file,text);
}
const read=(p:string)=>readFile(join(root,p),'utf8');

it('空目录只在保存时建 Daily，追加保留 BOM、原文和换行',async()=>{
 expect((await disk.host.load()).entries).toEqual([]);
 expect(await disk.journal(date)).toEqual({path,text:'',exists:false});
 expect(await readdir(root)).toEqual([]);
 const text='\uFEFF## 日记\r\n今天散步了。\r\n';
 await disk.saveDiary(path,null,text);
 expect(await disk.readNote(path)).toEqual({path,text,exists:true});
 await disk.saveDiary(path,text,'## 日记\n今天散步了。\n晴天\n');
 expect(await read(path)).toBe(text+'晴天\r\n');
 expect(await readdir(root)).toEqual(['Daily']);
 expect(await readdir(join(root,'Daily'))).toEqual([date+'.md']);
 expect((await disk.host.load()).entries[0].body).toContain('晴天');
});

it('拒绝越界、隐藏路径、设备名、无效日期和非标准新建路径',async()=>{
 for(const p of ['../Todo.md','D:/Todo.md','/Todo.md','Daily/../'+path,'Daily/.trash/'+date+'.md',
  'Daily/CON/'+date+'.md','Daily/a./'+date+'.md','Daily/xx\\x/'+date+'.md','Daily/x:y/'+date+'.md','Project/a.md','Daily/2026-02-29.md']){
  await expect(disk.readNote(p)).rejects.toThrow();
  await expect(disk.saveDiary(p,null,'x')).rejects.toThrow();
 }
 for(const p of ['Todo.md','Life/周期复盘/a.md',archive,`Daily/${date} 1.md`])await expect(disk.saveDiary(p,null,'x')).rejects.toThrow();
 for(const bad of ['2026-02-29','../'+date,date+' 1'])await expect(disk.journal(bad)).rejects.toThrow();
 expect(await readdir(root)).toEqual([]);
});

it('优先有正文的归档，已有同日日记禁止重复新建',async()=>{
 await put(archive,'## 日记');
 await expect(disk.saveDiary(path,null,'新')).rejects.toThrow();
 await put(path,'根目录正文');
 expect((await disk.journal(date)).path).toBe(path);
 await put(archive,'已有正文');
 expect((await disk.journal(date)).path).toBe(archive);
 await disk.saveDiary(archive,'已有正文','已有正文\n新增');
 expect(await read(archive)).toBe('已有正文\n新增');
 expect(await read(path)).toBe('根目录正文');
});

it('刷新识别同尺寸改写、归档和删除，并返回当前行号',async()=>{
 await put(path,'今天散步。\n');
 expect((await disk.host.load()).entries[0].lines).toEqual([{line:1,text:'今天散步。'}]);
 const original=await stat(join(root,path));
 await put(path,'\n今天读书。');
 await utimes(join(root,path),original.atime,original.mtime);
 expect((await disk.host.load()).entries[0].lines).toEqual([{line:2,text:'今天读书。'}]);

 await mkdir(dirname(join(root,archive)));
 await rename(join(root,path),join(root,archive));
 expect((await disk.host.load()).entries.map(entry=>entry.path)).toEqual([archive]);
 expect((await disk.journal(date)).path).toBe(archive);
 await rm(join(root,archive));
 expect((await disk.host.load()).entries).toEqual([]);
 expect(await disk.journal(date)).toEqual({path,text:'',exists:false});
});

it('显式编辑已有句子，保留 BOM、换行并禁止清空',async()=>{
 const old='\uFEFF\u65E7\u53E5\u5B50\r\n\u7B2C\u4E8C\u53E5';await put(path,old);
 await disk.saveDiary(path,old,'\u65B0\u53E5\u5B50\n\u7B2C\u4E8C\u53E5');
 const next='\uFEFF\u65B0\u53E5\u5B50\r\n\u7B2C\u4E8C\u53E5';expect(await read(path)).toBe(next);
 await expect(disk.saveDiary(path,next,'   ')).rejects.toThrow();expect(await read(path)).toBe(next);
});
it('拒绝覆盖外部修改或复活已删除文件',async()=>{
 await put(path,'旧');
 await put(path,'外部');
 await expect(disk.saveDiary(path,'旧','旧追加')).rejects.toThrow(/冲突/);
 expect(await read(path)).toBe('外部');
 await rm(join(root,path));
 await expect(disk.saveDiary(path,'外部','外部追加')).rejects.toThrow();
 expect(await readdir(join(root,'Daily'))).toEqual([]);
});

it('多个实例并发创建和更新仅一个成功，临时文件清理完毕',async()=>{
 const other=await createDisk(root);
 for(const old of [null,'初始']){
  const results=await Promise.allSettled([disk,other].map((d,i)=>d.saveDiary(path,old,old?old+i:'初始')));
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 }
 expect(await read(path)).toMatch(/^初始[01]$/);
 expect(await readdir(join(root,'Daily'))).toEqual([date+'.md']);
});

it('扫描忽略联接点、硬链接和隐藏文件，禁止经链接读写',async()=>{
 const outside=join(tmp,'outside');await mkdir(outside);
 const target=join(outside,date+'.md');await writeFile(target,'外部');
 await put(`Daily/.hidden/${date}.md`,'隐藏');
 await link(target,join(root,path));
 await symlink(outside,join(root,'Daily/归档'),'junction');
 await symlink(outside,join(root,'Life'),'junction');
 await expect(createDisk(join(root,'Life'))).rejects.toThrow();
 expect((await disk.host.load()).entries).toEqual([]);
 for(const p of [path,`Daily/归档/${date}.md`]){
  await expect(disk.readNote(p)).rejects.toThrow();
  await expect(disk.saveDiary(p,'外部','外部追加')).rejects.toThrow();
 }
 await expect(disk.host.saveReview(makeReview(await disk.host.load(),rangeFor('week',date)))).rejects.toThrow();
 expect(await readdir(outside)).toEqual([date+'.md']);
 expect(await readFile(target,'utf8')).toBe('外部');
});

it('复盘与记录可往返，拒绝覆盖用户更改',async()=>{
 await put(path,'今天看书');await put('Todo.md','- [ ] 读书');await put('Life/打卡/跑步记录.md','runs: []');
 const data=await disk.host.load();expect(data.todo?.text).toContain('读书');expect(data.runs?.text).toBe('runs: []');
 const review=makeReview(data,rangeFor('week',date)),file=reviewPath(review);
 const item:RecordItem={id:'abc',kind:'目标',title:'读书',body:'学习',date,area:'学习',review:'',status:'进行中',evidence:[]};
 await disk.host.saveReview(review);await disk.host.saveRecord(item);
 await put(file,'\uFEFF'+(await read(file)).replace(/\n/g,'\r\n'));
 const {host}=await createDisk(root);const loaded=await host.load();
 expect(loaded.reviews).toEqual([review]);expect(loaded.records).toEqual([item]);
 for(const notes of ['一','二'])await host.saveReview({...review,notes});
 expect(await read(file)).toMatch(/^\uFEFF[^\n]*\r\n/);
 const changed=await read(file)+'手写';await put(file,changed);
 await expect(host.saveReview(review)).rejects.toThrow(/冲突/);
 expect(await read(file)).toBe(changed);
});

it('监测外部创建和编辑，合并连续通知并可取消',async()=>{
 const cb=vi.fn(),stop=disk.watch(cb);
 try{
  await put(archive,'一');await put(archive,'二');await put(archive,'三');
  await vi.waitFor(()=>expect(cb).toHaveBeenCalledTimes(1),{timeout:2500});
  await wait(300);expect(cb).toHaveBeenCalledTimes(1);
  await put(archive,'四');await vi.waitFor(()=>expect(cb).toHaveBeenCalledTimes(2),{timeout:2500});
 }finally{stop()}
 await put(archive,'五');await wait(300);expect(cb).toHaveBeenCalledTimes(2);
});
