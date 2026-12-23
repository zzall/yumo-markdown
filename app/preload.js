'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('yumo', {
  call(name, ...args) {
    return ipcRenderer.invoke('yumo:' + name, ...args);
  },
  pathForFile(file) {
    try { return webUtils.getPathForFile(file) || ''; } catch (_) { return ''; }
  },
  onCloseRequest(cb) {
    ipcRenderer.on('yumo:close-request', () => cb());
  },
  onWindowMaximized(cb) {
    ipcRenderer.on('yumo:window-maximized', (_e, flag) => cb(Boolean(flag)));
  },
  onOpenFileRequest(cb) {
    ipcRenderer.on('yumo:open-file-request', (_e, fp) => cb(fp));
  },
});