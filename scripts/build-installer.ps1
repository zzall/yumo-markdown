param(
    [string]$DistDir = "",
    [string]$OutDir = "",
    [string]$Iscc = "",
    [switch]$SkipCompile,
    [switch]$SkipZip
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $RepoRoot

if ([string]::IsNullOrWhiteSpace($DistDir)) { $DistDir = Join-Path $RepoRoot "dist" }
if ([string]::IsNullOrWhiteSpace($OutDir)) { $OutDir = Join-Path $RepoRoot "release" }

$DistDir = (Resolve-Path $DistDir).Path
$Version = (Get-Content -Raw -Encoding UTF8 (Join-Path $RepoRoot "app\package.json") | ConvertFrom-Json).version
$InstallerExe = Join-Path $OutDir "Yumo-Setup-$Version.exe"

if (-not (Test-Path -LiteralPath (Join-Path $DistDir "Yumo.exe"))) {
    throw "未找到 $DistDir\Yumo.exe，请先运行 scripts\build.ps1 生成免安装版。"
}
if (-not (Test-Path -LiteralPath (Join-Path $DistDir "portable"))) {
    throw "$DistDir 缺少 portable 标记，请先运行 scripts\build.ps1。"
}

if ([string]::IsNullOrWhiteSpace($Iscc)) {
    $Candidates = @(
        $env:ISCC_EXE,
        (Join-Path $env:LOCALAPPDATA "Programs\Inno Setup 6\ISCC.exe"),
        (Join-Path ${env:ProgramFiles(x86)} "Inno Setup 6\ISCC.exe"),
        (Join-Path $env:ProgramFiles "Inno Setup 6\ISCC.exe")
    )
    $Cmd = Get-Command "ISCC.exe" -ErrorAction SilentlyContinue
    if ($Cmd) { $Candidates = @($Cmd.Source) + $Candidates }
    foreach ($c in $Candidates) {
        if ($c -and (Test-Path -LiteralPath $c)) { $Iscc = $c; break }
    }
}
if ([string]::IsNullOrWhiteSpace($Iscc) -or -not (Test-Path -LiteralPath $Iscc)) {
    throw "未找到 Inno Setup 6 的 ISCC.exe。请先安装 Inno Setup 6，或设置环境变量 ISCC_EXE / 传入 -Iscc 路径。"
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

Write-Host "[1/3] 编译安装包（Inno Setup 6，版本 $Version）..."
if (-not $SkipCompile) {
    & $Iscc "/DAppVersion=$Version" "/DSourceDir=$DistDir" "/DOutputDir=$OutDir" "/DRepoRoot=$RepoRoot" (Join-Path $RepoRoot "installer\yumo.iss")
    if ($LASTEXITCODE -ne 0) { throw "ISCC 编译失败（exit $LASTEXITCODE）" }
}
if (-not (Test-Path -LiteralPath $InstallerExe)) { throw "未生成安装包：$InstallerExe" }

$ZipPath = Join-Path $OutDir "Yumo-$Version-portable-win32-x64.zip"
if (-not $SkipZip) {
    Write-Host "[2/3] 打包免安装版 zip..."
    $Staging = Join-Path $OutDir "Yumo-$Version-portable-win32-x64"
    if (Test-Path -LiteralPath $Staging) { Remove-Item -LiteralPath $Staging -Recurse -Force }
    Copy-Item -LiteralPath $DistDir -Destination $Staging -Recurse -Force
    # 大体积 exe 刚复制后可能被杀毒软件实时扫描短暂占用，重试压缩
    $zipped = $false
    $lastZipErr = $null
    for ($try = 1; $try -le 8; $try++) {
        try {
            if (Test-Path -LiteralPath $ZipPath) { Remove-Item -LiteralPath $ZipPath -Force -ErrorAction Stop }
            Compress-Archive -Path $Staging -DestinationPath $ZipPath -CompressionLevel Optimal -ErrorAction Stop
            $zipped = $true
            break
        } catch {
            $lastZipErr = $_
            Start-Sleep -Seconds 3
        }
    }
    if (-not $zipped) { throw "打包免安装 zip 失败：$($lastZipErr.Exception.Message)" }
    Remove-Item -LiteralPath $Staging -Recurse -Force
}

Write-Host "[3/3] 计算 SHA256..."
$Lines = @()
foreach ($f in @($InstallerExe, $ZipPath)) {
    if (Test-Path -LiteralPath $f) {
        $h = (Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLower()
        $Lines += "$h  $(Split-Path $f -Leaf)"
        Write-Host "$h  $f"
    }
}
$Lines | Set-Content -LiteralPath (Join-Path $OutDir "SHA256SUMS-$Version.txt") -Encoding ascii
Write-Host "完成：$OutDir"