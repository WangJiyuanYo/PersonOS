import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
const root=mkdtempSync(resolve('.cli-test-'));
try {
 const path='Daily/2026-01-01.md';
 mkdirSync(join(root,'Daily'));
 writeFileSync(join(root,path),'## 日记\n沿河散步');
 writeFileSync(join(root,'Daily/2025-01-01.md'),'不应出现在本期');
 writeFileSync(join(root,'Todo.md'),'- [ ] 只做备忘\n- [x] 不要回访 2026-01-01');
 const run=(cmd,...opts)=>JSON.parse(execFileSync(process.execPath,['dist/cli.mjs',cmd,'--vault',root,'--date','2026-01-01',...opts],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
 const manifest=run('brief');assert.equal(manifest.diaries,undefined);assert.deepEqual(manifest.files,[path]);
 const material=run('brief','--include');assert.equal(material.diaries[0].lines[0].line,2);assert.equal(material.diaries.length,1);
 assert.doesNotMatch(JSON.stringify(material),/只做备忘|不要回访|Todo.md/);
 const json=join(root,'selected.json');writeFileSync(json,JSON.stringify([{kind:'action',text:'明晚散步',sources:[{path,line:2}]}]));
 const saved=run('review','--summary',json,'--save');const md=readFileSync(join(root,saved.created),'utf8');assert.doesNotMatch(md,/只做备忘|不要回访|Todo.md/);assert.ok(md.includes('明晚散步'));assert.ok(!md.includes('不应出现在本期'));assert.throws(()=>run('review','--save'));
 assert.equal(readFileSync(join(root,saved.created),'utf8'),md);assert.equal(readFileSync(join(root,path),'utf8'),'## 日记\n沿河散步');
 console.log('PASS · CLI date scoping, private preview, evidence import, draft and no overwrite');
}finally{rmSync(root,{recursive:true,force:true})}
