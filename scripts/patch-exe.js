'use strict';
/**
 * 给构建产物写入羽墨自有图标与版本信息（不会携带任何第三方软件的身份信息）。
 * 用法：node scripts/patch-exe.js <exe路径> <ico路径>
 * 版本号统一来自 app/package.json，避免多处手动同步。
 */
const rcedit = require('rcedit');
const pkg = require('../app/package.json');

const [exePath, iconPath] = process.argv.slice(2);
if (!exePath || !iconPath) {
  console.error('usage: node scripts/patch-exe.js <exe> <icon>');
  process.exit(1);
}
const version = pkg.version;
const fileVersion = /^\d+\.\d+\.\d+$/.test(version) ? `${version}.0` : version;

const rceditOptions = {
  icon: iconPath,
  'version-string': {
    CompanyName: 'Yumo',
    FileDescription: '羽墨 Yumo - Markdown 编辑器',
    ProductName: '羽墨 Yumo',
    LegalCopyright: 'Copyright (c) 2026 Yufon',
    OriginalFilename: 'Yumo.exe',
    InternalName: 'Yumo',
  },
  'file-version': fileVersion,
  'product-version': version,
  'requested-execution-level': 'asInvoker',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  // 刚复制出来的 exe 可能被杀毒软件实时扫描短暂占用，重试几次（失败时 rcedit 不会改动目标文件）。
  let lastErr = null;
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    try {
      await rcedit(exePath, rceditOptions);
      console.log('[patch-exe] branded resources written:', exePath, 'version', version);
      return;
    } catch (err) {
      lastErr = err;
      console.warn(`[patch-exe] attempt ${attempt} failed: ${String(err && err.message || err).split('\n')[0]}`);
      if (attempt < 8) await sleep(2000);
    }
  }
  throw lastErr;
})().catch((err) => {
  console.error('[patch-exe] failed:', err);
  process.exit(1);
});