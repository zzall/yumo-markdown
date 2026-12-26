param(
    [switch]$SkipInstall,
    [string]$OutDir = ""
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $RepoRoot

if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $RepoRoot "dist"
}

if (-not (Test-Path (Join-Path $RepoRoot "node_modules\electron\dist\electron.exe"))) {
    $SkipInstall = $false
}

if (-not $SkipInstall) {
    Write-Host "[1/6] 安装依赖（Electron / Vditor / KaTeX / markdown-it / highlight.js / rcedit）..."
    npm install --no-package-lock
}

$ElectronDist = Join-Path $RepoRoot "node_modules\electron\dist"
if (-not (Test-Path (Join-Path $ElectronDist "electron.exe"))) {
    throw "未找到 Electron 运行时，请先执行 npm install。"
}

Write-Host "[2/6] 复制 Electron 运行时到 $OutDir ..."
if (Test-Path $OutDir) {
    # 刚构建/扫描中的 exe 可能被安全软件短暂占用，重试清理
    for ($try = 1; $try -le 10; $try++) {
        try { Remove-Item -LiteralPath $OutDir -Recurse -Force -ErrorAction Stop; break }
        catch { if ($try -eq 10) { throw }; Start-Sleep -Seconds 1 }
    }
}
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
Copy-Item -Path (Join-Path $ElectronDist "*") -Destination $OutDir -Recurse -Force

$RenamedExe = Join-Path $OutDir "Yumo.exe"
Move-Item -LiteralPath (Join-Path $OutDir "electron.exe") -Destination $RenamedExe -Force
$Unused = Join-Path $OutDir "resources\default_app.asar"
if (Test-Path $Unused) { Remove-Item -LiteralPath $Unused -Force }

Write-Host "[3/6] 复制应用源码..."
$AppDest = Join-Path $OutDir "resources\app"
Copy-Item -LiteralPath (Join-Path $RepoRoot "app") -Destination $AppDest -Recurse -Force

Write-Host "[4/6] 组装离线 vendor 资源..."
$Vendor = Join-Path $AppDest "vendor"
New-Item -ItemType Directory -Force -Path $Vendor | Out-Null

$VditorDist = Join-Path $RepoRoot "node_modules\vditor\dist"
if (-not (Test-Path $VditorDist)) { throw "未找到 node_modules\vditor\dist" }
New-Item -ItemType Directory -Force -Path (Join-Path $Vendor "vditor") | Out-Null
Copy-Item -LiteralPath $VditorDist -Destination (Join-Path $Vendor "vditor\dist") -Recurse -Force

# 羽墨自定义 Vditor 工具栏图标（Yumo Linear）
$YumoVditorIcons = Join-Path $RepoRoot "app\renderer\vditor-yumo-icons.js"
if (Test-Path -LiteralPath $YumoVditorIcons) {
    $VditorIconsDir = Join-Path $Vendor "vditor\dist\js\icons"
    New-Item -ItemType Directory -Force -Path $VditorIconsDir | Out-Null
    Copy-Item -LiteralPath $YumoVditorIcons -Destination (Join-Path $VditorIconsDir "yumo.js") -Force
}

$KatexDist = Join-Path $RepoRoot "node_modules\katex\dist"
Copy-Item -LiteralPath (Join-Path $KatexDist "katex.min.css") -Destination (Join-Path $Vendor "katex.min.css") -Force
Copy-Item -LiteralPath (Join-Path $KatexDist "katex.min.js") -Destination (Join-Path $Vendor "katex.min.js") -Force
New-Item -ItemType Directory -Force -Path (Join-Path $Vendor "fonts") | Out-Null
Copy-Item -Path (Join-Path $KatexDist "fonts\*.woff2") -Destination (Join-Path $Vendor "fonts") -Force

$MarkdownItDist = Join-Path $RepoRoot "node_modules\markdown-it\dist\markdown-it.min.js"
if (Test-Path $MarkdownItDist) {
    Copy-Item -LiteralPath $MarkdownItDist -Destination (Join-Path $Vendor "markdown-it.min.js") -Force
}

$HighlightMin = Join-Path $VditorDist "js\highlight.js\highlight.min.js"
if (Test-Path $HighlightMin) {
    Copy-Item -LiteralPath $HighlightMin -Destination (Join-Path $Vendor "highlight.min.js") -Force
}

# 随包附带各开源依赖的许可证文本
$LicenseDir = Join-Path $Vendor "licenses"
New-Item -ItemType Directory -Force -Path $LicenseDir | Out-Null
$LicenseMap = @{
    "vditor"       = "node_modules\vditor\LICENSE"
    "katex"        = "node_modules\katex\LICENSE"
    "markdown-it"  = "node_modules\markdown-it\LICENSE"
    "highlight.js" = "node_modules\highlight.js\LICENSE"
    "rcedit"       = "node_modules\rcedit\LICENSE"
}
foreach ($name in $LicenseMap.Keys) {
    $src = Join-Path $RepoRoot $LicenseMap[$name]
    if (Test-Path $src) { Copy-Item -LiteralPath $src -Destination (Join-Path $LicenseDir "$name.LICENSE") -Force }
}
Copy-Item -LiteralPath (Join-Path $RepoRoot "NOTICE.md") -Destination (Join-Path $OutDir "NOTICE.md") -Force
Copy-Item -LiteralPath (Join-Path $RepoRoot "LICENSE") -Destination (Join-Path $OutDir "LICENSE") -Force

Write-Host "[5/6] 写入羽墨图标与版本信息..."
$PatchScript = Join-Path $RepoRoot "scripts\patch-exe.js"
& node $PatchScript $RenamedExe (Join-Path $RepoRoot "app\assets\app.ico")
if ($LASTEXITCODE -ne 0) { throw "patch-exe 失败，请检查 rcedit 依赖是否安装。" }

# 免安装版标记：存在此文件时数据放程序目录旁 data；安装版（installer\yumo.iss）会排除此文件，数据放 %APPDATA%\Yumo\data
Set-Content -LiteralPath (Join-Path $OutDir "portable") -Value "portable" -Encoding ascii

# 附带使用说明（与安装版安装脚本共用 docs\使用说明.txt，编码保持 UTF-8 BOM 以便记事本识别）
$UsageDoc = Join-Path $RepoRoot "docs\使用说明.txt"
if (Test-Path -LiteralPath $UsageDoc) {
    Copy-Item -LiteralPath $UsageDoc -Destination (Join-Path $OutDir "使用说明.txt") -Force
}

Write-Host "[6/6] 构建完成（免安装版）：$RenamedExe"
Write-Host "首次启动后，在「文件 -> 云端存储设置」里填写自己的七牛云参数即可启用云端同步。"