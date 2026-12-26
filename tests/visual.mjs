import { _electron } from 'playwright-core';
import {resolve,join} from 'node:path';
import {mkdirSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import assert from 'node:assert/strict';
const dir=mkdtempSync(resolve('.visual-')),root=join(dir,'myself');
const out=resolve('dist','.preview');mkdirSync(out,{recursive:true});
const appPath=resolve('dist',process.env.MOS_PREVIEW==='1'?'.ui-preview':'Myself OS','Myself OS.exe');
let app;
try{
 mkdirSync(join(root,'Daily'),{recursive:true});
 const now=new Date(),day=i=>new Date(now.getTime()-now.getTimezoneOffset()*60000-i*86400000).toISOString().slice(0,10);
 const lines=['在河边走了一会儿，风里有很淡的桂花香。','把旧相机带出门，拍到一束落在窗台上的光。','终于读完了那本书，有几句话值得记下来。','午后去公园跑步，回家路上买了水果。','今天早点收工。','完成了一次小小的重构。','做了杯手冲，写下旅行清单。'];
 for(const [i,n] of [1,2,3,5,7,10,12,13,16,17,20,22,24,28,32,36,41,57,88,121,165].entries())writeFileSync(join(root,'Daily',day(n)+'.md'),'## 日记\n'+lines[i%lines.length]);
 writeFileSync(join(root,'Daily',day(0)+'.md'),lines.slice(2,6).join('\n'));
 writeFileSync(join(root,'Todo.md'),'- [ ] 整理周末拍的照片\n- [ ] 给读书笔记补上感想\n- [ ] 选一条新的散步路线');
 app=await _electron.launch({executablePath:appPath,args:[`--user-data-dir=${join(dir,'test')}`,`--library=${root}`],timeout:16000});const p=await app.firstWindow();p.setDefaultTimeout(6500);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const click=name=>p.getByRole('button',{name,exact:true}).click();
 const shot=async file=>{await p.waitForFunction(()=>document.fonts.status==='loaded');await p.screenshot({path:join(out,file+'.png'),animations:'disabled'});};
 await p.locator('.mos-home').waitFor();await shot('home');
 if(!process.argv.includes('--quick')){
 await click('写几句');await p.locator('dialog textarea').fill(lines[0]);await shot('write');await click('取消');await click('放弃修改');
 for(const [name,file] of [['复盘','review'],['方向','goals'],['镜子','mirror'],['时间线','history'],['设置','settings']]){await click(name);await shot(file)}
 await click('此刻');await click('切换主题');await shot('night');
  await click('复盘');await shot('review-night');
 const dates=await p.locator('.review-memory time').evaluateAll(nodes=>nodes.map(node=>node.dateTime));
 assert.deepEqual(dates,[...dates].sort());
  assert.equal(new Set(dates).size,dates.length);
  assert.equal(await p.locator(`.review-memory:has(time[datetime="${day(0)}"]) button`).count(),1);
 if(dates.length){
  await p.locator('.review-memory button.mos-link').first().click();
  await p.locator('dialog mark').waitFor();await click('关闭');
 }
  await p.locator('.review-assist > summary').click();
  await p.locator('.review-assist details summary').click();
  const request=await p.getByLabel('复盘请求全文').inputValue();
  assert.ok(request.includes(JSON.stringify(root)));
  assert.ok(!request.includes(lines[0]));
  await app.evaluate(({clipboard})=>{clipboard.writeText=text=>{globalThis.copied=text}});
  await click('复制复盘请求');
  await p.getByText('已复制，去 Codex 粘贴并发送。').waitFor();
  assert.equal(await app.evaluate(()=>globalThis.copied),request);
  await shot('review-assist');
  await app.evaluate(({clipboard})=>{clipboard.writeText=()=>{throw Error('busy')}});
  await click('复制复盘请求');
  await p.getByText(/点击下方请求全文/).waitFor();
  await p.getByLabel('复盘请求全文').waitFor();
  await p.getByLabel('导入 AI 复盘').fill(JSON.stringify([{kind:'observation',text:'今天有收获',sources:[{path:`Daily/${day(0)}.md`,line:1}]}]));
  await click('核对引用并导入草稿');
  await p.locator('.mos-fact').filter({hasText:'AI 待核对 · 今天有收获'}).waitFor();
  await click('放弃修改');await click('确定放弃本期修改');
  await click('此刻');
 for(const width of [1000,780,660]){await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setSize(w,650),width);await p.waitForFunction(w=>window.innerWidth<=w,width);await shot('width'+width);for(const name of ['复盘','方向','镜子','时间线','设置','此刻']){await click(name);const overflow=await p.evaluate(()=>Array.from(document.querySelectorAll('.mos-shell,.mos-sidebar,main:not([hidden])')).filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth-e.clientWidth]));if(overflow.length)errors.push([name,width,overflow])}}
 }
 if(!process.argv.includes('--quick')){
  await click('时间线');await shot('timeline-narrow');
  await click('复盘');await shot('review-narrow');
  await click('添加计划');await p.getByLabel('计划 1',{exact:true}).fill('周末去河边走走');
  await p.locator('.review-plans').scrollIntoViewIfNeeded();await shot('review-plan');
  assert.equal(await p.locator('.review-blocks').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await click('放弃修改');await click('确定放弃本期修改');
  await p.locator('.mos-unsaved').waitFor({state:'detached'});
  await p.locator('.mos-sidebar nav .mos-dot').waitFor({state:'detached'});
 }
 console.log('visual',out,errors);assert.deepEqual(errors,[]);
}finally{
 if(app){
  await app.evaluate(({dialog})=>{dialog.showMessageBoxSync=()=>1}).catch(()=>{});
  await app.close();
 }
 rmSync(dir,{recursive:true,force:true,maxRetries:6,retryDelay:160});
}
