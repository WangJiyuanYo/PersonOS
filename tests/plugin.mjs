// Exercise the actual compiled CommonJS entry against an isolated Obsidian API fixture.
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {JSDOM} from 'jsdom';
import {strict as assert} from 'node:assert';
const dir=mkdtempSync(resolve('.smoke-'));
const dom=new JSDOM('<div id="view"></div>',{url:'https://localhost/'});
const {window}=dom;
Object.assign(globalThis,{window,document:window.document,HTMLElement:window.HTMLElement,Node:window.Node,MutationObserver:window.MutationObserver});
const {within,fireEvent,waitFor}=await import('@testing-library/react');
const native=createRequire(import.meta.url);
const date=new Date();const day=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
let view,command,create,opened;const files=new Map(),events=new Set();
class TFile{constructor(path){this.path=path}}
class FileSystemAdapter{getBasePath(){return dir}}
const vault={adapter:new FileSystemAdapter(),getMarkdownFiles:()=>[...files.values()].filter(f=>f instanceof TFile),getAbstractFileByPath:p=>files.get(p),cachedRead:async f=>readFileSync(join(dir,f.path),'utf8'),createFolder:p=>{mkdirSync(join(dir,p));files.set(p,{path:p})},create:(p,s)=>{writeFileSync(join(dir,p),s,{flag:'wx'});files.set(p,new TFile(p))},process:async(f,fn)=>{writeFileSync(join(dir,f.path),fn(await vault.cachedRead(f)))},on:(ev,fn)=>{const ref={ev,fn};events.add(ref);return ref},offref:ref=>events.delete(ref)};
const leaf={setViewState:async()=>{view=create(leaf);await view.onOpen()},openFile:async f=>{opened=f.path}};
const app={vault,workspace:{getLeavesOfType:()=>[],getLeaf:()=>leaf,revealLeaf:()=>{}}};
class ItemView{app=app;contentEl=document.getElementById('view')}
class Plugin{app=app;registerView(id,fn){create=fn}addCommand(c){command=c}addRibbonIcon(){}}
try{
 const manifest=JSON.parse(readFileSync('dist/myself-os/manifest.json','utf8'));assert.equal(manifest.id,'myself-os');
 const mod={exports:{}};const stub={FileSystemAdapter,ItemView,Plugin,TFile,Notice:class{}};
 Function('require','module','exports',readFileSync('dist/myself-os/main.js','utf8'))(name=>name==='obsidian'?stub:native(name),mod,mod.exports);
 vault.createFolder('Daily');const p=`Daily/${day}.md`;vault.create(p,'## 日记\n散步。');
 const plugin=new mod.exports.default();await plugin.onload();await command.callback();
 const ui=within(document.getElementById('view'));const click=async name=>fireEvent.click(await ui.findByRole('button',{name}));
 await click('继续写日记');await waitFor(()=>assert.equal(opened,p));await click('本周复盘');await click('保存草稿');await ui.findByText('草稿已保存。');await click('确认复盘');await ui.findByText('重新编辑');
 assert.equal(readFileSync(join(dir,p),'utf8'),'## 日记\n散步。');assert.equal(vault.getMarkdownFiles().length,2);await view.onClose();assert.equal(events.size,0);console.log('PASS · compiled plugin registration, host IO, diary jump, create, update, unload');
}finally{window.close();rmSync(dir,{recursive:true,force:true})}
