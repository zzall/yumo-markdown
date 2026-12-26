'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, screen, net } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const integration = require('./integration');

const APP_DIR = __dirname;
const ROOT_DIR = path.resolve(APP_DIR, '..', '..');
// 免安装版：程序目录旁有 portable 标记，数据放程序目录旁 data；安装版：数据放 %APPDATA%\Yumo\data。
// YUMO_DATA_DIR 仅用于自动化测试隔离数据目录。
const IS_PORTABLE = fs.existsSync(path.join(ROOT_DIR, 'portable'));
const DATA_DIR = process.env.YUMO_DATA_DIR
  ? path.resolve(process.env.YUMO_DATA_DIR)
  : (IS_PORTABLE ? path.join(ROOT_DIR, 'data') : path.join(app.getPath('appData'), 'Yumo', 'data'));
const TMP_DIR = path.join(DATA_DIR, 'tmp');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const CLOUD_CONFIG_FILE = path.join(DATA_DIR, 'cloud.json');
const CLOUD_CACHE_DIR = path.join(DATA_DIR, 'cloud-cache');
const CLOUD_CACHE_FILE = path.join(CLOUD_CACHE_DIR, 'cache.json');
const MAX_RECENT = 12;

for (const dir of [DATA_DIR, TMP_DIR, path.join(DATA_DIR, 'userData')]) {
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
}
app.setName('Yumo');
app.setPath('userData', path.join(DATA_DIR, 'userData'));
integration.init({ exePath: process.execPath, portable: IS_PORTABLE, platform: process.platform });
app.commandLine.appendSwitch('disable-http-cache');
if (process.argv.includes('--replica-log')) {
  app.commandLine.appendSwitch('remote-debugging-port', '9222');
  app.commandLine.appendSwitch('remote-debugging-address', '127.0.0.1');
  app.commandLine.appendSwitch('remote-allow-origins', '*');
}

const DEFAULT_SETTINGS = {
  theme: 'jade',
  sidebarOpen: true,
  sidebarTab: 'files',
  sidebarWidth: 300,
  lastFolder: null,
  recentFiles: [],
  recentFolders: [],
  alwaysOnTop: false,
  showStatusBar: true,
  viewMode: 'ir',
  zoom: 1,
  autosave: false,
  lineEnding: 'LF',
  defaultViewMode: 'ir',
  window: null,
};

const LEGACY_THEME_ALIASES = {
  'awesome-green': 'jade', github: 'paper', newsprint: 'news',
  night: 'dusk', pixyll: 'minimal', whitey: 'snow',
};

function readSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    const merged = { ...DEFAULT_SETTINGS, ...raw };
    if (LEGACY_THEME_ALIASES[merged.theme]) merged.theme = LEGACY_THEME_ALIASES[merged.theme];
    return merged;
  } catch (_) {
    return { ...DEFAULT_SETTINGS };
  }
}

function writeSettings(next) {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), 'utf8');
  } catch (err) {
    console.error('write settings failed', err);
  }
}

let settings = readSettings();
let serverPort = 0;
let mainServer = null;
const windows = new Set();

/* ======================================================================
   七牛云对象存储（云端 Markdown 文档）
   配置保存在 data/cloud.json（本机数据，不随开源代码分发）
   ====================================================================== */
const DEFAULT_CLOUD = {
  provider: 'qiniu',
  accessKey: '',
  secretKey: '',
  bucket: '',
  domain: '',
  prefix: 'yumo-cloud/',
  uploadHost: 'up-z2.qiniup.com',
  private: false,
};

function normalizeCloudPrefix(prefix) {
  let p = String(prefix || 'yumo-cloud/').trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!p) p = 'yumo-cloud/';
  if (!p.endsWith('/')) p += '/';
  return p;
}

function normalizeCloudDomain(domain) {
  let d = String(domain || '').trim().replace(/\/+$/, '');
  if (!d) return '';
  if (!/^https?:\/\//i.test(d)) d = 'https://' + d;
  return d;
}

function readCloudConfig() {
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(CLOUD_CONFIG_FILE, 'utf8')); } catch (_) {}
  const merged = { ...DEFAULT_CLOUD, ...raw };
  if (!merged.accessKey && process.env.QINIU_ACCESS_KEY) merged.accessKey = process.env.QINIU_ACCESS_KEY;
  if (!merged.secretKey && process.env.QINIU_SECRET_KEY) merged.secretKey = process.env.QINIU_SECRET_KEY;
  if (!merged.bucket && process.env.QINIU_BUCKET) merged.bucket = process.env.QINIU_BUCKET;
  if (!merged.domain && process.env.QINIU_DOMAIN) merged.domain = process.env.QINIU_DOMAIN;
  if (!raw.uploadHost && process.env.QINIU_UPLOAD_HOST) merged.uploadHost = process.env.QINIU_UPLOAD_HOST;
  merged.prefix = normalizeCloudPrefix(merged.prefix);
  merged.domain = normalizeCloudDomain(merged.domain);
  merged.uploadHost = String(merged.uploadHost || 'up-z2.qiniup.com').trim() || 'up-z2.qiniup.com';
  merged.private = Boolean(merged.private);
  merged.accessKey = String(merged.accessKey || '').trim();
  merged.secretKey = String(merged.secretKey || '').trim();
  merged.bucket = String(merged.bucket || '').trim();
  return merged;
}

function writeCloudConfig(cfg) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CLOUD_CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
}

function cloudConfigView() {
  const c = readCloudConfig();
  const configured = Boolean(c.accessKey && c.secretKey && c.bucket && c.domain);
  const ak = c.accessKey ? (c.accessKey.length > 10 ? c.accessKey.slice(0, 4) + '••••' + c.accessKey.slice(-4) : '••••') : '';
  return {
    configured,
    provider: 'qiniu',
    accessKeyMasked: ak,
    hasSecret: Boolean(c.secretKey),
    bucket: c.bucket,
    domain: c.domain,
    prefix: c.prefix,
    imagePrefix: c.prefix + 'images/',
    uploadHost: c.uploadHost,
    private: c.private,
  };
}

function cloudRequireConfig() {
  const c = readCloudConfig();
  if (!c.accessKey || !c.secretKey || !c.bucket || !c.domain) {
    const err = new Error('尚未配置七牛云，请先在「云端存储设置」中填写 AccessKey / SecretKey / 存储桶 / 域名');
    err.code = 'CLOUD_NOT_CONFIGURED';
    throw err;
  }
  return c;
}

function cloudNetworkUnavailable() {
  try { return typeof net.isOnline === 'function' && !net.isOnline(); } catch (_) { return false; }
}

/* ---------- 云端文档本地缓存（离线优先，联网自动同步） ---------- */
let cloudCacheState = null;

function cloudCacheLoad() {
  if (cloudCacheState) return cloudCacheState;
  cloudCacheState = { version: 1, docs: [] };
  try {
    const raw = JSON.parse(fs.readFileSync(CLOUD_CACHE_FILE, 'utf8'));
    if (raw && Array.isArray(raw.docs)) {
      cloudCacheState.docs = raw.docs.filter((d) => d && typeof d.key === 'string' && typeof d.bucket === 'string');
    }
  } catch (err) {
    if (err && err.code !== 'ENOENT') console.error('read cloud cache failed', err);
  }
  return cloudCacheState;
}

function cloudCacheSave() {
  try {
    fs.mkdirSync(CLOUD_CACHE_DIR, { recursive: true });
    const tmp = CLOUD_CACHE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(cloudCacheLoad()), 'utf8');
    fs.renameSync(tmp, CLOUD_CACHE_FILE);
  } catch (err) {
    console.error('write cloud cache failed', err);
  }
}

function cloudCacheFind(cfg, key) {
  return cloudCacheLoad().docs.find((d) => d.bucket === cfg.bucket && d.key === key) || null;
}

function cloudCachePut(cfg, key, patch) {
  const c = cloudCacheLoad();
  const i = c.docs.findIndex((d) => d.bucket === cfg.bucket && d.key === key);
  const prev = i >= 0 ? c.docs[i] : {
    bucket: cfg.bucket, key, name: key.startsWith(cfg.prefix) ? key.slice(cfg.prefix.length) : key,
    content: null, cached: false, pending: false, pendingCreate: false,
    hash: '', baseHash: '', size: 0, mtime: Date.now(), updatedAt: Date.now(),
  };
  const next = {
    ...prev, ...patch, bucket: cfg.bucket, key,
    name: key.startsWith(cfg.prefix) ? key.slice(cfg.prefix.length) : (prev.name || key),
  };
  if (i >= 0) c.docs[i] = next; else c.docs.push(next);
  cloudCacheSave();
  return next;
}

function cloudCacheRemove(cfg, key) {
  const c = cloudCacheLoad();
  const n = c.docs.length;
  c.docs = c.docs.filter((d) => !(d.bucket === cfg.bucket && d.key === key));
  if (c.docs.length !== n) cloudCacheSave();
}

function cloudCacheEntryForConfig(cfg, d) {
  return Boolean(d && d.bucket === cfg.bucket && d.key && d.key.startsWith(cfg.prefix) && /\.(md|markdown|mdown|mkd|txt)$/i.test(d.key));
}

function cloudCachePublicItem(d) {
  const pending = Boolean(d.pending);
  return {
    key: d.key,
    name: d.name || d.key,
    size: pending && typeof d.content === 'string' ? Buffer.byteLength(d.content, 'utf8') : Number(d.size) || 0,
    mtime: pending ? Number(d.updatedAt || d.mtime) || 0 : Number(d.mtime) || 0,
    hash: d.hash || '',
    pending,
    pendingCreate: Boolean(d.pendingCreate),
    cached: typeof d.content === 'string',
    updatedAt: Number(d.updatedAt) || 0,
  };
}

function cloudCacheItems(cfg) {
  return cloudCacheLoad().docs
    .filter((d) => cloudCacheEntryForConfig(cfg, d))
    .map(cloudCachePublicItem)
    .sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
}

function cloudCachePending(cfg) {
  return cloudCacheLoad().docs
    .filter((d) => cloudCacheEntryForConfig(cfg, d) && d.pending && typeof d.content === 'string')
    .sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
}

function cloudCacheApplyRemoteList(cfg, items) {
  const c = cloudCacheLoad();
  const remote = new Map(items.map((it) => [it.key, it]));
  c.docs = c.docs.filter((d) => {
    if (d.bucket !== cfg.bucket) return true;
    if (!d.key.startsWith(cfg.prefix)) return true;
    if (d.pending) return true;
    return remote.has(d.key);
  });
  for (const it of items) {
    const i = c.docs.findIndex((d) => d.bucket === cfg.bucket && d.key === it.key);
    const prev = i >= 0 ? c.docs[i] : null;
    const next = {
      ...(prev || {}),
      bucket: cfg.bucket,
      key: it.key,
      name: it.name || it.key.slice(cfg.prefix.length),
      size: Number(it.size) || 0,
      mtime: Number(it.mtime) || 0,
      hash: it.hash || (prev && prev.hash) || '',
      baseHash: (prev && prev.baseHash) || '',
      content: prev && typeof prev.content === 'string' ? prev.content : null,
      cached: Boolean(prev && typeof prev.content === 'string'),
      pending: Boolean(prev && prev.pending),
      pendingCreate: Boolean(prev && prev.pendingCreate),
      updatedAt: (prev && prev.updatedAt) || Number(it.mtime) || Date.now(),
    };
    if (next.pending && prev) {
      next.name = prev.name || next.name;
      next.size = prev.size;
      next.mtime = prev.mtime;
    } else if (next.cached && !next.baseHash && next.hash) {
      next.baseHash = next.hash;
    }
    if (i >= 0) c.docs[i] = next; else c.docs.push(next);
  }
  cloudCacheSave();
}

function cloudCacheMergedItems(cfg, remoteItems) {
  cloudCacheApplyRemoteList(cfg, remoteItems);
  const map = new Map();
  for (const it of remoteItems) {
    const cached = cloudCacheFind(cfg, it.key);
    map.set(it.key, { ...it, pending: false, pendingCreate: false, cached: Boolean(cached && cached.cached) });
  }
  for (const d of cloudCachePending(cfg)) map.set(d.key, cloudCachePublicItem(d));
  return Array.from(map.values()).sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
}

function cloudCacheStoreDownload(cfg, key, content) {
  const prev = cloudCacheFind(cfg, key);
  const now = Date.now();
  return cloudCachePut(cfg, key, {
    content: String(content ?? ''), cached: true, pending: false, pendingCreate: false,
    hash: prev ? prev.hash || '' : '', baseHash: prev ? prev.hash || '' : '',
    size: Buffer.byteLength(String(content ?? ''), 'utf8'),
    mtime: prev ? prev.mtime || now : now, updatedAt: now, lastError: '',
  });
}

function cloudCacheStorePending(cfg, key, content, errMsg) {
  const prev = cloudCacheFind(cfg, key);
  const now = Date.now();
  const text = String(content ?? '');
  return cloudCachePut(cfg, key, {
    content: text, cached: true, pending: true,
    pendingCreate: prev ? Boolean(prev.pendingCreate) : true,
    hash: prev ? prev.hash || '' : '',
    baseHash: prev ? (prev.baseHash || prev.hash || '') : '',
    size: Buffer.byteLength(text, 'utf8'), mtime: now, updatedAt: now,
    lastError: String(errMsg || ''),
  });
}

function cloudCacheStoreSynced(cfg, key, content, result) {
  const prev = cloudCacheFind(cfg, key) || {};
  const now = Date.now();
  const text = String(content ?? '');
  return cloudCachePut(cfg, key, {
    content: text, cached: true, pending: false, pendingCreate: false,
    hash: (result && result.hash) || prev.hash || '',
    baseHash: (result && result.hash) || prev.hash || '',
    size: Buffer.byteLength(text, 'utf8'), mtime: now, updatedAt: now, lastError: '',
  });
}

function cloudConflictKey(cfg, key, remoteMap) {
  const rel = key.slice(cfg.prefix.length);
  const extMatch = rel.match(/(\.[^./]+)$/);
  const ext = extMatch ? extMatch[1] : '.md';
  const stem = extMatch ? rel.slice(0, -ext.length) : rel;
  const d = new Date();
  const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}`;
  for (let i = 1; i < 1000; i += 1) {
    const name = `${stem} (本地冲突 ${stamp}${i > 1 ? '-' + i : ''})${ext}`;
    const k = cfg.prefix + name;
    if (!remoteMap.has(k) && !cloudCacheFind(cfg, k)) return k;
  }
  return cfg.prefix + `${stem} (本地冲突 ${Date.now()})${ext}`;
}

function qiniuUrlB64(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
}

function qiniuHmac(sk, data) {
  return crypto.createHmac('sha1', sk).update(data).digest();
}

function qboxAuthHeader(cfg, pathWithQuery) {
  const sign = qiniuUrlB64(qiniuHmac(cfg.secretKey, pathWithQuery + '\n'));
  return `QBox ${cfg.accessKey}:${sign}`;
}

const CLOUD_IMAGE_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
const CLOUD_IMAGE_EXT_FOR_MIME = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/bmp': '.bmp',
  'image/svg+xml': '.svg',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
};

function cloudAssertKey(cfg, key, kind = 'doc') {
  const k = String(key || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!k) throw new Error('云端文件名不能为空');
  if (k.split('/').some((seg) => seg === '..' || seg === '.')) throw new Error('非法云端文件路径');
  if (!k.startsWith(cfg.prefix)) throw new Error('云端文件必须位于前缀目录 ' + cfg.prefix + ' 下');
  if (kind === 'image') {
    if (!/\.(png|jpe?g|gif|webp|bmp|svg|ico)$/i.test(k)) throw new Error('仅支持 png / jpg / jpeg / gif / webp / bmp / svg / ico 图片');
  } else if (!/\.(md|markdown|mdown|mkd|txt)$/i.test(k)) {
    throw new Error('仅支持云端 Markdown / 文本文件');
  }
  return k;
}

function cloudPublicUrl(cfg, key, expiresSec) {
  const encoded = key.split('/').map((s) => encodeURIComponent(s)).join('/');
  const base = `${cfg.domain.replace(/\/+$/, '')}/${encoded}`;
  if (!cfg.private) return base;
  const e = Math.floor(Date.now() / 1000) + (Number(expiresSec) || 3600);
  const unsigned = `${base}?e=${e}`;
  const sign = qiniuUrlB64(qiniuHmac(cfg.secretKey, unsigned));
  return `${unsigned}&token=${cfg.accessKey}:${sign}`;
}

function httpsRequestText(urlStr, opts = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(urlStr); } catch (err) { reject(err); return; }
    const method = opts.method || 'GET';
    const headers = opts.headers || {};
    const body = opts.body || null;
    if (body && headers['Content-Length'] == null) headers['Content-Length'] = String(body.length);
    const req = https.request({
      protocol: u.protocol,
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + u.search,
      method,
      headers,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300, text, headers: res.headers });
      });
    });
    req.setTimeout(opts.timeout || 30000, () => req.destroy(new Error('请求七牛云超时')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function buildMultipart(fields, fileName, fileBuffer, mime) {
  const boundary = '----YumoMarkdown' + crypto.randomBytes(12).toString('hex');
  const parts = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`, 'utf8'));
  }
  parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName.replace(/"/g, '')}"\r\nContent-Type: ${mime}\r\n\r\n`, 'utf8'));
  parts.push(fileBuffer);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'));
  return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}

async function cloudList(cfgArg, opts = {}) {
  const cfg = cfgArg || cloudRequireConfig();
  const limit = Math.min(1000, Math.max(1, Number(opts.limit) || 1000));
  const items = [];
  let marker = '';
  let guard = 0;
  do {
    const qs = new URLSearchParams({
      bucket: cfg.bucket,
      prefix: cfg.prefix,
      marker,
      limit: String(limit),
      delimiter: '',
    }).toString();
    const pathWithQuery = '/list?' + qs;
    const res = await httpsRequestText('https://rsf.qbox.me' + pathWithQuery, {
      headers: { Authorization: qboxAuthHeader(cfg, pathWithQuery) },
    });
    const text = res.text;
    let data;
    try { data = JSON.parse(text); } catch (_) { throw new Error('七牛云列表返回异常：' + text.slice(0, 160)); }
    if (!res.ok) throw new Error('七牛云列表失败：' + (data.error || res.status));
    for (const it of data.items || []) {
      if (it.key && /\.(md|markdown|mdown|mkd|txt)$/i.test(it.key)) items.push(it);
    }
    marker = data.marker || '';
    guard += 1;
  } while (marker && guard < 20);
  const mapped = items.map((it) => ({
    key: it.key,
    name: it.key.slice(cfg.prefix.length) || it.key,
    size: Number(it.fsize) || 0,
    mtime: it.putTime ? Math.floor(it.putTime / 10000) : 0,
    hash: it.hash || '',
    url: cloudPublicUrl(cfg, it.key),
  })).sort((a, b) => b.mtime - a.mtime);
  return { ok: true, items: mapped, prefix: cfg.prefix, bucket: cfg.bucket, domain: cfg.domain };
}

async function cloudUpload(cfgArg, keyArg, content, opts = {}) {
  const cfg = cfgArg || cloudRequireConfig();
  const kind = opts.kind === 'image' ? 'image' : 'doc';
  const key = cloudAssertKey(cfg, keyArg, kind);
  const data = Buffer.isBuffer(content) ? content : Buffer.from(String(content ?? ''), 'utf8');
  const mime = opts.mime || (kind === 'image' ? (CLOUD_IMAGE_MIME[path.extname(key).toLowerCase()] || 'application/octet-stream') : 'text/markdown; charset=utf-8');
  const policy = {
    scope: `${cfg.bucket}:${key}`,
    deadline: Math.floor(Date.now() / 1000) + 3600,
    insertOnly: 0,
  };
  const encodedPolicy = qiniuUrlB64(Buffer.from(JSON.stringify(policy), 'utf8'));
  const sign = qiniuUrlB64(qiniuHmac(cfg.secretKey, encodedPolicy));
  const token = `${cfg.accessKey}:${sign}:${encodedPolicy}`;
  let hosts = [cfg.uploadHost || 'up-z2.qiniup.com'];
  let lastErr = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    const host = hosts[hosts.length - 1];
    const mp = buildMultipart({ token, key, mimeType: mime }, key.split('/').pop(), data, mime);
    let res, text = '';
    try {
      res = await httpsRequestText(`https://${host}/`, {
        method: 'POST',
        headers: { 'Content-Type': mp.contentType, 'Content-Length': String(mp.body.length) },
        body: mp.body,
        timeout: 60000,
      });
      text = res.text;
    } catch (err) {
      lastErr = String(err && err.message || err);
      break; // 断网 / 超时重试同一地址没有意义，交给本地缓存和后续自动同步
    }
    let dataJson = {};
    try { dataJson = JSON.parse(text); } catch (_) {}
    if (res.ok && !dataJson.error) {
      return {
        ok: true, key, hash: dataJson.hash || '', size: data.length, mime,
        url: cloudPublicUrl(cfg, key, kind === 'image' ? 30 * 24 * 3600 : 3600),
      };
    }
    lastErr = dataJson.error || `HTTP ${res.status} ${text.slice(0, 160)}`;
    const m = String(lastErr).match(/use\s+(up-[a-z0-9]+\.qiniup\.com)/i);
    if (m && !hosts.includes(m[1])) { hosts.push(m[1]); continue; }
    if (/incorrect region/i.test(String(lastErr))) {
      for (const h of ['up.qiniup.com', 'up-z2.qiniup.com', 'up-z0.qiniup.com', 'up-z1.qiniup.com', 'up-na0.qiniup.com', 'up-as0.qiniup.com']) {
        if (!hosts.includes(h)) { hosts.push(h); break; }
      }
      continue;
    }
    break;
  }
  throw new Error('七牛云上传失败：' + (lastErr || '未知错误'));
}

function pad2(n) { return String(n).padStart(2, '0'); }

function cloudImageKey(cfg, fileName, ext) {
  const now = new Date();
  const rawStem = String(fileName || '').replace(/\\/g, '/').split('/').pop().replace(/\.[^.]+$/, '');
  let stem = rawStem.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/\s+/g, '-').replace(/^-+|-+$/g, '');
  stem = Array.from(stem).slice(0, 40).join('') || 'image';
  const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
  const rand = crypto.randomBytes(3).toString('hex');
  return `${cfg.prefix}images/${now.getFullYear()}/${pad2(now.getMonth() + 1)}/${stem}-${stamp}-${rand}${ext}`;
}

async function cloudUploadImage(cfgArg, opts = {}) {
  const cfg = cfgArg || cloudRequireConfig();
  let data;
  let fileName = String(opts.name || '').trim();
  if (opts.filePath) {
    const fp = path.resolve(String(opts.filePath));
    const stat = fs.statSync(fp);
    if (!stat.isFile()) throw new Error('图片路径不是文件');
    data = fs.readFileSync(fp);
    fileName = path.basename(fp);
  } else if (opts.buffer) {
    data = Buffer.isBuffer(opts.buffer) ? opts.buffer : Buffer.from(opts.buffer);
    if (!fileName) fileName = 'clipboard' + (CLOUD_IMAGE_EXT_FOR_MIME[String(opts.mime || '').toLowerCase()] || '.png');
  } else {
    throw new Error('缺少图片数据');
  }
  if (!data || !data.length) throw new Error('图片文件为空');
  if (data.length > 50 * 1024 * 1024) throw new Error('单张图片不能超过 50MB');
  let ext = path.extname(fileName).toLowerCase();
  if (!CLOUD_IMAGE_MIME[ext]) {
    const fromMime = CLOUD_IMAGE_EXT_FOR_MIME[String(opts.mime || '').toLowerCase()];
    if (fromMime) { ext = fromMime; if (!path.extname(fileName)) fileName += ext; }
  }
  if (!ext || !CLOUD_IMAGE_MIME[ext]) throw new Error('仅支持 png / jpg / jpeg / gif / webp / bmp / svg / ico 图片');
  const mime = CLOUD_IMAGE_MIME[ext];
  const key = cloudImageKey(cfg, fileName, ext);
  const result = await cloudUpload(cfg, key, data, { kind: 'image', mime });
  return { ...result, name: fileName, ext };
}

async function cloudDownload(cfgArg, keyArg) {
  const cfg = cfgArg || cloudRequireConfig();
  const key = cloudAssertKey(cfg, keyArg);
  const url = cloudPublicUrl(cfg, key);
  let res;
  try { res = await httpsRequestText(url, { timeout: 30000 }); }
  catch (err) { throw new Error('下载云端文件失败：' + (err.message || err)); }
  if (!res.ok) throw new Error(`下载云端文件失败：HTTP ${res.status}`);
  const content = res.text;
  return { ok: true, key, name: key.slice(cfg.prefix.length), content, size: Buffer.byteLength(content, 'utf8'), url };
}

async function cloudDelete(cfgArg, keyArg) {
  const cfg = cfgArg || cloudRequireConfig();
  const keyKind = /\.(png|jpe?g|gif|webp|bmp|svg|ico)$/i.test(String(keyArg || '')) ? 'image' : 'doc';
  const key = cloudAssertKey(cfg, keyArg, keyKind);
  const entry = qiniuUrlB64(Buffer.from(`${cfg.bucket}:${key}`, 'utf8'));
  const pathWithQuery = `/delete/${entry}`;
  const res = await httpsRequestText('https://rs.qiniu.com' + pathWithQuery, {
    method: 'POST',
    headers: { Authorization: qboxAuthHeader(cfg, pathWithQuery), 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 30000,
  });
  const text = res.text;
  let dataJson = {};
  try { dataJson = JSON.parse(text); } catch (_) {}
  if (!res.ok) throw new Error('删除云端文件失败：' + (dataJson.error || text.slice(0, 160) || res.status));
  return { ok: true, key };
}

/* ---------- 云端文档自动同步（同一时间只允许一个写操作，避免保存与同步互相覆盖） ---------- */
let cloudWriteChain = Promise.resolve();
function withCloudWriteLock(fn) {
  const run = cloudWriteChain.then(fn, fn);
  cloudWriteChain = run.then(() => {}, () => {});
  return run;
}

async function cloudSyncPendingNow(cfg) {
  const pending = cloudCachePending(cfg);
  if (!pending.length) return { ok: true, synced: [], pending: 0 };
  if (cloudNetworkUnavailable()) return { ok: false, offline: true, error: '当前处于离线状态', synced: [], pending: pending.length };
  let list;
  try {
    list = await cloudList(cfg);
  } catch (err) {
    return { ok: false, offline: true, error: String(err && err.message || err), synced: [], pending: pending.length };
  }
  const remoteMap = new Map((list.items || []).map((it) => [it.key, it]));
  const synced = [];
  let remaining = pending.length;
  let lastErr = '';
  for (const entry of pending) {
    const remote = remoteMap.get(entry.key);
    // 云端在离线期间被其他设备改过（或离线新建的文档撞名）：不覆盖远端，改存本地冲突副本。
    const conflict = Boolean(remote) && (entry.pendingCreate || (remote.hash && entry.baseHash && remote.hash !== entry.baseHash));
    const targetKey = conflict ? cloudConflictKey(cfg, entry.key, remoteMap) : entry.key;
    try {
      const r = await cloudUpload(cfg, targetKey, entry.content || '');
      if (targetKey !== entry.key) cloudCacheRemove(cfg, entry.key);
      cloudCacheStoreSynced(cfg, targetKey, entry.content || '', r);
      const now = Date.now();
      remoteMap.set(targetKey, {
        key: targetKey, name: targetKey.slice(cfg.prefix.length), hash: r.hash || '',
        size: Buffer.byteLength(entry.content || '', 'utf8'), mtime: now,
      });
      synced.push({ oldKey: entry.key, key: targetKey, name: targetKey.slice(cfg.prefix.length), conflict: Boolean(conflict) });
      remaining -= 1;
    } catch (err) {
      lastErr = String(err && err.message || err);
      break;
    }
  }
  return { ok: remaining === 0, offline: remaining > 0, synced, pending: remaining, error: lastErr || undefined };
}

function getArgFile() {
  const args = process.argv.slice(1);
  for (const a of args) {
    if (!a || a.startsWith('-')) continue;
    if (a === APP_DIR || a === ROOT_DIR || a.endsWith('resources\\app')) continue;
    try {
      if (fs.existsSync(a) && fs.statSync(a).isFile()) return path.resolve(a);
    } catch (_) {}
  }
  return null;
}

function getTestBounds() {
  const arg = process.argv.find((a) => a.startsWith('--test-bounds='));
  if (!arg) return null;
  const p = arg.slice('--test-bounds='.length).split(',').map(Number);
  if (p.length === 4 && p.every((n) => Number.isFinite(n)) && p[2] >= 700 && p[3] >= 450) {
    return { x: p[0], y: p[1], width: p[2], height: p[3] };
  }
  return null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function readRequestBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(''));
  });
}

async function handleTestRequest(req, res, u) {
  try {
    const body = await readRequestBody(req);
    const win = [...windows].find((w) => !w.isDestroyed());
    if (!win) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'no window' })); return; }
    if (u.pathname === '/__test/eval') {
      let result;
      try { result = await win.webContents.executeJavaScript(body, true); }
      catch (err) { result = { __error: String(err && err.stack || err) }; }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, result }));
      return;
    }
    if (u.pathname === '/__test/shot') {
      let opts = {};
      try { opts = JSON.parse(body || '{}'); } catch (_) {}
      const img = await win.webContents.capturePage();
      const out = opts.path || path.join(TMP_DIR, `shot-${Date.now()}.png`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, img.toPNG());
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, path: out, size: img.getSize() }));
      return;
    }
    if (u.pathname === '/__test/bounds') {
      const b = win.getBounds();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, bounds: b, title: win.getTitle() }));
      return;
    }
    if (u.pathname === '/__test/quit') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      win._allowClose = true;
      setTimeout(() => app.quit(), 100);
      return;
    }
  } catch (err) {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: String(err && err.stack || err) }));
  }
}

function startServer() {
  return new Promise((resolve) => {
    mainServer = http.createServer((req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (process.argv.includes('--replica-log') && u.pathname.startsWith('/__test/')) {
          handleTestRequest(req, res, u);
          return;
        }
        if (u.pathname === '/local-file') {
          const p = u.searchParams.get('path') || '';
          let fp = path.resolve(p);
          if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
            res.writeHead(404); res.end('Not found'); return;
          }
          const mime = MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream';
          res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
          fs.createReadStream(fp).pipe(res);
          return;
        }
        let rel = decodeURIComponent(u.pathname);
        if (rel === '/') rel = '/renderer/index.html';
        const fp = path.normalize(path.join(APP_DIR, rel));
        if (!fp.startsWith(APP_DIR) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not found: ' + rel);
          return;
        }
        const mime = MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
        fs.createReadStream(fp).pipe(res);
      } catch (err) {
        res.writeHead(500); res.end(String(err));
      }
    });
    // Chromium blocks some random ports (ERR_UNSAFE_PORT, e.g. 6566). Pick from a
    // safe high range and retry on conflict so the local static server always loads.
    let attempt = 0;
    const listenLoop = () => {
      const candidate = 21000 + Math.floor(Math.random() * 8000);
      const onError = (err) => {
        mainServer.removeListener('listening', onListening);
        if (err && err.code === 'EADDRINUSE' && attempt < 30) { attempt += 1; listenLoop(); return; }
        serverPort = 0;
        resolve(0);
      };
      const onListening = () => {
        mainServer.removeListener('error', onError);
        serverPort = mainServer.address().port;
        resolve(serverPort);
      };
      mainServer.once('error', onError);
      mainServer.once('listening', onListening);
      mainServer.listen(candidate, '127.0.0.1');
    };
    listenLoop();
  });
}

function getWindowFromEvent(event) {
  return BrowserWindow.fromWebContents(event.sender);
}

function getBoundsForNewWindow() {
  const test = getTestBounds();
  if (test) return test;
  const saved = settings.window;
  if (saved && Number.isFinite(saved.width) && Number.isFinite(saved.height)) {
    const displays = screen.getAllDisplays();
    const visible = displays.some((d) => {
      const b = d.workArea;
      return saved.x < b.x + b.width - 100 && saved.x + saved.width > b.x + 100
        && saved.y < b.y + b.height - 60 && saved.y + saved.height > b.y + 60;
    });
    if (visible) return saved;
  }
  const wa = screen.getPrimaryDisplay().workArea;
  const width = Math.min(1280, wa.width - 80);
  const height = Math.min(820, wa.height - 80);
  return { x: Math.round(wa.x + (wa.width - width) / 2), y: Math.round(wa.y + (wa.height - height) / 2), width, height };
}

function createWindow(filePath = null) {
  const bounds = getBoundsForNewWindow();
  const testBounds = getTestBounds();
  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 720,
    minHeight: 480,
    frame: false,
    show: false,
    backgroundColor: '#ffffff',
    icon: path.join(APP_DIR, 'assets', 'app.ico'),
    title: 'Yumo',
    webPreferences: {
      preload: path.join(APP_DIR, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true,
      backgroundThrottling: false,
    },
  });
  windows.add(win);
  win._allowClose = false;
  win._testBounds = Boolean(testBounds);
  if (process.argv.includes('--replica-log')) {
    const logFile = path.join(DATA_DIR, 'console.log');
    const log = (tag, msg) => { try { fs.appendFileSync(logFile, `[${new Date().toISOString()}] [${tag}] ${msg}\n`); } catch (_) {} };
    win.webContents.on('console-message', (_e, level, message, line, sourceId) => log('console' + level, `${message} (${sourceId}:${line})`));
    win.webContents.on('did-fail-load', (_e, code, desc, url) => log('fail-load', `${code} ${desc} ${url}`));
    win.webContents.on('did-finish-load', () => log('load', 'did-finish-load'));
    win.webContents.on('dom-ready', () => log('dom', 'dom-ready'));
    win.webContents.on('render-process-gone', (_e, details) => log('gone', JSON.stringify(details)));
    win.webContents.on('unresponsive', () => log('unresponsive', 'renderer unresponsive'));
    win.webContents.on('did-create-window', (w) => log('new-window', 'created'));
  }
  if (settings.alwaysOnTop && !testBounds) win.setAlwaysOnTop(true);

  if (!testBounds && settings.window && settings.window.maximized) {
    win.maximize();
  }

  win.once('ready-to-show', () => {
    win.show();
    if (!testBounds) win.focus();
  });

  win.on('maximize', () => win.webContents.send('yumo:window-maximized', true));
  win.on('unmaximize', () => win.webContents.send('yumo:window-maximized', false));

  let boundsTimer = null;
  const rememberBounds = () => {
    if (win._testBounds || win.isDestroyed()) return;
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(() => {
      if (win.isDestroyed()) return;
      settings.window = { ...win.getNormalBounds(), maximized: win.isMaximized() };
      writeSettings(settings);
    }, 250);
  };
  win.on('resize', rememberBounds);
  win.on('move', rememberBounds);
  win.on('maximize', rememberBounds);
  win.on('unmaximize', rememberBounds);

  win.on('close', (e) => {
    if (!win._allowClose) {
      e.preventDefault();
      win.webContents.send('yumo:close-request');
    }
  });
  win.on('closed', () => {
    windows.delete(win);
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`http://127.0.0.1:${serverPort}/`)) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  const query = new URLSearchParams();
  if (filePath) query.set('file', filePath);
  if (testBounds) query.set('testbounds', '1');
  win.loadURL(`http://127.0.0.1:${serverPort}/renderer/index.html${query.toString() ? '?' + query.toString() : ''}`);
  return win;
}

function decodeText(buf) {
  let text = buf.toString('utf8');
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  if (text.includes('\uFFFD')) {
    try {
      const gbk = new TextDecoder('gb18030').decode(buf);
      if (!gbk.includes('\uFFFD')) return { text: gbk, encoding: 'GB18030' };
    } catch (_) {}
  }
  return { text, encoding: 'UTF-8' };
}

function pushRecentFile(fp) {
  if (!fp) return;
  settings.recentFiles = [fp, ...settings.recentFiles.filter((x) => x !== fp)].slice(0, MAX_RECENT);
  writeSettings(settings);
}

function pushRecentFolder(fp) {
  if (!fp) return;
  settings.recentFolders = [fp, ...settings.recentFolders.filter((x) => x !== fp)].slice(0, MAX_RECENT);
  writeSettings(settings);
}

function listDirectory(dirPath) {
  const items = fs.readdirSync(dirPath, { withFileTypes: true });
  const dirs = [];
  const files = [];
  for (const it of items) {
    if (it.name.startsWith('.') && it.name !== '.github') continue;
    if (['node_modules', '$RECYCLE.BIN', 'System Volume Information'].includes(it.name)) continue;
    const full = path.join(dirPath, it.name);
    if (it.isDirectory()) {
      dirs.push({ name: it.name, path: full, isDir: true, hasChildren: true });
    } else if (it.isFile() && /\.(md|markdown|mdown|mkd|txt|text|tex)$/i.test(it.name)) {
      files.push({ name: it.name, path: full, isDir: false });
    }
  }
  const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
  dirs.sort((a, b) => collator.compare(a.name, b.name));
  files.sort((a, b) => collator.compare(a.name, b.name));
  return [...dirs, ...files];
}

function registerIpc() {
  const h = (name, fn) => ipcMain.handle('yumo:' + name, async (event, ...args) => fn(event, ...args));

  h('boot', () => ({
    port: serverPort,
    version: '1.0.2',
    product: 'Yumo',
    settings,
    argFile: getArgFile(),
    platform: process.platform,
    portable: IS_PORTABLE,
    dataDir: DATA_DIR,
    integration: integration.getStatus(),
  }));

  h('integration:get', () => integration.getStatus());
  h('integration:setContextMenu', (_e, enabled) => integration.setContextMenuEnabled(Boolean(enabled)));

  h('settings:get', () => settings);
  h('settings:set', (_e, patch) => {
    settings = { ...settings, ...patch };
    writeSettings(settings);
    return settings;
  });
  h('settings:pushRecentFile', (_e, fp) => { pushRecentFile(fp); return settings; });
  h('settings:pushRecentFolder', (_e, fp) => { pushRecentFolder(fp); return settings; });

  h('cloud:getConfig', () => cloudConfigView());
  h('cloud:setConfig', (_e, patch) => {
    const old = readCloudConfig();
    const next = { ...old };
    if (patch && typeof patch === 'object') {
      if (typeof patch.accessKey === 'string' && patch.accessKey.trim() && !patch.accessKey.includes('••')) next.accessKey = patch.accessKey.trim();
      if (typeof patch.secretKey === 'string' && patch.secretKey.trim() && !patch.secretKey.includes('••')) next.secretKey = patch.secretKey.trim();
      if (typeof patch.bucket === 'string') next.bucket = patch.bucket.trim();
      if (typeof patch.domain === 'string') next.domain = normalizeCloudDomain(patch.domain);
      if (typeof patch.prefix === 'string') next.prefix = normalizeCloudPrefix(patch.prefix);
      if (typeof patch.uploadHost === 'string' && patch.uploadHost.trim()) next.uploadHost = patch.uploadHost.trim();
      if (typeof patch.private === 'boolean') next.private = patch.private;
    }
    writeCloudConfig(next);
    return cloudConfigView();
  });
  h('cloud:test', async () => {
    try {
      const r = await cloudList(null, { limit: 1 });
      return { ok: true, bucket: r.bucket, prefix: r.prefix, imagePrefix: r.prefix + 'images/', count: r.items.length };
    } catch (err) { return { ok: false, error: String(err.message || err) }; }
  });
  h('cloud:list', async () => {
    try {
      const cfg = cloudRequireConfig();
      const offlineBase = { prefix: cfg.prefix, bucket: cfg.bucket, domain: cfg.domain, offline: true };
      if (cloudNetworkUnavailable()) {
        return { ...offlineBase, ok: false, error: '当前处于离线状态', items: cloudCacheItems(cfg) };
      }
      try {
        const r = await cloudList(cfg);
        return { ...r, ok: true, offline: false, items: cloudCacheMergedItems(cfg, r.items || []) };
      } catch (err) {
        return { ...offlineBase, ok: false, error: String(err && err.message || err), items: cloudCacheItems(cfg) };
      }
    } catch (err) {
      return { ok: false, error: String(err && err.message || err), items: [] };
    }
  });
  h('cloud:upload', async (_e, { key, content }) => {
    try {
      const cfg = cloudRequireConfig();
      const k = cloudAssertKey(cfg, key, 'doc');
      const text = String(content ?? '');
      return await withCloudWriteLock(async () => {
        if (cloudNetworkUnavailable()) {
          cloudCacheStorePending(cfg, k, text, '当前处于离线状态');
          return { ok: true, pending: true, cached: true, key: k, error: '当前处于离线状态' };
        }
        try {
          const r = await cloudUpload(cfg, k, text);
          cloudCacheStoreSynced(cfg, k, text, r);
          return { ...r, synced: true, pending: false };
        } catch (err) {
          const msg = String(err && err.message || err);
          cloudCacheStorePending(cfg, k, text, msg);
          return { ok: true, pending: true, cached: true, key: k, error: msg };
        }
      });
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  });
  h('cloud:uploadImage', async (_e, { filePath }) => {
    try { return await cloudUploadImage(null, { filePath }); }
    catch (err) { return { ok: false, error: String(err.message || err) }; }
  });
  h('cloud:uploadImageData', async (_e, { base64, name, mime }) => {
    try {
      const raw = String(base64 || '').replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(raw, 'base64');
      return await cloudUploadImage(null, { buffer, name, mime });
    } catch (err) { return { ok: false, error: String(err.message || err) }; }
  });
  h('cloud:download', async (_e, { key }) => {
    try {
      const cfg = cloudRequireConfig();
      const k = cloudAssertKey(cfg, key);
      const cached = cloudCacheFind(cfg, k);
      const cachedText = cached && typeof cached.content === 'string' ? cached.content : null;
      const cachedResult = (extra = {}) => ({
        ok: true, key: k, name: k.slice(cfg.prefix.length), content: cachedText,
        size: Buffer.byteLength(cachedText, 'utf8'), cached: true, pending: Boolean(cached && cached.pending), ...extra,
      });
      if (cached && cached.pending && cachedText != null) return cachedResult({ pending: true });
      if (cloudNetworkUnavailable()) {
        if (cachedText != null) return cachedResult({ offline: true });
        return { ok: false, offline: true, error: '当前处于离线状态，且这篇文档还没有本地缓存。请联网后再打开一次。' };
      }
      try {
        const r = await cloudDownload(cfg, k);
        cloudCacheStoreDownload(cfg, k, r.content);
        return { ...r, cached: false, pending: false };
      } catch (err) {
        if (cachedText != null) return cachedResult({ offline: true, error: String(err && err.message || err) });
        const msg = String(err && err.message || err);
        return {
          ok: false, offline: true,
          error: /HTTP 404/.test(msg) ? '云端文件不存在（可能已被删除）。' : '当前无法连接七牛云，且这篇文档还没有本地缓存。联网后再打开一次即可。',
        };
      }
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  });
  h('cloud:delete', async (_e, { key }) => {
    try {
      const cfg = cloudRequireConfig();
      const k = cloudAssertKey(cfg, key, 'doc');
      return await withCloudWriteLock(async () => {
        const cached = cloudCacheFind(cfg, k);
        const canLocalDelete = Boolean(cached && cached.pending && cached.pendingCreate);
        if (!cloudNetworkUnavailable()) {
          try {
            const r = await cloudDelete(cfg, k);
            cloudCacheRemove(cfg, k);
            return r;
          } catch (err) {
            if (canLocalDelete) { cloudCacheRemove(cfg, k); return { ok: true, key: k, localOnly: true }; }
            throw err;
          }
        }
        if (canLocalDelete) { cloudCacheRemove(cfg, k); return { ok: true, key: k, localOnly: true }; }
        throw new Error('当前处于离线状态，无法删除云端文件；请联网后重试');
      });
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  });
  h('cloud:syncPending', async () => {
    try {
      const cfg = cloudRequireConfig();
      return await withCloudWriteLock(() => cloudSyncPendingNow(cfg));
    } catch (err) {
      return { ok: false, error: String(err && err.message || err), synced: [], pending: 0 };
    }
  });

  h('window:minimize', (e) => { const w = getWindowFromEvent(e); if (w) w.minimize(); });
  h('window:toggleMaximize', (e) => {
    const w = getWindowFromEvent(e);
    if (!w) return false;
    if (w.isMaximized()) w.unmaximize(); else w.maximize();
    return w.isMaximized();
  });
  h('window:isMaximized', (e) => { const w = getWindowFromEvent(e); return w ? w.isMaximized() : false; });
  h('window:close', (e) => { const w = getWindowFromEvent(e); if (w) { w._allowClose = true; w.close(); } });
  h('window:forceClose', (e) => { const w = getWindowFromEvent(e); if (w) { w._allowClose = true; w.close(); } });
  h('window:setTitle', (e, title) => { const w = getWindowFromEvent(e); if (w) w.setTitle(title || 'Yumo'); });
  h('window:setAlwaysOnTop', (e, flag) => { const w = getWindowFromEvent(e); if (w) w.setAlwaysOnTop(Boolean(flag)); });
  h('window:toggleFullScreen', (e) => { const w = getWindowFromEvent(e); if (w) w.setFullScreen(!w.isFullScreen()); });
  h('window:zoom', (e, action) => {
    const w = getWindowFromEvent(e);
    if (!w) return 1;
    const wc = w.webContents;
    let z = wc.getZoomFactor();
    if (action === 'in') z = Math.min(3, z + 0.1);
    else if (action === 'out') z = Math.max(0.5, z - 0.1);
    else z = 1;
    wc.setZoomFactor(z);
    return z;
  });
  h('window:openDevTools', (e) => {
    const w = getWindowFromEvent(e);
    if (w) w.webContents.openDevTools({ mode: 'detach' });
    return true;
  });
  h('window:new', (_e, filePath) => { createWindow(filePath || null); return true; });

  h('dialog:openFile', async (e) => {
    const w = getWindowFromEvent(e);
    const r = await dialog.showOpenDialog(w, {
      title: '打开',
      properties: ['openFile'],
      filters: [
        { name: 'Markdown 文件', extensions: ['md', 'markdown', 'mdown', 'mkd', 'txt', 'text'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (r.canceled || !r.filePaths.length) return null;
    return r.filePaths[0];
  });

  h('dialog:openFileImage', async (e) => {
    const w = getWindowFromEvent(e);
    const r = await dialog.showOpenDialog(w, {
      title: '插入图片',
      properties: ['openFile'],
      filters: [
        { name: '图片文件', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (r.canceled || !r.filePaths.length) return null;
    return r.filePaths[0];
  });

  h('dialog:openFolder', async (e) => {
    const w = getWindowFromEvent(e);
    const r = await dialog.showOpenDialog(w, { title: '打开文件夹', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths.length) return null;
    return r.filePaths[0];
  });

  h('dialog:saveAs', async (e, { content, defaultPath, title }) => {
    const w = getWindowFromEvent(e);
    const r = await dialog.showSaveDialog(w, {
      title: title || '另存为',
      defaultPath: defaultPath || '未命名.md',
      filters: [
        { name: 'Markdown 文件', extensions: ['md', 'markdown'] },
        { name: '文本文件', extensions: ['txt'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (r.canceled || !r.filePath) return null;
    let fp = r.filePath;
    if (!path.extname(fp)) { fp += '.md'; }
    fs.writeFileSync(fp, content ?? '', 'utf8');
    pushRecentFile(fp);
    return fp;
  });

  h('dialog:saveFile', async (e, { defaultPath, title, filters }) => {
    const w = getWindowFromEvent(e);
    const r = await dialog.showSaveDialog(w, { title: title || '保存', defaultPath, filters });
    return r.canceled ? null : r.filePath;
  });

  h('fs:readText', (_e, fp) => {
    const buf = fs.readFileSync(fp);
    const d = decodeText(buf);
    return { path: fp, name: path.basename(fp), content: d.text, encoding: d.encoding, mtime: fs.statSync(fp).mtimeMs };
  });
  h('fs:writeText', (_e, { path: fp, content }) => {
    fs.writeFileSync(fp, content ?? '', 'utf8');
    pushRecentFile(fp);
    return { ok: true, mtime: fs.statSync(fp).mtimeMs };
  });
  h('fs:listDir', (_e, dirPath) => {
    try { return { ok: true, items: listDirectory(dirPath) }; }
    catch (err) { return { ok: false, error: String(err.message || err), items: [] }; }
  });
  h('fs:createFile', (_e, { dir, name }) => {
    let n = String(name || '').trim() || '未命名.md';
    if (!/\.(md|markdown|txt)$/i.test(n)) n += '.md';
    let fp = path.join(dir, n);
    let i = 1;
    while (fs.existsSync(fp)) {
      const ext = path.extname(n); const base = n.slice(0, -ext.length);
      fp = path.join(dir, `${base}_${i++}${ext}`);
    }
    fs.writeFileSync(fp, '', 'utf8');
    return fp;
  });
  h('fs:createFolder', (_e, { dir, name }) => {
    let n = String(name || '').trim() || '新建文件夹';
    let fp = path.join(dir, n);
    let i = 1;
    while (fs.existsSync(fp)) fp = path.join(dir, `${n}_${i++}`);
    fs.mkdirSync(fp, { recursive: true });
    return fp;
  });
  h('fs:rename', (_e, { oldPath, newName }) => {
    const newPath = path.join(path.dirname(oldPath), String(newName).trim());
    if (!newPath || newPath === oldPath) return oldPath;
    if (fs.existsSync(newPath)) throw new Error('同名文件或文件夹已存在');
    fs.renameSync(oldPath, newPath);
    return newPath;
  });
  h('fs:delete', async (_e, fp) => {
    await shell.trashItem(fp);
    return true;
  });
  h('fs:showInFolder', (_e, fp) => { shell.showItemInFolder(fp); return true; });
  h('fs:openPath', (_e, fp) => shell.openPath(fp));
  h('fs:copyFile', (_e, { src, destDir, name }) => {
    fs.mkdirSync(destDir, { recursive: true });
    let dest = path.join(destDir, name || path.basename(src));
    if (path.resolve(dest) === path.resolve(src)) return dest;
    let i = 1;
    while (fs.existsSync(dest)) {
      const ext = path.extname(name || src); const base = path.basename(name || src, ext);
      dest = path.join(destDir, `${base}_${i++}${ext}`);
    }
    fs.copyFileSync(src, dest);
    return dest;
  });
  function scanMarkdown(dir, limit = 4000) {
    const out = [];
    const skip = new Set(['node_modules', '.git', '.svn', '.hg', 'dist', 'build', '__pycache__', '$RECYCLE.BIN', 'System Volume Information']);
    const walk = (d, depth) => {
      if (out.length >= limit || depth > 10) return;
      let entries;
      try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
      for (const it of entries) {
        if (out.length >= limit) break;
        if (it.name.startsWith('.') || skip.has(it.name)) continue;
        const full = path.join(d, it.name);
        if (it.isDirectory()) walk(full, depth + 1);
        else if (it.isFile() && /\.(md|markdown|mdown|mkd|txt|text)$/i.test(it.name)) out.push(full);
      }
    };
    walk(path.resolve(dir), 0);
    return out;
  }

  h('fs:scanMarkdown', (_e, dir) => {
    try { return { ok: true, files: scanMarkdown(dir) }; }
    catch (err) { return { ok: false, files: [], error: String(err.message || err) }; }
  });

  h('fs:searchFolder', (_e, { dir, query }) => {
    const q = String(query || '').trim();
    if (!q) return { ok: true, results: [] };
    const ql = q.toLowerCase();
    const files = scanMarkdown(dir, 2500);
    const results = [];
    for (const fp of files) {
      if (results.length >= 300) break;
      const base = path.basename(fp);
      if (base.toLowerCase().includes(ql)) {
        results.push({ path: fp, line: 0, preview: '文件名匹配' });
        if (results.length >= 300) break;
      }
      try {
        const st = fs.statSync(fp);
        if (st.size > 2 * 1024 * 1024) continue;
        const d = decodeText(fs.readFileSync(fp));
        const lines = d.text.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].toLowerCase().includes(ql)) {
            const preview = lines[i].trim().slice(0, 180);
            results.push({ path: fp, line: i + 1, preview });
            if (results.length >= 300) break;
          }
        }
      } catch (_) {}
    }
    return { ok: true, results };
  });

  h('fs:stat', (_e, fp) => {
    try { const s = fs.statSync(fp); return { ok: true, size: s.size, isDir: s.isDirectory(), mtime: s.mtimeMs }; }
    catch (_) { return { ok: false }; }
  });

  h('shell:openExternal', (_e, url) => {
    if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url);
    return true;
  });

  h('clipboard:write', (_e, { text, html }) => {
    if (html) clipboard.write({ text: text ?? '', html });
    else clipboard.writeText(text ?? '');
    return true;
  });
  h('clipboard:read', () => ({ text: clipboard.readText(), html: clipboard.readHTML() }));

  h('export:saveHtml', async (e, { html, defaultPath }) => {
    const w = getWindowFromEvent(e);
    const r = await dialog.showSaveDialog(w, {
      title: '导出 HTML',
      defaultPath: defaultPath || '未命名.html',
      filters: [{ name: 'HTML 文件', extensions: ['html', 'htm'] }],
    });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, html, 'utf8');
    return r.filePath;
  });

  h('export:savePdf', async (e, { html, defaultPath }) => {
    const w = getWindowFromEvent(e);
    const r = await dialog.showSaveDialog(w, {
      title: '导出 PDF',
      defaultPath: defaultPath || '未命名.pdf',
      filters: [{ name: 'PDF 文件', extensions: ['pdf'] }],
    });
    if (r.canceled || !r.filePath) return null;
    const tmpHtml = path.join(TMP_DIR, `export-${Date.now()}-${Math.random().toString(16).slice(2)}.html`);
    fs.writeFileSync(tmpHtml, html, 'utf8');
    const pw = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { sandbox: false } });
    try {
      await pw.loadFile(tmpHtml);
      await new Promise((res) => setTimeout(res, 700));
      const data = await pw.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        margins: { top: 0.6, bottom: 0.6, left: 0.6, right: 0.6 },
        preferCSSPageSize: false,
      });
      fs.writeFileSync(r.filePath, data);
      return r.filePath;
    } finally {
      if (!pw.isDestroyed()) pw.destroy();
      try { fs.unlinkSync(tmpHtml); } catch (_) {}
    }
  });

  h('export:print', async (_e, { html }) => {
    const tmpHtml = path.join(TMP_DIR, `print-${Date.now()}-${Math.random().toString(16).slice(2)}.html`);
    fs.writeFileSync(tmpHtml, html, 'utf8');
    const pw = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { sandbox: false } });
    pw.once('ready-to-show', () => {
      setTimeout(() => {
        pw.webContents.print({ silent: false, printBackground: true }, () => {
          setTimeout(() => { if (!pw.isDestroyed()) pw.destroy(); try { fs.unlinkSync(tmpHtml); } catch (_) {} }, 500);
        });
      }, 500);
    });
    await pw.loadFile(tmpHtml);
    return true;
  });

  h('app:quit', () => { app.quit(); return true; });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const fp = argv.find((a) => /\.(md|markdown|txt)$/i.test(a) && fs.existsSync(a));
    const target = [...windows].find((w) => !w.isDestroyed());
    if (target) {
      if (target.isMinimized()) target.restore();
      target.focus();
      if (fp) target.webContents.send('yumo:open-file-request', path.resolve(fp));
    } else {
      createWindow(fp ? path.resolve(fp) : getArgFile());
    }
  });

  app.whenReady().then(async () => {
    try { integration.repairOnStartup(); } catch (_) {}
    await startServer();
    registerIpc();
    createWindow(getArgFile());
    try { require('fs').writeFileSync(path.join(DATA_DIR, 'server.txt'), String(serverPort)); } catch (_) {}
    if (process.argv.includes('--replica-log')) {
      const logFile = path.join(DATA_DIR, 'console.log');
      try { require('fs').appendFileSync(logFile, `[${new Date().toISOString()}] [main] ready port=${serverPort} argv=${process.argv.join(' ')}\n`); } catch (_) {}
    }
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    for (const w of windows) w._allowClose = true;
    if (mainServer) { try { mainServer.close(); } catch (_) {} }
  });
}