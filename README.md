# PersonOS

PersonOS 是一款用 Markdown 写日记、回看生活和整理下一步计划的 Windows 桌面应用。应用窗口和可执行文件沿用 **Myself OS** 这个名字。

日记放在自己选择的文件夹里，随时可以用文本编辑器打开。桌面版和命令行工具都能独立运行，无需安装 Obsidian 或配置模型服务。

## Windows 桌面版怎么启动

**打开 `Myself OS` 文件夹，双击 `Myself OS.exe`。** 桌面版自带运行时，无需另装 Node.js、npm 或 Obsidian。复制到其他电脑时，请保留整个文件夹，包括 `resources`、`locales` 和旁边的 DLL 文件。

GitHub 的 `v1.3.0` 标签提供源码，当前尚未发布预编译的 Windows 包。如果你下载的是 **Code → Download ZIP**，请先按[从源码构建桌面版](#从源码构建桌面版)生成 EXE。

## 第一次使用

1. 选择一个空文件夹，或选择已有 `Daily` 子目录的资料夹。建议将资料夹放在源码仓库之外。
2. 在「此刻」点「写几句」，用 `Ctrl + S` 保存第一篇日记。点击日历上的日期可以补记。
3. 按 `Ctrl + K` 搜索日记。用方向键选择结果，按 Enter 打开原文。时间线也可以记录人生阶段、写一封给未来的信。
4. 在「复盘」按周、月、季、年或自定义日期回看摘录。可以只写一句笔记，也可以选最多三项计划。`Ctrl + S` 保存草稿，点击「确认复盘」后才会确认计划。
5. 在「方向」记录目标、决策和实验，设置回看日期。「镜子」可以将不同日期的原文放在一起，写下自己的观察。

`Ctrl + N` 打开今日日记，`Alt + ←` 返回上一页。切换页面可以保留编辑中的内容，关闭程序或切换资料夹前请先保存。

## 数据与隐私

| 相对资料夹的路径 | 用途 |
| --- | --- |
| `Daily/YYYY-MM-DD.md` | 日记，支持递归读取归档目录 |
| `Todo.md` | 可选待办清单，勾选时修改对应行的复选标记 |
| `Life/打卡/跑步记录.md` | 可选的只读跑步记录，读取 `runs` 字段 |
| `Life/周期复盘/` | 复盘草稿、确认后的计划和原文摘录 |
| `Life/人生规划/记录/` | 目标、决策、实验、洞察、人生阶段和信件 |

日记和复盘以明文保存。信件的打开日期只控制界面展示。已保存的复盘包含当时的摘录，修改日记后历史复盘仍会保留旧文本。外部编辑发生冲突时，请先保留当前输入，再重新打开文件核对。

桌面版默认在本机检索。可选的「复制复盘请求」会复制资料夹路径、日期范围和授权文字。发送给外部模型前请核对这些信息及允许读取的范围。导入结果时，应用会验证引用的日记路径、日期和行号，观察和建议仍需自行判断。

## 从源码构建桌面版

在 Windows x64 上准备 Node.js 24 和 npm。已解压源码的用户可以直接在项目根目录打开 PowerShell，从 `npm ci` 开始。首次构建需要下载依赖和 Electron 运行时。

```powershell
git clone https://github.com/WangJiyuanYo/PersonOS.git
cd PersonOS
npm ci
npm run build
```

构建完成后，双击 `dist\Myself OS\Myself OS.exe`。开发时也可以用 `npm start` 启动同一个 EXE。

运行 `npm run dev` 可在浏览器中预览界面。演示使用内存中的示例数据，刷新后重置。

## 可选的 Node.js 命令行工具

在构建完成后运行。`--vault` 指向包含 `Daily` 的资料夹。示例使用当前用户文档目录下的 `Journal`，请按实际情况替换。

```powershell
$journal = Join-Path $env:USERPROFILE 'Documents\Journal'
node dist/cli.mjs help
node dist/cli.mjs stats --vault $journal
node dist/cli.mjs search --vault $journal --query '散步' --limit 10
node dist/cli.mjs brief --vault $journal --period week --date 2026-01-05
node dist/cli.mjs review --vault $journal --period custom --date 2026-01-01 --end 2026-01-31
```

- `index` 和 `search` 会在项目的 `.local/` 下建立含明文摘录的 SQLite 索引。
- `brief` 默认列出材料范围，`search` 默认返回命中位置。加 `--include` 会输出正文或摘录。
- `review` 默认预览。`--summary` 可导入带引用的 JSON 文件，`--save` 创建新复盘草稿，目标已存在时停止写入。

## 开发与测试

`src/` 包含 React 界面、Markdown 解析、文件读写和 CLI。`desktop/` 包含 Electron 主进程、预加载桥接和 Windows 打包脚本。`tests/` 使用临时资料夹或合成数据。

```powershell
npm run check
npm test
npm run build
npm run test:desktop
node tests/flows.mjs
node tests/visual.mjs
node tests/cli.mjs
node tests/browser.mjs
```

浏览器测试默认使用本机 Microsoft Edge。视觉测试截图写入 `dist/.preview/`。

可选的 Obsidian 兼容插件使用独立构建入口，输出到 `dist/myself-os/`。插件测试使用模拟宿主。

```powershell
npm run build:plugin
node tests/plugin.mjs
```
