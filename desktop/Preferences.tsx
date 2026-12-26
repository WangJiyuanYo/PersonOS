import {useState} from 'react';
import {ArrowRight,BookOpen,FolderOpen,Monitor,Moon,ShieldCheck,Sun,UserRound} from 'lucide-react';
import {Lake} from '../src/Lake';
import type {Data} from '../src/types';
import type {Library} from './preload';

const themes=[['system','跟随系统',Monitor],['light','浅色',Sun],['dark','深色',Moon]] as const;
export type Theme=typeof themes[number][0];
type Profile={nickname:string;rename:(value:string)=>void};
function Nickname({nickname,rename}:Profile){
 return <input aria-label="昵称" maxLength={16} placeholder="留空也可以" value={nickname} onChange={event=>rename(event.target.value)}/>;
}

export function Welcome({library,nickname,start,error}:{library:Library;nickname:string;start:(create:boolean,name:string)=>Promise<void>;error:string}){
 const [name,setName]=useState(nickname);
 const [create,setCreate]=useState(!library.unavailable);
 const [busy,setBusy]=useState(false);
 return <main className="mos mos-desktop start">
  <form onSubmit={async event=>{
   event.preventDefault();
   if(busy)return;
   setBusy(true);
   try{await start(create,name.trim())}finally{setBusy(false)}
  }}>
   <aside><Lake/></aside>
   <div className="welcome-body">
    <h1>欢迎使用 Myself OS</h1>
    <p>写下每天的片段，周末再看看这一周发生了什么。</p>
    {library.unavailable&&<p role="alert">上次的文件夹无法打开。请检查磁盘连接，或重新选择原来的文件夹。</p>}
    <fieldset disabled={busy}>
     <label className="welcome-name">怎么称呼你？<Nickname nickname={name} rename={setName}/></label>
     <label className="welcome-choice"><input type="radio" name="mode" checked={create} onChange={()=>setCreate(true)}/>
      <span>开始新的日记<small>在「文档」里新建 Myself OS 文件夹，重名时自动加编号。</small></span></label>
     <label className="welcome-choice"><input type="radio" name="mode" checked={!create} onChange={()=>setCreate(false)}/>
      <span>选择自己的文件夹<small>可以选空文件夹，或选包含 Daily 的日记文件夹。直接读写原文件。</small></span></label>
     {error&&<p role="alert">{error}</p>}
     <footer><small><ShieldCheck size={16}/>{create?library.documents:'文件留在你选择的位置'}</small>
      <button className="mos-primary" type="submit">{busy?'正在打开…':create?'开始使用':'选择文件夹'}<ArrowRight size={16}/></button></footer>
    </fieldset>
   </div>
  </form>
 </main>
}

type PreferencesProps=Profile&{data:Data;root:string;theme:Theme;setTheme:(theme:Theme)=>void;choose:()=>void;reveal:()=>void};
export function Preferences({nickname,rename,data,root,theme,setTheme,choose,reveal}:PreferencesProps){
 const days=new Set(data.entries.filter(entry=>entry.body.trim()).map(entry=>entry.date)).size;
 return <main className="preferences" data-page="设置">
  <h1>设置</h1>
  <section className="day-card">
   <h2><UserRound size={19}/>个人偏好</h2>
   <div className="pref-row"><div>昵称<small>用于首页问候，留空就只显示问候语。</small></div><Nickname nickname={nickname} rename={rename}/></div>
   <div className="pref-row"><div>外观<small>昵称和外观会自动保存在这台电脑上。</small></div>
    <div className="pref-options" role="group" aria-label="外观">{themes.map(([value,label,Icon])=>
     <button key={value} aria-pressed={theme===value} onClick={()=>setTheme(value)}><Icon size={16}/>{label}</button>)}</div>
   </div>
  </section>
  <section className="day-card">
   <h2><FolderOpen size={19}/>日记文件夹</h2>
   <p className="pref-path">{root}</p>
   <div className="pref-row"><div><BookOpen size={16}/> 已记录 {days} 天 · {data.reviews.length} 篇复盘 · {data.records.length} 条个人记录</div>
    <div className="pref-options"><button onClick={reveal}>打开文件夹</button><button onClick={choose}>切换文件夹</button></div>
   </div>
   <small>切换只改变当前打开的位置，不会搬移或删除原来的记录。</small>
  </section>
  <section className="day-card">
   <h2><ShieldCheck size={19}/>数据与隐私</h2>
   <p>日记在本机读写。应用不会自动上传内容。如果文件夹由云盘同步，记录也可能同步。</p>
   <details><summary>如何备份和恢复？</summary><p>打开文件夹，保存编辑并关闭应用，把整个文件夹复制到安全的位置。恢复时，切换到备份的副本即可。昵称和外观不随文件夹复制。</p></details>
   <details><summary>文件结构与分析方式</summary>
    <p>日记保存在 Daily，待办保存在 Todo.md，复盘保存在 Life/周期复盘，目标和观察等保存在 Life/人生规划/记录。应用也会读取跑步记录，不沿双链打开其他文件。</p>
    <p>复盘在本机整理。只有你主动把复盘请求发给 Codex 后，它才会读取指定材料。随手记和「本周做」不会自动进入复盘。「本周做」仅在本机当前文件夹生效，周一收回。</p>
   </details>
  </section>
 </main>
}
