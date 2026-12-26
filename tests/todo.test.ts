import {afterEach,beforeEach,expect,it} from 'vitest';
import {link,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createDisk} from '../src/disk';

const project=dirname(dirname(fileURLToPath(import.meta.url)));
const task='- [ ] 买菜',checked='- [x] 买菜';
let root:string,file:string,disk:Awaited<ReturnType<typeof createDisk>>;
beforeEach(async()=>{
 root=await mkdtemp(join(project,'.todo-test-'));
 file=join(root,'Todo.md');
 disk=await createDisk(root);
});
afterEach(async()=>{await rm(root,{recursive:true,force:true,maxRetries:3})});

async function bytes(expected:string,path=file){
 expect(await readFile(path)).toEqual(Buffer.from(expected,'utf8'));
}
it('首次创建随手记，拒绝过期快照和重复创建',async()=>{
 const first=await disk.addTodo(null,'  买菜  ');
 expect(first).toBe(task+'\n');
 await expect(disk.addTodo(null,'重复创建')).rejects.toThrow('冲突');
 await writeFile(file,checked);
 await expect(disk.addTodo(first,'追加')).rejects.toThrow('冲突');
 await bytes(checked);
});

it('追加保留 BOM、混合换行和末行内容，新行沿用首个换行符',async()=>{
 const original='\uFEFF# 事项\r\n'+checked+'\n正文';
 await writeFile(file,original);
 const after=await disk.addTodo(original,'买菜');
 expect(after).toBe(original+'\r\n'+task+'\r\n');
 await bytes(after);
});

it('拒绝空白、多行以及会被代码块隐藏的待办',async()=>{
 for(const title of [' ','买菜\n- [ ] 读书','买菜\r正文'])await expect(disk.addTodo(null,title)).rejects.toThrow();
 expect(await readdir(root)).toEqual([]);
 const original='示例\n```md\n';
 await writeFile(file,original);
 await expect(disk.addTodo(original,'买菜')).rejects.toThrow('代码块');
 await bytes(original);
});
async function reject(previous:string,line:number,done:boolean,current=previous){
 await expect(disk.setTodo(previous,line,done)).rejects.toThrow();
 await bytes(current);
 expect(await readdir(root)).toEqual(['Todo.md']);
}

it('按物理行号只勾选重复任务中的指定行，撤销后逐字节还原',async()=>{
 const prefix='\uFEFF# 清单\r\n\n'+task+'\r\n';
 const suffix='\n'+task+'\r\n末行无换行';
 const before=prefix+task+suffix,after=prefix+checked+suffix;
 await writeFile(file,before);
 const saved=await disk.setTodo(before,4,true);
 expect(saved).toBe(after);
 await bytes(after);
 expect(await disk.setTodo(saved,4,false)).toBe(before);
 await bytes(before);
 expect(await readdir(root)).toEqual(['Todo.md']);
});

it('首行 BOM 不占行号，嵌套任务保留缩进、编号、正文方括号及尾空格',async()=>{
 const child='\r\n    2)  [X]  子任务 [X] [ ]  \n';
 const before='\uFEFF'+task+child,after='\uFEFF'+checked+child;
 await writeFile(file,before);
 expect(await disk.setTodo(before,1,true)).toBe(after);
 await bytes(after);
 const undone='\uFEFF'+checked+'\r\n    2)  [ ]  子任务 [X] [ ]  \n';
 expect(await disk.setTodo(after,2,false)).toBe(undone);
 await bytes(undone);
});

it('拒绝前置区和两种代码围栏中的任务，仍可修改围栏后的任务',async()=>{
 const prefix=['\uFEFF---','items:',task,'---','```md',task,'```','~~~',task,'~~~',''].join('\r\n');
 const before=prefix+task;
 await writeFile(file,before);
 for(const line of [3,6,9])await reject(before,line,true);
 expect(await disk.setTodo(before,11,true)).toBe(prefix+checked);
 await bytes(prefix+checked);
});

it('拒绝非任务、未知标记和没有正文的复选框',async()=>{
 const before=['正文 '+task,'- 普通列表','- [/] 进行中','- [ ]   ','[ ] 无列表符','',task].join('\n');
 await writeFile(file,before);
 for(const line of [1,2,3,4,5,6])await reject(before,line,true);
});

it('拒绝越界、非整数和运行时类型错误的行号',async()=>{
 await writeFile(file,task);
 for(const line of [0,-1,2,1.5,NaN,Infinity,'1',true,null])await reject(task,line as number,true);
});

it('拒绝非布尔状态以及已经处于目标状态的操作',async()=>{
 const before=task+'\n'+checked+'\n- [X] 大写';
 await writeFile(file,before);
 for(const value of [1,0,'true','false',null,undefined])await reject(before,1,value as unknown as boolean);
 await reject(before,1,false);
 await reject(before,2,true);
 await reject(before,3,true);
});

it('缺失时不创建文件，也不搜索其他目录下的同名文件',async()=>{
 await expect(disk.setTodo(task,1,true)).rejects.toThrow();
 expect(await readdir(root)).toEqual([]);
 await mkdir(join(root,'Daily'));
 const other=join(root,'Daily','Todo.md');
 await writeFile(other,task);
 await expect(disk.setTodo(task,1,true)).rejects.toThrow();
 await bytes(task,other);
 expect(await readdir(root)).toEqual(['Daily']);
});

it('拒绝以目录作为 Todo.md',async()=>{
 await mkdir(file);
 await expect(disk.setTodo(task,1,true)).rejects.toThrow();
 expect(await readdir(file)).toEqual([]);
});

it('拒绝指向其他文件的硬链接',async()=>{
 const other=join(root,'other.md');
 await writeFile(other,task);
 await link(other,file);
 await expect(disk.setTodo(task,1,true)).rejects.toThrow();
 await bytes(task);
 await bytes(task,other);
});

it('外部仅修改其他行、BOM 或换行也使整份快照失效',async()=>{
 const before='\uFEFF标题\r\n'+task;
 await writeFile(file,before);
 const snapshot=await disk.readNote('Todo.md');
 for(const current of ['\uFEFF新标题\r\n'+task,'标题\r\n'+task,'\uFEFF标题\n'+task]){
  await writeFile(file,current);
  await reject(snapshot.text,2,true,current);
 }
});

it('外部编辑后拒绝旧快照撤销，使用最新快照撤销时保留外部编辑',async()=>{
 await writeFile(file,task);
 const saved=await disk.setTodo(task,1,true);
 const extra='\r\n外部追加\n';
 await writeFile(file,checked+extra);
 await reject(saved,1,false,checked+extra);
 expect(await disk.setTodo(checked+extra,1,false)).toBe(task+extra);
 await bytes(task+extra);
});

it('两个独立实例持同一快照并发修改不同行，只允许一个提交',async()=>{
 const before=task+'\n'+task;
 await writeFile(file,before);
 const other=await createDisk(root);
 const results=await Promise.allSettled([disk.setTodo(before,1,true),other.setTodo(before,2,true)]);
 expect(results.filter(r=>r.status==='rejected')).toHaveLength(1);
 const winner=results.findIndex(r=>r.status==='fulfilled');
 const expected=winner===0?checked+'\n'+task:task+'\n'+checked;
 expect(results[winner]).toEqual({status:'fulfilled',value:expected});
 await bytes(expected);
 expect(await readdir(root)).toEqual(['Todo.md']);
});
