#Requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Vault)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $Vault).Path
$plugins = Join-Path $root '.obsidian/plugins'
$source = Join-Path $PSScriptRoot 'dist/myself-os'
$target = Join-Path $plugins 'myself-os'
if (!(Test-Path -LiteralPath $plugins -PathType Container) -or !(Test-Path -LiteralPath (Join-Path $root 'Daily') -PathType Container)) { throw '请指定有 Daily 和 .obsidian/plugins 的 Obsidian 根目录' }
foreach ($path in @($root, (Join-Path $root '.obsidian'), $plugins)) {
  if ((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw '跳过联接点和符号链接' }
}
$names = @('manifest.json','main.js','styles.css')
foreach ($name in $names) { if (!(Test-Path -LiteralPath (Join-Path $source $name) -PathType Leaf)) { throw '请先运行 npm run build:plugin' } }
if (Test-Path -LiteralPath $target) { throw '插件目录已存在，保留本地版本，未覆盖。升级时请先在 Obsidian 停用并移走旧插件目录。' }
$stage = Join-Path $plugins ('.myself-stage-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $stage | Out-Null
try {
  foreach ($name in $names) {
    $from = Join-Path $source $name
    $to = Join-Path $stage $name
    Copy-Item -LiteralPath $from -Destination $to
    if ((Get-FileHash -LiteralPath $from).Hash -ne (Get-FileHash -LiteralPath $to).Hash) { throw '文件复制后不一致' }
  }
  [IO.Directory]::Move($stage, $target)
  Write-Output "插件已安装到 $target"
} finally {
  if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
}
