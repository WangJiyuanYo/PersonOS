import {createRoot} from 'react-dom/client';
import {App} from './App';
import {makeHost,today} from './store';
import {rangeFor,encodeReview,reviewPath,makeReview} from './review';
import '../styles.css';
const docs=new Map<string,string>();
const day=(n:number)=>new Date(Date.parse(today())-86400000*n).toISOString().slice(0,10);
const path=(n:number)=>'Daily/'+day(n)+'.md';
['晚饭后沿河散步，买了一小束花。','把三段书摘放在一起，想写几句感想。','第一次跑完公园小环线。','给旧相册做了备份。','清晨散步，路上见到一只小猫。','和朋友喝茶，约好周末见面。','今天有些累，想早点休息。','图书馆借到一本喜欢的书。'].forEach((s,i)=>docs.set(path(i),'## 日记\n'+s));
docs.set('Todo.md','- [ ] 整理书摘');
const dialog=document.querySelector('dialog')!;
const host=makeHost({list:async()=>[...docs.keys()],read:async p=>docs.get(p)!,write:async(p,text,prev)=>{if(docs.get(p)!==prev)throw Error('版本冲突');docs.set(p,text)},open:async p=>{dialog.querySelector('pre')!.textContent=docs.get(p)??'';dialog.showModal()},journal:async()=>host.open(path(0))});
async function mount(){const r=makeReview(await host.load(),rangeFor('week',day(7)));r.status='confirmed';r.actions=[{id:'walk',text:'散步'}];docs.set(reviewPath(r),encodeReview(r));createRoot(document.getElementById('root')!).render(<App host={host}/>)}
document.getElementById('mode')!.onclick=()=>document.body.classList.toggle('theme-dark');void mount();