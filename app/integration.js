'use strict';
/**
 * 羽墨 Yumo — Windows 资源管理器集成
 *
 * 只读写羽墨自有的 HKCU 注册表键（右键菜单「用羽墨 Yumo 打开」与文件关联登记），
 * 不触碰 UserChoice，不强行改系统默认打开方式，也不碰其他程序写入的打开方式键。
 * 安装版 / 免安装版共用本模块：安装版由安装器写入关联登记，免安装版在用户开启时按当前 exe 路径写入。
 */
const { execFileSync, spawn } = require('child_process');

const EXTENSIONS = ['.md', '.markdown'];
const PROGID = 'Yumo.md';
const MENU_KEY_NAME = 'YumoOpen';
const MENU_LABEL = '用羽墨 Yumo 打开';
const APP_NAME = '羽墨 Yumo';
const STATE_KEY = 'HKCU\\Software\\Yumo\\Integration';
const STATE_VALUE = 'ContextMenu';
const CAPABILITIES_KEY = 'HKCU\\Software\\Yumo\\Capabilities';
const CLASSES_KEY = 'HKCU\\Software\\Classes';

let ctx = {
  platform: process.platform,
  exePath: '',
  portable: true,
};

function init(options) {
  ctx = { ...ctx, ...(options || {}) };
}

function isSupported() {
  return ctx.platform === 'win32' && Boolean(ctx.exePath);
}

/* ------------------------------ reg.exe 封装 ------------------------------ */

function reg(args) {
  try {
    const out = execFileSync('reg.exe', args, { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, out: out || '' };
  } catch (err) {
    return { ok: false, code: err.status, out: String((err.stdout || '') + (err.stderr || '')) };
  }
}

function regAdd(key, valueName, type, data) {
  const args = ['add', key];
  if (valueName === null) args.push('/ve');
  else args.push('/v', valueName);
  args.push('/t', type, '/d', data, '/f');
  return reg(args);
}

function regDelete(key, valueName) {
  const args = ['delete', key];
  if (valueName !== null) args.push('/v', valueName);
  args.push('/f');
  return reg(args);
}

function regQuery(key, valueName) {
  const args = ['query', key];
  if (valueName === null) args.push('/ve');
  else args.push('/v', valueName);
  return reg(args);
}

/* ------------------------------ 键位定义 ------------------------------ */

function menuKey(ext) {
  return `${CLASSES_KEY}\\SystemFileAssociations\\${ext}\\shell\\${MENU_KEY_NAME}`;
}

function exeName() {
  const base = String(ctx.exePath || '').split(/[\\/]/).pop() || 'Yumo.exe';
  return base;
}

function quotedExe() {
  return `"${ctx.exePath}"`;
}

/* ------------------------------ 右键菜单 ------------------------------ */

function writeMenuKey(ext) {
  const key = menuKey(ext);
  const a = regAdd(key, null, 'REG_SZ', MENU_LABEL);
  const b = regAdd(key, 'Icon', 'REG_SZ', `${quotedExe()},0`);
  const c = regAdd(`${key}\\command`, null, 'REG_SZ', `${quotedExe()} "%1"`);
  return a.ok && b.ok && c.ok;
}

function removeMenuKey(ext) {
  // 只删羽墨自有的 YumoOpen 子键，不碰同级其他程序的右键菜单项
  return regDelete(menuKey(ext), null).ok;
}

/* --------------------------- 文件关联 / 打开方式 --------------------------- */
/* 让「打开方式」列表出现羽墨并允许用户勾选“始终使用”；绝不写 UserChoice。 */

function writeAssociations() {
  const exe = quotedExe();
  const exeBase = exeName();
  let ok = true;

  // 1) Yumo.md ProgID
  ok = regAdd(`${CLASSES_KEY}\\${PROGID}`, null, 'REG_SZ', '羽墨 Markdown 文档').ok && ok;
  ok = regAdd(`${CLASSES_KEY}\\${PROGID}\\DefaultIcon`, null, 'REG_SZ', `${exe},0`).ok && ok;
  ok = regAdd(`${CLASSES_KEY}\\${PROGID}\\shell\\open\\command`, null, 'REG_SZ', `${exe} "%1"`).ok && ok;

  // 2) Applications\<exe>：让「打开方式」能列出羽墨
  const appKey = `${CLASSES_KEY}\\Applications\\${exeBase}`;
  ok = regAdd(appKey, 'FriendlyAppName', 'REG_SZ', APP_NAME).ok && ok;
  ok = regAdd(`${appKey}\\DefaultIcon`, null, 'REG_SZ', `${exe},0`).ok && ok;
  ok = regAdd(`${appKey}\\shell\\open\\command`, null, 'REG_SZ', `${exe} "%1"`).ok && ok;

  // 3) .md / .markdown 的 OpenWithProgids（只写羽墨自己的值）
  for (const ext of EXTENSIONS) {
    ok = regAdd(`${appKey}\\SupportedTypes`, ext, 'REG_SZ', '').ok && ok;
    ok = regAdd(`${CLASSES_KEY}\\${ext}\\OpenWithProgids`, PROGID, 'REG_SZ', '').ok && ok;
  }

  // 4) Capabilities + RegisteredApplications
  ok = regAdd(CAPABILITIES_KEY, 'ApplicationName', 'REG_SZ', APP_NAME).ok && ok;
  ok = regAdd(CAPABILITIES_KEY, 'ApplicationDescription', 'REG_SZ', '本地优先的 Markdown 编辑器').ok && ok;
  ok = regAdd(CAPABILITIES_KEY, 'ApplicationIcon', 'REG_SZ', `${exe},0`).ok && ok;
  for (const ext of EXTENSIONS) {
    ok = regAdd(`${CAPABILITIES_KEY}\\FileAssociations`, ext, 'REG_SZ', PROGID).ok && ok;
  }
  ok = regAdd('HKCU\\Software\\RegisteredApplications', 'Yumo', 'REG_SZ', 'Software\\Yumo\\Capabilities').ok && ok;

  return ok;
}

function removeAssociations() {
  const exeBase = exeName();
  // 只删羽墨自有的键 / 值
  regDelete(`${CLASSES_KEY}\\${PROGID}`, null);
  regDelete(`${CLASSES_KEY}\\Applications\\${exeBase}`, null);
  for (const ext of EXTENSIONS) {
    regDelete(`${CLASSES_KEY}\\${ext}\\OpenWithProgids`, PROGID);
  }
  regDelete(CAPABILITIES_KEY, null);
  regDelete('HKCU\\Software\\RegisteredApplications', 'Yumo');
}

/* ------------------------------ 启用状态记录 ------------------------------ */

function readMarker() {
  if (!ctx.platform || ctx.platform !== 'win32') return '';
  const r = regQuery(STATE_KEY, STATE_VALUE);
  if (!r.ok) return '';
  const m = r.out.match(new RegExp(`${STATE_VALUE}\\s+REG_SZ\\s+(\\S+)`));
  return m ? m[1].trim() : '';
}

function writeMarker(value) {
  regAdd(STATE_KEY, STATE_VALUE, 'REG_SZ', value);
}

/* ------------------------------ 通知资源管理器刷新 ------------------------------ */

function notifyShell() {
  if (ctx.platform !== 'win32') return;
  try {
    const script = "Add-Type -Namespace YumoShell -Name Native -MemberDefinition '[System.Runtime.InteropServices.DllImport(\"shell32.dll\")] public static extern void SHChangeNotify(int eventId, uint flags, System.IntPtr item1, System.IntPtr item2);'; [YumoShell.Native]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)";
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script], {
      detached: true, stdio: 'ignore', windowsHide: true,
    });
    child.unref();
  } catch (_) {}
}

/* ------------------------------ 对外接口 ------------------------------ */

function getStatus() {
  const supported = isSupported();
  const enabled = supported && readMarker() === '1';
  return {
    ok: true,
    supported,
    enabled,
    portable: Boolean(ctx.portable),
    exePath: ctx.exePath,
    label: MENU_LABEL,
    extensions: EXTENSIONS.slice(),
  };
}

/**
 * 启用 / 关闭右键菜单。
 * 启用：写入羽墨右键菜单键 + 关联登记（按当前 exe 路径）+ 状态记录 1。
 * 关闭：只删右键菜单键；免安装版一并清理它写入的关联键（安装版的关联登记归安装器管理，保留）。
 */
function setContextMenuEnabled(enabled) {
  if (!isSupported()) {
    return { ok: false, error: 'unsupported', ...getStatus() };
  }
  const want = Boolean(enabled);
  if (want) {
    let allOk = true;
    for (const ext of EXTENSIONS) allOk = writeMenuKey(ext) && allOk;
    if (!allOk) return { ok: false, error: '注册表写入失败', ...getStatus() };
    if (!writeAssociations()) return { ok: false, error: '注册表写入失败', ...getStatus() };
    writeMarker('1');
    notifyShell();
    return { ok: true, ...getStatus() };
  }
  for (const ext of EXTENSIONS) removeMenuKey(ext);
  if (ctx.portable) removeAssociations();
  writeMarker('0');
  notifyShell();
  return { ok: true, ...getStatus() };
}

/**
 * 启动时调用：若上次处于启用状态（含安装器勾选），按当前 exe 路径重写自有键，
 * 修复免安装版搬目录 / 程序升级后命令路径失效的问题。用户选过关闭（状态 0）则不动。
 */
function repairOnStartup() {
  if (!isSupported()) return;
  if (readMarker() !== '1') return;
  for (const ext of EXTENSIONS) writeMenuKey(ext);
  writeAssociations();
}

module.exports = {
  EXTENSIONS,
  PROGID,
  MENU_KEY_NAME,
  MENU_LABEL,
  init,
  getStatus,
  setContextMenuEnabled,
  repairOnStartup,
};