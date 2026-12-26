import {FileSystemAdapter,ItemView,Notice,Plugin,TFile,WorkspaceLeaf} from 'obsidian';
import {createRoot,type Root} from 'react-dom/client';
import {lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {App} from './App';
import {makeHost,output,source,today} from './store';
import {dailyDate,parseDiary} from './core';
import type {Host} from './types';
const VIEW='myself-os-home';
class JournalView extends ItemView{
 root?:Root;
 constructor(leaf:WorkspaceLeaf){super(leaf)}
 getViewType(){return VIEW}
 getDisplayText(){return 'Myself OS'}
 getIcon(){return 'notebook-pen'}
 async onOpen(){this.root=createRoot(this.contentEl);this.root.render(<App host={this.createHost()}/>)}
 async onClose(){this.root?.unmount()}
 private createHost():Host{
  const {vault,workspace}=this.app;
  const adapter=vault.adapter;
  const guard=async(p:string,create=false)=>{
   if(!(source(p)||output(p))||!(adapter instanceof FileSystemAdapter))throw Error('只支持本地库的授权路径');
   let base=adapter.getBasePath();
   for(const bit of p.split('/')){base=join(base,bit);try{if((await lstat(base)).isSymbolicLink())throw Error('跳过链接或联接点')}catch(e){if(create&&(e as NodeJS.ErrnoException).code==='ENOENT')break;throw e}}
  };
  const get=(p:string)=>{const f=vault.getAbstractFileByPath(p);if(!(f instanceof TFile))throw Error('没有找到文件');return f};
  const open=async(p:string,line?:number)=>{await guard(p);const f=get(p);await workspace.getLeaf('tab').openFile(f,{eState:{line:Math.max(0,(line??1)-1)}})};
  const host=makeHost({list:async()=>vault.getMarkdownFiles().map(f=>f.path),
   async read(p){await guard(p);return vault.cachedRead(get(p))},open,
   async write(p,text,previous){if(!output(p))throw Error('只允许保存到复盘或记录目录');await guard(p,true);
    const conflict='这个文件在其他地方改过了，请重新打开面板后再保存。';
    if(previous!==undefined){await vault.process(get(p),old=>{if(old!==previous)throw Error(conflict);return text});return}
    if(vault.getAbstractFileByPath(p))throw Error(conflict);
    const dirs=p.split('/').slice(0,-1);let dir='';for(const part of dirs){dir=dir?`${dir}/${part}`:part;if(!vault.getAbstractFileByPath(dir))await vault.createFolder(dir)}
    await guard(p,true);await vault.create(p,text);
   },
   async journal(){const date=today();const matches=vault.getMarkdownFiles().filter(f=>dailyDate(f.path)===date);
    if(matches.length){for(const f of matches){await guard(f.path);if(parseDiary({path:f.path,text:await vault.cachedRead(f)})?.body.trim())return open(f.path)}return open(matches[0].path)}
    const p=`Daily/${date}.md`;await guard(p,true);if(!vault.getAbstractFileByPath('Daily')){new Notice('请先在当前库启用 Daily 日记目录');return}
    window.open('obsidian://daily?vault='+encodeURIComponent(vault.getName()));
   }
  });
  if(adapter instanceof FileSystemAdapter)host.vaultPath=adapter.getBasePath();
  host.subscribe=(cb)=>{let timer:number|undefined;const lazy=(file:{path:string},old?:string)=>{if(!source(file.path)&&!output(file.path)&&!(old&&(source(old)||output(old))))return;window.clearTimeout(timer);timer=window.setTimeout(cb,900)};
   const refs=[vault.on('modify',lazy),vault.on('delete',lazy),vault.on('create',lazy),vault.on('rename',lazy)];return ()=>{window.clearTimeout(timer);for(const ref of refs)vault.offref(ref)};
  };
  return host;
 }
}
export default class Myself extends Plugin{
 async onload(){this.registerView(VIEW,leaf=>new JournalView(leaf));const show=async()=>{const ws=this.app.workspace;let leaf=ws.getLeavesOfType(VIEW)[0];if(!leaf){leaf=ws.getLeaf('tab');await leaf.setViewState({type:VIEW,active:true})}await ws.revealLeaf(leaf)};
 this.addRibbonIcon('notebook-pen','打开 Myself OS',show);this.addCommand({id:'open',name:'打开个人主页与复盘',callback:show});}
}
