'use strict';

(() => {
  const api = window.yumo;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const baseName = (p) => String(p || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || '';
  const dirName = (p) => {
    const s = String(p || '').replace(/[\\/]+$/, '');
    const i = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'));
    return i >= 0 ? s.slice(0, i) : s;
  };
  const joinPath = (a, b) => String(a).replace(/[\\/]+$/, '') + '\\' + String(b).replace(/^[\\/]+/, '');
  const pathKey = (p) => String(p || '').replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
  const MAX_OPEN_FOLDERS = 20;
  const isUnderPath = (p, root) => {
    const k = pathKey(p);
    const r = pathKey(root);
    return !!r && (k === r || k.startsWith(r + '\\'));
  };
  const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const THEMES = [
    { key: 'jade', label: '墨玉' },
    { key: 'paper', label: '素笺' },
    { key: 'news', label: '报刊' },
    { key: 'dusk', label: '夜幕' },
    { key: 'minimal', label: '极简' },
    { key: 'snow', label: '素白' },
  ];

  const THEME_ALIASES = {
    'awesome-green': 'jade', github: 'paper', newsprint: 'news',
    night: 'dusk', pixyll: 'minimal', whitey: 'snow',
  };
  const normalizeTheme = (key) => THEME_ALIASES[key] || key;

  // Yumo Linear：20 网格 / 1.5–1.7 墨线 / 圆头圆角；文件夹与 Markdown 使用主题墨玉色变量
  const ICON = {
    chevron: '<svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><path d="M7.4 4.6 12.8 10l-5.4 5.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    chevronRight: '<svg viewBox="0 0 20 20" width="11" height="11" aria-hidden="true"><path d="M7.4 4.6 12.8 10l-5.4 5.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    folder: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path class="folder-back" d="M2.4 5.2c0-.8.6-1.4 1.4-1.4h3.9l1.7 1.8h6.8c.8 0 1.4.6 1.4 1.4v8.8c0 .8-.6 1.4-1.4 1.4H3.8c-.8 0-1.4-.6-1.4-1.4z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path class="folder-front" d="M3.1 7.7h13.8v7.4c0 .5-.4.9-.9.9H4c-.5 0-.9-.4-.9-.9z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path class="folder-sheen" d="M4.9 9.3h10.2" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/></svg>',
    folderOpen: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path class="folder-back" d="M2.4 5.2c0-.8.6-1.4 1.4-1.4h3.9l1.7 1.8h6.8c.8 0 1.4.6 1.4 1.4v1.5H2.4z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path class="folder-front" d="M4.4 7.8h13.4c.5 0 .8.4.7.9l-1.3 6.6c-.2.8-.8 1.3-1.6 1.3H2.8c-.8 0-1.3-.7-1.1-1.4l1.3-5.5c.2-.7.7-1.1 1.4-1.1z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path class="folder-sheen" d="M5.3 9.3h11" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/></svg>',
    file: '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M4.1 2.3h6.9l3.9 3.9v10.8c0 .4-.3.7-.7.7H4.1c-.4 0-.7-.3-.7-.7V3c0-.4.3-.7.7-.7z" fill="currentColor" opacity=".08" stroke="none"/><path d="M4.1 2.3h6.9l3.9 3.9v10.8c0 .4-.3.7-.7.7H4.1c-.4 0-.7-.3-.7-.7V3c0-.4.3-.7.7-.7zM11 2.3v3.4c0 .3.2.5.5.5h3.4M6.2 9.1h6M6.2 11.6h6M6.2 14.1h3.6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    markdown: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path class="md-paper" d="M4.2 1.9h7l3.9 3.9v11.2c0 .6-.5 1.1-1.1 1.1H4.2c-.6 0-1.1-.5-1.1-1.1V3c0-.6.5-1.1 1.1-1.1z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path class="md-fold" d="M11.2 1.9v3.3c0 .4.3.7.7.7h3.2" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path class="md-glyph" d="M5.6 13.5V8.9l2 2.4 2-2.4v4.6M11.3 8.9v4.6M9.8 12l1.5 1.5 1.5-1.5" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cloud: '<svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><path d="M5.6 15h8.9a3.2 3.2 0 0 0 .7-6.3 4.7 4.7 0 0 0-9-1.3A3.8 3.8 0 0 0 5.6 15z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cloudDoc: '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M5.4 14.8h9.2a3.1 3.1 0 0 0 .7-6.1 4.6 4.6 0 0 0-8.8-1.3 3.7 3.7 0 0 0-1.1 7.4z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 10.5h5M7.5 12.4h3.3" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>',
    sync: '<svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><path d="M4.4 9.6a5.6 5.6 0 0 1 9.5-3.9l1.9 1.8M15.8 4.5v3.2h-3.2M15.6 10.4a5.6 5.6 0 0 1-9.5 3.9l-1.9-1.8M4.2 15.5v-3.2h3.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    close: '<svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    check: '<svg viewBox="0 0 20 20" width="12" height="12" aria-hidden="true"><path d="M4.5 10.2 8.2 13.8 15.5 6.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    question: '<svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><path d="M7.8 7.8a2.3 2.3 0 1 1 3.4 2.1c-.7.4-1.2 1-1.2 1.9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="10" cy="14.3" r="1.05" fill="currentColor"/></svg>',
  };

  const state = {
    settings: {},
    theme: 'jade',
    currentFile: null,
    cloudFile: null,
    savedContent: '',
    currentContent: '',
    modified: false,
    untitledName: '未命名.md',
    folder: null,
    folders: [],
    cloud: { config: null, items: [], loading: false, error: '', online: false, syncing: false, nextSyncAt: 0, nextPollAt: 0, syncFailures: 0 },
    treeCache: new Map(),
    expandedDirs: new Set(),
    viewMode: 'ir',
    sidebarTab: 'files',
    sidebarOpen: true,
    alwaysOnTop: false,
    focusMode: false,
    typewriterMode: false,
    searchOpen: false,
    searchCase: false,
    lastSearch: '',
    lastSearchIndex: 0,
    modalStack: [],
    openMenu: null,
    quickFiles: [],
    quickIndex: 0,
    quickLoading: false,
    exportCss: '',
    suppressedInputUntil: 0,
    recentFolderCache: null,
    wordTimer: null,
    decorateTimer: null,
  };

  let vditor = null;
  let vditorReady = false;

  /* ======================================================================
     基础界面与主题
     ====================================================================== */
  function applyTheme(key, persist = true) {
    key = normalizeTheme(key);
    if (!THEMES.some((t) => t.key === key)) key = 'jade';
    state.theme = key;
    document.body.dataset.theme = key;
    if (persist) {
      state.settings.theme = key;
      api.call('settings:set', { theme: key }).catch(() => {});
    }
    closeAllDropdowns();
  }

  function applySettingsToUI() {
    const s = state.settings || {};
    state.sidebarOpen = s.sidebarOpen !== false;
    state.sidebarTab = s.sidebarTab || 'files';
    state.sidebarWidth = Math.max(180, Math.min(600, Number(s.sidebarWidth) || 300));
    state.alwaysOnTop = Boolean(s.alwaysOnTop);
    document.body.classList.toggle('sidebar-hidden', !state.sidebarOpen);
    document.body.classList.toggle('hide-statusbar', s.showStatusBar === false);
    document.documentElement.style.setProperty('--sidebar-width', state.sidebarWidth + 'px');
    setSidebarTab(state.sidebarTab, false);
  }

  function setSidebarOpen(open, persist = true) {
    state.sidebarOpen = Boolean(open);
    document.body.classList.toggle('sidebar-hidden', !state.sidebarOpen);
    if (persist) {
      state.settings.sidebarOpen = state.sidebarOpen;
      api.call('settings:set', { sidebarOpen: state.sidebarOpen }).catch(() => {});
    }
    if (state.sidebarOpen && state.sidebarTab === 'outline') renderOutline();
    setTimeout(() => { if (vditor) rewriteLocalImages(); }, 50);
  }

  function setSidebarTab(tab, persist = true) {
    if (!['files', 'outline', 'cloud'].includes(tab)) tab = 'files';
    state.sidebarTab = tab;
    $$('.sidebar-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $('#pane-files').classList.toggle('active', tab === 'files');
    $('#pane-outline').classList.toggle('active', tab === 'outline');
    $('#pane-cloud').classList.toggle('active', tab === 'cloud');
    if (tab === 'outline') renderOutline();
    if (tab === 'cloud') refreshCloudFiles(false);
    if (persist) {
      state.settings.sidebarTab = tab;
      api.call('settings:set', { sidebarTab: tab }).catch(() => {});
    }
  }

  function cloudDisplayName(key) {
    const prefix = (state.cloud && state.cloud.config && state.cloud.config.prefix) || 'yumo-cloud/';
    const k = String(key || '');
    return k.startsWith(prefix) ? k.slice(prefix.length) : baseName(k);
  }

  function updateCloudStatus() {
    const el = $('#cloud-status');
    if (!el) return;
    if (!state.cloudFile) {
      el.textContent = '';
      el.classList.add('hidden');
      el.classList.remove('pending', 'syncing');
      return;
    }
    const name = cloudDisplayName(state.cloudFile);
    const item = (state.cloud.items || []).find((it) => it.key === state.cloudFile);
    el.classList.remove('hidden');
    el.classList.toggle('syncing', Boolean(state.cloud.syncing));
    el.classList.toggle('pending', !state.cloud.syncing && Boolean(item && item.pending));
    if (state.cloud.syncing) el.innerHTML = ICON.sync + '<span>同步中 · ' + escapeHtml(name) + '</span>';
    else if (item && item.pending) el.innerHTML = ICON.cloud + '<span>本地待同步 · ' + escapeHtml(name) + '</span>';
    else el.innerHTML = ICON.cloud + '<span>云端 · ' + escapeHtml(name) + '</span>';
  }

  function updateTitle() {
    const name = state.currentFile ? baseName(state.currentFile) : (state.cloudFile ? cloudDisplayName(state.cloudFile) : state.untitledName);
    const text = `${state.modified ? '*' : ''}${name} - 羽墨`;
    $('#title-text').textContent = text;
    document.title = text;
    api.call('window:setTitle', text).catch(() => {});
  }

  function updateWordCount(mdArg) {
    const md = typeof mdArg === 'string' ? mdArg : (state.currentContent || '');
    const plain = String(md || '')
      .replace(/^\s*```[^\n]*$/gm, ' ')
      .replace(/^\s*\$\$\s*$/gm, ' ')
      .replace(/\$\$/g, ' ')
      .replace(/`/g, '')
      .replace(/^\s{0,3}(?:#{1,6}\s+|>\s*|[-+*]\s+|\d+[.)]\s+)/gm, '')
      .replace(/^\s*\[[ xX]\]\s+/gm, '')
      .replace(/!\[([^\]]*)\]\(([^)]*)\)/g, ' $1 $2 ')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, ' $1 $2 ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[#>*_~|\\]/g, ' ');
    const cjk = (plain.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length;
    const words = (plain.replace(/[\u3400-\u4dbf\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9_]+(?:['’-][A-Za-z0-9_]+)*/g) || []).length;
    const total = cjk + words;
    $('#word-count').textContent = `${total} 词`;
  }

  function scheduleMetaUpdate(md) {
    if (typeof md === 'string') state.currentContent = md;
    clearTimeout(state.wordTimer);
    state.wordTimer = setTimeout(() => {
      updateWordCount(state.currentContent);
      if (state.sidebarTab === 'outline' && state.sidebarOpen) renderOutline(state.currentContent);
    }, 180);
  }

  function toast(message, ms = 1800) {
    const layer = $('#toast-layer');
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = message;
    layer.appendChild(d);
    setTimeout(() => { d.style.opacity = '0'; d.style.transition = 'opacity .2s'; setTimeout(() => d.remove(), 220); }, ms);
  }

  /* ======================================================================
     编辑器
     ====================================================================== */
  function getMarkdown() {
    try { return vditor && vditorReady ? vditor.getValue() : state.currentContent; }
    catch (_) { return state.currentContent; }
  }

  function getActiveEditorEl() {
    const mode = state.viewMode || 'ir';
    if (mode === 'sv') return document.querySelector('#vditor .vditor-sv.vditor-reset');
    if (mode === 'wysiwyg') return document.querySelector('#vditor .vditor-wysiwyg pre.vditor-reset');
    return document.querySelector('#vditor .vditor-ir pre.vditor-reset');
  }

  function getEditorRoot() {
    const mode = state.viewMode || 'ir';
    if (mode === 'sv') return document.querySelector('#vditor .vditor-sv.vditor-reset');
    if (mode === 'wysiwyg') return document.querySelector('#vditor .vditor-wysiwyg pre.vditor-reset');
    return document.querySelector('#vditor .vditor-ir pre.vditor-reset');
  }

  function focusEditor() {
    try { vditor && vditor.focus(); } catch (_) {}
  }

  // Vditor 撤销快照默认用 diff-match-patch 对整篇 DOM 序列化做字符级 diff，
  // 长文档（HTML 超过 ~8 万字符）在每次输入停顿后要花 0.4~0.7 秒。撤销快照之间
  // 通常只有一处连续改动，用公共前后缀直接得到等价的最小 diff，格式与原实现一致。
  function optimizeLargeUndoDiff() {
    try {
      const dmp = vditor && vditor.vditor && vditor.vditor.undo && vditor.vditor.undo.dmp;
      if (!dmp || dmp.__yumoFastDiff) return;
      const origDiffMain = dmp.diff_main.bind(dmp);
      dmp.diff_main = function (a, b, checklines) {
        if (checklines === true && typeof a === 'string' && typeof b === 'string' && a.length + b.length > 80000) {
          let p = 0;
          const min = Math.min(a.length, b.length);
          while (p < min && a.charCodeAt(p) === b.charCodeAt(p)) p++;
          let ea = a.length;
          let eb = b.length;
          while (ea > p && eb > p && a.charCodeAt(ea - 1) === b.charCodeAt(eb - 1)) { ea--; eb--; }
          const diffs = [];
          if (p > 0) diffs.push([0, a.slice(0, p)]);
          if (ea > p) diffs.push([-1, a.slice(p, ea)]);
          if (eb > p) diffs.push([1, b.slice(p, eb)]);
          if (ea < a.length) diffs.push([0, a.slice(ea)]);
          return diffs;
        }
        return origDiffMain(a, b, checklines);
      };
      dmp.__yumoFastDiff = true;
    } catch (_) {}
  }

  function initVditor() {
    return new Promise((resolve, reject) => {
      const cdn = location.origin + '/vendor/vditor';
      const toolbarItems = [
        'headings', 'bold', 'italic', 'strike', 'link', 'list', 'ordered-list', 'check',
        'outdent', 'indent', 'quote', 'line', 'code', 'inline-code', 'insert-before', 'insert-after',
        'table', 'undo', 'redo', 'edit-mode',
      ];
      try {
        vditor = new Vditor('vditor', {
          cdn,
          mode: 'ir',
          value: '',
          lang: 'zh_CN',
          height: '100%',
          width: '100%',
          placeholder: '',
          theme: 'classic',
          icon: 'yumo',
          cache: { enable: false },
          counter: { enable: false },
          toolbar: toolbarItems,
          toolbarConfig: { hide: true, pin: true },
          outline: { enable: false, position: 'left' },
          resize: { enable: false, position: 'bottom' },
          undoDelay: 120,
          tab: '    ',
          preview: {
            delay: 350,
            mode: 'editor',
            maxWidth: 100000,
            actions: [],
            theme: { current: 'light', path: cdn + '/dist/css/content-theme' },
            hljs: { enable: true, style: 'github', lineNumber: false },
            math: { engine: 'KaTeX', inlineDigit: false, macros: {} },
            markdown: {
              mark: true, footnotes: true, toc: true, autoSpace: false,
              paragraphBeginningSpace: false, sanitize: false, linkBase: '',
            },
          },
          hint: {
            delay: 180,
            emojiPath: cdn + '/dist/images/emoji',
          },
          link: { isOpen: false },
          image: { isPreview: true },
          input(value) {
            if (Date.now() < state.suppressedInputUntil) return;
            onEditorInput(value);
          },
          focus() { scheduleMetaUpdate(); },
          blur() {
            setTimeout(() => { decorateHeadings(); scheduleMetaUpdate(); }, 30);
          },
          after() {
            vditorReady = true;
            setupEditorEvents();
            optimizeLargeUndoDiff();
            resolve();
          },
        });
      } catch (err) {
        console.error('Vditor init error', err);
        reject(err);
      }
    });
  }

  function normalizeComparable(s) {
    const rawLines = String(s || '').replace(/\r\n?/g, '\n').split('\n');
    let inCode = false;
    const lines = [];
    for (const raw of rawLines) {
      if (/^\s{0,3}(```|~~~)/.test(raw)) { inCode = !inCode; lines.push(raw.trim()); continue; }
      if (inCode) { lines.push(raw.replace(/\s+$/, '')); continue; }
      let l = raw.replace(/\s+/g, ' ').trim();
      l = l.replace(/\[([ xX])\]/g, (m, c) => (c === ' ' ? '[ ]' : '[x]'));
      if (l.includes('|')) {
        const core = l.replace(/ /g, '');
        if (/^\|?:?-+:?(\|:?-+:?)*\|?$/.test(core)) l = core.replace(/-+/g, '---');
        else l = l.replace(/ ?\| ?/g, '|');
      }
      l = l.replace(/^([-+*])\s+/, '$1 ');
      lines.push(l);
    }
    const out = [];
    for (const l of lines) {
      if (l === '' && (out.length === 0 || out[out.length - 1] === '')) continue;
      out.push(l);
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return out.join('\n');
  }
  function sameMarkdown(a, b) {
    return normalizeComparable(a) === normalizeComparable(b);
  }

  function onEditorInput(value) {
    state.currentContent = value;
    if (state.modified) {
      if (value === state.savedContent) { state.modified = false; updateTitle(); }
    } else if (value !== state.savedContent && !sameMarkdown(value, state.savedContent)) {
      state.modified = true;
      updateTitle();
    }
    scheduleMetaUpdate(value);
    setTimeout(() => {
      rewriteLocalImages();
      decorateHeadings();
      if (state.focusMode) updateFocusBlock();
      if (state.typewriterMode) centerCaret();
    }, 40);
    if (state.settings.autosave && state.currentFile) {
      clearTimeout(state._autosaveTimer);
      state._autosaveTimer = setTimeout(() => { saveFile(true); }, 900);
    }
  }

  function setupEditorEvents() {
    const host = $('#editor-container');
    host.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (a) {
        const href = a.getAttribute('href') || '';
        if (/^(https?:|mailto:)/i.test(href)) {
          e.preventDefault();
          api.call('shell:openExternal', href).catch(() => {});
        } else if (href.startsWith('#')) {
          e.preventDefault();
          const id = decodeURIComponent(href.slice(1));
          const target = host.querySelector(`[id="${CSS.escape(id)}"], [name="${CSS.escape(id)}"]`);
          if (target) target.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }
      }
    });
    host.addEventListener('mousedown', (e) => {
      const h2 = e.target.closest && e.target.closest('h2');
      if (h2) unwrapH2(h2);
    }, true);
    host.addEventListener('focusout', () => {
      setTimeout(decorateHeadings, 60);
    });
    // 输入后立即标记“未保存”，不等 Vditor 的延迟全量转 Markdown 回调（长文档可达数百毫秒）才更新标题星号。
    host.addEventListener('input', (e) => {
      if (Date.now() < state.suppressedInputUntil) return;
      const root = getEditorRoot();
      if (!root || !root.contains(e.target)) return;
      if (!state.modified) {
        state.modified = true;
        updateTitle();
      }
    }, true);
    // 普通复制：Vditor 在 IR 模式下会把 text/html 清空，这里改为写入带当前主题内联样式的 HTML，方便粘贴到公众号等富文本编辑器。
    document.addEventListener('copy', (e) => {
      if (state.viewMode !== 'ir') return;
      const root = getEditorRoot();
      const sel = window.getSelection();
      if (!root || !sel || !sel.rangeCount || sel.isCollapsed) return;
      if (!sel.anchorNode || !root.contains(sel.anchorNode)) return;
      const md = getSelectionMarkdown();
      if (!md) return;
      const plain = sel.toString() || md;
      e.preventDefault();
      e.stopPropagation();
      try { if (e.clipboardData) e.clipboardData.setData('text/plain', plain); } catch (_) {}
      copyRichSelection(md, plain);
    }, true);
    // 图片上云：选中“云端”或未显式设置但已配置七牛云时，粘贴截图直接上传并插入云端链接。
    document.addEventListener('paste', (e) => {
      if (resolveImageActionNow() !== 'cloud') return;
      if (!$('#editor-container')) return;
      if ($('#modal-layer') && $('#modal-layer').children.length) return;
      if (!isEditorActiveForImagePaste()) return;
      const dt = e.clipboardData;
      if (!dt) return;
      let files = [];
      if (dt.files && dt.files.length) files = Array.from(dt.files).filter(isImageInsertedFile);
      if (!files.length && dt.items) {
        files = Array.from(dt.items)
          .filter((it) => it.kind === 'file' && /^image\//i.test(it.type || ''))
          .map((it) => it.getAsFile())
          .filter(Boolean);
      }
      if (!files.length) return;
      e.preventDefault();
      e.stopPropagation();
      uploadAndInsertImageFiles(files);
    }, true);
    // 图片上云：拖入图片文件直接上传并插入云端链接。
    host.addEventListener('dragover', (e) => {
      if (resolveImageActionNow() !== 'cloud') return;
      const dt = e.dataTransfer;
      if (!dt || !Array.from(dt.types || []).includes('Files')) return;
      e.preventDefault();
      e.stopPropagation();
      dt.dropEffect = 'copy';
    }, true);
    host.addEventListener('drop', (e) => {
      if (resolveImageActionNow() !== 'cloud') return;
      const dt = e.dataTransfer;
      if (!dt || !dt.files || !dt.files.length) return;
      const files = Array.from(dt.files).filter(isImageInsertedFile);
      if (!files.length) return;
      e.preventDefault();
      e.stopPropagation();
      uploadAndInsertImageFiles(files);
    }, true);
    document.addEventListener('selectionchange', () => {
      if (state.focusMode) updateFocusBlock();
      if (state.searchOpen) return;
      clearTimeout(state._selTimer);
      state._selTimer = setTimeout(() => {
        if ($('#modal-layer').children.length) return;
        if (document.activeElement && document.activeElement.closest && document.activeElement.closest('#editor-container')) {
          // Keep outline active marker in sync
        }
      }, 150);
    });
  }

  function unwrapH2(h2) {
    if (!h2) return;
    const wrap = h2.querySelector('.h2-ch');
    if (!wrap) return;
    const parent = wrap.parentNode;
    if (parent) {
      while (wrap.firstChild) parent.insertBefore(wrap.firstChild, wrap);
      parent.removeChild(wrap);
      h2.normalize();
    }
    delete h2.dataset.h2done;
  }

  function h2HasCaret(h2) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      const n = sel.anchorNode;
      if (n && h2.contains(n)) return true;
    }
    return false;
  }

  function updateFocusBlock() {
    const root = getEditorRoot();
    const prev = state._focusBlock;
    let target = null;
    if (root) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount) {
        const node = sel.getRangeAt(0).startContainer;
        const startEl = node && (node.nodeType === 1 ? node : node.parentElement);
        if (startEl && root.contains(startEl) && startEl !== root) {
          let block = startEl;
          while (block && block.parentElement && block.parentElement !== root) block = block.parentElement;
          if (block && block.parentElement === root) target = block;
        }
      }
    }
    if (prev && prev !== target && prev.isConnected) prev.classList.remove('yumo-focus-active');
    if (target) target.classList.add('yumo-focus-active');
    state._focusBlock = target;
  }

  function decorateHeadings() {
    if (state.viewMode !== 'ir') return;
    const root = getEditorRoot();
    if (!root) return;
    root.querySelectorAll('h2').forEach((h2) => {
      if (h2HasCaret(h2)) return;
      if (h2.querySelector('.h2-ch')) return;
      if (h2.closest('.vditor-ir__preview')) return;
      const marker = h2.querySelector('.vditor-ir__marker--heading');
      const wrap = document.createElement('span');
      wrap.className = 'h2-ch';
      const nodes = Array.from(h2.childNodes).filter((n) => n !== marker);
      let hasText = false;
      for (const n of nodes) {
        if (n.nodeType === 3 && !n.nodeValue.trim()) continue;
        if (n.nodeType === 3) hasText = true;
        if (n.nodeType === 1 && n.textContent.trim()) hasText = true;
      }
      if (!hasText) return;
      for (const n of nodes) {
        if (n.nodeType === 3 && !n.nodeValue.trim()) continue;
        wrap.appendChild(n);
      }
      if (marker && marker.parentElement === h2) marker.after(wrap); else h2.prepend(wrap);
      h2.dataset.h2done = '1';
    });
  }

  function resolveDocPath(rel) {
    rel = decodeURIComponent(String(rel || '').split('#')[0].split('?')[0]);
    if (/^[A-Za-z]:[\\/]/.test(rel)) return rel.replace(/\//g, '\\');
    if (!state.currentFile) return null;
    const parts = dirName(state.currentFile).replace(/\\/g, '/').split('/');
    for (const seg of rel.replace(/\\/g, '/').split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') parts.pop(); else parts.push(seg);
    }
    return parts.join('\\');
  }

  function rewriteLocalImages() {
    const host = $('#editor-container');
    if (!host) return;
    const imgs = host.querySelectorAll('img');
    for (const img of imgs) {
      let src = img.getAttribute('src') || '';
      if (!src) continue;
      if (/^https?:/i.test(src) && src.startsWith(location.origin + '/local-file')) continue;
      if (/^(https?:|data:|blob:)/i.test(src) && !src.startsWith('file:')) continue;
      let rel = src;
      if (/^file:\/\/\//i.test(src)) {
        try {
          let p = decodeURIComponent(src.replace(/^file:\/\/\//i, ''));
          if (/^[A-Za-z]:/.test(p)) p = p.replace(/\//g, '\\'); else p = '\\\\' + p.replace(/\//g, '\\');
          img.src = location.origin + '/local-file?path=' + encodeURIComponent(p);
          img.dataset.localRewritten = '1';
          continue;
        } catch (_) { continue; }
      }
      const abs = resolveDocPath(rel);
      if (!abs) continue;
      img.src = location.origin + '/local-file?path=' + encodeURIComponent(abs);
      img.dataset.localRewritten = '1';
    }
  }

  function centerCaret() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    const scroller = getEditorRoot();
    if (!scroller || !rect.height) return;
    const sr = scroller.getBoundingClientRect();
    const targetY = sr.top + sr.height * 0.42;
    if (rect.top < sr.top + 80 || rect.bottom > sr.bottom - 120) {
      scroller.scrollTop += rect.top - targetY;
    }
  }

  /* ======================================================================
     文档状态 / 文件读写
     ====================================================================== */
  function resetDocState(content, filePath, savedContent, cloudKey = null) {
    state.currentFile = filePath || null;
    state.cloudFile = cloudKey || null;
    state.savedContent = savedContent != null ? savedContent : content || '';
    state.currentContent = content || '';
    state.modified = false;
    state.lastSearch = '';
    state.lastSearchIndex = 0;
    updateTitle();
    updateCloudStatus();
    updateWordCount();
    renderOutline();
    updateFileTreeActive();
  }

  async function setEditorMarkdown(md) {
    state.suppressedInputUntil = Date.now() + 300;
    try {
      vditor.setValue(md || '', true);
      try { vditor.clearStack(); } catch (_) {}
    } catch (err) {
      console.error('setValue error', err);
    }
    state.suppressedInputUntil = Date.now() + 300;
    await sleep(80);
  }

  async function newDocument(name) {
    if (!(await guardUnsaved())) return;
    state.untitledName = name || '未命名.md';
    await setEditorMarkdown('');
    resetDocState('', null, '');
    updateFileTreeActive();
  }

  async function openFileDialog() {
    try {
      const fp = await api.call('dialog:openFile');
      if (fp) await openFileByPath(fp);
    } catch (err) { toast('打开文件失败：' + (err.message || err), 2600); }
  }

  async function openFolderDialog() {
    try {
      const fp = await api.call('dialog:openFolder');
      if (fp) await openFolder(fp, { moveToFront: true });
    } catch (err) { toast('打开文件夹失败：' + (err.message || err), 2600); }
  }

  function rememberRecentFile(fp) {
    if (!fp) return;
    const list = Array.isArray(state.settings.recentFiles) ? state.settings.recentFiles : [];
    state.settings.recentFiles = [fp, ...list.filter((x) => x !== fp)].slice(0, 12);
    api.call('settings:pushRecentFile', fp).catch(() => {});
  }

  async function openFileByPath(fp, opts = {}) {
    if (!fp) return false;
    if (!opts.skipGuard && !(await guardUnsaved())) return false;
    try {
      if (state.viewMode !== 'ir') await setViewMode('ir');
      const data = await api.call('fs:readText', fp);
      await setEditorMarkdown(data.content);
      resetDocState(data.content, data.path, data.content);
      await rewriteLocalImages();
      decorateHeadings();
      rememberRecentFile(data.path);
      const fileDir = dirName(data.path);
      const matchedRoot = findOpenedRootFor(fileDir);
      if (!matchedRoot) {
        // A file from a folder that has not been opened yet: keep previous folders
        // in the sidebar and put the new folder at the top as the active one.
        await openFolder(fileDir, { openFile: data.path, keepClosed: true, keepSidebarTab: true, fromFileOpen: true });
      } else if (pathKey(matchedRoot) !== pathKey(state.folder || '')) {
        await openFolder(matchedRoot, { openFile: data.path, keepClosed: true, keepSidebarTab: true, fromFileOpen: true });
      } else {
        // Make sure ancestor dirs are expanded so active file is visible
        const rootKey = pathKey(matchedRoot);
        const underRoot = (p) => isUnderPath(p, matchedRoot);
        let cur = fileDir;
        while (cur && underRoot(cur)) {
          if (!state.treeCache.has(cur)) { try { await loadDir(cur); } catch (_) {} }
          state.expandedDirs.add(cur);
          if (pathKey(cur) === rootKey) break;
          const next = dirName(cur);
          if (next === cur) break;
          cur = next;
        }
        renderTree();
        updateFileTreeActive();
      }
      return true;
    } catch (err) {
      console.error(err);
      toast('无法打开文件：' + (err.message || err), 3000);
      return false;
    }
  }

  async function reopenWithEncoding(encoding) {
    if (!state.currentFile) return;
    if (!(await guardUnsaved())) return;
    try {
      const data = await api.call('fs:readText', state.currentFile);
      await setEditorMarkdown(data.content);
      resetDocState(data.content, data.path, data.content);
      rewriteLocalImages();
      toast(`已使用 ${encoding} 重新打开`);
    } catch (err) { toast('重新打开失败'); }
  }

  async function saveFile(silent = false) {
    if (state.cloudFile) return await saveCloudFile(silent);
    if (!state.currentFile) return await saveAs(silent);
    try {
      const content = getMarkdown();
      await api.call('fs:writeText', { path: state.currentFile, content });
      state.savedContent = content;
      state.currentContent = content;
      state.modified = false;
      updateTitle();
      if (state.currentFile && state.folder) await refreshParentOf(state.currentFile);
      if (!silent) toast('已保存');
      return true;
    } catch (err) {
      toast('保存失败：' + (err.message || err), 3000);
      return false;
    }
  }

  async function saveAs(silent = false) {
    try {
      const content = getMarkdown();
      const defaultPath = state.currentFile || state.untitledName || '未命名.md';
      const fp = await api.call('dialog:saveAs', { content, defaultPath, title: '另存为' });
      if (!fp) return false;
      state.currentFile = fp;
      state.cloudFile = null;
      state.savedContent = content;
      state.currentContent = content;
      state.modified = false;
      updateTitle();
      updateCloudStatus();
      rememberRecentFile(fp);
      if (state.folder && pathKey(fp).startsWith(pathKey(state.folder))) {
        await expandToFile(fp);
        renderTree();
      }
      if (!silent) toast('已保存');
      return true;
    } catch (err) {
      toast('另存为失败：' + (err.message || err), 3000);
      return false;
    }
  }

  async function refreshParentOf(fp) {
    const d = dirName(fp);
    if (!state.treeCache.has(d)) return;
    try { await loadDir(d); renderTree(); } catch (_) {}
  }

  /* ======================================================================
     七牛云云端文档
     ====================================================================== */
  function formatCloudSize(n) {
    const v = Number(n) || 0;
    if (v < 1024) return `${v} B`;
    if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
    return `${(v / 1024 / 1024).toFixed(1)} MB`;
  }

  function formatCloudTime(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const pad = (x) => String(x).padStart(2, '0');
    const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (d.toDateString() === now.toDateString()) return `今天 ${hm}`;
    return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
  }

  function normalizeCloudFileName(name) {
    let n = String(name || '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!n) n = '未命名.md';
    const segs = n.split('/');
    if (segs.some((s) => !s || s === '.' || s === '..')) return null;
    if (!/\.(md|markdown|mdown|mkd|txt)$/i.test(n)) n += '.md';
    return n;
  }

  function cloudPendingCount() {
    return (state.cloud.items || []).filter((it) => it && it.pending).length;
  }

  function renderCloudMeta() {
    const dot = $('#cloud-dot');
    const label = $('#cloud-conn-label');
    if (!dot || !label) return;
    const cfg = state.cloud.config;
    if (!cfg || !cfg.configured) {
      dot.className = 'cloud-dot';
      label.textContent = '七牛云 · 未配置';
      label.title = '';
      updateCloudStatus();
      return;
    }
    const pending = cloudPendingCount();
    label.title = `${cfg.domain} / ${cfg.prefix}`;
    if (state.cloud.loading && !state.cloud.items.length) {
      // 仅在没有任何缓存条目可展示时才显示“正在连接”，避免离线轮询把“离线缓存”状态盖掉。
      dot.className = 'cloud-dot';
      label.textContent = '正在连接七牛云…';
    } else if (state.cloud.syncing) {
      dot.className = 'cloud-dot syncing';
      label.textContent = '七牛云 · 同步中…';
    } else if (state.cloud.online) {
      dot.className = 'cloud-dot online';
      label.textContent = `七牛云 · ${cfg.bucket}` + (pending ? ` · ${pending} 篇待同步` : '');
    } else {
      dot.className = state.cloud.items.length ? 'cloud-dot offline' : 'cloud-dot error';
      label.textContent = '七牛云 · 离线缓存' + (pending ? ` · ${pending} 篇待同步` : '');
    }
    updateCloudStatus();
  }

  function renderCloudList() {
    const box = $('#cloud-list');
    const count = $('#cloud-count');
    if (!box) return;
    const pending = cloudPendingCount();
    if (count) {
      if (state.cloud.online) count.textContent = `${state.cloud.items.length} 篇` + (pending ? ` · ${pending} 待同步` : '');
      else if (state.cloud.items.length) count.textContent = `离线 · ${state.cloud.items.length} 篇` + (pending ? ` · ${pending} 待同步` : '');
      else count.textContent = '';
    }
    const cfg = state.cloud.config;
    if (!cfg || !cfg.configured) {
      box.innerHTML = `<div class="cloud-empty">还没有配置七牛云存储。<br>填好 AccessKey / SecretKey / 存储桶 / 域名后，就能在云端新建、打开和同步 Markdown。<br><button class="cloud-link-btn" data-cloud-setup="1">去设置七牛云</button></div>`;
      return;
    }
    if (state.cloud.loading && !state.cloud.items.length) {
      box.innerHTML = `<div class="cloud-empty">正在连接七牛云…</div>`;
      return;
    }
    if (state.cloud.error && !state.cloud.items.length) {
      box.innerHTML = `<div class="cloud-empty">加载云端文档失败：<br>${escapeHtml(state.cloud.error)}<br><button class="cloud-link-btn" data-cloud-retry="1">重试</button> · <button class="cloud-link-btn" data-cloud-setup="1">检查配置</button></div>`;
      return;
    }
    if (!state.cloud.items.length) {
      box.innerHTML = `<div class="cloud-empty">云端还没有文档。<br>点上方「新建云文档」，或把当前文档「保存当前」到七牛云。</div>`;
      return;
    }
    const tip = !state.cloud.online
      ? `<div class="cloud-offline-tip">离线模式：显示本地缓存${pending ? `，${pending} 篇待同步` : ''}。保存会先写入本机，联网后自动上传七牛云。</div>`
      : (pending ? `<div class="cloud-offline-tip">有 ${pending} 篇本地修改等待同步到七牛云…</div>` : '');
    box.innerHTML = tip + state.cloud.items.map((it) => {
      const isPending = Boolean(it.pending);
      const meta = [formatCloudTime(it.mtime), formatCloudSize(it.size)].filter(Boolean).join(' · ');
      const badge = isPending
        ? '<span class="cloud-badge">待同步</span>'
        : (!state.cloud.online && it.cached === false ? '<span class="cloud-badge muted">未缓存</span>' : '');
      return `<div class="cloud-row${state.cloudFile === it.key ? ' active' : ''}" data-key="${escapeHtml(it.key)}">
        <span class="tree-icon cloud-doc-icon${isPending ? ' pending' : ''}">${ICON.cloudDoc}</span>
        <div class="cloud-row-main">
          <div class="cloud-row-name" title="${escapeHtml(it.key)}">${escapeHtml(it.name || cloudDisplayName(it.key))}${badge}</div>
          <div class="cloud-row-meta">${escapeHtml(meta)}</div>
        </div>
        <button class="cloud-row-del" data-del-key="${escapeHtml(it.key)}" title="从云端删除">${ICON.close}</button>
      </div>`;
    }).join('');
  }

  let cloudRefreshChain = Promise.resolve();
  function refreshCloudFiles(showToast = false, opts = {}) {
    // 串行化刷新：自动同步完成后的刷新不能被进行中的轮询刷新丢弃。
    const run = cloudRefreshChain.then(() => doRefreshCloudFiles(showToast, opts), () => doRefreshCloudFiles(showToast, opts));
    cloudRefreshChain = run.then(() => {}, () => {});
    return run;
  }

  async function doRefreshCloudFiles(showToast = false, opts = {}) {
    state.cloud.loading = true;
    let r = null;
    try {
      const cfg = await api.call('cloud:getConfig');
      state.cloud.config = cfg;
      if (!cfg || !cfg.configured) {
        state.cloud.items = [];
        state.cloud.online = false;
        state.cloud.error = '';
        return false;
      }
      renderCloudMeta();
      renderCloudList();
      r = await api.call('cloud:list');
      if (r && r.ok) {
        state.cloud.items = r.items || [];
        state.cloud.online = true;
        state.cloud.error = '';
      } else {
        // 离线时主进程会返回本地缓存的云端文档列表，保留它而不是清空。
        if (r && Array.isArray(r.items)) state.cloud.items = r.items;
        state.cloud.online = false;
        state.cloud.error = (r && r.error) || '列表请求失败';
        if (showToast && !state.cloud.items.length) toast('读取云端列表失败：' + state.cloud.error, 3200);
        else if (showToast) toast('当前网络不可用，已显示本地缓存的云端文档', 3200);
      }
    } catch (err) {
      state.cloud.online = false;
      state.cloud.error = String(err && err.message || err);
      if (showToast) toast('读取云端文档失败：' + state.cloud.error, 3200);
    } finally {
      state.cloud.loading = false;
    }
    state.cloud.nextPollAt = Date.now() + 15000;
    renderCloudMeta();
    renderCloudList();
    updateCloudStatus();
    if (state.cloud.online && cloudPendingCount() > 0 && opts.autoSync !== false) {
      setTimeout(() => { if (cloudPendingCount() > 0 && state.cloud.online && !state.cloud.syncing) syncPendingCloud(false); }, 30);
    }
    return Boolean(r && r.ok);
  }

  async function syncPendingCloud(showToast = false) {
    if (state.cloud.syncing) return false;
    if (!state.cloud.config || !state.cloud.config.configured) return false;
    if (cloudPendingCount() <= 0) {
      state.cloud.nextSyncAt = 0;
      state.cloud.syncFailures = 0;
      renderCloudMeta();
      return true;
    }
    state.cloud.syncing = true;
    renderCloudMeta();
    let r;
    try {
      r = await api.call('cloud:syncPending');
    } catch (err) {
      r = { ok: false, offline: true, error: String(err && err.message || err), synced: [], pending: cloudPendingCount() };
    }
    state.cloud.syncing = false;
    const synced = (r && Array.isArray(r.synced)) ? r.synced : [];
    let movedCurrent = null;
    for (const s of synced) {
      if (s.oldKey === state.cloudFile && s.key && s.key !== s.oldKey) {
        state.cloudFile = s.key;
        movedCurrent = s;
      }
    }
    if (r && r.ok) {
      state.cloud.syncFailures = 0;
      state.cloud.nextSyncAt = 0;
      state.cloud.online = true;
      state.cloud.error = '';
      await refreshCloudFiles(false, { autoSync: false });
      if (movedCurrent) {
        updateTitle();
        toast(`云端在离线期间已更新，本地版本已另存为「${cloudDisplayName(movedCurrent.key)}」并上传`, 4500);
      } else if (showToast) {
        toast(`已同步 ${synced.length} 篇本地修改到七牛云`, 3200);
      } else if (synced.length) {
        toast(`已自动同步 ${synced.length} 篇本地修改到七牛云`, 3000);
      }
      return true;
    }
    state.cloud.syncFailures += 1;
    const delay = Math.min(30000, 5000 * Math.pow(2, state.cloud.syncFailures - 1));
    state.cloud.nextSyncAt = Date.now() + delay;
    if (!r || r.offline) state.cloud.online = false;
    state.cloud.error = (r && r.error) || '';
    renderCloudMeta();
    renderCloudList();
    updateCloudStatus();
    if (showToast) toast('同步本地修改失败：' + state.cloud.error, 3600);
    return false;
  }

  function initCloudSync() {
    window.addEventListener('online', () => {
      state.cloud.syncFailures = 0;
      state.cloud.nextSyncAt = 0;
      state.cloud.nextPollAt = 0;
      if (state.cloud.config && state.cloud.config.configured) refreshCloudFiles(false, { autoSync: true });
    });
    window.addEventListener('offline', () => {
      state.cloud.online = false;
      renderCloudMeta();
      renderCloudList();
      updateCloudStatus();
    });
    setInterval(() => {
      const cfg = state.cloud.config;
      if (!cfg || !cfg.configured || state.cloud.loading) return;
      const now = Date.now();
      if (!state.cloud.syncing && cloudPendingCount() > 0 && now >= (state.cloud.nextSyncAt || 0)) {
        syncPendingCloud(false);
      } else if (!state.cloud.online && now >= (state.cloud.nextPollAt || 0)) {
        state.cloud.nextPollAt = now + 15000;
        refreshCloudFiles(false, { autoSync: true });
      }
    }, 5000);
  }

  async function openCloudPanel() {
    setSidebarOpen(true);
    setSidebarTab('cloud');
  }

  async function cloudSettingsDialog() {
    let cfg;
    try { cfg = await api.call('cloud:getConfig'); } catch (_) { cfg = null; }
    if (!cfg) { toast('读取云端配置失败', 2600); return false; }
    return new Promise((resolve) => {
      let saved = false;
      const dlg = buildDialog({
        title: '云端存储设置（七牛云）',
        width: 600,
        bodyHtml: `<div class="cloud-settings-grid">
          <div class="cloud-settings-row"><label>AccessKey</label><input type="text" id="cloud-ak" autocomplete="off" placeholder="${cfg.accessKeyMasked ? '已配置 ' + escapeHtml(cfg.accessKeyMasked) + '，留空保持不变' : '七牛云 AccessKey'}"></div>
          <div class="cloud-settings-row"><label>SecretKey</label><input type="password" id="cloud-sk" autocomplete="new-password" placeholder="${cfg.hasSecret ? '已配置，留空保持不变' : '七牛云 SecretKey'}"></div>
          <div class="cloud-settings-row"><label>存储桶 Bucket</label><input type="text" id="cloud-bucket" value="${escapeHtml(cfg.bucket || '')}" placeholder="例如 my-notes"></div>
          <div class="cloud-settings-row"><label>空间域名</label><input type="text" id="cloud-domain" value="${escapeHtml(cfg.domain || '')}" placeholder="https://cdn.example.com"></div>
          <div class="cloud-settings-row"><label>云端目录前缀</label><input type="text" id="cloud-prefix" value="${escapeHtml(cfg.prefix || 'yumo-cloud/')}" placeholder="yumo-cloud/"></div>
          <div class="cloud-settings-row"><label>上传区域 Host</label><input type="text" id="cloud-host" value="${escapeHtml(cfg.uploadHost || 'up-z2.qiniup.com')}" placeholder="up-z2.qiniup.com"></div>
          <div class="cloud-settings-row"><label></label><label class="cloud-check"><input type="checkbox" id="cloud-private" ${cfg.private ? 'checked' : ''}> 私有空间（下载链接自动签名）</label></div>
          <div class="cloud-settings-hint">配置只保存在本机 <code>data/cloud.json</code>，不会随开源代码上传。配置一次即可同时用于文档和图片：文档存到「空间桶 / 目录前缀」下，图片存到「目录前缀/images/年/月/」下；打开云端文档后按 Ctrl+S 直接回传七牛云，图片插入后自动使用公网链接。<br>断网时云端文档的编辑会先保存在本机 <code>data/cloud-cache</code> 缓存，联网后自动同步；离线期间如云端文档被其他设备更新，本地版本会另存为冲突副本，不覆盖远端。</div>
          <div class="cloud-settings-msg" id="cloud-settings-msg"></div>
        </div>`,
        footerHtml: `<button class="btn" data-test="1" style="margin-right:auto">测试连接</button><button class="btn primary" data-save="1">保存</button><button class="btn" data-cancel="1">取消</button>`,
        onClose: () => resolve(saved),
        onMount(el, close) {
          const msg = el.querySelector('#cloud-settings-msg');
          const btnSave = el.querySelector('[data-save]');
          const btnTest = el.querySelector('[data-test]');
          const collect = () => ({
            accessKey: el.querySelector('#cloud-ak').value.trim(),
            secretKey: el.querySelector('#cloud-sk').value.trim(),
            bucket: el.querySelector('#cloud-bucket').value.trim(),
            domain: el.querySelector('#cloud-domain').value.trim(),
            prefix: el.querySelector('#cloud-prefix').value.trim(),
            uploadHost: el.querySelector('#cloud-host').value.trim(),
            private: el.querySelector('#cloud-private').checked,
          });
          const saveConfig = async () => {
            const c = await api.call('cloud:setConfig', collect());
            state.cloud.config = c;
            state.cloud.error = '';
            return c;
          };
          btnSave.addEventListener('click', async () => {
            btnSave.disabled = true;
            try {
              const c = await saveConfig();
              if (!c.configured) {
                msg.className = 'cloud-settings-msg err';
                msg.textContent = '请填写完整的 AccessKey、SecretKey、存储桶 Bucket 和空间域名。';
                return;
              }
              saved = true;
              close('save');
              toast('云端存储配置已保存');
              refreshCloudFiles(false);
            } catch (err) {
              msg.className = 'cloud-settings-msg err';
              msg.textContent = '保存失败：' + (err.message || err);
            } finally { btnSave.disabled = false; }
          });
          btnTest.addEventListener('click', async () => {
            btnTest.disabled = true;
            msg.className = 'cloud-settings-msg';
            msg.textContent = '正在测试连接…';
            try {
              const c = await saveConfig();
              if (!c.configured) {
                msg.className = 'cloud-settings-msg err';
                msg.textContent = '请先填完整的 AccessKey、SecretKey、存储桶 Bucket 和空间域名。';
                return;
              }
              const t = await api.call('cloud:test');
              if (t && t.ok) {
                saved = true;
                msg.className = 'cloud-settings-msg ok';
                msg.textContent = `连接成功：${t.bucket} / ${t.prefix}（当前 ${t.count} 篇，图片目录 ${t.imagePrefix || (t.prefix + 'images/')}）`;
                refreshCloudFiles(false);
              } else {
                msg.className = 'cloud-settings-msg err';
                msg.textContent = '连接失败：' + ((t && t.error) || '未知错误');
              }
            } catch (err) {
              msg.className = 'cloud-settings-msg err';
              msg.textContent = '连接失败：' + (err.message || err);
            } finally { btnTest.disabled = false; }
          });
          el.querySelector('[data-cancel]').addEventListener('click', () => close('cancel'));
        },
      });
      dlg.show();
    });
  }

  async function ensureCloudConfigured() {
    let cfg = state.cloud.config;
    if (!cfg) { try { cfg = await api.call('cloud:getConfig'); } catch (_) { cfg = null; } state.cloud.config = cfg; }
    if (cfg && cfg.configured) return true;
    const ok = await cloudSettingsDialog();
    cfg = state.cloud.config || await api.call('cloud:getConfig').catch(() => null);
    state.cloud.config = cfg;
    return Boolean(ok && cfg && cfg.configured);
  }

  async function openCloudFile(key, opts = {}) {
    if (!key) return false;
    if (!opts.skipGuard && !(await guardUnsaved())) return false;
    try {
      const r = await api.call('cloud:download', { key });
      if (!r || !r.ok) {
        toast('打开云端文件失败：' + ((r && r.error) || '未知错误'), 3200);
        return false;
      }
      if (state.viewMode !== 'ir') await setViewMode('ir');
      await setEditorMarkdown(r.content);
      resetDocState(r.content, null, r.content, key);
      if (r.offline || r.pending) {
        state.cloud.online = false;
        if (!opts.silent) toast(r.pending ? '正在查看尚未同步的本地版本' : '当前离线，正在查看本地缓存版本', 2800);
      }
      decorateHeadings();
      renderCloudList();
      renderCloudMeta();
      updateCloudStatus();
      return true;
    } catch (err) {
      toast('打开云端文件失败：' + (err.message || err), 3200);
      return false;
    }
  }

  async function saveCloudFile(silent = false) {
    if (!state.cloudFile) return await saveToCloudAs(silent);
    const key = state.cloudFile;
    try {
      const content = getMarkdown();
      const r = await api.call('cloud:upload', { key, content });
      if (!r || !r.ok) throw new Error((r && r.error) || '上传失败');
      state.savedContent = content;
      state.currentContent = content;
      state.modified = false;
      updateTitle();
      const now = Date.now();
      const size = new Blob([content]).size;
      const it = state.cloud.items.find((x) => x.key === key);
      if (r.pending) {
        state.cloud.online = false;
        state.cloud.error = r.error || '';
        if (it) {
          it.mtime = now; it.size = size; it.pending = true; it.cached = true;
          it.pendingCreate = Boolean(it.pendingCreate);
        } else {
          state.cloud.items.unshift({ key, name: cloudDisplayName(key), mtime: now, size, pending: true, pendingCreate: true, cached: true });
        }
        if (!silent) toast('已保存到本地缓存，联网后自动同步到七牛云', 3000);
      } else {
        state.cloud.online = true;
        state.cloud.error = '';
        if (it) {
          it.mtime = now; it.size = size; it.pending = false; it.pendingCreate = false; it.cached = true;
          if (r.url) it.url = r.url;
        } else {
          await refreshCloudFiles(false);
        }
        if (!silent) toast('已保存到七牛云');
      }
      renderCloudMeta();
      renderCloudList();
      updateCloudStatus();
      return true;
    } catch (err) {
      toast('保存到云端失败：' + (err.message || err), 3400);
      return false;
    }
  }

  function uniqueCloudName(baseNameRaw) {
    const prefix = (state.cloud.config && state.cloud.config.prefix) || 'yumo-cloud/';
    const names = new Set(state.cloud.items.map((i) => i.key));
    const n = normalizeCloudFileName(baseNameRaw);
    if (!n) return null;
    if (!names.has(prefix + n)) return n;
    const dot = n.lastIndexOf('.');
    const stem = dot > 0 ? n.slice(0, dot) : n;
    const ext = dot > 0 ? n.slice(dot) : '';
    let i = 1;
    while (names.has(prefix + `${stem}_${i}${ext}`)) i += 1;
    return `${stem}_${i}${ext}`;
  }

  async function newCloudDocument() {
    if (!(await guardUnsaved())) return false;
    if (!(await ensureCloudConfigured())) return false;
    const prefix = state.cloud.config.prefix;
    const input = await showInputDialog({
      title: '新建云文档',
      label: `文件名（保存到七牛云 ${prefix}）：`,
      value: '未命名.md',
      placeholder: '例如 周报.md',
      okLabel: '创建',
    });
    if (!input) return false;
    if (!normalizeCloudFileName(input)) { toast('文件名不合法', 2600); return false; }
    const name = uniqueCloudName(input);
    if (!name) { toast('文件名不合法', 2600); return false; }
    const key = prefix + name;
    try {
      const r = await api.call('cloud:upload', { key, content: '' });
      if (!r || !r.ok) throw new Error((r && r.error) || '上传失败');
      if (r.pending) {
        state.cloud.online = false;
        state.cloud.error = r.error || '';
        if (!state.cloud.items.some((i) => i.key === key)) {
          state.cloud.items.unshift({ key, name, mtime: Date.now(), size: 0, pending: true, pendingCreate: true, cached: true });
        }
        renderCloudMeta();
        renderCloudList();
        await openCloudFile(key, { skipGuard: true, silent: true });
        toast('当前离线，已新建本地云文档「' + name + '」，联网后自动上传', 3200);
        return true;
      }
      await refreshCloudFiles(false);
      await openCloudFile(key, { skipGuard: true, silent: true });
      toast('已创建云端文档：' + name);
      return true;
    } catch (err) {
      toast('新建云文档失败：' + (err.message || err), 3200);
      return false;
    }
  }

  async function saveToCloudAs(silent = false) {
    if (!(await ensureCloudConfigured())) return false;
    const content = getMarkdown();
    const prefix = state.cloud.config.prefix;
    const defaultName = state.cloudFile ? cloudDisplayName(state.cloudFile) : (state.currentFile ? baseName(state.currentFile) : (state.untitledName || '未命名.md'));
    const input = await showInputDialog({
      title: '保存到云端',
      label: `文件名（保存到七牛云 ${prefix}）：`,
      value: defaultName,
      placeholder: '例如 项目笔记.md',
      okLabel: '保存到云端',
    });
    if (!input) return false;
    const name = normalizeCloudFileName(input);
    if (!name) { toast('文件名不合法：不能包含空目录、"." 或 ".."', 3000); return false; }
    const key = prefix + name;
    if (state.cloud.items.some((i) => i.key === key)) {
      const ok = await showConfirmDialog({ title: '覆盖云端文件', text: `云端已经存在“${name}”，要覆盖它吗？`, okLabel: '覆盖' });
      if (!ok) return false;
    }
    try {
      const r = await api.call('cloud:upload', { key, content });
      if (!r || !r.ok) throw new Error((r && r.error) || '上传失败');
      state.currentFile = null;
      state.cloudFile = key;
      state.savedContent = content;
      state.currentContent = content;
      state.modified = false;
      updateTitle();
      updateCloudStatus();
      if (r.pending) {
        state.cloud.online = false;
        state.cloud.error = r.error || '';
        const now = Date.now();
        const size = new Blob([content]).size;
        const it = state.cloud.items.find((x) => x.key === key);
        if (it) {
          it.mtime = now; it.size = size; it.pending = true; it.cached = true;
        } else {
          state.cloud.items.unshift({ key, name, mtime: now, size, pending: true, pendingCreate: true, cached: true });
        }
        renderCloudMeta();
        renderCloudList();
        updateCloudStatus();
        if (!silent) toast('当前离线，已保存到本地缓存：' + name + '，联网后自动同步', 3200);
        return true;
      }
      await refreshCloudFiles(false);
      if (!silent) toast('已保存到七牛云：' + name);
      return true;
    } catch (err) {
      toast('保存到云端失败：' + (err.message || err), 3400);
      return false;
    }
  }

  async function deleteCloudFile(key) {
    if (!key) return false;
    const name = cloudDisplayName(key);
    const ok = await showConfirmDialog({
      title: '删除云端文件',
      text: `确定要从七牛云删除“${name}”吗？此操作不可恢复。`,
      okLabel: '删除', okClass: 'danger',
    });
    if (!ok) return false;
    try {
      const r = await api.call('cloud:delete', { key });
      if (!r || !r.ok) throw new Error((r && r.error) || '删除失败');
      state.cloud.items = state.cloud.items.filter((i) => i.key !== key);
      if (state.cloudFile === key) {
        await setEditorMarkdown('');
        resetDocState('', null, '');
      }
      renderCloudMeta();
      renderCloudList();
      updateCloudStatus();
      toast(r.localOnly ? '已删除本地待同步文档' : '已从七牛云删除');
      return true;
    } catch (err) {
      toast('删除云端文件失败：' + (err.message || err), 3200);
      return false;
    }
  }

  function bindCloudEvents() {
    $('#btn-cloud-new')?.addEventListener('click', newCloudDocument);
    $('#btn-cloud-save-current')?.addEventListener('click', () => saveToCloudAs());
    $('#btn-cloud-refresh')?.addEventListener('click', () => refreshCloudFiles(true));
    $('#btn-cloud-settings')?.addEventListener('click', cloudSettingsDialog);
    $('#cloud-status')?.addEventListener('click', openCloudPanel);
    $('#cloud-list')?.addEventListener('click', (e) => {
      if (e.target.closest('[data-cloud-setup]')) { cloudSettingsDialog(); return; }
      if (e.target.closest('[data-cloud-retry]')) { refreshCloudFiles(true); return; }
      const del = e.target.closest('[data-del-key]');
      if (del) { e.stopPropagation(); deleteCloudFile(del.dataset.delKey); return; }
      const row = e.target.closest('.cloud-row');
      if (row) openCloudFile(row.dataset.key);
    });
  }

  async function expandToFile(fp) {
    if (!state.folder) return;
    let cur = dirName(fp);
    const rootKey = pathKey(state.folder);
    while (cur && isUnderPath(cur, state.folder)) {
      if (!state.treeCache.has(cur)) { try { await loadDir(cur); } catch (_) {} }
      state.expandedDirs.add(cur);
      if (pathKey(cur) === rootKey) break;
      const next = dirName(cur);
      if (next === cur) break;
      cur = next;
    }
  }

  async function deleteCurrentFile() {
    if (state.cloudFile) return await deleteCloudFile(state.cloudFile);
    if (!state.currentFile) { toast('当前文档尚未保存'); return; }
    const name = baseName(state.currentFile);
    const ok = await showConfirmDialog({
      title: '删除文件',
      text: `确定要将“${name}”移到回收站吗？`,
      okLabel: '删除', okClass: 'danger',
    });
    if (!ok) return;
    try {
      await api.call('fs:delete', state.currentFile);
      const parent = dirName(state.currentFile);
      state.savedContent = getMarkdown();
      state.modified = false;
      state.currentFile = null;
      state.untitledName = '未命名.md';
      updateTitle();
      if (state.treeCache.has(parent)) { await loadDir(parent); renderTree(); }
      toast('已移到回收站');
    } catch (err) { toast('删除失败：' + (err.message || err), 2600); }
  }

  function guardUnsaved() {
    if (!state.modified) return Promise.resolve(true);
    const name = state.currentFile ? baseName(state.currentFile) : (state.cloudFile ? cloudDisplayName(state.cloudFile) : state.untitledName);
    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok) => { if (settled) return; settled = true; resolve(ok); };
      const dlg = buildDialog({
        title: '羽墨',
        className: 'dialog-msg',
        bodyHtml: `<div class="msg-icon">${ICON.question}</div><div class="msg-text">是否保存对“${escapeHtml(name)}”的更改？<br><span class="muted">如果不保存，您的更改将会丢失。</span></div>`,
        footerHtml: `<button class="btn primary" data-val="save">保存</button><button class="btn" data-val="discard">不保存</button><button class="btn" data-val="cancel">取消</button>`,
        // 关闭弹窗是唯一结算入口：保存/不保存放行，取消、右上角 X、Esc 都算取消。
        // 不能在 onClose 里无条件 resolve(false)，否则 close('discard') 会先把 Promise 定死为 false。
        onClose: (val) => finish(val === 'save' || val === 'discard'),
        onMount(el, close) {
          el.addEventListener('click', async (e) => {
            const btn = e.target.closest('button[data-val]');
            if (!btn || btn.disabled) return;
            const val = btn.dataset.val;
            if (val === 'save') {
              btn.disabled = true;
              const saved = await saveFile(true);
              if (saved) { close('save'); return; }
              btn.disabled = false;
            } else if (val === 'discard') {
              close('discard');
            } else {
              close('cancel');
            }
          });
        },
      });
      dlg.show();
    });
  }

  async function handleCloseRequest() {
    if (await guardUnsaved()) {
      api.call('window:forceClose').catch(() => {});
    }
  }

  /* ======================================================================
     文件夹与文件树
     ====================================================================== */
  async function loadDir(dir) {
    const res = await api.call('fs:listDir', dir);
    state.treeCache.set(dir, res.items || []);
    return res.items || [];
  }

  function persistOpenedFolders() {
    state.settings.openedFolders = state.folders.slice();
    api.call('settings:set', { openedFolders: state.folders.slice() }).catch(() => {});
  }

  function findOpenedRootFor(dirPath) {
    let best = null;
    let bestLen = -1;
    for (const root of state.folders) {
      if (!isUnderPath(dirPath, root)) continue;
      const len = pathKey(root).length;
      if (len > bestLen) { best = root; bestLen = len; }
    }
    return best;
  }

  async function openFolder(folderPath, opts = {}) {
    try {
      folderPath = String(folderPath || '').replace(/[\\/]+$/, '');
      if (!folderPath) return;
      const key = pathKey(folderPath);
      const existing = state.folders.find((f) => pathKey(f) === key) || folderPath;
      const isNew = !state.folders.some((f) => pathKey(f) === key);
      const res = await api.call('fs:listDir', existing);
      if (isNew) {
        state.folders.unshift(existing);
        if (state.folders.length > MAX_OPEN_FOLDERS) state.folders.length = MAX_OPEN_FOLDERS;
        persistOpenedFolders();
      } else if (opts.moveToFront) {
        state.folders = [existing, ...state.folders.filter((f) => pathKey(f) !== key)];
        persistOpenedFolders();
      }
      state.folder = existing;
      state.treeCache.clear();
      state.treeCache.set(existing, res.items || []);
      state.expandedDirs = new Set([existing]);
      if (opts.openFile) await expandToFile(opts.openFile);
      renderTree();
      updateFileTreeActive();
      $('#folder-label').textContent = baseName(existing);
      $('#sidebar-folder-name').title = state.folders.length > 1 ? state.folders.join('\n') : existing;
      api.call('settings:set', { lastFolder: existing }).catch(() => {});
      if (!opts.fromFileOpen) api.call('settings:pushRecentFolder', existing).catch(() => {});
      if (!opts.keepSidebarTab) setSidebarTab('files');
      if (!opts.keepClosed) setSidebarOpen(true);
    } catch (err) {
      toast('无法读取文件夹：' + (err.message || err), 2800);
    }
  }

  async function removeOpenedFolder(rootPath) {
    const key = pathKey(rootPath);
    state.folders = state.folders.filter((f) => pathKey(f) !== key);
    for (const d of Array.from(state.treeCache.keys())) {
      if (isUnderPath(d, rootPath)) state.treeCache.delete(d);
    }
    for (const d of Array.from(state.expandedDirs)) {
      if (isUnderPath(d, rootPath)) state.expandedDirs.delete(d);
    }
    if (state.folder && pathKey(state.folder) === key) {
      state.folder = state.folders[0] || null;
      if (state.folder) {
        state.treeCache.clear();
        state.expandedDirs = new Set([state.folder]);
        try { await loadDir(state.folder); } catch (_) {}
      }
    }
    persistOpenedFolders();
    api.call('settings:set', { lastFolder: state.folder || '' }).catch(() => {});
    renderTree();
    updateFileTreeActive();
    toast('已从侧栏移除，文件未被删除');
  }

  async function toggleDir(dirPath) {
    if (state.expandedDirs.has(dirPath)) {
      state.expandedDirs.delete(dirPath);
      renderTree();
      return;
    }
    state.expandedDirs.add(dirPath);
    if (!state.treeCache.has(dirPath)) {
      try { await loadDir(dirPath); }
      catch (err) { toast('无法读取文件夹', 2000); state.expandedDirs.delete(dirPath); }
    }
    renderTree();
  }

  function makeTreeRow(item, level, isRoot = false) {
    const row = document.createElement('div');
    const active = !item.isDir && state.currentFile && pathKey(item.path) === pathKey(state.currentFile);
    row.className = 'tree-row' + (active ? ' active' : '');
    if (isRoot && state.folder && pathKey(item.path) === pathKey(state.folder)) row.classList.add('root-current');
    row.dataset.path = item.path;
    row.dataset.dir = item.isDir ? '1' : '0';
    row.dataset.root = isRoot ? '1' : '0';
    row.style.paddingLeft = (2 + level * 13) + 'px';
    const expanded = item.isDir && state.expandedDirs.has(item.path);
    row.classList.toggle('is-dir', Boolean(item.isDir));
    row.classList.toggle('expanded', expanded);
    const chev = document.createElement('span');
    chev.className = 'tree-chevron' + (expanded ? ' expanded' : '');
    chev.innerHTML = ICON.chevron;
    if (!item.isDir) chev.classList.add('empty');
    row.appendChild(chev);
    const icon = document.createElement('span');
    icon.className = 'tree-icon';
    if (item.isDir) {
      icon.classList.add('dir-icon');
      icon.innerHTML = expanded ? ICON.folderOpen : ICON.folder;
    } else {
      const isMd = /\.md$/i.test(item.name);
      icon.classList.toggle('md-icon', isMd);
      icon.innerHTML = isMd ? ICON.markdown : ICON.file;
    }
    row.appendChild(icon);
    const label = document.createElement('span');
    label.className = 'tree-label';
    label.textContent = item.name;
    label.title = item.name;
    row.appendChild(label);
    return row;
  }

  function appendTreeBranch(container, dirPath, level) {
    const items = state.treeCache.get(dirPath) || [];
    const branch = document.createElement('div');
    branch.className = 'tree-children';
    for (const item of items) {
      branch.appendChild(makeTreeRow(item, level));
      if (item.isDir && state.expandedDirs.has(item.path)) {
        appendTreeBranch(branch, item.path, level + 1);
      }
    }
    container.appendChild(branch);
  }

  function renderTree() {
    const host = $('#file-tree');
    host.innerHTML = '';
    if (!state.folders.length) {
      host.innerHTML = `<div class="tree-empty">尚未打开文件夹<br><span class="link-btn" id="empty-open-folder">打开文件夹</span></div>`;
      const b = $('#empty-open-folder');
      if (b) b.addEventListener('click', openFolderDialog);
      $('#folder-label').textContent = '未打开文件夹';
      $('#sidebar-folder-name').title = '';
      return;
    }
    for (const root of state.folders) {
      const wrap = document.createElement('div');
      wrap.className = 'tree-root';
      wrap.dataset.path = root;
      const rootRow = makeTreeRow({ name: baseName(root), path: root, isDir: true }, 0, true);
      wrap.appendChild(rootRow);
      if (state.expandedDirs.has(root)) appendTreeBranch(wrap, root, 1);
      host.appendChild(wrap);
    }
    const current = state.folder || state.folders[0];
    $('#folder-label').textContent = baseName(current);
    $('#sidebar-folder-name').title = state.folders.length > 1 ? state.folders.join('\n') : current;
  }

  function updateFileTreeActive() {
    $$('#file-tree .tree-row').forEach((row) => {
      const isActive = !state.currentFile ? false : pathKey(row.dataset.path) === pathKey(state.currentFile);
      row.classList.toggle('active', isActive);
      if (isActive) {
        row.scrollIntoView({ block: 'nearest' });
        const icon = row.querySelector('.tree-icon');
        if (icon && state.currentFile) {
          const isMd = /\.(md|markdown)$/i.test(state.currentFile);
          icon.classList.toggle('md-icon', isMd);
          icon.innerHTML = isMd ? ICON.markdown : ICON.file;
        }
      }
    });
  }

  function bindTreeEvents() {
    const host = $('#file-tree');
    host.addEventListener('click', async (e) => {
      const row = e.target.closest('.tree-row');
      if (!row) return;
      const itemPath = row.dataset.path;
      const isDir = row.dataset.dir === '1';
      if (isDir) {
        await toggleDir(itemPath);
      } else {
        await openFileByPath(itemPath);
      }
    });
    host.addEventListener('contextmenu', (e) => {
      const row = e.target.closest('.tree-row');
      if (!row) return;
      e.preventDefault();
      showTreeContextMenu(row, e.clientX, e.clientY);
    });
  }

  function showTreeContextMenu(row, x, y) {
    closeAllDropdowns();
    const itemPath = row.dataset.path;
    const isDir = row.dataset.dir === '1';
    const isRoot = row.dataset.root === '1';
    const dir = isDir ? itemPath : dirName(itemPath);
    let el;
    const items = [
      { label: '新建文件...', action: () => createNewFileIn(dir) },
      { label: '新建文件夹...', action: () => createNewFolderIn(dir) },
      { sep: true },
      { label: '重命名...', action: () => renameTreeItem(itemPath, isDir) },
      { label: '删除', action: () => deleteTreeItem(itemPath, isDir) },
      { sep: true },
      { label: '在资源管理器中显示', action: () => api.call('fs:showInFolder', itemPath) },
      { label: '复制路径', action: () => copyText(itemPath) },
    ];
    if (isRoot) {
      items.push({ sep: true }, { label: '从侧栏移除文件夹（不删除文件）', action: () => removeOpenedFolder(itemPath) });
    }
    el = buildDropdown(items, x, y);
    $('#dropdown-layer').appendChild(el);
  }

  async function createNewFileIn(dir, nameHint) {
    if (!(await guardUnsaved())) return;
    let name = nameHint;
    if (name == null) {
      name = await showInputDialog({ title: '新建文件', label: '文件名：', value: '未命名.md' });
    }
    if (!name) return;
    try {
      const fp = await api.call('fs:createFile', { dir, name });
      await loadDir(dir);
      state.expandedDirs.add(dir);
      let p = dir;
      if (state.folder) {
        while (pathKey(p) !== pathKey(state.folder) && pathKey(p).startsWith(pathKey(state.folder))) {
          state.expandedDirs.add(p);
          if (!state.treeCache.has(p)) await loadDir(p).catch(() => {});
          const n = dirName(p); if (n === p) break; p = n;
        }
      }
      renderTree();
      await openFileByPath(fp, { skipGuard: true });
    } catch (err) { toast('新建文件失败：' + (err.message || err), 2600); }
  }

  async function createNewFolderIn(dir) {
    const name = await showInputDialog({ title: '新建文件夹', label: '文件夹名：', value: '新建文件夹' });
    if (!name) return;
    try {
      await api.call('fs:createFolder', { dir, name });
      await loadDir(dir);
      state.expandedDirs.add(dir);
      renderTree();
    } catch (err) { toast('新建文件夹失败：' + (err.message || err), 2600); }
  }

  async function renameTreeItem(itemPath, isDir) {
    const oldName = baseName(itemPath);
    const name = await showInputDialog({ title: '重命名', label: '新名称：', value: oldName });
    if (!name || name === oldName) return;
    try {
      const newPath = await api.call('fs:rename', { oldPath: itemPath, newName: name });
      const parent = dirName(itemPath);
      state.treeCache.delete(itemPath);
      if (state.currentFile && pathKey(state.currentFile) === pathKey(itemPath)) {
        state.currentFile = newPath;
        updateTitle();
      }
      await loadDir(parent);
      renderTree();
    } catch (err) { toast('重命名失败：' + (err.message || err), 2600); }
  }

  async function deleteTreeItem(itemPath, isDir) {
    const ok = await showConfirmDialog({
      title: '删除',
      text: `确定要将“${baseName(itemPath)}”移到回收站吗？`,
      okLabel: '删除', okClass: 'danger',
    });
    if (!ok) return;
    try {
      await api.call('fs:delete', itemPath);
      const parent = dirName(itemPath);
      state.treeCache.delete(itemPath);
      if (state.currentFile && pathKey(state.currentFile).startsWith(pathKey(itemPath))) {
        state.modified = false;
        state.currentFile = null;
        state.untitledName = '未命名.md';
        updateTitle();
      }
      await loadDir(parent);
      renderTree();
      updateFileTreeActive();
    } catch (err) { toast('删除失败：' + (err.message || err), 2600); }
  }

  async function sidebarNewFile() {
    if (!state.folder) {
      await newDocument();
      return;
    }
    let dir = state.folder;
    if (state.currentFile && pathKey(state.currentFile).startsWith(pathKey(state.folder))) {
      const d = dirName(state.currentFile);
      if (state.treeCache.has(d)) dir = d;
    }
    await createNewFileIn(dir);
  }

  async function sidebarNewFolder() {
    if (!state.folder) { toast('请先打开一个文件夹'); return; }
    await createNewFolderIn(state.folder);
  }

  /* ======================================================================
     大纲
     ====================================================================== */
  function extractOutline(md) {
    const out = [];
    const lines = String(md || '').split(/\r?\n/);
    let fence = false;
    let math = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*```/.test(line)) { fence = !fence; continue; }
      if (/^\s*\$\$\s*$/.test(line)) { math = !math; continue; }
      if (fence || math) continue;
      const m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (m) {
        const text = m[2].replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`~]/g, '').trim();
        if (text) out.push({ level: m[1].length, text, line: i });
      }
    }
    return out;
  }

  function renderOutline(mdArg) {
    const host = $('#outline-list');
    if (!host) return;
    const md = typeof mdArg === 'string' ? mdArg : (state.currentContent || '');
    const items = extractOutline(md);
    if (!items.length) {
      host.innerHTML = '<div class="outline-empty">暂无大纲</div>';
      return;
    }
    host.innerHTML = '';
    items.forEach((it, idx) => {
      const d = document.createElement('div');
      d.className = 'outline-item';
      d.dataset.index = String(idx);
      d.dataset.line = String(it.line);
      d.style.paddingLeft = (10 + (it.level - 1) * 14) + 'px';
      d.textContent = it.text;
      d.title = it.text;
      host.appendChild(d);
    });
  }

  function scrollToOutlineBySourceLine(line) {
    const root = getEditorRoot();
    if (!root) return;
    const hs = Array.from(root.querySelectorAll('h1,h2,h3,h4,h5,h6')).filter((h) => !h.closest('pre, .vditor-ir__preview, .vditor-wysiwyg__preview'));
    if (state.viewMode === 'sv') {
      const scroller = $('#vditor .vditor-sv');
      if (!scroller) return;
      const total = Math.max(1, (state.currentContent || getMarkdown()).split(/\r?\n/).length);
      const ratio = line / total;
      scroller.scrollTo({ top: Math.max(0, ratio * (scroller.scrollHeight - scroller.clientHeight) - 40), behavior: 'smooth' });
      return;
    }
    // Pick the DOM heading whose markdown source position is closest.
    const all = extractOutline(state.currentContent || '');
    const idx = all.findIndex((h) => h.line === line);
    if (idx >= 0 && hs[idx]) hs[idx].scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function bindOutlineEvents() {
    $('#outline-list').addEventListener('click', (e) => {
      const item = e.target.closest('.outline-item');
      if (!item) return;
      scrollToOutlineBySourceLine(Number(item.dataset.line));
    });
  }

  /* ======================================================================
     Vditor 命令封装
     ====================================================================== */
  function vdButton(type) {
    return document.querySelector(`#vditor .vditor-toolbar [data-type="${type}"]`);
  }

  function clickVd(type) {
    const btn = vdButton(type);
    if (!btn) { toast('当前模式不支持该操作'); return false; }
    btn.click();
    return true;
  }

  function setViewMode(mode) {
    if (!vditor || !vditorReady || state.viewMode === mode) return Promise.resolve();
    const btn = document.querySelector(`#vditor .vditor-toolbar button[data-mode="${mode}"]`);
    if (!btn) { toast('无法切换编辑模式'); return Promise.resolve(); }
    try { vditor.blur(); } catch (_) {}
    state.suppressedInputUntil = Date.now() + 250;
    btn.click();
    state.viewMode = mode;
    $('#toggle-source').classList.toggle('active', mode === 'sv');
    setTimeout(() => {
      state.currentContent = getMarkdown();
      state.modified = !sameMarkdown(state.currentContent, state.savedContent);
      updateTitle();
      updateWordCount();
      renderOutline();
      rewriteLocalImages();
      decorateHeadings();
      focusEditor();
    }, 120);
    return sleep(150);
  }

  function toggleSourceMode() {
    setViewMode(state.viewMode === 'sv' ? 'ir' : 'sv');
  }

  function setHeading(level) {
    if (state.viewMode === 'sv') {
      const el = getActiveEditorEl();
      if (!el) return;
      el.focus();
      const ev = new KeyboardEvent('keydown', {
        key: String(level), code: 'Digit' + String(level), ctrlKey: true, altKey: true, bubbles: true, cancelable: true,
      });
      el.dispatchEvent(ev);
      return;
    }
    focusEditor();
    if (level === 0) {
      const action = vdButton('headings');
      if (action) { action.classList.add('vditor-menu--current'); action.click(); action.classList.remove('vditor-menu--current'); }
    } else {
      const panelBtn = document.querySelector(`#vditor .vditor-toolbar button[data-tag="h${level}"]`);
      if (panelBtn) panelBtn.click();
    }
  }

  function currentHeadingLevel() {
    if (state.viewMode === 'sv') {
      const el = getActiveEditorEl();
      if (!el) return 0;
      const sel = window.getSelection();
      let pos = el.textContent.length;
      if (sel && sel.rangeCount) {
        const pre = sel.getRangeAt(0).cloneRange();
        pre.selectNodeContents(el);
        pre.setEnd(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
        pos = pre.toString().length;
      }
      const before = el.textContent.slice(0, pos);
      const line = before.split('\n').pop() || '';
      const m = line.match(/^(#{1,6})\s/);
      return m ? m[1].length : 0;
    }
    const sel = window.getSelection();
    const node = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : document.activeElement;
    const el = node && node.nodeType === 3 ? node.parentElement : node;
    const h = el && el.closest && el.closest('h1,h2,h3,h4,h5,h6');
    if (!h) return 0;
    return Number(h.tagName.slice(1)) || 0;
  }

  function adjustHeading(delta) {
    const cur = currentHeadingLevel();
    if (!cur) { if (delta < 0) setHeading(1); return; }
    let next = cur + delta;
    if (next < 1) next = 0;
    if (next > 6) next = 6;
    setHeading(next);
  }

  function insertMarkdownBlock(md) {
    focusEditor();
    try {
      vditor.insertValue(md, true);
      scheduleMetaUpdate();
    } catch (err) { toast('插入失败'); }
  }

  function insertTable(rows, cols) {
    rows = Math.max(2, rows || 3); cols = Math.max(1, cols || 3);
    const header = '| ' + Array.from({ length: cols }, (_, i) => `列 ${i + 1}`).join(' | ') + ' |';
    const sep = '| ' + Array.from({ length: cols }, () => '---').join(' | ') + ' |';
    const body = Array.from({ length: rows - 1 }, () => '| ' + Array.from({ length: cols }, () => '   ').join(' | ') + ' |');
    insertMarkdownBlock(`\n${header}\n${sep}\n${body.join('\n')}\n\n`);
  }

  function insertCodeBlock(lang = '') {
    focusEditor();
    const selText = vditor.getSelection();
    if (selText && selText.trim()) {
      insertMarkdownBlock('\n```' + lang + '\n' + selText + '\n```\n\n');
    } else {
      insertMarkdownBlock('\n```' + lang + '\n\n```\n\n');
    }
  }

  function insertMathBlock() {
    focusEditor();
    const selText = vditor.getSelection();
    insertMarkdownBlock('\n$$\n' + (selText && selText.trim() ? selText : '') + '\n$$\n\n');
  }

  function wrapSelection(before, after, placeholder) {
    focusEditor();
    try {
      const selText = vditor.getSelection();
      if (selText) insertMarkdownBlock(before + selText + after);
      else insertMarkdownBlock(before + (placeholder || '') + after);
    } catch (_) { insertMarkdownBlock(before + (placeholder || '') + after); }
  }

  async function insertLink() {
    focusEditor();
    const selText = vditor ? vditor.getSelection() : '';
    openLinkDialog(selText);
  }

  function applyInlineCommand(cmd) {
    focusEditor();
    if (cmd === 'underline') {
      wrapSelection('<u>', '</u>', '下划线文字');
      return;
    }
    if (cmd === 'highlight') {
      wrapSelection('==', '==', '高亮文字');
      return;
    }
    if (cmd === 'comment') {
      wrapSelection('<!-- ', ' -->', '注释');
      return;
    }
    clickVd(cmd);
  }

  async function openLinkDialog(presetText = '') {
    // Read selection link target when cursor is inside a link
    let presetUrl = '';
    if (state.viewMode !== 'sv') {
      const sel = window.getSelection();
      const n = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
      const a = n && (n.nodeType === 3 ? n.parentElement : n)?.closest?.('a[href]');
      if (a) presetUrl = a.getAttribute('href') || '';
    }
    const res = await showFormDialog({
      title: '插入超链接',
      fields: [
        { name: 'text', label: '文本：', value: presetText || '', placeholder: '链接文本' },
        { name: 'url', label: '链接地址：', value: presetUrl || 'https://', placeholder: 'https://' },
      ],
      okLabel: '确定',
    });
    if (!res) return;
    const text = res.text || res.url;
    const md = `[${text}](${res.url})`;
    focusEditor();
    try {
      if (vditor.getSelection()) {
        vditor.updateValue(md);
      } else {
        vditor.insertValue(md, true);
      }
      scheduleMetaUpdate();
    } catch (_) { insertMarkdownBlock(md); }
  }

  function imageActionPref() {
    const v = state.settings && state.settings.imageInsertAction;
    return v === 'cloud' || v === 'copy' || v === 'link' ? v : '';
  }

  // 同步判断“现在插入图片是否走云端”，用于粘贴/拖拽事件里即时决定是否拦截。
  function resolveImageActionNow() {
    const pref = imageActionPref();
    if (pref) return pref;
    const cfg = state.cloud.config;
    return cfg && cfg.configured ? 'cloud' : 'copy';
  }

  async function getImageInsertAction(forceCloud = false) {
    if (forceCloud) return 'cloud';
    const pref = imageActionPref();
    if (pref) return pref;
    let cfg = state.cloud.config;
    if (!cfg) {
      try { cfg = await api.call('cloud:getConfig'); state.cloud.config = cfg; } catch (_) { cfg = null; }
    }
    return cfg && cfg.configured ? 'cloud' : 'copy';
  }

  function imageAltFromName(name) {
    const base = String(name || 'image').replace(/\\/g, '/').split('/').pop().replace(/\.[^.]+$/, '');
    return (base || 'image').replace(/[\[\]\\]/g, '');
  }

  function insertCloudImageMarkdown(r, fallbackName) {
    const alt = imageAltFromName(r.name || fallbackName || 'image');
    insertMarkdownBlock(`\n![${alt}](${r.url})\n\n`);
  }

  function isImageInsertedFile(file) {
    if (!file) return false;
    return /^image\//i.test(file.type || '') || /\.(png|jpe?g|gif|webp|bmp|svg|ico)$/i.test(file.name || '');
  }

  function isEditorActiveForImagePaste() {
    const ae = document.activeElement;
    if (ae && ae.closest && ae.closest('#editor-container')) return true;
    const sel = window.getSelection();
    const node = sel && sel.anchorNode;
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    return Boolean(el && el.closest && el.closest('#editor-container'));
  }

  async function uploadImagePathToCloud(fp) {
    const r = await api.call('cloud:uploadImage', { filePath: fp });
    if (!r || !r.ok) throw new Error((r && r.error) || '上传图片失败');
    return r;
  }

  async function uploadImageBlobToCloud(file) {
    const fp = api.pathForFile ? api.pathForFile(file) : '';
    if (fp) return uploadImagePathToCloud(fp);
    const dataUrl = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => reject(fr.error || new Error('读取图片失败'));
      fr.readAsDataURL(file);
    });
    const r = await api.call('cloud:uploadImageData', { base64: dataUrl, name: file.name || '', mime: file.type || '' });
    if (!r || !r.ok) throw new Error((r && r.error) || '上传图片失败');
    return r;
  }

  // 将一张本地图片上传到七牛云并插入 Markdown（供菜单/拖拽/粘贴与自动化测试复用）。
  async function uploadAndInsertImagePath(fp, opts = {}) {
    if (!opts.skipConfigCheck && !(await ensureCloudConfigured())) return null;
    const r = await uploadImagePathToCloud(fp);
    insertCloudImageMarkdown(r, fp);
    return r;
  }

  async function uploadAndInsertImageFiles(files) {
    const list = Array.from(files || []).filter(isImageInsertedFile);
    if (!list.length) return [];
    if (!(await ensureCloudConfigured())) return [];
    toast(`正在上传 ${list.length > 1 ? list.length + ' 张' : ''}图片到七牛云…`, 1800);
    const results = [];
    for (const file of list) {
      try {
        const r = await uploadImageBlobToCloud(file);
        insertCloudImageMarkdown(r, file.name || 'image');
        results.push(r);
      } catch (err) {
        toast('上传图片到云端失败：' + (err.message || err), 4200);
      }
    }
    if (results.length) toast(results.length > 1 ? `已上传 ${results.length} 张图片到七牛云` : '图片已上传到七牛云');
    return results;
  }

  async function insertImageFlow(opts = {}) {
    const forceCloud = Boolean(opts && opts.forceCloud);
    const action = await getImageInsertAction(forceCloud);
    if (action === 'cloud' && !(await ensureCloudConfigured())) return;
    let fp;
    try {
      const r = await api.call('dialog:openFileImage');
      if (Array.isArray(r)) fp = r[0]; else fp = r;
    } catch (err) { toast('选择图片失败'); return; }
    if (!fp) return;
    if (action === 'cloud') {
      toast('正在上传图片到七牛云…', 1800);
      try {
        const r = await uploadImagePathToCloud(fp);
        insertCloudImageMarkdown(r, fp);
        toast('图片已上传到七牛云');
      } catch (err) { toast('上传图片到云端失败：' + (err.message || err), 4200); }
      return;
    }
    let srcForMarkdown = fp;
    let srcForEditor = fp;
    if (state.currentFile) {
      try {
        if (action === 'copy') {
          const assetsDir = joinPath(dirName(state.currentFile), 'assets');
          const dest = await api.call('fs:copyFile', { src: fp, destDir: assetsDir, name: baseName(fp) });
          srcForMarkdown = 'assets/' + baseName(dest);
          srcForEditor = location.origin + '/local-file?path=' + encodeURIComponent(dest);
        } else {
          srcForMarkdown = fp.replace(/\\/g, '/');
          srcForEditor = location.origin + '/local-file?path=' + encodeURIComponent(fp);
        }
      } catch (err) { toast('复制图片失败，使用原路径'); }
    } else {
      srcForEditor = location.origin + '/local-file?path=' + encodeURIComponent(fp);
    }
    const alt = imageAltFromName(fp);
    insertMarkdownBlock(`\n![${alt}](${srcForMarkdown})\n\n`);
    setTimeout(rewriteLocalImages, 120);
  }

  function clearStyle() {
    focusEditor();
    try {
      const selText = vditor.getSelection();
      if (!selText) return;
      const plain = selText.replace(/[*_~`#>]/g, '');
      vditor.updateValue(plain);
      scheduleMetaUpdate();
    } catch (_) {}
  }

  function toggleTaskState() {
    const sel = window.getSelection();
    if (state.viewMode === 'sv') {
      const el = getActiveEditorEl();
      if (!el) return;
      const text = getMarkdown();
      const elText = el.textContent;
      const pos = getCaretOffsetInElement(el);
      const before = text.slice(0, Math.min(text.length, pos));
      const idx = before.lastIndexOf('[ ]');
      const idx2 = before.lastIndexOf('[x]');
      const at = Math.max(idx, idx2);
      if (at >= 0) {
        const replacement = idx > idx2 ? '[x]' : '[ ]';
        const next = text.slice(0, at) + replacement + text.slice(at + 3);
        vditor.setValue(next, true);
        state.currentContent = next;
        scheduleMetaUpdate();
      }
      return;
    }
    // In IR: let Vditor's check toolbar toggle the current task list item.
    clickVd('check');
  }

  function getCaretOffsetInElement(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return el.textContent.length;
    const range = sel.getRangeAt(0).cloneRange();
    const pre = document.createRange();
    pre.selectNodeContents(el);
    pre.setEnd(range.endContainer, range.endOffset);
    return pre.toString().length;
  }

  function indentList(direction) {
    focusEditor();
    clickVd(direction === 'in' ? 'indent' : 'outdent');
  }

  function insertBeforeAfter(where) {
    focusEditor();
    clickVd(where === 'before' ? 'insert-before' : 'insert-after');
  }

  function copyText(text) {
    if (!text) return;
    navigator.clipboard.writeText(text).catch(() => api.call('clipboard:write', { text }).catch(() => {}));
  }

  function getSelectionMarkdown() {
    const root = getEditorRoot();
    const sel = window.getSelection();
    if (!root || !sel || !sel.rangeCount) return '';
    if (state.viewMode === 'sv') return sel.toString() || '';
    if (!sel.anchorNode || !root.contains(sel.anchorNode)) return '';
    if (sel.isCollapsed || !sel.toString()) return '';
    try {
      const tmp = document.createElement('div');
      tmp.appendChild(sel.getRangeAt(0).cloneContents());
      const lute = vditor && vditor.vditor && vditor.vditor.lute;
      if (lute && typeof lute.VditorIRDOM2Md === 'function') {
        const md = lute.VditorIRDOM2Md(tmp.innerHTML).trim();
        if (md) return md;
      }
    } catch (_) {}
    return sel.toString();
  }

  function isTransparentColor(c) {
    const s = String(c || '').replace(/\s+/g, '');
    return !s || s === 'transparent' || /^rgba\([^)]*,0(?:\.0+)?\)$/i.test(s);
  }

  function opaqueCssColor(color) {
    const s = String(color || '').trim();
    if (!s || s === 'transparent') return '';
    const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\s*\)$/i.exec(s);
    if (!m) return s;
    const alpha = m[4] === undefined ? 1 : Number(m[4]);
    if (!alpha) return '';
    const mix = (v) => Math.round(Number(v) * alpha + 255 * (1 - alpha));
    return `rgb(${mix(m[1])}, ${mix(m[2])}, ${mix(m[3])})`;
  }

  async function buildClipboardHtml(md) {
    const body = await renderHtmlForExport(md);
    const css = await loadExportCss();
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:800px;height:600px;border:0;visibility:hidden;pointer-events:none;';
    document.body.appendChild(frame);
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('复制样式准备超时')), 3000);
        frame.onload = () => { clearTimeout(timer); resolve(); };
        frame.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style></head><body data-theme="${escapeHtml(state.theme)}" class="yumo-export"><div id="write" class="vditor-reset">${body}</div></body></html>`;
      });
      const doc = frame.contentDocument;
      const root = doc && doc.getElementById('write');
      if (!root) throw new Error('无法准备复制样式');
      if (state.theme === 'jade') {
        root.querySelectorAll('h2').forEach((h2) => {
          if (h2.querySelector('.h2-ch')) return;
          const inner = h2.innerHTML || escapeHtml(h2.textContent || '');
          h2.innerHTML = `<span class="h2-ch">${inner}</span>`;
        });
      }
      root.querySelectorAll('li.vditor-task input[type="checkbox"]').forEach((inp) => {
        const mark = doc.createElement('span');
        mark.textContent = inp.checked || inp.hasAttribute('checked') ? '☑ ' : '☐ ';
        mark.setAttribute('data-task-mark', '1');
        inp.replaceWith(mark);
      });
      const win = doc.defaultView;
      const sides = ['Top', 'Right', 'Bottom', 'Left'];
      const baseProps = ['font-family', 'font-size', 'font-weight', 'color', 'line-height', 'text-decoration-line', 'vertical-align', 'border-collapse', 'letter-spacing'];
      const boxProps = ['margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left'];
      const radiusProps = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'];
      const styled = Array.from(root.querySelectorAll('*')).map((el) => {
        const cs = win.getComputedStyle(el);
        const out = [];
        for (const p of baseProps) {
          const v = cs.getPropertyValue(p);
          if (!v || v === 'normal' || v === 'none' || v === 'auto' || v === 'baseline' || v === 'separate') continue;
          if (p === 'letter-spacing' && v === '0px') continue;
          out.push(`${p}:${v}`);
        }
        if (cs.fontStyle === 'italic') out.push('font-style:italic');
        if (cs.display === 'inline-block') out.push('display:inline-block');
        if (el.tagName === 'A') out.push('text-decoration:none');
        if (el.tagName === 'LI' && el.querySelector('[data-task-mark]')) out.push('list-style-type:none');
        for (const b of boxProps) {
          const v = cs.getPropertyValue(b);
          if (v && v !== '0px') out.push(`${b}:${v}`);
        }
        for (const s of sides) {
          const key = 'border-' + s.toLowerCase();
          const w = cs.getPropertyValue(key + '-width');
          const st = cs.getPropertyValue(key + '-style');
          if (st && st !== 'none' && w && w !== '0px') out.push(`${key}:${w} ${st} ${cs.getPropertyValue(key + '-color')}`);
        }
        for (const r of radiusProps) {
          const v = cs.getPropertyValue(r);
          if (v && v !== '0px') out.push(`${r}:${v}`);
        }
        if (cs.boxShadow && cs.boxShadow !== 'none') out.push(`box-shadow:${cs.boxShadow}`);
        let bg = cs.backgroundColor;
        if (isTransparentColor(bg)) {
          if (el.tagName === 'PRE') {
            const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\s*\)/i.exec(cs.backgroundImage || '');
            bg = m ? `rgba(${m[1]},${m[2]},${m[3]},${m[4] || 1})` : (state.theme === 'dusk' ? 'transparent' : '#f8f8f8');
          } else {
            bg = '';
          }
        }
        const solidBg = opaqueCssColor(bg);
        if (solidBg) out.push(`background-color:${solidBg}`);
        if (el.tagName === 'PRE') out.push('white-space:pre-wrap', 'word-break:break-word', 'overflow-x:auto');
        if (el.tagName === 'TABLE') out.push('width:100%');
        if (el.tagName === 'IMG') out.push('max-width:100%', 'height:auto');
        if (el.tagName === 'HR') out.push('height:2px', 'border:0', 'overflow:hidden');
        return [el, out.join(';')];
      });
      for (const [el, style] of styled) {
        if (style) el.setAttribute('style', style);
        el.removeAttribute('class');
        el.removeAttribute('data-task-mark');
        if (el.id && /^h[1-6]$/i.test(el.tagName)) el.removeAttribute('id');
      }
      return root.innerHTML;
    } finally {
      frame.remove();
    }
  }

  async function copyRichSelection(md, plain) {
    const seq = (state._copySeq = (state._copySeq || 0) + 1);
    try {
      const html = await buildClipboardHtml(md);
      if (seq !== state._copySeq) return;
      await api.call('clipboard:write', { text: plain, html });
    } catch (err) {
      console.error('复制富文本失败', err);
    }
  }

  function escapePlainForMarkdown(text) {
    let s = String(text ?? '').replace(/\r\n?/g, '\n');
    s = s.replace(/\\/g, '\\\\').replace(/([`*_~\[\]<>$|&])/g, '\\$1').replace(/==/g, '\\=\\=');
    s = s.replace(/^(\s*)(#{1,6}\s)/gm, '$1\\$2');
    s = s.replace(/^(\s*)([-+])(?=\s|$)/gm, '$1\\$2');
    s = s.replace(/^(\s*\d+)([.)])(?=\s)/gm, '$1\\$2');
    s = s.replace(/^(\s*)(-{3,})(\s*)$/gm, (m, a, b, c) => a + b.replace(/-/g, '\\-') + c);
    return s;
  }

  async function copyAs(kind) {
    if (kind === 'markdown') {
      const sel = getSelectionMarkdown();
      copyText(sel || getMarkdown());
      return;
    }
    if (kind === 'plain') {
      const sel = window.getSelection() ? window.getSelection().toString() : '';
      copyText(sel || getPlainEditorText());
      return;
    }
    if (kind === 'html') {
      const root = getEditorRoot();
      let html = '';
      if (state.viewMode !== 'sv' && root) {
        const clone = root.cloneNode(true);
        clone.querySelectorAll('.vditor-ir__marker').forEach((n) => n.remove());
        html = clone.innerHTML;
      } else {
        html = escapeHtml(getMarkdown()).replace(/\n/g, '<br>');
      }
      const text = window.getSelection() ? window.getSelection().toString() : getPlainEditorText();
      api.call('clipboard:write', { text, html }).catch(() => {});
      return;
    }
    if (kind === 'simplify') {
      const sel = window.getSelection() ? window.getSelection().toString() : getPlainEditorText();
      copyText(sel.replace(/[*_~`#>]/g, '').replace(/\n{3,}/g, '\n\n'));
    }
  }

  function getPlainEditorText() {
    const root = getEditorRoot();
    if (state.viewMode !== 'sv' && root) {
      const clone = root.cloneNode(true);
      clone.querySelectorAll('.vditor-ir__marker').forEach((n) => n.remove());
      return clone.innerText || clone.textContent || '';
    }
    return state.currentContent || getMarkdown();
  }

  async function pastePlainText() {
    try {
      const clip = await api.call('clipboard:read');
      const text = clip.text || '';
      if (!text) return;
      focusEditor();
      if (state.viewMode === 'sv') {
        document.execCommand('insertText', false, text);
      } else {
        vditor.insertMD(escapePlainForMarkdown(text));
      }
      scheduleMetaUpdate();
    } catch (err) { toast('粘贴失败'); }
  }

  async function deleteCurrentBlock(kind) {
    if (state.viewMode === 'sv') {
      const md = getMarkdown();
      const el = getActiveEditorEl();
      const pos = getCaretOffsetInElement(el);
      const lines = md.split('\n');
      let acc = 0, li = 0;
      for (let i = 0; i < lines.length; i++) {
        if (pos <= acc + lines[i].length + 1) { li = i; break; }
        acc += lines[i].length + 1;
      }
      if (kind === 'line') lines.splice(li, 1);
      else if (kind === 'block') {
        while (li < lines.length && lines[li].trim() !== '') lines.splice(li, 1);
        if (lines[li] === '') lines.splice(li, 1);
      } else {
        while (li > 0 && lines[li - 1].trim() !== '') li--;
        while (li < lines.length && lines[li].trim() !== '') lines.splice(li, 1);
      }
      const next = lines.join('\n');
      vditor.setValue(next, true);
      state.currentContent = next;
      return;
    }
    // IR: select the current block via DOM and delete it
    const root = getEditorRoot();
    if (!root) return;
    const sel = window.getSelection();
    const node = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
    let el = node && (node.nodeType === 3 ? node.parentElement : node);
    if (!el || !root.contains(el)) return;
    let block = el;
    while (block && block.parentElement && block.parentElement !== root) {
      if (/^(P|H[1-6]|BLOCKQUOTE|LI|PRE|DIV)$/i.test(block.tagName) && !block.classList.contains('vditor-ir__marker--pre')) break;
      block = block.parentElement;
    }
    if (kind !== 'line' && block && block !== root) {
      block.remove();
      try { vditor.vditor.ir.element.dispatchEvent(new InputEvent('input', { bubbles: true })); } catch (_) {}
    }
  }

  /* ======================================================================
     查找与替换
     ====================================================================== */
  function openFindPanel(focusReplace = false) {
    state.searchOpen = true;
    $('#search-panel').classList.remove('hidden');
    const sel = vditor ? vditor.getSelection() : '';
    const input = $('#search-input');
    if (sel && !sel.includes('\n') && sel.length < 80) input.value = sel;
    updateSearchCount();
    if (focusReplace) { $('#replace-input').focus(); $('#replace-input').select(); }
    else { input.focus(); input.select(); }
  }

  function closeFindPanel() {
    state.searchOpen = false;
    $('#search-panel').classList.add('hidden');
    focusEditor();
  }

  function countOccurrences(hay, needle, caseSensitive) {
    if (!needle) return 0;
    const h = caseSensitive ? hay : hay.toLowerCase();
    const n = caseSensitive ? needle : needle.toLowerCase();
    let count = 0, pos = 0;
    while ((pos = h.indexOf(n, pos)) !== -1) { count++; pos += n.length; }
    return count;
  }

  function updateSearchCount() {
    const q = $('#search-input').value;
    state.searchCase = $('#search-case').classList.contains('active');
    const count = countOccurrences(getPlainEditorText(), q, state.searchCase);
    const idx = count ? Math.min(state.lastSearchIndex + 1, count) : 0;
    $('#search-count').textContent = `${idx}/${count}`;
  }

  function buildEditorSearchIndex() {
    const root = getEditorRoot();
    if (!root) return null;
    if (state.viewMode === 'sv' && root.tagName === 'TEXTAREA') {
      const text = root.value || '';
      const segments = [{ node: null, start: 0, len: text.length }];
      return { root, isTextarea: true, combined: text, map: null, segments };
    }
    const BLOCK_RE = /^(P|DIV|LI|H[1-6]|BLOCKQUOTE|PRE|TR|TD|TH|UL|OL|TABLE|THEAD|TBODY|HR)$/;
    const segments = [];
    const map = [];
    let combined = '';
    let lastBlock = null;
    let node;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p || p.closest('.vditor-ir__marker')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    while ((node = walker.nextNode())) {
      const text = node.nodeValue || '';
      if (!text) continue;
      let block = node.parentElement;
      while (block && block !== root && !BLOCK_RE.test(block.tagName)) block = block.parentElement;
      if (lastBlock !== null && block !== lastBlock) {
        combined += '\n';
        map.push(null);
      }
      lastBlock = block;
      const start = combined.length;
      segments.push({ node, start, len: text.length });
      for (let i = 0; i < text.length; i++) map.push({ node, offset: i });
      combined += text;
    }
    return { root, isTextarea: false, combined, map, segments };
  }

  function domPosToSearchIndex(index, node, offset) {
    if (!node) return -1;
    if (index.isTextarea) return Math.min(offset, index.combined.length);
    if (node.nodeType === 3) {
      const seg = index.segments.find((s) => s.node === node);
      if (seg) return seg.start + Math.min(offset, seg.len);
    }
    try {
      const r = document.createRange();
      r.setStart(node, offset);
      r.collapse(true);
      for (const s of index.segments) {
        if (r.comparePoint(s.node, 0) >= 0) return s.start;
      }
      return index.combined.length;
    } catch (_) {
      return -1;
    }
  }

  function findInEditorAndSelect(query, backwards = false) {
    if (!query) return { ok: false, index: -1, total: 0 };
    const index = buildEditorSearchIndex();
    if (!index) return { ok: false, index: -1, total: 0 };
    if (index.isTextarea) {
      const hay = state.searchCase ? index.combined : index.combined.toLowerCase();
      const needle = state.searchCase ? query : query.toLowerCase();
      const starts = [];
      let pos = 0;
      while (needle && (pos = hay.indexOf(needle, pos)) !== -1) { starts.push(pos); pos += needle.length; }
      const total = starts.length;
      if (!total) return { ok: false, index: -1, total: 0 };
      const el = index.root;
      const selStart = el.selectionStart || 0;
      const selEnd = el.selectionEnd || 0;
      const cur = starts.findIndex((s) => s === selStart && s + needle.length === selEnd);
      let idx;
      if (!backwards) {
        const from = cur >= 0 ? selEnd : selStart;
        idx = starts.findIndex((s) => s >= from);
        if (idx < 0) idx = 0;
      } else {
        const from = cur >= 0 ? selStart : selStart;
        idx = -1;
        for (let i = starts.length - 1; i >= 0; i--) if (starts[i] + needle.length <= from) { idx = i; break; }
        if (idx < 0) idx = total - 1;
      }
      el.focus();
      el.setSelectionRange(starts[idx], starts[idx] + needle.length);
      return { ok: true, index: idx, total };
    }
    const hay = state.searchCase ? index.combined : index.combined.toLowerCase();
    const needle = state.searchCase ? query : query.toLowerCase();
    const matches = [];
    let pos = 0;
    while (needle && (pos = hay.indexOf(needle, pos)) !== -1) {
      const mapStart = index.map[pos];
      const mapEnd = index.map[pos + needle.length - 1];
      if (mapStart && mapEnd) matches.push({ start: pos, end: pos + needle.length, mapStart, mapEnd });
      pos += needle.length;
    }
    const total = matches.length;
    if (!total) return { ok: false, index: -1, total: 0 };
    const sel = window.getSelection();
    let selStart = -1;
    let selEnd = -1;
    let cur = -1;
    if (sel && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (index.root.contains(r.startContainer) && index.root.contains(r.endContainer)) {
        selStart = domPosToSearchIndex(index, r.startContainer, r.startOffset);
        selEnd = domPosToSearchIndex(index, r.endContainer, r.endOffset);
        cur = matches.findIndex((m) => m.start === selStart && m.end === selEnd);
      }
    }
    let idx = -1;
    if (!backwards) {
      if (cur >= 0) {
        idx = matches.findIndex((m) => m.start >= matches[cur].end);
      } else if (selStart >= 0) {
        idx = matches.findIndex((m) => m.start >= selStart);
      } else {
        idx = 0;
      }
      if (idx < 0) idx = 0;
    } else {
      if (cur >= 0) {
        for (let i = 0; i < total; i++) if (matches[i].end <= matches[cur].start) idx = i;
      } else if (selStart >= 0) {
        for (let i = 0; i < total; i++) if (matches[i].end <= selStart) idx = i;
      } else {
        idx = total - 1;
      }
      if (idx < 0) idx = total - 1;
    }
    const m = matches[idx];
    const range = document.createRange();
    range.setStart(m.mapStart.node, m.mapStart.offset);
    range.setEnd(m.mapEnd.node, m.mapEnd.offset + 1);
    if (state.viewMode === 'ir' || state.viewMode === 'wysiwyg') focusEditor();
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    const el = m.mapStart.node.parentElement;
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', inline: 'nearest' });
    return { ok: true, index: idx, total };
  }

  function findInDocument(query, backwards = false) {
    if (!query) return false;
    const r = findInEditorAndSelect(query, backwards);
    if (!r.ok) toast('未找到“' + query + '”', 1200);
    return r.ok;
  }

  function searchNext(backwards = false) {
    const q = $('#search-input').value;
    if (!q) return;
    const r = findInEditorAndSelect(q, backwards);
    if (r.ok) {
      $('#search-count').textContent = `${r.index + 1}/${r.total}`;
    } else {
      $('#search-count').textContent = `0/${r.total}`;
      toast('未找到“' + q + '”', 1200);
    }
  }

  function replaceOne() {
    const q = $('#search-input').value;
    const r = $('#replace-input').value;
    if (!q) return;
    const isMatch = (s) => state.searchCase ? s === q : s.toLowerCase() === q.toLowerCase();
    const root = getEditorRoot();
    const editorSelection = () => {
      if (state.viewMode === 'sv' && root && root.tagName === 'TEXTAREA') {
        return document.activeElement === root ? root.value.slice(root.selectionStart, root.selectionEnd) : '';
      }
      const s = window.getSelection();
      if (!s || !s.rangeCount || !root || !root.contains(s.anchorNode) || !root.contains(s.focusNode)) return '';
      return s.toString();
    };
    let selected = editorSelection();
    if (!isMatch(selected)) {
      searchNext(false);
      selected = editorSelection();
      if (!isMatch(selected)) return;
    }
    if (state.viewMode === 'sv') {
      document.execCommand('insertText', false, r);
    } else {
      vditor.updateValue(r);
    }
    scheduleMetaUpdate();
    setTimeout(() => searchNext(false), 80);
  }

  function replaceAll() {
    const q = $('#search-input').value;
    if (!q) return;
    const r = $('#replace-input').value;
    const md = getMarkdown();
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), state.searchCase ? 'g' : 'gi');
    const beforeCount = countOccurrences(getPlainEditorText(), q, state.searchCase);
    const next = md.replace(re, () => r);
    if (next === md) { toast('未找到匹配项'); return; }
    vditor.setValue(next, true);
    state.currentContent = next;
    state.modified = !sameMarkdown(next, state.savedContent);
    updateTitle(); scheduleMetaUpdate();
    updateSearchCount();
    toast(`已替换 ${beforeCount} 处`);
  }

  function bindSearchEvents() {
    $('#search-input').addEventListener('input', () => { state.lastSearchIndex = 0; updateSearchCount(); });
    $('#search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); searchNext(e.shiftKey); }
      else if (e.key === 'Escape') { e.preventDefault(); closeFindPanel(); }
    });
    $('#replace-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); replaceOne(); }
      else if (e.key === 'Escape') { e.preventDefault(); closeFindPanel(); }
    });
    $('#search-next').addEventListener('click', () => searchNext(false));
    $('#search-prev').addEventListener('click', () => searchNext(true));
    $('#search-case').addEventListener('click', () => {
      $('#search-case').classList.toggle('active');
      updateSearchCount();
    });
    $('#replace-one').addEventListener('click', replaceOne);
    $('#replace-all').addEventListener('click', replaceAll);
    $('#search-close').addEventListener('click', closeFindPanel);
  }

  /* ======================================================================
     通用弹窗
     ====================================================================== */
  function buildDialog({ title, bodyHtml, footerHtml, className = '', width, onClose, onMount }) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    const dlg = document.createElement('div');
    dlg.className = 'dialog ' + className;
    if (width) dlg.style.width = width + 'px';
    dlg.innerHTML = `
      <div class="dialog-header"><span>${escapeHtml(title || '')}</span><button class="dialog-close" title="关闭">${ICON.close}</button></div>
      <div class="dialog-body">${bodyHtml || ''}</div>
      ${footerHtml ? `<div class="dialog-footer">${footerHtml}</div>` : ''}
    `;
    overlay.appendChild(dlg);
    let closed = false;
    const entry = {
      overlay, dlg, value: undefined,
      close(val) {
        if (closed) return;
        closed = true;
        entry.value = val;
        const i = state.modalStack.indexOf(entry);
        if (i >= 0) state.modalStack.splice(i, 1);
        overlay.remove();
        if (onClose) onClose(val);
      },
      show() {
        $('#modal-layer').appendChild(overlay);
        state.modalStack.push(entry);
        const first = dlg.querySelector('.dialog-body input[type="text"], .dialog-body input:not([type]), .dialog-body select, .dialog-body textarea') || dlg.querySelector('.dialog-footer .btn.primary') || dlg.querySelector('.dialog-footer .btn');
        if (first) setTimeout(() => { try { first.focus(); if (first.select) first.select(); } catch (_) {} }, 30);
        if (onMount) onMount(dlg, entry.close, entry);
        return entry;
      },
    };
    overlay.addEventListener('mousedown', (e) => {
      if (e.target === overlay && className !== 'dialog-msg') entry.close(undefined);
    });
    dlg.querySelector('.dialog-close').addEventListener('click', () => entry.close(undefined));
    return entry;
  }

  function showConfirmDialog({ title, text, okLabel = '确定', cancelLabel = '取消', okClass = 'primary' }) {
    return new Promise((resolve) => {
      const dlg = buildDialog({
        title,
        className: 'dialog-msg',
        bodyHtml: `<div class="msg-icon">${ICON.question}</div><div class="msg-text">${escapeHtml(text)}</div>`,
        footerHtml: `<button class="btn ${okClass}" data-ok="1">${escapeHtml(okLabel)}</button><button class="btn" data-cancel="1">${escapeHtml(cancelLabel)}</button>`,
        onClose: (v) => resolve(v === 'ok'),
        onMount(el, close) {
          el.querySelector('[data-ok]').addEventListener('click', () => close('ok'));
          el.querySelector('[data-cancel]').addEventListener('click', () => close('cancel'));
        },
      });
      dlg.show();
    });
  }

  function showInputDialog({ title, label = '', value = '', okLabel = '确定', placeholder = '' }) {
    return new Promise((resolve) => {
      let finished = false;
      const dlg = buildDialog({
        title,
        width: 420,
        bodyHtml: `<div style="padding:4px 0 2px">${label ? `<div style="margin-bottom:8px">${escapeHtml(label)}</div>` : ''}<input type="text" id="__input_dialog_field" style="width:100%" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}"></div>`,
        footerHtml: `<button class="btn primary" data-ok="1">${escapeHtml(okLabel)}</button><button class="btn" data-cancel="1">取消</button>`,
        onClose: () => { if (!finished) resolve(null); },
        onMount(el, close) {
          const input = el.querySelector('#__input_dialog_field');
          const submit = () => { const v = input.value.trim(); if (!v) return; finished = true; close('ok'); resolve(v); };
          el.querySelector('[data-ok]').addEventListener('click', submit);
          el.querySelector('[data-cancel]').addEventListener('click', () => { finished = true; close('cancel'); resolve(null); });
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); submit(); }
            else if (e.key === 'Escape') { e.preventDefault(); finished = true; close('cancel'); resolve(null); }
          });
        },
      });
      dlg.show();
    });
  }

  function showFormDialog({ title, fields, okLabel = '确定', width }) {
    return new Promise((resolve) => {
      let finished = false;
      const body = fields.map((f, i) => `
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
          <label style="flex:0 0 92px;text-align:right;color:var(--text)">${escapeHtml(f.label || f.name)}</label>
          <input type="text" data-field="${escapeHtml(f.name)}" style="flex:1;min-width:0" value="${escapeHtml(f.value || '')}" placeholder="${escapeHtml(f.placeholder || '')}">
        </div>`).join('');
      const dlg = buildDialog({
        title, width: width || 520,
        bodyHtml: `<div style="padding:6px 4px 2px">${body}</div>`,
        footerHtml: `<button class="btn primary" data-ok="1">${escapeHtml(okLabel)}</button><button class="btn" data-cancel="1">取消</button>`,
        onClose: () => { if (!finished) resolve(null); },
        onMount(el, close) {
          const collect = () => {
            const out = {};
            el.querySelectorAll('[data-field]').forEach((inp) => { out[inp.dataset.field] = inp.value.trim(); });
            return out;
          };
          const submit = () => { finished = true; const v = collect(); close('ok'); resolve(v); };
          el.querySelector('[data-ok]').addEventListener('click', submit);
          el.querySelector('[data-cancel]').addEventListener('click', () => { finished = true; close('cancel'); resolve(null); });
          el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); submit(); } });
        },
      });
      dlg.show();
    });
  }

  function showMessageDialog({ title, html, okLabel = '确定' }) {
    return new Promise((resolve) => {
      const dlg = buildDialog({
        title, width: 470,
        bodyHtml: `<div style="line-height:1.75">${html}</div>`,
        footerHtml: `<button class="btn primary" data-ok="1">${escapeHtml(okLabel)}</button>`,
        onClose: () => resolve(true),
        onMount(el, close) { el.querySelector('[data-ok]').addEventListener('click', () => close('ok')); },
      });
      dlg.show();
    });
  }

  /* ======================================================================
     菜单系统
     ====================================================================== */
  function buildDropdown(items, x, y, parentDropdown = null) {
    const dd = document.createElement('div');
    dd.className = 'menu-dropdown';
    for (const it of items) {
      if (!it) continue;
      if (it.sep) { const s = document.createElement('div'); s.className = 'sep'; dd.appendChild(s); continue; }
      const row = document.createElement('div');
      const disabled = typeof it.disabled === 'function' ? it.disabled() : Boolean(it.disabled);
      row.className = 'mi' + (disabled ? ' disabled' : '') + (it.submenu ? ' has-sub' : '');
      const checked = typeof it.checked === 'function' ? it.checked() : Boolean(it.checked);
      const left = document.createElement('span');
      left.className = 'mi-left';
      left.innerHTML = `<span class="mi-check">${checked ? ICON.check : ''}</span><span>${escapeHtml(it.label)}</span>`;
      row.appendChild(left);
      if (it.submenu) {
        const arrow = document.createElement('span');
        arrow.className = 'mi-arrow';
        arrow.innerHTML = ICON.chevronRight;
        row.appendChild(arrow);
      } else if (it.shortcut) {
        const sc = document.createElement('span');
        sc.className = 'mi-shortcut';
        sc.textContent = it.shortcut;
        row.appendChild(sc);
      }
      row._submenuItems = it.submenu;
      dd.appendChild(row);
    }

    dd.addEventListener('mouseover', (e) => {
      const row = e.target.closest('.mi');
      if (!row || !dd.contains(row)) return;
      // Close sibling submenus
      Array.from(dd.children).forEach((c) => { if (c.classList.contains('submenu')) c.remove(); });
      if (row._submenuItems && !row.classList.contains('disabled')) {
        const items2 = typeof row._submenuItems === 'function' ? row._submenuItems() : row._submenuItems;
        const sub = buildDropdown(items2, 0, 0, dd);
        sub.classList.add('submenu');
        const r = row.getBoundingClientRect();
        dd.appendChild(sub);
        const sw = sub.offsetWidth, sh = sub.offsetHeight;
        let sx = (parentDropdown ? (parentDropdown.offsetLeft + parentDropdown.offsetWidth) : dd.offsetLeft + dd.offsetWidth) - 2;
        if (sx + sw > window.innerWidth - 4) sx = (parentDropdown ? parentDropdown.offsetLeft : dd.offsetLeft) - sw + 2;
        let sy = r.top - 4;
        if (sy + sh > window.innerHeight - 4) sy = Math.max(4, window.innerHeight - sh - 4);
        sub.style.left = sx + 'px';
        sub.style.top = sy + 'px';
      }
    });

    dd.addEventListener('click', (e) => {
      const row = e.target.closest('.mi');
      if (!row || row.classList.contains('disabled')) return;
      if (row._submenuItems) return;
      const item = items.find((it) => it && !it.sep && it.label === row.querySelector('.mi-left span:last-child').textContent);
      if (item && item.action) {
        e.stopPropagation();
        closeAllDropdowns();
        setTimeout(() => { try { item.action(); } catch (err) { console.error(err); toast('操作失败：' + (err.message || err), 2600); } }, 0);
      }
    });

    dd.style.left = Math.max(2, x) + 'px';
    dd.style.top = Math.max(2, y) + 'px';
    dd.style.visibility = 'hidden';
    requestAnimationFrame(() => {
      const r = dd.getBoundingClientRect();
      let nx = x, ny = y;
      if (nx + r.width > window.innerWidth - 4) nx = Math.max(4, window.innerWidth - r.width - 4);
      if (ny + r.height > window.innerHeight - 4) ny = Math.max(4, window.innerHeight - r.height - 4);
      dd.style.left = nx + 'px';
      dd.style.top = ny + 'px';
      dd.style.visibility = 'visible';
    });
    return dd;
  }

  function closeAllDropdowns() {
    $('#dropdown-layer').innerHTML = '';
    $$('#menubar .menu-item.open').forEach((b) => b.classList.remove('open'));
    state.openMenu = null;
  }

  function toggleMenu(menuName, btn) {
    if (state.openMenu === menuName) { closeAllDropdowns(); return; }
    closeAllDropdowns();
    const def = getMenuDefinition(menuName);
    if (!def) return;
    const rect = btn.getBoundingClientRect();
    const dd = buildDropdown(def, rect.left, rect.bottom + 1);
    $('#dropdown-layer').appendChild(dd);
    btn.classList.add('open');
    state.openMenu = menuName;
  }

  function runAfterMenu(fn) {
    closeAllDropdowns();
    setTimeout(() => { try { fn(); } catch (err) { console.error(err); toast('操作失败：' + (err.message || err), 2600); } }, 0);
  }

  function themeMenuItems() {
    return THEMES.map((t) => ({
      label: t.label,
      checked: () => state.theme === t.key,
      action: () => applyTheme(t.key),
    }));
  }

  function getMenuDefinition(menuName) {
    const recentFiles = () => {
      const list = (state.settings.recentFiles || []).slice();
      if (!list.length) return [{ label: '无最近文件', disabled: true }];
      return list.map((fp) => ({ label: baseName(fp), action: () => openFileByPath(fp) }));
    };
    const recentFolders = () => {
      const list = (state.settings.recentFolders || []).slice();
      if (!list.length) return [{ label: '无最近文件夹', disabled: true }];
      return list.map((fp) => ({ label: baseName(fp) + '  —  ' + fp, action: () => openFolder(fp, { moveToFront: true }) }));
    };
    const menus = {
      file: [
        { label: '新建', shortcut: 'Ctrl+N', action: () => newDocument() },
        { label: '新建窗口', shortcut: 'Ctrl+Shift+N', action: () => api.call('window:new') },
        { sep: true },
        { label: '打开...', shortcut: 'Ctrl+O', action: openFileDialog },
        { label: '打开文件夹...', action: openFolderDialog },
        { label: '打开最近文件夹', submenu: recentFolders },
        { label: '打开云端文件...', action: openCloudPanel },
        { sep: true },
        { label: '快速打开...', shortcut: 'Ctrl+P', action: openQuickOpen },
        { label: '打开最近文件', submenu: recentFiles },
        {
          label: '选择编码重新打开', submenu: [
            { label: 'UTF-8', action: () => reopenWithEncoding('UTF-8') },
            { label: 'GB18030', action: () => reopenWithEncoding('GB18030') },
            { label: 'UTF-16 LE', action: () => reopenWithEncoding('UTF-16 LE') },
          ],
        },
        { sep: true },
        { label: '保存', shortcut: 'Ctrl+S', action: () => saveFile() },
        { label: '另存为...', shortcut: 'Ctrl+Shift+S', action: () => saveAs() },
        { label: '保存到云端...', action: () => saveToCloudAs() },
        { label: '保存全部打开的文件', disabled: true },
        { sep: true },
        { label: '属性...', action: showPropertiesDialog, disabled: () => !state.currentFile },
        { label: '打开文件位置...', disabled: () => !state.currentFile, action: () => api.call('fs:showInFolder', state.currentFile) },
        { label: '在侧边栏中显示', disabled: () => !state.currentFile, action: revealInSidebar },
        { label: '删除...', disabled: () => !state.currentFile && !state.cloudFile, action: deleteCurrentFile },
        { sep: true },
        { label: '导入', submenu: [
          { label: '导入 Markdown / 文本文件...', action: openFileDialog },
        ] },
        { label: '导出', submenu: [
          { label: 'HTML', action: () => exportHtml(true) },
          { label: 'PDF', action: exportPdf },
          { label: 'HTML（不含样式）', action: () => exportHtml(false) },
        ] },
        { sep: true },
        { label: '打印...', shortcut: 'Alt+Shift+P', action: printDocument },
        { label: '偏好设置...', shortcut: 'Ctrl+,', action: () => openPreferences() },
        { label: '云端存储设置...', action: cloudSettingsDialog },
        { label: '关闭', shortcut: 'Ctrl+W', action: requestCloseWindow },
      ],
      edit: [
        { label: '撤消', shortcut: 'Ctrl+Z', action: () => { focusEditor(); clickVd('undo'); } },
        { label: '重做', shortcut: 'Ctrl+Y', action: () => { focusEditor(); clickVd('redo'); } },
        { sep: true },
        { label: '剪切', shortcut: 'Ctrl+X', action: () => { focusEditor(); document.execCommand('cut'); } },
        { label: '复制', shortcut: 'Ctrl+C', action: () => { focusEditor(); document.execCommand('copy'); } },
        { label: '拷贝图片', disabled: true },
        { label: '粘贴', shortcut: 'Ctrl+V', action: () => { focusEditor(); document.execCommand('paste'); } },
        { sep: true },
        { label: '复制为纯文本', action: () => copyAs('plain') },
        { label: '复制为 Markdown', shortcut: 'Ctrl+Shift+C', action: () => copyAs('markdown') },
        { label: '复制为 HTML 代码', action: () => copyAs('html') },
        { label: '复制内容并简化格式', action: () => copyAs('simplify') },
        { sep: true },
        { label: '粘贴为纯文本', shortcut: 'Ctrl+Shift+V', action: pastePlainText },
        { sep: true },
        { label: '选择', submenu: [
          { label: '全选', shortcut: 'Ctrl+A', action: () => { focusEditor(); document.execCommand('selectAll'); } },
          { label: '选择行', action: () => { focusEditor(); const sel = window.getSelection(); const n = sel.rangeCount ? sel.getRangeAt(0).startContainer : null; const el = n && (n.nodeType === 3 ? n.parentElement : n); const block = el && el.closest && el.closest('p,li,h1,h2,h3,h4,h5,h6,pre,blockquote'); if (block) { const r = document.createRange(); r.selectNodeContents(block); sel.removeAllRanges(); sel.addRange(r); } } },
          { label: '选择段落', action: () => { focusEditor(); const sel = window.getSelection(); const n = sel.rangeCount ? sel.getRangeAt(0).startContainer : null; const el = n && (n.nodeType === 3 ? n.parentElement : n); const block = el && el.closest && el.closest('p'); if (block) { const r = document.createRange(); r.selectNodeContents(block); sel.removeAllRanges(); sel.addRange(r); } } },
          { label: '选择代码块', action: () => { focusEditor(); const sel = window.getSelection(); const n = sel.rangeCount ? sel.getRangeAt(0).startContainer : null; const el = n && (n.nodeType === 3 ? n.parentElement : n); const block = el && el.closest && el.closest('pre'); if (block) { const r = document.createRange(); r.selectNodeContents(block); sel.removeAllRanges(); sel.addRange(r); } } },
        ] },
        { label: '删除', submenu: [
          { label: '删除当前行', action: () => deleteCurrentBlock('line') },
          { label: '删除当前段落', action: () => deleteCurrentBlock('para') },
          { label: '删除当前块', action: () => deleteCurrentBlock('block') },
        ] },
        { label: '删除范围', submenu: [
          { label: '删除所选内容', action: () => { focusEditor(); document.execCommand('delete'); } },
          { label: '删除光标前的内容', action: () => { focusEditor(); const sel = window.getSelection(); if (sel.rangeCount) { const r = sel.getRangeAt(0); const pre = document.createRange(); pre.selectNodeContents(getActiveEditorEl()); pre.setEnd(r.startContainer, r.startOffset); sel.removeAllRanges(); sel.addRange(pre); document.execCommand('delete'); } } },
          { label: '删除光标后的内容', action: () => { focusEditor(); const sel = window.getSelection(); if (sel.rangeCount) { const r = sel.getRangeAt(0); const post = document.createRange(); post.selectNodeContents(getActiveEditorEl()); post.setStart(r.endContainer, r.endOffset); sel.removeAllRanges(); sel.addRange(post); document.execCommand('delete'); } } },
        ] },
        { sep: true },
        { label: '数学工具', submenu: [
          { label: '插入公式块', shortcut: 'F5', action: insertMathBlock },
          { label: '行内公式', action: () => wrapSelection('$', '$', 'E = mc^2') },
          { label: '矩阵', action: () => insertMarkdownBlock('\n$$\n\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}\n$$\n\n') },
          { label: '求和符号', action: () => insertMarkdownBlock('$\\sum_{i=1}^{n} x_i$') },
          { label: '积分符号', action: () => insertMarkdownBlock('$\\int_a^b f(x)\\,dx$') },
        ] },
        { label: '智能标点', submenu: [
          { label: '智能标点', checked: () => true, action: () => {} },
          { label: '智能破折号', checked: () => true, action: () => {} },
          { label: '智能引号', checked: () => true, action: () => {} },
        ] },
        { label: '换行符', submenu: [
          { label: 'LF (Unix)', checked: () => (state.settings.lineEnding || 'LF') === 'LF', action: () => setLineEnding('LF') },
          { label: 'CRLF (Windows)', checked: () => state.settings.lineEnding === 'CRLF', action: () => setLineEnding('CRLF') },
        ] },
        { label: '空格与换行', submenu: [
          { label: '显示空格', action: () => { document.body.classList.toggle('show-spaces'); } },
          { label: '显示换行', action: () => { document.body.classList.toggle('show-line-endings'); } },
        ] },
        { label: '拼写检查...', action: () => openPreferences('editor') },
        { sep: true },
        { label: '查找和替换', submenu: [
          { label: '查找', shortcut: 'Ctrl+F', action: () => openFindPanel(false) },
          { label: '替换', shortcut: 'Ctrl+H', action: () => openFindPanel(true) },
          { label: '查找下一个', shortcut: 'F3', action: () => { if (!state.searchOpen) openFindPanel(false); setTimeout(() => searchNext(false), 60); } },
          { label: '查找上一个', shortcut: 'Shift+F3', action: () => { if (!state.searchOpen) openFindPanel(false); setTimeout(() => searchNext(true), 60); } },
        ] },
        { sep: true },
        { label: '表情与符号', action: () => openEmojiPicker() },
      ],
      paragraph: [
        { label: '一级标题', shortcut: 'F1', action: () => setHeading(1) },
        { label: '二级标题', shortcut: 'F2', action: () => setHeading(2) },
        { label: '三级标题', shortcut: 'F3', action: () => setHeading(3) },
        { label: '四级标题', shortcut: 'Ctrl+4', action: () => setHeading(4) },
        { label: '五级标题', shortcut: 'F4', action: () => setHeading(5) },
        { label: '六级标题', shortcut: 'Ctrl+6', action: () => setHeading(6) },
        { sep: true },
        { label: '段落', shortcut: 'Ctrl+0', action: () => setHeading(0) },
        { sep: true },
        { label: '提升标题级别', shortcut: 'Ctrl+=', action: () => adjustHeading(-1) },
        { label: '降低标题级别', shortcut: 'Ctrl+-', action: () => adjustHeading(1) },
        { sep: true },
        { label: '表格', submenu: [
          { label: '插入表格...', action: openTableDialog },
          { label: '插入 3 × 3 表格', action: () => insertTable(3, 3) },
          { label: '插入 4 × 5 表格', action: () => insertTable(4, 5) },
        ] },
        { label: '代码块', shortcut: 'F6', action: () => insertCodeBlock() },
        { label: '公式块', shortcut: 'F5', action: insertMathBlock },
        { sep: true },
        { label: '引用', shortcut: 'F7', action: () => applyBlockTool('quote') },
        { sep: true },
        { label: '有序列表', shortcut: 'F11', action: () => applyBlockTool('ordered-list') },
        { label: '无序列表', shortcut: 'F9', action: () => applyBlockTool('list') },
        { label: '任务列表', shortcut: 'F10', action: () => applyBlockTool('check') },
        { label: '任务状态', submenu: [
          { label: '切换任务状态', action: toggleTaskState },
        ] },
        { label: '列表缩进', submenu: [
          { label: '增加缩进', shortcut: 'Ctrl+]', action: () => indentList('in') },
          { label: '减少缩进', shortcut: 'Ctrl+[', action: () => indentList('out') },
        ] },
        { sep: true },
        { label: '在上方插入段落', action: () => insertBeforeAfter('before') },
        { label: '在下方插入段落', action: () => insertBeforeAfter('after') },
        { sep: true },
        { label: '链接引用', action: () => insertMarkdownBlock('\n[1]: https://example.com "title"\n\n') },
        { label: '脚注', action: () => insertMarkdownBlock('\n[^1]\n\n[^1]: 脚注内容\n\n') },
        { sep: true },
        { label: '水平分割线', action: () => insertMarkdownBlock('\n---\n\n') },
        { label: '内容目录', action: () => insertMarkdownBlock('\n[TOC]\n\n') },
        { label: 'YAML Front Matter', action: () => insertMarkdownBlock('---\ntitle: \ndate: \n---\n\n') },
      ],
      format: [
        { label: '加粗', shortcut: 'Ctrl+B', action: () => applyInlineCommand('bold') },
        { label: '斜体', shortcut: 'Ctrl+I', action: () => applyInlineCommand('italic') },
        { label: '下划线', shortcut: 'Ctrl+U', action: () => applyInlineCommand('underline') },
        { label: '代码', shortcut: 'Ctrl+Shift+`', action: () => applyInlineCommand('inline-code') },
        { label: '删除线', shortcut: 'Alt+Shift+5', action: () => applyInlineCommand('strike') },
        { label: '高亮', shortcut: 'Ctrl+Shift+H', action: () => applyInlineCommand('highlight') },
        { label: '注释', action: () => applyInlineCommand('comment') },
        { label: '超链接', shortcut: 'Ctrl+K', action: insertLink },
        { label: '链接操作', submenu: [
          { label: '打开链接', action: openCurrentLink },
          { label: '复制链接地址', action: copyCurrentLink },
          { label: '移除链接', action: removeCurrentLink },
        ] },
        { label: '图像', submenu: [
          { label: '插入图片...', action: insertImageFlow },
          { label: '上传本地图片到云端...', action: () => insertImageFlow({ forceCloud: true }) },
          { label: '插入网络图片...', action: insertRemoteImage },
        ] },
        { sep: true },
        { label: '清除样式', shortcut: 'Ctrl+\\', action: clearStyle },
      ],
      view: [
        { label: '显示/隐藏侧边栏', shortcut: 'Ctrl+Shift+L', action: () => setSidebarOpen(!state.sidebarOpen) },
        { label: '大纲', shortcut: 'Ctrl+Shift+1', action: () => { setSidebarOpen(true); setSidebarTab('outline'); } },
        { label: '文档列表', shortcut: 'Ctrl+Shift+2', action: () => { setSidebarOpen(true); setSidebarTab('files'); } },
        { label: '文件树', shortcut: 'Ctrl+Shift+3', checked: () => state.sidebarOpen && state.sidebarTab === 'files', action: () => { setSidebarOpen(true); setSidebarTab('files'); } },
        { label: '文件夹搜索', shortcut: 'Ctrl+Shift+F', action: openFolderSearchDialog },
        { sep: true },
        { label: '源代码模式', shortcut: 'Ctrl+/', checked: () => state.viewMode === 'sv', action: toggleSourceMode },
        { sep: true },
        { label: '专注模式', shortcut: 'F8', checked: () => state.focusMode, action: toggleFocusMode },
        { label: '打字机模式', checked: () => state.typewriterMode, action: toggleTypewriterMode },
        { sep: true },
        { label: '显示状态栏', checked: () => state.settings.showStatusBar !== false, action: toggleStatusBar },
        { sep: true },
        { label: '切换全屏', shortcut: 'F11', action: () => api.call('window:toggleFullScreen') },
        { label: '保持窗口在最前端', checked: () => state.alwaysOnTop, action: toggleAlwaysOnTop },
        { sep: true },
        { label: '实际大小', shortcut: 'Ctrl+Shift+9', checked: () => !state._zoomed, action: () => zoomWindow('reset') },
        { label: '放大', shortcut: 'Ctrl+Shift+=', action: () => zoomWindow('in') },
        { label: '缩小', shortcut: 'Ctrl+Shift+-', action: () => zoomWindow('out') },
        { sep: true },
        { label: '应用内窗口切换', shortcut: 'Ctrl+Tab', action: cycleDocuments },
        { sep: true },
        { label: '开发者工具', shortcut: 'Shift+F12', action: () => api.call('window:openDevTools').catch(() => toast('开发者工具不可用')) },
      ],
      theme: themeMenuItems(),
      help: [
        { label: '快速开始', action: showQuickStart },
        { label: 'Markdown 参考', action: showMarkdownReference },
        { label: '安装和使用 Pandoc', action: showPandocInfo },
        { label: '自定义主题', action: showCustomThemeInfo },
        { label: '在羽墨中使用图片', action: showImageHelp },
        { label: '数据恢复与版本控制', action: showRecoveryHelp },
        { sep: true },
        { label: '鸣谢', action: () => showMessageDialog({ title: '鸣谢', html: '羽墨 Yumo 是一款本地优先的 Markdown 编辑器。<br>编辑器内核基于开源项目 Vditor（MIT License），数学公式使用 KaTeX 渲染。' }) },
        { label: '更新日志', action: () => showMessageDialog({ title: '更新日志', html: '羽墨 Yumo 1.0.2<br>· 新增 Windows 安装版（当前用户安装，无需管理员权限），数据保存在 %APPDATA%\\Yumo\\data<br>· 新增右键菜单「用羽墨 Yumo 打开」（可在安装时勾选，也可在偏好设置 → 通用里随时启停）<br>· 补齐 Windows 打开方式登记，可在“打开方式”中把羽墨设为默认 Markdown 编辑器<br><br>羽墨 Yumo 1.0.1<br>· 富文本复制保留当前主题样式，可直接粘贴到公众号<br>· 修复快速打开、文件夹搜索、查找替换、专注模式、打字机模式等快捷键细节<br>· 优化输入响应与大文档撤销性能<br><br>羽墨 Yumo 1.0.0<br>· 内置墨玉、素笺、报刊、夜幕、极简、素白六套主题<br>· 所见即所得、多文件夹侧栏、七牛云同步、HTML / PDF 导出' }) },
        { label: '项目主页', action: () => api.call('shell:openExternal', 'https://github.com/zzall/yumo-markdown') },
        { label: '问题反馈', action: () => api.call('shell:openExternal', 'https://github.com/zzall/yumo-markdown/issues') },
        { label: '检查更新...', action: () => showMessageDialog({ title: '检查更新', html: '当前使用的羽墨 Yumo 为 <b>1.0.2</b>。' }) },
        { label: '关于', action: showAboutDialog },
      ],
    };
    return menus[menuName] || [];
  }

  function applyBlockTool(type) {
    focusEditor();
    clickVd(type);
  }

  function setLineEnding(kind) {
    state.settings.lineEnding = kind;
    api.call('settings:set', { lineEnding: kind }).catch(() => {});
    toast('换行符已设置为 ' + kind);
  }

  function openCurrentLink() {
    const sel = window.getSelection();
    const n = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
    const a = n && (n.nodeType === 3 ? n.parentElement : n)?.closest?.('a[href]');
    if (a) api.call('shell:openExternal', a.getAttribute('href') || '');
  }

  function copyCurrentLink() {
    const sel = window.getSelection();
    const n = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
    const a = n && (n.nodeType === 3 ? n.parentElement : n)?.closest?.('a[href]');
    if (a) { copyText(a.getAttribute('href') || ''); toast('链接地址已复制'); }
  }

  function removeCurrentLink() {
    if (state.viewMode === 'sv') {
      const md = getMarkdown().replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
      vditor.setValue(md, true);
      state.currentContent = md;
      return;
    }
    focusEditor();
    const sel = window.getSelection();
    const n = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
    const a = n && (n.nodeType === 3 ? n.parentElement : n)?.closest?.('a[href]');
    if (a) { const t = document.createTextNode(a.textContent || ''); a.replaceWith(t); }
  }

  function toggleFocusMode() {
    state.focusMode = !state.focusMode;
    document.body.classList.toggle('focus-mode', state.focusMode);
    if (state.focusMode) updateFocusBlock();
    else if (state._focusBlock) {
      if (state._focusBlock.isConnected) state._focusBlock.classList.remove('yumo-focus-active');
      state._focusBlock = null;
    }
    toast(state.focusMode ? '已开启专注模式' : '已关闭专注模式', 1200);
  }

  function toggleTypewriterMode() {
    state.typewriterMode = !state.typewriterMode;
    if (state.typewriterMode) centerCaret();
    toast(state.typewriterMode ? '已开启打字机模式' : '已关闭打字机模式', 1200);
  }

  function toggleStatusBar() {
    const next = state.settings.showStatusBar === false;
    state.settings.showStatusBar = next;
    document.body.classList.toggle('hide-statusbar', !next);
    api.call('settings:set', { showStatusBar: next }).catch(() => {});
  }

  function toggleAlwaysOnTop() {
    state.alwaysOnTop = !state.alwaysOnTop;
    api.call('window:setAlwaysOnTop', state.alwaysOnTop).catch(() => {});
    api.call('settings:set', { alwaysOnTop: state.alwaysOnTop }).catch(() => {});
    toast(state.alwaysOnTop ? '窗口已置顶' : '已取消窗口置顶', 1200);
  }

  async function zoomWindow(action) {
    const factor = await api.call('window:zoom', action);
    state._zoomed = action !== 'reset' && factor !== 1;
  }

  function cycleDocuments() {
    const docs = [state.currentFile, ...(state.settings.recentFiles || [])].filter(Boolean);
    if (docs.length <= 1) { toast('当前仅打开一个文档', 1100); return; }
    const others = docs.filter((d) => pathKey(d) !== pathKey(state.currentFile || ''));
    if (others.length) openFileByPath(others[0]);
  }

  async function revealInSidebar() {
    if (!state.currentFile) return;
    setSidebarOpen(true);
    setSidebarTab('files');
    const root = findOpenedRootFor(dirName(state.currentFile));
    if (!root) {
      await openFolder(dirName(state.currentFile), { openFile: state.currentFile });
    } else if (pathKey(root) !== pathKey(state.folder || '')) {
      await openFolder(root, { openFile: state.currentFile, keepSidebarTab: true });
    } else {
      await expandToFile(state.currentFile);
      renderTree();
    }
    updateFileTreeActive();
  }

  function requestCloseWindow() {
    handleCloseRequest();
  }

  function bindMenubar() {
    $$('#menubar .menu-item').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMenu(btn.dataset.menu, btn);
      });
      btn.addEventListener('mouseenter', () => {
        if (state.openMenu && state.openMenu !== btn.dataset.menu) {
          toggleMenu(btn.dataset.menu, btn);
        }
      });
    });
    document.addEventListener('mousedown', (e) => {
      if (!e.target.closest('#menubar') && !e.target.closest('#dropdown-layer') && !e.target.closest('.search-panel')) closeAllDropdowns();
    });
    window.addEventListener('blur', () => closeAllDropdowns());
    window.addEventListener('resize', () => closeAllDropdowns());
  }

  /* ======================================================================
     各对话框
     ====================================================================== */
  async function showPropertiesDialog() {
    if (!state.currentFile) return;
    const stat = await api.call('fs:stat', state.currentFile).catch(() => ({ ok: false }));
    const md = getMarkdown();
    const lines = md ? md.split(/\r?\n/).length : 0;
    const bytes = stat.ok ? stat.size : new Blob([md]).size;
    const fmt = (n) => {
      if (n < 1024) return n + ' B';
      if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
      return (n / 1024 / 1024).toFixed(2) + ' MB';
    };
    const items = [
      ['文件', baseName(state.currentFile)],
      ['位置', dirName(state.currentFile)],
      ['大小', fmt(bytes)],
      ['行数', String(lines) + ' 行'],
      ['字数', $('#word-count').textContent],
      ['编码', 'UTF-8'],
      ['换行符', state.settings.lineEnding || 'LF'],
      ['修改时间', stat.ok ? new Date(stat.mtime).toLocaleString('zh-CN') : '—'],
    ];
    const html = `<table style="width:100%;border-collapse:collapse;line-height:1.9">${items.map(([k, v]) => `<tr><td style="width:86px;color:var(--muted);vertical-align:top">${escapeHtml(k)}</td><td style="word-break:break-all">${escapeHtml(v)}</td></tr>`).join('')}</table>`;
    await showMessageDialog({ title: '属性', html });
  }

  async function exportHtml(withStyle) {
    try {
      const md = getMarkdown();
      const title = state.currentFile ? baseName(state.currentFile).replace(/\.[^.]+$/, '') : state.untitledName.replace(/\.[^.]+$/, '');
      const body = await renderHtmlForExport(md);
      let html;
      if (withStyle) {
        html = await buildStyledExportHtml(body, title);
      } else {
        html = `<!DOCTYPE html>\n<html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${body}</body></html>`;
      }
      const defaultPath = title + (withStyle ? '.html' : '_plain.html');
      const fp = await api.call('export:saveHtml', { html, defaultPath });
      if (fp) {
        toast('已导出：' + baseName(fp));
      }
    } catch (err) {
      console.error(err);
      toast('导出失败：' + (err.message || err), 2800);
    }
  }

  async function exportPdf() {
    try {
      const md = getMarkdown();
      const title = state.currentFile ? baseName(state.currentFile).replace(/\.[^.]+$/, '') : state.untitledName.replace(/\.[^.]+$/, '');
      const body = await renderHtmlForExport(md);
      const html = await buildStyledExportHtml(body, title);
      const fp = await api.call('export:savePdf', { html, defaultPath: title + '.pdf' });
      if (fp) { toast('已导出 PDF：' + baseName(fp)); }
    } catch (err) {
      console.error(err);
      toast('导出 PDF 失败：' + (err.message || err), 2800);
    }
  }

  async function printDocument() {
    try {
      const md = getMarkdown();
      const title = state.currentFile ? baseName(state.currentFile).replace(/\.[^.]+$/, '') : state.untitledName.replace(/\.[^.]+$/, '');
      const body = await renderHtmlForExport(md);
      const html = await buildStyledExportHtml(body, title);
      await api.call('export:print', { html });
    } catch (err) { toast('打印失败：' + (err.message || err), 2500); }
  }

  async function renderHtmlForExport(md) {
    let html = '';
    try {
      const parsed = await Vditor.md2html(md, {
        mode: 'light',
        cdn: location.origin + '/vendor/vditor',
        hljs: { enable: true, style: 'github', lineNumber: false },
        math: { engine: 'KaTeX', inlineDigit: false },
        theme: { current: 'light', path: location.origin + '/vendor/vditor/dist/css/content-theme' },
        markdown: { mark: true, footnotes: true, toc: true, sanitize: false },
      });
      html = parsed || '';
    } catch (_) {
      html = `<pre>${escapeHtml(md)}</pre>`;
    }
    return html;
  }

  async function loadExportCss() {
    if (state.exportCss) return state.exportCss;
    try {
      const r = await fetch('export.css');
      state.exportCss = await r.text();
      return state.exportCss;
    } catch (_) { return ''; }
  }

  async function loadKaTeXInlineCss() {
    if (state.katexInlineCss) return state.katexInlineCss;
    try {
      let css = await (await fetch('/vendor/katex.min.css')).text();
      const names = Array.from(new Set(Array.from(css.matchAll(/url\(fonts\/([^)]+\.woff2)\)/g)).map((m) => m[1])));
      for (const name of names) {
        try {
          const buf = await (await fetch('/vendor/fonts/' + name)).arrayBuffer();
          const bytes = new Uint8Array(buf);
          let bin = '';
          for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          const b64 = btoa(bin);
          const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const re = new RegExp('src:url\\(fonts/' + esc + '\\) format\\("woff2"\\),url\\(fonts/[^)]+\\.woff\\) format\\("woff"\\),url\\(fonts/[^)]+\\.ttf\\) format\\("truetype"\\)', 'g');
          css = css.replace(re, 'src:url(data:font/woff2;base64,' + b64 + ') format("woff2")');
        } catch (_) {}
      }
      state.katexInlineCss = css;
      return css;
    } catch (_) { return ''; }
  }

  async function buildStyledExportHtml(bodyHtml, title) {
    const css = await loadExportCss();
    const katexCss = await loadKaTeXInlineCss();
    // Wrap H2 characters with the jade theme highlight spans when exporting.
    let body = bodyHtml || '';
    if (state.theme === 'jade') {
      const tmp = document.createElement('div');
      tmp.innerHTML = body;
      tmp.querySelectorAll('h2').forEach((h2) => {
        if (h2.querySelector('.h2-ch')) return;
        const inner = h2.innerHTML || escapeHtml(h2.textContent || '');
        h2.innerHTML = `<span class="h2-ch">${inner}</span>`;
      });
      body = tmp.innerHTML;
    }
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title || '')}</title>
<style>${katexCss}</style>
<style>${css}</style>
</head>
<body data-theme="${state.theme}" class="yumo-export">
<div id="write" class="vditor-reset">${body}</div>
</body>
</html>`;
  }

  async function openTableDialog() {
    const body = `
      <div style="display:flex;gap:14px;align-items:center;margin-bottom:10px">
        <label>行数：<input id="tbl-rows" type="number" min="2" max="50" value="3" style="width:70px"></label>
        <label>列数：<input id="tbl-cols" type="number" min="1" max="20" value="3" style="width:70px"></label>
      </div>
      <div class="table-picker-label" id="tbl-hover-label">3 × 3</div>
      <div class="table-picker" id="tbl-picker"></div>`;
    let rows = 3, cols = 3;
    const dlg = buildDialog({
      title: '插入表格', width: 300, bodyHtml: body,
      footerHtml: `<button class="btn primary" data-ok="1">确定</button><button class="btn" data-cancel="1">取消</button>`,
      onMount(el, close) {
        const picker = el.querySelector('#tbl-picker');
        const label = el.querySelector('#tbl-hover-label');
        const rowInp = el.querySelector('#tbl-rows');
        const colInp = el.querySelector('#tbl-cols');
        for (let r = 1; r <= 8; r++) for (let c = 1; c <= 8; c++) {
          const cell = document.createElement('div');
          cell.className = 'tp-cell';
          cell.dataset.r = r; cell.dataset.c = c;
          cell.addEventListener('mouseenter', () => {
            rows = Math.max(2, r); cols = c;
            label.textContent = `${rows} × ${cols}`;
            rowInp.value = rows; colInp.value = cols;
            $$('.tp-cell', picker).forEach((x) => x.classList.toggle('on', Number(x.dataset.r) <= r && Number(x.dataset.c) <= c));
          });
          cell.addEventListener('click', () => { rows = Math.max(2, r); cols = c; close('ok'); insertTable(rows, cols); });
          picker.appendChild(cell);
        }
        rowInp.addEventListener('input', () => { rows = Math.max(2, Math.min(50, Number(rowInp.value) || 2)); });
        colInp.addEventListener('input', () => { cols = Math.max(1, Math.min(20, Number(colInp.value) || 1)); });
        el.querySelector('[data-ok]').addEventListener('click', () => { close('ok'); insertTable(rows, cols); });
        el.querySelector('[data-cancel]').addEventListener('click', () => close('cancel'));
      },
    });
    dlg.show();
  }

  async function insertRemoteImage() {
    const res = await showFormDialog({
      title: '插入网络图片',
      fields: [
        { name: 'alt', label: '图片描述：', value: '', placeholder: '可选' },
        { name: 'url', label: '图片地址：', value: 'https://', placeholder: 'https://example.com/image.png' },
      ],
      okLabel: '插入',
    });
    if (!res || !res.url || res.url === 'https://') return;
    insertMarkdownBlock(`\n![${res.alt || ''}](${res.url})\n\n`);
  }

  function openEmojiPicker() {
    const emojis = ['😀', '😄', '😁', '😂', '😊', '😍', '😘', '😎', '🤔', '👍', '👏', '🙏', '🎉', '✨', '🔥', '❤️', '✅', '❌', '⭐', '📌', '📝', '💡', '🚀', '🎯', '☕', '🌿', '🍀', '🌈'];
    const html = `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;font-size:22px">${emojis.map((e) => `<button class="btn emoji-pick" data-emoji="${e}" style="min-width:38px;height:38px;padding:0;font-size:21px">${e}</button>`).join('')}</div>`;
    const dlg = buildDialog({
      title: '表情与符号', width: 360, bodyHtml: html, footerHtml: '',
      onMount(el, close) {
        el.addEventListener('click', (e) => {
          const b = e.target.closest('.emoji-pick');
          if (!b) return;
          const em = b.dataset.emoji;
          close('ok');
          insertMarkdownBlock(em);
        });
      },
    });
    dlg.show();
  }

  async function openQuickOpen() {
    let allFiles = [];
    const recents = (state.settings.recentFiles || []).map((fp) => ({ name: baseName(fp), path: fp, rel: '最近打开' }));
    if (state.folder) {
      try {
        const res = await api.call('fs:scanMarkdown', state.folder);
        allFiles = (res.files || []).map((fp) => ({ name: baseName(fp), path: fp, rel: fp.slice(state.folder.length).replace(/^[\\/]+/, '') }));
      } catch (_) {}
    }
    const map = new Map();
    for (const f of [...recents, ...allFiles]) {
      const k = pathKey(f.path);
      if (!map.has(k)) map.set(k, f);
    }
    state.quickFiles = Array.from(map.values());
    state.quickIndex = 0;
    const dlg = buildDialog({
      title: '快速打开', className: 'quick-dialog',
      bodyHtml: `<input class="quick-search" id="quick-input" type="text" placeholder="输入文件名搜索..." autocomplete="off" spellcheck="false"><div class="quick-list" id="quick-list"></div>`,
      footerHtml: '',
      onMount(el, close) {
        const input = el.querySelector('#quick-input');
        const list = el.querySelector('#quick-list');
        const paint = () => {
          const q = input.value.trim().toLowerCase();
          const filtered = state.quickFiles.filter((f) => !q || f.name.toLowerCase().includes(q) || f.path.toLowerCase().includes(q)).slice(0, 80);
          state.quickFiltered = filtered;
          state.quickIndex = Math.min(state.quickIndex, Math.max(0, filtered.length - 1));
          if (!filtered.length) { list.innerHTML = '<div class="quick-empty">没有匹配的文件</div>'; return; }
          list.innerHTML = filtered.map((f, i) => `<div class="quick-item${i === state.quickIndex ? ' active' : ''}" data-idx="${i}"><span class="qi-name">${escapeHtml(f.name)}</span><span class="qi-path">${escapeHtml(f.rel || f.path)}</span></div>`).join('');
        };
        const choose = (idx) => {
          const f = state.quickFiltered && state.quickFiltered[idx];
          if (!f) return;
          close('ok');
          setTimeout(async () => { if (await openFileByPath(f.path)) focusEditor(); }, 20);
        };
        input.addEventListener('input', () => { state.quickIndex = 0; paint(); });
        input.addEventListener('keydown', (e) => {
          const n = (state.quickFiltered || []).length;
          if (e.key === 'ArrowDown') { e.preventDefault(); state.quickIndex = (state.quickIndex + 1) % Math.max(1, n); paint(); const a = list.querySelector('.quick-item.active'); if (a) a.scrollIntoView({ block: 'nearest' }); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); state.quickIndex = (state.quickIndex - 1 + Math.max(1, n)) % Math.max(1, n); paint(); const a = list.querySelector('.quick-item.active'); if (a) a.scrollIntoView({ block: 'nearest' }); }
          else if (e.key === 'Enter') { e.preventDefault(); choose(state.quickIndex); }
          else if (e.key === 'Escape') { e.preventDefault(); close('cancel'); }
        });
        list.addEventListener('click', (e) => {
          const it = e.target.closest('.quick-item');
          if (it) choose(Number(it.dataset.idx));
        });
        paint();
      },
    });
    dlg.show();
  }

  async function openFolderSearchDialog() {
    if (!state.folder) { openFindPanel(false); return; }
    const body = `<div style="margin-bottom:10px" class="muted">在当前文件夹中搜索文件名与 Markdown 内容（最多显示 200 条结果）</div>
      <input type="text" id="fs-search-input" style="width:100%;margin-bottom:10px" placeholder="搜索关键字...">
      <div id="fs-search-results" style="min-height:260px;max-height:420px;overflow:auto"></div>`;
    const dlg = buildDialog({
      title: '在文件夹中搜索', width: 620, bodyHtml: body, footerHtml: '',
      onMount(el, close) {
        const input = el.querySelector('#fs-search-input');
        const out = el.querySelector('#fs-search-results');
        let timer = null;
        const run = async () => {
          const q = input.value.trim();
          if (!q) { out.innerHTML = ''; return; }
          try {
            const res = await api.call('fs:searchFolder', { dir: state.folder, query: q });
            const hits = res.results || [];
            if (!hits.length) { out.innerHTML = '<div class="quick-empty">未找到结果</div>'; return; }
            out.innerHTML = hits.slice(0, 200).map((h, i) => `<div class="quick-item" data-idx="${i}"><span class="qi-name">${escapeHtml(baseName(h.path))} <span class="muted">${h.line > 0 ? '第 ' + h.line + ' 行' : ''}</span></span><span class="qi-path">${escapeHtml(h.preview || h.path)}</span></div>`).join('');
            out.querySelectorAll('.quick-item').forEach((it, i) => it.addEventListener('click', async () => { close('ok'); if (await openFileByPath(hits[i].path)) focusEditor(); }));
          } catch (err) { out.innerHTML = '<div class="quick-empty">搜索失败</div>'; }
        };
        input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
      },
    });
    dlg.show();
  }

  /* ======================================================================
     帮助
     ====================================================================== */
  function showAboutDialog() {
    const dlg = buildDialog({
      title: '关于羽墨', className: 'about-dialog',
      bodyHtml: `<div class="about-box">
        <img src="../assets/icon_128x128.png" alt="">
        <h2>羽墨 Yumo</h2>
        <div class="ver">版本 1.0.2</div>
        <p>落笔成云 · 本地优先的 Markdown 编辑器</p>
        <p>多文件夹 · 所见即所得 · 七牛云同步 · 开源 MIT</p>
        <p style="margin-top:14px">编辑器内核：Vditor · 数学公式：KaTeX</p>
      </div>`,
      footerHtml: `<button class="btn primary" data-ok="1">确定</button>`,
      onMount(el, close) { el.querySelector('[data-ok]').addEventListener('click', () => close('ok')); },
    });
    dlg.show();
  }

  function showQuickStart() {
    const html = `
      <p><b>欢迎使用羽墨 Yumo。</b></p>
      <ul style="padding-left:20px;line-height:1.9;margin:6px 0 12px">
        <li>直接输入 Markdown，编辑器会实时渲染：<code># 标题</code>、<code>**加粗**</code>、<code>- 列表</code>、<code>&gt; 引用</code>。</li>
        <li>按 <b>Ctrl+/</b> 在实时预览与源代码模式之间切换。</li>
        <li>按 <b>Ctrl+Shift+L</b> 显示或隐藏侧边栏；<b>Ctrl+P</b> 快速打开文件。</li>
        <li>按 <b>Ctrl+O</b> 打开文件，<b>Ctrl+S</b> 保存；在“文件 → 打开文件夹”中打开整个目录。</li>
        <li>点击左下角“源代码”切换按钮，或通过“主题”菜单更换 6 套内置主题。</li>
      </ul>`;
    showMessageDialog({ title: '快速开始', html });
  }

  async function showMarkdownReference() {
    if (!(await guardUnsaved())) return;
    const md = `# Markdown 参考

## 段落与强调

普通段落文字，**加粗**、*斜体*、~~删除线~~、\`行内代码\`、==高亮==。

## 列表

- 无序列表项
- 第二项

1. 有序列表项
2. 第二项

- [x] 已完成任务
- [ ] 未完成任务

## 引用与代码

> 这是一段引用文字。

\`\`\`js
function hello(name) {
  console.log(\`Hello, \${name}!\`);
}
\`\`\`

## 表格

| 功能 | 状态 |
| --- | --- |
| 实时预览 | 正常 |
| 主题切换 | 正常 |

## 数学公式

$$
E = mc^2
$$
`;
    state.untitledName = 'Markdown 参考.md';
    await setEditorMarkdown(md);
    resetDocState(md, null, md);
    state.modified = false;
    updateTitle();
  }

  function showPandocInfo() {
    showMessageDialog({ title: '安装和使用 Pandoc', html: '<p>导出为 Word、LaTeX、EPUB 等格式通常需要安装 Pandoc。</p><p>羽墨已内置 HTML 与 PDF 导出，无需额外安装 Pandoc。</p>' });
  }

  function showCustomThemeInfo() {
    showMessageDialog({ title: '自定义主题', html: '<p>羽墨内置墨玉、素笺、报刊、夜幕、极简、素白六套主题，可在“主题”菜单中即时切换。</p><p>自定义主题目录：<code>应用目录\\data\\themes</code></p>' });
  }

  function showImageHelp() {
    showMessageDialog({ title: '在羽墨中使用图片', html: '<p>使用“格式 → 图像 → 插入图片...”选择本地图片。</p><p>配置七牛云后，默认会把图片上传到云端并插入图片链接；粘贴截图、拖入图片文件也会自动上传并插入。也可以把“偏好设置 → 图像 → 插入本地图片时”切回复制到 <code>assets</code> 文件夹或使用原始路径。</p>' });
  }

  function showRecoveryHelp() {
    showMessageDialog({ title: '数据恢复与版本控制', html: '<p>文档保存后直接写入原文件，可使用外部 Git 或网盘进行版本控制。</p><p>应用设置保存在 <code>应用目录\\data\\settings.json</code>。</p>' });
  }

  /* ======================================================================
     偏好设置
     ====================================================================== */
  async function openPreferences(section = 'general') {
    const sections = [
      ['general', '通用'], ['editor', '编辑器'], ['markdown', 'Markdown'],
      ['export', '导出'], ['appearance', '外观'], ['image', '图像'], ['about', '关于'],
    ];
    let current = section;
    const dlg = buildDialog({
      title: '偏好设置', className: 'pref-dialog',
      bodyHtml: `<div class="pref-main">
        <div class="pref-nav">${sections.map(([k, l]) => `<button class="pref-nav-item${k === current ? ' active' : ''}" data-sec="${k}">${l}</button>`).join('')}</div>
        <div class="pref-content" id="pref-content"></div>
      </div>`,
      footerHtml: `<button class="btn primary" data-ok="1">关闭</button>`,
      onMount(el, close) {
        const content = el.querySelector('#pref-content');
        const setSec = (sec) => {
          current = sec;
          el.querySelectorAll('.pref-nav-item').forEach((b) => b.classList.toggle('active', b.dataset.sec === sec));
          content.innerHTML = renderPrefPane(sec);
          bindPrefPane(content, sec, close);
        };
        el.querySelector('.pref-nav').addEventListener('click', (e) => {
          const b = e.target.closest('.pref-nav-item');
          if (b) setSec(b.dataset.sec);
        });
        el.querySelector('[data-ok]').addEventListener('click', () => close('ok'));
        setSec(current);
      },
    });
    dlg.show();
  }

  function renderPrefPane(sec) {
    const s = state.settings;
    const row = (label, control, hint = '') => `<div class="pref-row"><div class="pref-label">${label}${hint ? `<small>${hint}</small>` : ''}</div><div>${control}</div></div>`;
    if (sec === 'general') {
      const integration = state.boot && state.boot.integration;
      const contextMenuRow = (integration && integration.supported)
        ? row('在 Markdown 文件的右键菜单中添加“用羽墨 Yumo 打开”', `<input type="checkbox" data-setting="contextMenu" ${integration.enabled ? 'checked' : ''}>`, '仅对当前用户生效；Windows 11 需在“显示更多选项”里查看；支持 .md 与 .markdown')
        : '';
      const dataDirNote = state.boot && state.boot.dataDir ? escapeHtml(state.boot.dataDir) : '应用目录\\data';
      return `<h3>通用</h3>
        ${row('启动时打开上次使用的文件夹', `<input type="checkbox" data-setting="reopenLastFolder" ${s.reopenLastFolder !== false ? 'checked' : ''}>`)}
        ${row('自动保存', `<input type="checkbox" data-setting="autosave" ${s.autosave ? 'checked' : ''}>`, '停止输入约 1 秒后自动保存已命名文档')}
        ${row('恢复上次退出时的窗口大小与位置', `<input type="checkbox" data-setting="rememberWindow" ${s.rememberWindow !== false ? 'checked' : ''}>`)}
        ${row('语言', `<select data-setting="language"><option value="zh-CN">简体中文</option><option value="en">English</option></select>`)}
        ${contextMenuRow}
        <div class="pref-note">设置文件位置：${dataDirNote}\\settings.json<br>应用数据全部保留在本机，不依赖任何在线服务。</div>`;
    }
    if (sec === 'editor') {
      return `<h3>编辑器</h3>
        ${row('默认缩进', `<select data-setting="tabSize"><option value="2" ${Number(s.tabSize) === 2 ? 'selected' : ''}>2 个空格</option><option value="4" ${Number(s.tabSize || 4) === 4 ? 'selected' : ''}>4 个空格</option><option value="tab" ${s.tabSize === 'tab' ? 'selected' : ''}>制表符</option></select>`)}
        ${row('默认编辑模式', `<select data-setting="defaultViewMode"><option value="ir" ${(s.defaultViewMode || 'ir') === 'ir' ? 'selected' : ''}>即时渲染</option><option value="sv" ${s.defaultViewMode === 'sv' ? 'selected' : ''}>源代码模式</option></select>`)}
        ${row('自动配对括号与引号', `<input type="checkbox" data-setting="autoPair" ${s.autoPair !== false ? 'checked' : ''}>`)}
        ${row('拼写检查', `<input type="checkbox" data-setting="spellcheck" ${s.spellcheck !== false ? 'checked' : ''}>`)}
        ${row('自动保存延迟（毫秒）', `<input type="text" data-setting="autosaveDelay" value="${escapeHtml(s.autosaveDelay || 1000)}">`)}`;
    }
    if (sec === 'markdown') {
      return `<h3>Markdown</h3>
        ${row('内联数学公式', `<input type="checkbox" data-setting="mdInlineMath" ${s.mdInlineMath !== false ? 'checked' : ''}>`)}
        ${row('数学公式块', `<input type="checkbox" data-setting="mdMath" ${s.mdMath !== false ? 'checked' : ''}>`)}
        ${row('脚注', `<input type="checkbox" data-setting="mdFootnotes" ${s.mdFootnotes !== false ? 'checked' : ''}>`)}
        ${row('上下标', `<input type="checkbox" data-setting="mdSupSub" ${s.mdSupSub !== false ? 'checked' : ''}>`)}
        ${row('高亮标记 ==text==', `<input type="checkbox" data-setting="mdMark" ${s.mdMark !== false ? 'checked' : ''}>`)}
        ${row('自动链接', `<input type="checkbox" data-setting="mdAutoLink" ${s.mdAutoLink !== false ? 'checked' : ''}>`)}
        <div class="pref-note">实时预览支持 GFM 表格、任务列表、代码块语法高亮、KaTeX 数学公式与 [TOC] 目录。</div>`;
    }
    if (sec === 'export') {
      return `<h3>导出</h3>
        ${row('PDF 页面大小', `<select data-setting="pdfPageSize"><option value="A4">A4</option><option value="Letter">Letter</option></select>`)}
        ${row('HTML 导出包含主题样式', `<input type="checkbox" data-setting="exportWithStyle" ${s.exportWithStyle !== false ? 'checked' : ''}>`)}
        ${row('导出完成后在资源管理器中显示', `<input type="checkbox" data-setting="showExportedFile" ${s.showExportedFile !== false ? 'checked' : ''}>`)}
        <div class="pref-note">导出入口：文件 → 导出 → HTML / PDF / HTML（不含样式）。</div>`;
    }
    if (sec === 'appearance') {
      return `<h3>外观</h3>
        ${row('主题', `<select data-setting="themeSelect">${THEMES.map((t) => `<option value="${t.key}" ${state.theme === t.key ? 'selected' : ''}>${t.label}</option>`).join('')}</select>`)}
        ${row('侧边栏宽度', `<input type="text" data-setting="sidebarWidth" value="${state.sidebarWidth}">`)}
        ${row('显示状态栏', `<input type="checkbox" data-setting="showStatusBar" ${s.showStatusBar !== false ? 'checked' : ''}>`)}
        ${row('窗口保持在最前端', `<input type="checkbox" data-setting="alwaysOnTop" ${state.alwaysOnTop ? 'checked' : ''}>`)}`;
    }
    if (sec === 'image') {
      const defaultAction = s.imageInsertAction || ((state.cloud.config && state.cloud.config.configured) ? 'cloud' : 'copy');
      return `<h3>图像</h3>
        ${row('插入本地图片时', `<select data-setting="imageInsertAction"><option value="cloud" ${defaultAction === 'cloud' ? 'selected' : ''}>上传到云端（七牛云）并插入链接</option><option value="copy" ${defaultAction === 'copy' ? 'selected' : ''}>复制到 ./assets 文件夹</option><option value="link" ${defaultAction === 'link' ? 'selected' : ''}>使用原始路径</option></select>`, '云端模式：选图、粘贴截图、拖入图片都会自动上传到同一个七牛云配置；本地复制模式：图片随 Markdown 一起移动仍可显示')}
        ${row('优先使用相对路径', `<input type="checkbox" checked disabled>`)}
        <div class="pref-note">七牛云配置一次即可同时生效于文档和图片：文档保存在「目录前缀」下，图片保存在「目录前缀/images/年/月」下，并插入公网图片链接。</div>`;
    }
    return `<h3>关于</h3>
      <div class="about-box" style="text-align:left;padding:0">
        <p style="margin:0 0 8px"><b>羽墨 Yumo 1.0.2</b></p>
        <p style="margin:0 0 8px">落笔成云 · 本地优先的 Markdown 编辑器，支持所见即所得、源代码模式、多文件夹侧栏、大纲、查找替换、七牛云同步与 HTML / PDF 导出。</p>
        <p style="margin:0">编辑器内核：Vditor（MIT） · 公式渲染：KaTeX（MIT）</p>
      </div>`;
  }

  function bindPrefPane(content, sec, close) {
    content.querySelectorAll('[data-setting]').forEach((inp) => {
      const key = inp.dataset.setting;
      const evt = inp.tagName === 'SELECT' ? 'change' : (inp.type === 'checkbox' ? 'change' : 'change');
      inp.addEventListener(evt, async () => {
        let val;
        if (inp.type === 'checkbox') val = inp.checked; else val = inp.value;
        if (key === 'themeSelect') { applyTheme(val); return; }
        if (key === 'sidebarWidth') {
          const w = Math.max(180, Math.min(600, Number(val) || 300));
          state.sidebarWidth = w;
          document.documentElement.style.setProperty('--sidebar-width', w + 'px');
          api.call('settings:set', { sidebarWidth: w }).catch(() => {});
          return;
        }
        if (key === 'showStatusBar') { toggleStatusBar(); return; }
        if (key === 'alwaysOnTop') { toggleAlwaysOnTop(); return; }
        if (key === 'contextMenu') {
          inp.disabled = true;
          const res = await api.call('integration:setContextMenu', inp.checked).catch((err) => ({ ok: false, error: String(err && err.message || err) }));
          inp.disabled = false;
          if (res && res.ok) {
            if (state.boot) state.boot.integration = res;
            toast(inp.checked ? '已添加右键菜单：用羽墨 Yumo 打开' : '已移除右键菜单');
          } else {
            inp.checked = !inp.checked;
            toast('设置右键菜单失败：' + ((res && res.error) || '未知错误'));
          }
          return;
        }
        if (key === 'defaultViewMode') { state.settings.defaultViewMode = val; }
        state.settings[key] = val;
        api.call('settings:set', { [key]: val }).catch(() => {});
      });
    });
  }

  /* ======================================================================
     窗口 / 键盘 / 拖拽
     ====================================================================== */
  function updateMaxIcon(maximized) {
    $('#icon-max').style.display = maximized ? 'none' : '';
    $('#icon-restore').style.display = maximized ? '' : 'none';
    $('#btn-max').title = maximized ? '向下还原' : '最大化';
  }

  function bindWindowControls() {
    $('#btn-min').addEventListener('click', () => api.call('window:minimize'));
    $('#btn-max').addEventListener('click', async () => {
      const m = await api.call('window:toggleMaximize');
      updateMaxIcon(m);
    });
    $('#btn-close').addEventListener('click', requestCloseWindow);
    $('#titlebar').addEventListener('dblclick', (e) => {
      if (e.target.closest('.win-btn')) return;
      api.call('window:toggleMaximize').then(updateMaxIcon);
    });
    api.onWindowMaximized(updateMaxIcon);
    api.onCloseRequest(handleCloseRequest);
    api.onOpenFileRequest((fp) => { openFileByPath(fp); });
  }

  function bindSidebarInteractions() {
    $$('.sidebar-tab').forEach((b) => b.addEventListener('click', () => setSidebarTab(b.dataset.tab)));
    $('#toggle-sidebar').addEventListener('click', () => setSidebarOpen(!state.sidebarOpen));
    $('#toggle-source').addEventListener('click', toggleSourceMode);
    $('#btn-new-file').addEventListener('click', sidebarNewFile);
    $('#btn-new-folder').addEventListener('click', sidebarNewFolder);
    $('#btn-collapse-folder').addEventListener('click', () => {
      if (!state.folders.length) return;
      state.expandedDirs = new Set();
      renderTree();
    });
    const resizer = $('#sidebar-resizer');
    resizer.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const startX = e.clientX;
      const startW = state.sidebarWidth || 300;
      resizer.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
      const move = (ev) => {
        const w = Math.max(180, Math.min(600, startW + ev.clientX - startX));
        state.sidebarWidth = w;
        document.documentElement.style.setProperty('--sidebar-width', w + 'px');
      };
      const up = () => {
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
        resizer.classList.remove('dragging');
        document.body.style.cursor = '';
        state.settings.sidebarWidth = state.sidebarWidth;
        api.call('settings:set', { sidebarWidth: state.sidebarWidth }).catch(() => {});
        if (vditor) rewriteLocalImages();
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
  }

  function isTextInput(el) {
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }

  function bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.modalStack.length) {
          e.preventDefault();
          const top = state.modalStack[state.modalStack.length - 1];
          top.close(undefined);
          return;
        }
        if (state.openMenu) { closeAllDropdowns(); e.preventDefault(); return; }
        if (state.searchOpen) { closeFindPanel(); e.preventDefault(); return; }
      }
      if (state.modalStack.length) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;
      const alt = e.altKey;
      const key = e.key;
      const code = e.code;

      if (!ctrl && !alt && !shift) {
        if (key === 'F1') { e.preventDefault(); setHeading(1); return; }
        if (key === 'F2') { e.preventDefault(); setHeading(2); return; }
        if (key === 'F3') { e.preventDefault(); if (state.searchOpen) searchNext(false); else { openFindPanel(false); } return; }
        if (key === 'F4') { e.preventDefault(); setHeading(5); return; }
        if (key === 'F5') { e.preventDefault(); insertMathBlock(); return; }
        if (key === 'F6') { e.preventDefault(); insertCodeBlock(); return; }
        if (key === 'F7') { e.preventDefault(); applyBlockTool('quote'); return; }
        if (key === 'F8') { e.preventDefault(); toggleFocusMode(); return; }
        if (key === 'F9') { e.preventDefault(); applyBlockTool('list'); return; }
        if (key === 'F10') { e.preventDefault(); applyBlockTool('check'); return; }
        if (key === 'F11') { e.preventDefault(); applyBlockTool('ordered-list'); return; }
        if (key === 'F12') { e.preventDefault(); api.call('window:toggleFullScreen'); return; }
      }
      if (shift && !ctrl && !alt && key === 'F3') { e.preventDefault(); if (state.searchOpen) searchNext(true); else openFindPanel(false); return; }

      if (ctrl && !alt) {
        const lower = key.toLowerCase();
        if (shift) {
          if (code === 'KeyS') { e.preventDefault(); saveAs(); return; }
          if (code === 'KeyN') { e.preventDefault(); api.call('window:new'); return; }
          if (code === 'KeyL') { e.preventDefault(); setSidebarOpen(!state.sidebarOpen); return; }
          if (code === 'Digit1') { e.preventDefault(); setSidebarOpen(true); setSidebarTab('outline'); return; }
          if (code === 'Digit2') { e.preventDefault(); setSidebarOpen(true); setSidebarTab('files'); return; }
          if (code === 'Digit3') { e.preventDefault(); setSidebarOpen(true); setSidebarTab('files'); return; }
          if (code === 'KeyF') { e.preventDefault(); openFolderSearchDialog(); return; }
          if (code === 'KeyC') { e.preventDefault(); copyAs('markdown'); return; }
          if (code === 'KeyV') { e.preventDefault(); pastePlainText(); return; }
          if (code === 'Equal' || code === 'NumpadAdd' || key === '+') { e.preventDefault(); zoomWindow('in'); return; }
          if (code === 'Minus' || code === 'NumpadSubtract') { e.preventDefault(); zoomWindow('out'); return; }
          if (code === 'Digit9') { e.preventDefault(); zoomWindow('reset'); return; }
          if (code === 'KeyH') { e.preventDefault(); applyInlineCommand('highlight'); return; }
          if (code === 'KeyX') { e.preventDefault(); toggleTaskState(); return; }
        } else {
          if (lower === 's') { e.preventDefault(); saveFile(); return; }
          if (lower === 'o') { e.preventDefault(); openFileDialog(); return; }
          if (lower === 'n') { e.preventDefault(); newDocument(); return; }
          if (lower === 'p') { e.preventDefault(); openQuickOpen(); return; }
          if (lower === 'f') { e.preventDefault(); openFindPanel(false); return; }
          if (lower === 'h') { e.preventDefault(); openFindPanel(true); return; }
          if (lower === 'w') { e.preventDefault(); requestCloseWindow(); return; }
          if (lower === ',') { e.preventDefault(); openPreferences(); return; }
          if (key === '/') { e.preventDefault(); toggleSourceMode(); return; }
          if (key === '0') { e.preventDefault(); setHeading(0); return; }
          if (key === '4') { e.preventDefault(); setHeading(4); return; }
          if (key === '6') { e.preventDefault(); setHeading(6); return; }
          if (key === '=' || key === '+') { e.preventDefault(); adjustHeading(-1); return; }
          if (key === '-') { e.preventDefault(); adjustHeading(1); return; }
          if (key === ']') { e.preventDefault(); indentList('in'); return; }
          if (key === '[') { e.preventDefault(); indentList('out'); return; }
          if (key === '\\') { e.preventDefault(); clearStyle(); return; }
          if (key === 'Tab') { e.preventDefault(); cycleDocuments(); return; }
          if (lower === 'b') { e.preventDefault(); applyInlineCommand('bold'); return; }
          if (lower === 'i') { e.preventDefault(); applyInlineCommand('italic'); return; }
          if (lower === 'u') { e.preventDefault(); applyInlineCommand('underline'); return; }
          if (lower === 'k') { e.preventDefault(); insertLink(); return; }
        }
      }
      if (alt && shift && (code === 'Digit5' || key === '%')) { e.preventDefault(); applyInlineCommand('strike'); return; }
      if (alt && shift && code === 'KeyP') { e.preventDefault(); printDocument(); return; }
    }, true);
  }

  /* ======================================================================
     启动
     ====================================================================== */
  async function init() {
    try {
      const boot = await api.call('boot');
      state.settings = boot.settings || {};
      state.boot = boot;
      api.call('cloud:getConfig').then((cfg) => {
        state.cloud.config = cfg;
        renderCloudMeta();
        if (cfg && cfg.configured) refreshCloudFiles(false, { autoSync: true });
      }).catch(() => {});
      state.sidebarWidth = Math.max(180, Math.min(600, Number(state.settings.sidebarWidth) || 300));
      applyTheme(normalizeTheme(state.settings.theme) || 'jade', false);
      applySettingsToUI();
      bindWindowControls();
      bindMenubar();
      bindSidebarInteractions();
      bindCloudEvents();
      initCloudSync();
      bindTreeEvents();
      bindOutlineEvents();
      bindSearchEvents();
      bindKeyboard();
      $('#btn-sidebar-empty')?.addEventListener('click', openFolderDialog);
      setSidebarTab(state.settings.sidebarTab || 'files', false);
      api.call('window:isMaximized').then(updateMaxIcon).catch(() => {});
      const max = await api.call('window:isMaximized').catch(() => false);
      updateMaxIcon(max);

      await initVditor();

      // Restore opened folders (multi-root sidebar)
      if (state.settings.reopenLastFolder !== false) {
        const raw = Array.isArray(state.settings.openedFolders) ? state.settings.openedFolders.slice() : [];
        if (state.settings.lastFolder && !raw.some((p) => pathKey(p) === pathKey(state.settings.lastFolder))) {
          raw.unshift(state.settings.lastFolder);
        }
        const valid = [];
        for (const f of raw) {
          if (!f || typeof f !== 'string') continue;
          if (valid.some((v) => pathKey(v) === pathKey(f))) continue;
          const stat = await api.call('fs:stat', f).catch(() => ({ ok: false }));
          if (stat.ok && stat.isDir) valid.push(f);
          if (valid.length >= MAX_OPEN_FOLDERS) break;
        }
        state.folders = valid;
        const active = valid.find((p) => state.settings.lastFolder && pathKey(p) === pathKey(state.settings.lastFolder)) || valid[0];
        if (active) {
          await openFolder(active, { keepClosed: !state.sidebarOpen, keepSidebarTab: true, fromFileOpen: true });
        } else {
          state.folder = null;
          renderTree();
        }
      } else {
        state.folders = [];
        state.folder = null;
        renderTree();
      }

      if (boot.argFile) {
        await openFileByPath(boot.argFile, { skipGuard: true });
      } else {
        await new Promise((resolve) => setTimeout(resolve, 30));
        resetDocState('', null, '');
        updateWordCount();
        renderOutline();
      }
      if ((state.settings.defaultViewMode || 'ir') === 'sv') {
        await sleep(100);
        await setViewMode('sv');
      }
      setTimeout(decorateHeadings, 120);
    } catch (err) {
      console.error('Init failed', err);
      toast('初始化失败：' + (err.message || err), 5000);
    }
  }

  // 自动化测试钩子：仅在 --test-bounds 测试模式下暴露，正常启动不挂载。
  try {
    if (new URLSearchParams(location.search).has('testbounds')) {
      window.__replicaTest = {
        state,
        openFileByPath, openFolder, saveFile, saveAs, newDocument, setEditorMarkdown, getMarkdown,
        applyTheme, setViewMode, toggleSourceMode, openPreferences, openQuickOpen, openFolderSearchDialog,
        exportHtml, exportPdf, showPropertiesDialog, showAboutDialog, setHeading, applyInlineCommand,
        openFindPanel, decorateHeadings, renderOutline, rewriteLocalImages, updateWordCount, setSidebarOpen, setSidebarTab,
        refreshCloudFiles, syncPendingCloud, renderCloudList, renderCloudMeta, openCloudFile, saveCloudFile, saveToCloudAs, newCloudDocument,
        deleteCloudFile, cloudSettingsDialog, openCloudPanel,
        toggleFocusMode, toggleTypewriterMode, toggleStatusBar, insertTable, insertImageFlow, applyBlockTool,
        getImageInsertAction, resolveImageActionNow, uploadAndInsertImagePath, uploadAndInsertImageFiles, uploadImageBlobToCloud,
        renderHtmlForExport, buildStyledExportHtml, buildClipboardHtml, getSelectionMarkdown, escapePlainForMarkdown,
        hasVditor: () => !!vditor,
        getVditor: () => vditor,
        getEditorRoot,
      };
    }
  } catch (_) {}

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();