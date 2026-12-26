import {expect, it} from 'vitest';
import {dailyDate, parseDiary, runDates, search, tasks} from '../src/core';

const path = 'Daily/2024/归档/2024-11-08周五.md';
const diary = (text:string) => parseDiary({path,text})!;

it.each(['2026-12-20','2024-08-10 周六','2024-11-08周五','2025-07-31 1','2024-02-29 星期四','2024-02-29周四 (2)'])('识别历史日期 %s', name => {
  expect(dailyDate(`Daily/${name}.md`)).toBe(name.slice(0,10));
  expect(dailyDate(`Daily/历史/子目录/${name}.md`)).toBe(name.slice(0,10));
});

it.each(['Life/2024-11-08.md','Daily/2025-02-29.md','Daily/2024-11-08 总结.md','Daily/../2024-11-08.md','Daily/2024-11-08.txt'])('排除 %s', path => {
  expect(parseDiary({path,text:'正文'})).toBeNull();
});

it('当前空模板和旧版固定引语均不构成正文，填写后保留', () => {
  const template = '**记录时间**: 12:35\n## 📝 日记\n- 归档到：\n- 跨天的下一步：\n> 记录每一天，就是记录生命本身。';
  expect(diary(template).lines).toEqual([]);
  expect(diary(template).body).toBe('');
  expect(diary('- 归档到：工作\n- 跨天的下一步：联系同事').lines).toHaveLength(2);
});

it('忽略历史模板的引用、默认星级和空字段',()=>{
  const old = '#  行程\n# 想法\n## 📝 日志记录\n### 重要事件\n### 灵感闪现\n- **期望成果**:\n- **质量**: ⭐⭐⭐⭐⭐\n> *"记录每一天，就是记录生命本身。"*\nTodo:';
  expect(diary(old).body).toBe('');
  expect(diary(old+'\n睡前看完一本书').body).toBe('睡前看完一本书');
});

it('旧模板保留日期，正文和引用均为空', () => {
  const entry = diary(`---
date: 2024-11-08
tags: [日记]
mood: [😊, 😐, 😞]
energy: ⚡⚡⚡
睡眠:
---
# 2024-11-08周五
> 记录时间：08:05
<!-- 多行
备注 -->
## 💭 今日心情
😀 😊 😐 😞
能量：⚡⚡⚡
## 🛌 睡眠
## 日记
今天发生了什么？
## 今日总结
## 明日聚焦
- [ ]
**Todo:**
## 今日沉淀`);
  expect(entry).toEqual({path,date:'2024-11-08',body:'',lines:[]});
});

it('保留字段、任务与极简正文的实际行号', () => {
  const entry = diary('\uFEFF---\r\n心情: 平静\r\nsleep: 7.5\r\n---\r\n## 日记\r\n<!-- a\r\nb -->跑步后感觉很好\r\n- [ ] 约医生\r\nTodo: 学习 TypeScript');
  expect(entry.lines).toEqual([{line:2,text:'心情: 平静'},{line:3,text:'sleep: 7.5'},{line:7,text:'跑步后感觉很好'},{line:8,text:'- [ ] 约医生'},{line:9,text:'Todo: 学习 TypeScript'}]);
  expect(search([entry],'跑步 很好')).toEqual([{path,date:entry.date,line:7,quote:'跑步后感觉很好'}]);
  expect(search([entry],'typescript')).toHaveLength(1);
  expect(search([entry],'  ')).toEqual([]);
  expect(diary('散步回来了。').body).toBe('散步回来了。');
  expect(diary('## 习惯打卡\n- [ ] 阅读\n- [x] 运动\n## 日记\n- [ ] 阅读').body).toBe('- [x] 运动\n- [ ] 阅读');
});

it('跑步日期仅取 YAML，校验、去重和排序', () => {
  expect(runDates({path:'跑步记录.md',text:`---
start: 2024-02-01
durations:
  2024-02-02: 30
  2024-02-29: 35
runs: [2024-03-01, 2024-02-29, 2024-03-01, 2024-02-30]
---
2024-04-01`})).toEqual(['2024-02-29','2024-03-01']);
  expect(runDates({path:'runs.md',text:'runs:\n  2024-04-02: true\n  2024-04-03: false'})).toEqual(['2024-04-02']);
  expect(runDates({path:'runs.md',text:'start: 2024-04-01\ndurations: {2024-04-02: 15}'})).toEqual([]);
  expect(runDates(null)).toEqual([]);
});

it('解析嵌套任务、忽略空任务与代码块', () => {
  expect(tasks({path:'Todo.md',text:'标题\n- [ ] 申请\n  * [X] 报名\n- [ ]  \n```md\n- [ ] 示例\n```'})).toEqual([{text:'申请',done:false,line:2},{text:'报名',done:true,line:3}]);
  expect(tasks(null)).toEqual([]);
});
