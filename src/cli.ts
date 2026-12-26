import {readdirSync,readFileSync,lstatSync,realpathSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {applyAnalysis} from './assist';
import {dailyDate} from './core';
import {collect,REV,RUN,source,output,safe,today} from './store';
import {reviewPath,rangeFor,makeReview,encodeReview,decodeReview} from './review';
import {syncIndex,searchIndex} from './indexer';
import type {Period,Doc} from './types';

const {positionals:[cmd],values:args}=parseArgs({allowPositionals:true,options:{vault:{type:'string'},period:{type:'string'},date:{type:'string'},end:{type:'string'},query:{type:'string'},save:{type:'boolean'},summary:{type:'string'},include:{type:'boolean'},limit:{type:'string'}}});
function main(){
 if(!cmd||cmd==='help'){console.log('node dist/cli.mjs <stats|index|search|review|brief> --vault <库根目录> [--period week|month|quarter|year|custom] [--date YYYY-MM-DD] [--end YYYY-MM-DD] [--query 词] [--include] [--save] [--summary 文件]');return}
 if(!args.vault)throw Error('请指定 --vault');
 const root=realpathSync(args.vault);
 function checked(p:string){if(!safe(p))throw Error('无效路径');let base=root;for(const segment of p.split('/')){base=join(base,segment);if(existsSync(base)&&lstatSync(base).isSymbolicLink())throw Error('不允许链接目录或文件')}return base}
 if(!existsSync(checked('Daily')))throw Error('该目录没有 Daily 日记目录');
 const period=(args.period??'week') as Period;const range=rangeFor(period,args.date??today());
 if(period==='custom'){if(!args.date||!args.end)throw Error('请指定 --date 和 --end');range.end=args.end}
 const scoped=cmd==='brief'||cmd==='review';if(scoped)reviewPath(range);
 const docs:Doc[]=[];
 function load(p:string){if(!source(p)&&!output(p))return;const date=dailyDate(p);if(scoped&&date&&(date<range.start||date>range.end||date>today()))return;if(scoped&&output(p)&&(!p.startsWith(REV+'week-')||range.period!=='week'))return;const file=checked(p);if(existsSync(file))docs.push({path:p,text:readFileSync(file,'utf8')})}
 function walk(dir:string){const full=checked(dir);if(!existsSync(full))return;for(const f of readdirSync(full,{withFileTypes:true})){const p=dir+'/'+f.name;if(!safe(p)||f.isSymbolicLink())continue;if(f.isDirectory())walk(p);else if(f.isFile())load(p)}}
 walk('Daily');
 if(cmd==='review'||cmd==='brief'){walk(REV.slice(0,-1));load(RUN)}
 const data=collect(docs),{entries}=data;const days=new Set(entries.map(e=>e.date));const dates=new Set(entries.filter(e=>e.body.trim()).map(e=>e.date));
 const stats={files:entries.length,dates:days.size,withBody:dates.size,emptyDays:days.size-dates.size,extraFiles:entries.length-days.size,first:entries[0]?.date,last:entries.at(-1)?.date,skipped:data.warnings.length};
 const print=(v:unknown)=>console.log(JSON.stringify(v,null,2));
 if(cmd==='stats')return print(stats);
 if(cmd==='index'||cmd==='search'){
  const key=createHash('sha256').update(root).digest('hex').slice(0,20);
  const db=resolve(dirname(fileURLToPath(import.meta.url)),'../.local',key+'.db');
  const change=syncIndex(db,entries);if(cmd==='index')return print({...stats,...change});
  if(!args.query?.trim())throw Error('请输入 --query');const hits=searchIndex(db,args.query);
  return print({matches:hits.length,rows:hits.slice(0,Math.min(100,Math.max(1,Number(args.limit)||12))).map(e=>args.include?e:{path:e.path,date:e.date,line:e.line})});
 }
 if(cmd!=='review'&&cmd!=='brief')throw Error('未知命令');
 const r=makeReview(data,range),path=reviewPath(r);
 if(cmd==='brief'){
  const selected=entries.filter(e=>e.date>=r.start&&e.date<=r.end&&e.date<=data.today&&e.body.trim());
  return print({range,files:selected.map(e=>e.path),coverage:r.coverage,...(args.include?{diaries:selected.map(({date,path,lines})=>({date,path,lines})),follow:r.follow,other:r.facts.filter(f=>f.evidence.some(e=>e.path===RUN))}:{})});
 }
 if(args.summary)Object.assign(r,applyAnalysis(data,r,readFileSync(args.summary,'utf8').replace(/^\uFEFF/,'')));
 if(args.save){if(!output(path))throw Error('输出目录无效');const destination=checked(path),encoded=encodeReview(r);decodeReview(encoded);mkdirSync(dirname(destination),{recursive:true});writeFileSync(destination,encoded,{flag:'wx',encoding:'utf8'});return print({created:path,status:r.status})}
 if(args.include)return print(r);
 print({...range,coverage:r.coverage,actionsToCheck:r.follow.length,observations:r.highlights.length,proposedPath:path,written:false,warnings:data.warnings.length});
}
try{main()}catch(e){console.error(e instanceof Error?e.message:'操作失败');process.exitCode=1}
