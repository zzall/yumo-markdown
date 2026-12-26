; 羽墨 Yumo — Windows 安装包（Inno Setup 6）
; 当前用户安装（HKCU，无需管理员权限），默认目录 %LOCALAPPDATA%\Programs\Yumo，用户可改目录；
; 安装版用户数据放在 %APPDATA%\Yumo\data（应用根据程序目录是否存在 portable 标记区分安装版 / 免安装版）。
; 只写羽墨自有的 HKCU 注册表键：不触碰 UserChoice，不静默修改系统默认打开方式。
;
; 编译：scripts\build-installer.ps1（先执行 scripts\build.ps1 生成 ..\dist）

#ifndef AppVersion
  #define AppVersion "1.0.2"
#endif
#ifndef SourceDir
  #define SourceDir "..\dist"
#endif
#ifndef OutputDir
  #define OutputDir "..\release"
#endif
#ifndef RepoRoot
  #define RepoRoot ".."
#endif
#define AppName "羽墨 Yumo"
#define AppPublisher "Yufon"
#define AppURL "https://github.com/zzall/yumo-markdown"
#define AppExeName "Yumo.exe"

[Setup]
AppId={{B7F3D2C1-6E4A-4C9B-9A1D-2F8E5C7B3A64}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}/issues
AppUpdatesURL={#AppURL}/releases
VersionInfoVersion={#AppVersion}.0
VersionInfoProductVersion={#AppVersion}
VersionInfoProductName={#AppName}
VersionInfoDescription={#AppName} 安装程序
VersionInfoCompany={#AppPublisher}
; 当前用户安装：无需管理员权限
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=
DefaultDirName={localappdata}\Programs\Yumo
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
DisableReadyPage=yes
; 记录用户的任务选择，升级安装时沿用上次是否勾选右键菜单
UsePreviousTasks=yes
; Electron 为 64 位，注册表与文件均按 64 位视图写入，与应用内 reg.exe 读写保持一致
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
RestartApplications=no
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
SourceDir={#SourceDir}
SetupIconFile={#RepoRoot}\app\assets\app.ico
OutputDir={#OutputDir}
OutputBaseFilename=Yumo-Setup-{#AppVersion}
UninstallDisplayName={#AppName}
UninstallDisplayIcon={app}\{#AppExeName}

[Languages]
Name: "chinesesimplified"; MessagesFile: "{#RepoRoot}\installer\ChineseSimplified.isl"

[Tasks]
Name: "contextmenu"; Description: "在 Markdown 文件的右键菜单中添加“用羽墨 Yumo 打开”"; GroupDescription: "资源管理器集成："
Name: "desktopicon"; Description: "创建桌面快捷方式"; GroupDescription: "附加任务："

[Files]
; 排除免安装版标记 portable 与任何 data 目录：安装版数据放 %APPDATA%\Yumo\data
Source: "*"; DestDir: "{app}"; Excludes: "portable,data,data\*"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\{#AppName}\{#AppName}"; Filename: "{app}\{#AppExeName}"; WorkingDir: "{app}"; Comment: "羽墨 Yumo — 本地优先的 Markdown 编辑器"
Name: "{userprograms}\{#AppName}\卸载 {#AppName}"; Filename: "{uninstallexe}"
Name: "{userdesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExeName}"; Description: "启动 {#AppName}"; Flags: nowait postinstall skipifsilent

[Registry]
; ---------- 右键菜单「用羽墨 Yumo 打开」（.md / .markdown，仅 HKCU 自有子键 YumoOpen） ----------
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.md\shell\YumoOpen"; ValueType: string; ValueName: ""; ValueData: "用羽墨 Yumo 打开"; Tasks: contextmenu
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.md\shell\YumoOpen"; ValueType: string; ValueName: "Icon"; ValueData: """{app}\{#AppExeName}"",0"; Tasks: contextmenu
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.md\shell\YumoOpen\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExeName}"" ""%1"""; Tasks: contextmenu
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.markdown\shell\YumoOpen"; ValueType: string; ValueName: ""; ValueData: "用羽墨 Yumo 打开"; Tasks: contextmenu
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.markdown\shell\YumoOpen"; ValueType: string; ValueName: "Icon"; ValueData: """{app}\{#AppExeName}"",0"; Tasks: contextmenu
Root: HKCU; Subkey: "Software\Classes\SystemFileAssociations\.markdown\shell\YumoOpen\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExeName}"" ""%1"""; Tasks: contextmenu

; ---------- 打开方式 / 文件关联登记（不写 UserChoice，由用户在「打开方式」里自己勾选“始终使用”） ----------
Root: HKCU; Subkey: "Software\Classes\Yumo.md"; ValueType: string; ValueName: ""; ValueData: "羽墨 Markdown 文档"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Yumo.md\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExeName}"",0"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Yumo.md\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExeName}"" ""%1"""; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Applications\Yumo.exe"; ValueType: string; ValueName: "FriendlyAppName"; ValueData: "羽墨 Yumo"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Applications\Yumo.exe\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExeName}"",0"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Applications\Yumo.exe\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExeName}"" ""%1"""; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Applications\Yumo.exe\SupportedTypes"; ValueType: string; ValueName: ".md"; ValueData: ""; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Applications\Yumo.exe\SupportedTypes"; ValueType: string; ValueName: ".markdown"; ValueData: ""; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\.md\OpenWithProgids"; ValueType: string; ValueName: "Yumo.md"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\.markdown\OpenWithProgids"; ValueType: string; ValueName: "Yumo.md"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Yumo\Capabilities"; ValueType: string; ValueName: "ApplicationName"; ValueData: "羽墨 Yumo"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Yumo\Capabilities"; ValueType: string; ValueName: "ApplicationDescription"; ValueData: "本地优先的 Markdown 编辑器"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Yumo\Capabilities"; ValueType: string; ValueName: "ApplicationIcon"; ValueData: """{app}\{#AppExeName}"",0"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Yumo\Capabilities\FileAssociations"; ValueType: string; ValueName: ".md"; ValueData: "Yumo.md"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Yumo\Capabilities\FileAssociations"; ValueType: string; ValueName: ".markdown"; ValueData: "Yumo.md"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\RegisteredApplications"; ValueType: string; ValueName: "Yumo"; ValueData: "Software\Yumo\Capabilities"; Flags: uninsdeletevalue

; ---------- 右键菜单启用状态（应用设置页启停开关读写同一个值；升级安装用它尊重用户上次选择） ----------
Root: HKCU; Subkey: "Software\Yumo\Integration"; ValueType: string; ValueName: "ContextMenu"; ValueData: "1"; Tasks: contextmenu
Root: HKCU; Subkey: "Software\Yumo\Integration"; ValueType: string; ValueName: "ContextMenu"; ValueData: "0"; Tasks: not contextmenu

[UninstallDelete]
; Electron/Chromium 运行时会往程序目录写 stderr 日志 debug.log（不在安装清单内），卸载时一并清掉，保证程序目录完整移除
Type: files; Name: "{app}\debug.log"

[Code]
procedure DeleteContextMenuKeys();
begin
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Classes\SystemFileAssociations\.md\shell\YumoOpen');
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Classes\SystemFileAssociations\.markdown\shell\YumoOpen');
end;

procedure WriteMenuFor(const Ext, Exe: String);
var
  Base: String;
begin
  Base := 'Software\Classes\SystemFileAssociations\' + Ext + '\shell\YumoOpen';
  RegWriteStringValue(HKCU, Base, '', '用羽墨 Yumo 打开');
  RegWriteStringValue(HKCU, Base, 'Icon', '"' + Exe + '",0');
  RegWriteStringValue(HKCU, Base + '\command', '', '"' + Exe + '" "%1"');
end;

procedure WriteContextMenuKeys();
var
  Exe: String;
begin
  Exe := ExpandConstant('{app}\{#AppExeName}');
  WriteMenuFor('.md', Exe);
  WriteMenuFor('.markdown', Exe);
end;

procedure DeleteYumoIntegration();
begin
  DeleteContextMenuKeys();
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Classes\Yumo.md');
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Classes\Applications\Yumo.exe');
  RegDeleteValue(HKCU, 'Software\Classes\.md\OpenWithProgids', 'Yumo.md');
  RegDeleteValue(HKCU, 'Software\Classes\.markdown\OpenWithProgids', 'Yumo.md');
  RegDeleteValue(HKCU, 'Software\RegisteredApplications', 'Yumo');
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Yumo\Capabilities');
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Yumo\Integration');
  RegDeleteKeyIfEmpty(HKCU, 'Software\Yumo');
end;

const
  UninstallKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{B7F3D2C1-6E4A-4C9B-9A1D-2F8E5C7B3A64}_is1';

var
  GContextMenuDesired: Boolean;
  GContextMenuDecided: Boolean;

// 上次安装时向导里记录的任务勾选（Inno 的 UsePreviousTasks 就是读这两个值）
function PriorTaskSelected(const TaskName: String): Boolean;
var
  Selected, Deselected: String;
begin
  Selected := '';
  Deselected := '';
  RegQueryStringValue(HKCU, UninstallKey, 'Inno Setup: Selected Tasks', Selected);
  RegQueryStringValue(HKCU, UninstallKey, 'Inno Setup: Deselected Tasks', Deselected);
  Result := (Pos(',' + TaskName + ',', ',' + Selected + ',') > 0)
    and (Pos(',' + TaskName + ',', ',' + Deselected + ',') = 0);
end;

// 右键菜单最终是否启用：
// - 全新安装：以安装向导的勾选为准；
// - 升级/覆盖安装：若本次向导里勾选与上次安装记录相比没被改动，则以上次实际启用状态（HKCU\Software\Yumo\Integration\ContextMenu，
//   安装器与设置页开关都会写它）为准，避免设置页里关掉的被升级强行恢复；若本次主动改了勾选，以本次勾选为准。
function ContextMenuDesired(): Boolean;
var
  TaskSel: Boolean;
  PrevMarker: String;
  HasPrev: Boolean;
begin
  TaskSel := WizardIsTaskSelected('contextmenu');
  HasPrev := RegValueExists(HKCU, UninstallKey, 'Inno Setup: Selected Tasks');
  PrevMarker := '';
  RegQueryStringValue(HKCU, 'Software\Yumo\Integration', 'ContextMenu', PrevMarker);
  if not HasPrev then
    Result := TaskSel
  else if TaskSel <> PriorTaskSelected('contextmenu') then
    Result := TaskSel
  else
    Result := PrevMarker = '1';
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssInstall then
  begin
    // 在本次 [Registry] 写入之前，读取上次启用状态与上次任务记录并做出决定
    GContextMenuDesired := ContextMenuDesired();
    GContextMenuDecided := True;
    if not GContextMenuDesired then
      DeleteContextMenuKeys();
  end
  else if CurStep = ssPostInstall then
  begin
    // [Registry] 的右键菜单项是按安装任务条件写入的；这里以 ContextMenuDesired() 的结论为准，
    // 统一把菜单键（指向本次安装目录）与启用标记落到正确状态。
    if GContextMenuDecided then
    begin
      if GContextMenuDesired then
      begin
        WriteContextMenuKeys();
        RegWriteStringValue(HKCU, 'Software\Yumo\Integration', 'ContextMenu', '1');
      end
      else
      begin
        DeleteContextMenuKeys();
        RegWriteStringValue(HKCU, 'Software\Yumo\Integration', 'ContextMenu', '0');
      end;
    end;
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
  begin
    // 只清理羽墨自有的右键菜单 / 关联登记键；%APPDATA%\Yumo\data 用户数据保留
    DeleteYumoIntegration();
  end;
end;