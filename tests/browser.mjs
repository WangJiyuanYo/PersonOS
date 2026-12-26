import {chromium} from 'playwright-core';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {createServer as createProbe} from 'node:net';
import {once} from 'node:events';
const host='127.0.0.1';
const probe=createProbe().listen(0,host);
await once(probe,'listening');
const {port}=probe.address();
await new Promise(resolve=>probe.close(resolve));
const server=await createServer({server:{host,port,open:false},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5500);
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 const fit=async()=>assert.ok(await page.locator('.mos').evaluate(el=>el.scrollWidth<=el.clientWidth+2),'横向溢出');
 await page.goto(server.resolvedUrls.local[0]);await click('继续写日记');await click('关闭');await click('本周复盘');
 await page.getByLabel('回访状态 1').selectOption('已完成');await click('添加计划');await page.getByLabel('计划 1',{exact:true}).fill('散步十分钟');
 await page.getByLabel('复盘笔记').fill('这周的花很好看');await click('保存草稿');await page.getByText('草稿已保存。',{exact:true}).waitFor();await click('确认复盘');await page.getByRole('button',{name:'重新编辑'}).waitFor();
 await click('方向');await click('目标');await page.getByLabel('标题',{exact:true}).fill('想去海边');
 await click('时间线');await click('方向');
 assert.equal(await page.getByLabel('标题',{exact:true}).inputValue(),'想去海边');
 await click('保存记录');await page.locator('summary').filter({hasText:'想去海边'}).waitFor();
 await click('时间线');await page.getByPlaceholder('搜一句话、一个地方…').fill('散步');await page.getByText('引用两次记录，写下观察').click();await page.getByLabel('标题',{exact:true}).fill('喜欢去散步');await click('保存记录');await click('镜子');await page.locator('summary').filter({hasText:'喜欢去散步'}).waitFor();
 await page.setViewportSize({width:360,height:740});await click('明暗切换');for(const name of ['设置','时间线','镜子','方向','复盘','此刻']){await click(name);await fit()}
 await click('复盘');await click('月');await click('季');await click('年');await click('周');await page.getByRole('button',{name:'重新编辑'}).waitFor();
 assert.deepEqual(errors,[]);console.log('PASS · 写日记入口、周回访、草稿、确认、目标、检索、引用、保存洞察、360px 暗色六页、周期切换');
}finally{await browser?.close();await server.close()}
