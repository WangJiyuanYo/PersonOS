import {_electron as electron} from 'playwright-core';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,existsSync,rmSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const executablePath=resolve('dist',process.env.MOS_PREVIEW==='1'?'.ui-preview':'Myself OS','Myself OS.exe');
const scratch=mkdtempSync(resolve('.desktop-test-')),profile=join(scratch,'profile'),root=join(scratch,'空白日记'),second=join(scratch,'新资料夹');
mkdirSync(root);mkdirSync(second);let client,page;const errors=[];
async function start(useFolder){
 client=await electron.launch({executablePath,args:[`--user-data-dir=${profile}`,...(useFolder?[`--library=${root}`]:[])],timeout:18000});
 page=await client.firstWindow({timeout:10000});page.setDefaultTimeout(5500);
 page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(msg.type()==='error')console.log('console',msg.text().slice(0,180))});
 await page.locator('.mos-desktop .mos-home').waitFor();
 assert.equal(await page.locator('.mos-sidebar nav button').count(),6);assert.equal(await page.evaluate(()=>typeof window.require),'undefined');
}
const click=name=>page.getByRole('button',{name,exact:true}).click();
const box=()=>page.getByLabel('日记正文');
const saved=()=>page.locator('dialog').waitFor({state:'detached'});
async function quit(){if(client){await client.close();client=null}}
try{
 await start(true);assert.deepEqual(readdirSync(root),[]);
 const todoFile=join(root,'Todo.md');const before='\uFEFF# Todo\r\n- [ ] \u7EA6\u670B\u53CB\n- [ ] \u8BFB\u4E66\r\n- [x] \u5B8C\u6210\u8FC7\u7684\u4E8B\n- [ ] \u4E09\n- [ ] \u56DB\n- [ ] \u4E94\n';
 writeFileSync(todoFile,before);
 const task=page.getByRole('checkbox',{name:'约朋友',exact:true});
 await page.locator('.todo-disclose').waitFor();assert.equal(await task.count(),0);
 await click('随手记');await task.waitFor();await click('设置');await click('此刻');await task.waitFor();
 await click('本周做 · 约朋友');await click('随手记');await task.waitFor();
 assert.equal(await page.getByRole('checkbox').count(),1);assert.equal(readFileSync(todoFile,'utf8'),before);
 await click('移回随手记 · 约朋友');assert.equal(await task.count(),0);
 await click('随手记');await click('本周做 · 约朋友');await click('本周做 · 读书');await click('随手记');
 const reading=page.getByRole('checkbox',{name:'读书',exact:true});
 const undo=page.locator('.todo-undo');
 await task.click();await reading.click();
 await undo.getByText('已完成 · 读书',{exact:true}).waitFor();
 assert.equal(readFileSync(todoFile,'utf8'),before.replace('[ ]','[x]').replace('[ ]','[x]'));
 await click('撤销');await reading.waitFor();
 await undo.getByText('已完成 · 约朋友',{exact:true}).waitFor();
 assert.equal(await reading.isChecked(),false);
 assert.equal(readFileSync(todoFile,'utf8'),before.replace('[ ]','[x]'));
 await click('撤销');await task.waitFor();await undo.waitFor({state:'detached'});
 assert.equal(await task.isChecked(),false);assert.equal(readFileSync(todoFile,'utf8'),before);
 await task.focus();await page.keyboard.press('Space');await page.locator('.todo-undo').waitFor();assert.equal(readFileSync(todoFile,'utf8'),before.replace('[ ]','[x]'));
 await page.locator('.todo-completed summary').click();assert.ok(await task.isChecked());await task.click();await page.locator('.todo-panel > .todo-line input').first().waitFor();await page.getByText('\u5DF2\u6062\u590D \u00B7 \u7EA6\u670B\u53CB').waitFor();assert.equal(readFileSync(todoFile,'utf8'),before);
 await click('\u7EA6\u670B\u53CB');await page.locator('dialog mark').waitFor();await click('\u5173\u95ED');await task.click();await page.getByText('\u5DF2\u5B8C\u6210 \u00B7 \u7EA6\u670B\u53CB').waitFor();
 await click('\u5199\u51E0\u53E5');const date=await page.locator('dialog h2').innerText();const file=join(root,'Daily',date+'.md');
 assert.ok(!existsSync(file));await box().fill('今天看了云。');await click('关闭记录');await click('保存并关闭');await saved();assert.equal(readFileSync(file,'utf8'),'今天看了云。');
 await click(date+'，有正文');await box().fill('今天看了晚霞。\n散步回家。');await click('保存日记');await saved();assert.match(readFileSync(file,'utf8'),/^今天看了晚霞。/);
 await click('写几句');await box().fill('尚未保存的草稿');writeFileSync(file,'外部改动');await click('保存日记');await page.locator('dialog [role=alert]').waitFor();assert.equal(readFileSync(file,'utf8'),'外部改动');await click('取消');await click('放弃修改');
 await click('时间线');const updatedQuote=page.locator('[data-page="时间线"]').getByText('外部改动',{exact:true});await updatedQuote.click();await page.locator('dialog mark').waitFor();await click('关闭');
 await click('复盘');assert.doesNotMatch(await page.locator('.mos-review').textContent(),/约朋友|读书|完成过的事|Todo.md/);await click('添加计划');await page.getByLabel('计划 1',{exact:true}).fill('再看看晚霞');await click('保存草稿');await page.getByText('草稿已保存。').waitFor();await click('确认复盘');await page.getByText('重新编辑',{exact:true}).waitFor();assert.ok(existsSync(join(root,'Life','周期复盘')));
 await click('方向');await click('目标');await page.getByLabel('标题',{exact:true}).fill('学画画');await click('保存记录');await page.locator('summary').filter({hasText:'学画画'}).waitFor();
 await click('镜子');await page.keyboard.press('Control+k');await page.locator('[data-page="时间线"] input[type="search"]:focus').waitFor();await click('精简导航');await page.locator('.mos-desktop.is-compact').waitFor();await click('精简导航');
 await click('切换主题');await click('此刻');await quit();await start(false);
 await page.getByRole('checkbox',{name:'读书',exact:true}).waitFor();assert.equal(await page.getByRole('checkbox').count(),1);
 await page.locator('.todo-completed summary').click();assert.ok(await taskAfterRestart());async function taskAfterRestart(){return page.getByRole('checkbox',{name:'约朋友',exact:true}).isChecked()}
 assert.equal(await page.locator('body.theme-dark').count(),1);await page.locator('.mos-home:visible').getByText('再看看晚霞',{exact:true}).waitFor();await click('写几句');assert.equal(await box().inputValue(),'外部改动');await click('取消');
 await page.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('mos.week.'));const s=JSON.parse(localStorage.getItem(k));s.week='2001-01-01';localStorage.setItem(k,JSON.stringify(s))});
 await quit();await start(false);await click('随手记');await page.getByRole('button',{name:'本周做 · 读书',exact:true}).waitFor();await click('随手记');assert.equal(await page.getByRole('checkbox').count(),0);
 await client.evaluate(({dialog},p)=>{dialog.showOpenDialog=async()=>({filePaths:[p],canceled:false})},second);
 await click('切换目录');await page.getByText('新资料夹',{exact:true}).waitFor();await page.getByText('写下第一篇日记后，这里会留下日期。').waitFor();assert.equal(await page.getByText('再看看晚霞').count(),0);
 const capture=page.getByRole('textbox',{name:'新增待办'});
 await capture.fill('买牛奶');await capture.press('Enter');
 await page.getByText('已添加到随手记 · 买牛奶').waitFor();
 const milk=page.getByRole('checkbox',{name:'买牛奶'});
 await milk.waitFor();assert.equal(await capture.inputValue(),'');
 await capture.fill('寄快递');await click('添加待办');
 await page.getByRole('checkbox',{name:'寄快递'}).waitFor();
 await milk.click();await page.locator('.todo-undo').waitFor();
 await capture.fill('未提交的内容');await click('查找待办');
 const search=page.getByRole('textbox',{name:'搜索待办'});
 await search.fill('牛奶');assert.ok(await milk.isChecked());
 assert.equal(await page.getByRole('checkbox').count(),1);
 await search.fill('不存在');await page.getByText('没有匹配的待办').waitFor();
 await search.press('Escape');assert.equal(await capture.inputValue(),'未提交的内容');
 assert.equal(readFileSync(join(second,'Todo.md'),'utf8'),'- [x] 买牛奶\n- [ ] 寄快递\n');
 assert.ok(!existsSync(join(root,'.obsidian')));assert.deepEqual(errors,[]);console.log('PASS · packaged EXE, empty folder, create, edit, calendar, conflict, external refresh, source, review, target, restart, switch, no Obsidian metadata');
} catch(e){if(page&&!page.isClosed())console.error('View:',(await page.locator('body').innerText({timeout:1500}).catch(()=>'' )).slice(0,440));console.error(errors);throw e}
finally{await quit();rmSync(scratch,{recursive:true,force:true,maxRetries:6,retryDelay:250})}
