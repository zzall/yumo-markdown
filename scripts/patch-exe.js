'use strict';
/**
 * 给构建产物写入羽墨自有图标与版本信息（不会携带任何第三方软件的身份信息）。
 * 用法：node scripts/patch-exe.js <exe路径> <ico路径>
 */
const rcedit = require('rcedit');

const [exePath, iconPath] = process.argv.slice(2);
if (!exePath || !iconPath) {
  console.error('usage: node scripts/patch-exe.js <exe> <icon>');
  process.exit(1);
}

(async () => {
  await rcedit(exePath, {
    icon: iconPath,
    'version-string': {
      CompanyName: 'Yumo',
      FileDescription: '羽墨 Yumo - Markdown 编辑器',
      ProductName: '羽墨 Yumo',
      LegalCopyright: 'Copyright (c) 2026 Yufon',
      OriginalFilename: 'Yumo.exe',
      InternalName: 'Yumo',
    },
    'file-version': '1.0.0.0',
    'product-version': '1.0.0',
    'requested-execution-level': 'asInvoker',
  });
  console.log('[patch-exe] branded resources written:', exePath);
})().catch((err) => {
  console.error('[patch-exe] failed:', err);
  process.exit(1);
});