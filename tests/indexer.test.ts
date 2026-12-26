import {mkdtempSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {expect, it} from 'vitest';
import {parseDiary, search} from '../src/core';
import {searchIndex, syncIndex} from '../src/indexer';

it('FTS5 与内存检索一致，按路径增量替换和删除，失败时回滚', () => {
  const dir = mkdtempSync(join(process.cwd(),'.index-test-'));
  try {
    const db = join(dir,'cache.sqlite');
    const a = parseDiary({path:'Daily/2025-07-31.md',text:'## 日记\n晨跑后写 C++\n读了「跑步」'})!;
    const b = parseDiary({path:'Daily/2025-07-31 1.md',text:'今天跑步，学习 SQLite\n字面量 " OR *'})!;
    expect(searchIndex(db,'跑步')).toEqual([]);
    expect(syncIndex(db,[a,b])).toEqual({changed:2,removed:0});
    expect(syncIndex(db,[b,a])).toEqual({changed:0,removed:0});
    for (const query of ['跑','跑步','今天跑','跑步 sqlite','C++','" OR *','不存在','']) {
      expect(searchIndex(db,query)).toEqual(search([a,b],query));
    }
    const updated = parseDiary({path:a.path,text:'\n\n改为散步'})!;
    expect(() => syncIndex(db,[updated,updated])).toThrow();
    expect(searchIndex(db,'跑步')).toHaveLength(2);
    expect(syncIndex(db,[updated])).toEqual({changed:1,removed:1});
    expect(searchIndex(db,'跑')).toEqual([]);
    expect(searchIndex(db,'散步')).toEqual([{date:a.date,path:a.path,line:3,quote:'改为散步'}]);
    expect(syncIndex(db,[])).toEqual({changed:0,removed:1});
    expect(searchIndex(db,'散步')).toEqual([]);
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
});
