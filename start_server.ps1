$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
$Host.UI.RawUI.WindowTitle = 'EOFATA 本地服务'

$Port = 8765
$Root = if ($env:EOFATA_ROOT) { $env:EOFATA_ROOT.TrimEnd('\') } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
$Web = Join-Path $Root 'dev_web3d'

function Show-ErrorAndExit([string]$Message) {
  Write-Host ''
  Write-Host "[错误] $Message" -ForegroundColor Red
  Write-Host ''
  Read-Host '按 Enter 退出'
  exit 1
}

if (-not (Test-Path (Join-Path $Web 'index.html'))) {
  Show-ErrorAndExit "找不到 $Web\index.html，请把脚本放在项目根目录。"
}

Set-Location $Web

$Started = $false
$Job = $null
$PortInUse = $false
try {
  $PortInUse = [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
} catch {
  $PortInUse = [bool](netstat -ano | Select-String -Pattern ":$Port\s+.*LISTENING")
}

if ($PortInUse) {
  Write-Host ''
  Write-Host "[提示] 端口 $Port 已经有服务在运行，直接使用现有服务。" -ForegroundColor Yellow
  Write-Host '       如果编辑器「导出」仍下载到浏览器，说明旧服务没有保存接口；请关闭旧控制台后重新启动。' -ForegroundColor DarkYellow
} else {
  $Py = Get-Command python -ErrorAction SilentlyContinue
  if (-not $Py) {
    $Py = Get-Command py -ErrorAction SilentlyContinue
  }
  if (-not $Py) {
    Show-ErrorAndExit '未找到 Python，无法启动本地开发服务器。请先安装 Python。'
  }
  $ServerScript = Join-Path $Web 'tools\dev_server.py'
  if (-not (Test-Path $ServerScript)) {
    Show-ErrorAndExit "找不到 $ServerScript。"
  }
  $PyArgs = @()
  if ($Py.Name -match '^py(\.exe)?$') { $PyArgs += '-3' }
  $PyArgs += @($ServerScript, "$Port")

  Write-Host ''
  Write-Host '[启动] 正在启动本地静态服务器...' -ForegroundColor Cyan
  $Job = Start-Job -ScriptBlock {
    param($Dir, $Exe, $ArgsList)
    Set-Location $Dir
    & $Exe @ArgsList
  } -ArgumentList $Web, $Py.Source, $PyArgs
  $Started = $true

  $Ready = $false
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 150
    try {
      $R = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$Port/index.html" -TimeoutSec 1
      if ($R.StatusCode -eq 200) { $Ready = $true; break }
    } catch { }
  }
  if (-not $Ready) {
    if ($Job) {
      Stop-Job $Job -ErrorAction SilentlyContinue
      Remove-Job $Job -Force -ErrorAction SilentlyContinue
    }
    Show-ErrorAndExit "服务器启动失败，请检查端口 $Port 是否被占用、Python 是否可用。"
  }
}

function Open-Page([string]$Path) {
  # 开发页每次打开都带一个时间戳，避免浏览器继续使用旧的 HTML / 编辑器界面。
  $Sep = if ($Path.Contains('?')) { '&' } else { '?' }
  $Stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  $Url = "http://127.0.0.1:$Port/$Path$Sep" + "v=$Stamp"
  Start-Process $Url
}

while ($true) {
  Clear-Host
  Write-Host '================================================================' -ForegroundColor DarkCyan
  Write-Host '  EOFATA 本地开发服务' -ForegroundColor Cyan
  Write-Host "  服务地址: http://127.0.0.1:$Port/" -ForegroundColor Gray
  Write-Host '================================================================' -ForegroundColor DarkCyan
  Write-Host ''
  Write-Host '  [1] 地图编辑器       ' -NoNewline; Write-Host "http://127.0.0.1:$Port/editor.html" -ForegroundColor Gray
  Write-Host '  [2] 任务线编辑器     ' -NoNewline; Write-Host "http://127.0.0.1:$Port/quest_editor.html" -ForegroundColor Gray
  Write-Host '  [3] 科技树编辑器     ' -NoNewline; Write-Host "http://127.0.0.1:$Port/techtree_editor.html" -ForegroundColor Gray
  Write-Host '  [4] 对话编辑器       ' -NoNewline; Write-Host "http://127.0.0.1:$Port/dialogue_editor.html" -ForegroundColor Gray
  Write-Host '  [5] 游戏本体         ' -NoNewline; Write-Host "http://127.0.0.1:$Port/index.html" -ForegroundColor Gray
  Write-Host ''
  Write-Host '  [Q] 退出并停止本次启动的服务器' -ForegroundColor Yellow
  Write-Host ''
  Write-Host '  提示：请通过上面的 http:// 地址打开，不要用 file://，' -ForegroundColor DarkYellow
  Write-Host '        否则浏览器会拦截 Blender 模型资产。' -ForegroundColor DarkYellow
  Write-Host '        编辑器「导出」会直接写入 maps / r2d_quest / r2d_techtree / r2d_dialogue。' -ForegroundColor DarkYellow
  Write-Host ''
  $Choice = (Read-Host '请选择要打开的页面').Trim().ToUpperInvariant()

  switch ($Choice) {
    '1' { Open-Page 'editor.html' }
    '2' { Open-Page 'quest_editor.html' }
    '3' { Open-Page 'techtree_editor.html' }
    '4' { Open-Page 'dialogue_editor.html' }
    '5' { Open-Page 'index.html' }
    'Q' {
      if ($Started -and $Job) {
        Write-Host ''
        Write-Host '[停止] 正在关闭本次启动的服务器...' -ForegroundColor Cyan
        Stop-Job $Job -ErrorAction SilentlyContinue
        Remove-Job $Job -Force -ErrorAction SilentlyContinue
      }
      Write-Host ''
      Write-Host '已退出。' -ForegroundColor Green
      Start-Sleep -Milliseconds 500
      return
    }
    default { }
  }
}
