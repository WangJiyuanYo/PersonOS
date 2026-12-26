import {_electron} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

const executablePath=resolve('dist',process.env.MOS_PREVIEW==='1'?'.ui-preview':'Myself OS','Myself OS.exe');
const base=mkdtempSync(resolve('.welcome-test-')),docs=join(base,'文档'),existing=join(docs,'Myself OS');
mkdirSync(join(existing,'Daily'),{recursive:true});
writeFileSync(join(existing,'Daily','2026-01-01.md'),'原有的日记');
let client,page;
const errors=[];
const click=name=>page.getByRole('button',{name,exact:true}).click();
async function launch(profile){
 client=await _electron.launch({executablePath,args:[`--user-data-dir=${join(base,profile)}`]});
 page=await client.firstWindow();
 page.setDefaultTimeout(6000);
 page.on('pageerror',error=>errors.push(error.message));
 await client.evaluate(({app,dialog},path)=>{
  app.setPath('documents',path);
  dialog.showOpenDialog=async()=>({canceled:true,filePaths:[]});
 },docs);
 await page.reload();
 await page.locator('.start,.mos-home').waitFor();
}
try{
 await launch('first');
 assert.equal((await page.evaluate(()=>window.myself.current())).documents,docs);
 await page.getByLabel('昵称').fill('小溪');
 await page.getByText('选择自己的文件夹',{exact:false}).click();
 await click('选择文件夹');
 await page.getByRole('button',{name:'选择文件夹'}).waitFor();
 assert.equal(await page.getByLabel('昵称').inputValue(),'小溪');
 await page.getByText('开始新的日记',{exact:false}).click();
 await click('开始使用');
 await page.locator('.day-intro h1').filter({hasText:'，小溪'}).waitFor();
 assert.deepEqual(readdirSync(join(docs,'Myself OS (2)')),[]);
 await click('设置');
 await page.getByLabel('昵称').fill('阿宁');
 await click('深色');
 await page.locator('body.theme-dark').waitFor();
 await client.close();
 await launch('first');
 await page.locator('body.theme-dark .day-intro h1').filter({hasText:'，阿宁'}).waitFor();
 await click('设置');
 await click('跟随系统');
 await page.emulateMedia({colorScheme:'light'});
 await page.locator('body:not(.theme-dark)').waitFor();
 await page.emulateMedia({colorScheme:'dark'});
 await page.locator('body.theme-dark').waitFor();
 await client.evaluate(({dialog},path)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]})},existing);
 await click('切换文件夹');
 await page.getByText('原有的日记',{exact:false}).first().waitFor();
 await client.close();
 await launch('second');
 await client.evaluate(({dialog},path)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]})},existing);
 await page.getByText('选择自己的文件夹',{exact:false}).click();
 await click('选择文件夹');
 await page.locator('.day-intro h1').waitFor();
 assert.doesNotMatch(await page.locator('.day-intro h1').innerText(),/，/);
 assert.deepEqual(errors,[]);
 console.log('PASS 首次引导、取消、重名保护、昵称和主题持久化、跟随系统、切换与打开已有日记');
}finally{
 await client?.close();
 rmSync(base,{recursive:true,force:true,maxRetries:6,retryDelay:250});
}
