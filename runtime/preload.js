'use strict';
// Kabuğa açılan küçük ve sınırlı köprü: window.hama
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hama', {
  status: () => ipcRenderer.invoke('hama:status'),
  set: (key, value) => ipcRenderer.invoke('hama:set', String(key), value),
  power: (action) => ipcRenderer.invoke('hama:power', String(action)),
  unlock: (password) => ipcRenderer.invoke('hama:unlock', String(password)),
  connect: (ssid, password) => ipcRenderer.invoke('hama:connect', String(ssid), String(password || '')),
  disks: () => ipcRenderer.invoke('hama:disks'),
  install: (req) => ipcRenderer.invoke('hama:install', {
    target: String(req && req.target), name: String(req && req.name), password: String(req && req.password),
    lang: String(req && req.lang), keyboard: String(req && req.keyboard), color: String(req && req.color),
  }),
  installStatus: () => ipcRenderer.invoke('hama:installStatus'),
  updateCheck: () => ipcRenderer.invoke('hama:updateCheck'),
  updateApply: () => ipcRenderer.invoke('hama:updateApply'),
  updateStatus: () => ipcRenderer.invoke('hama:updateStatus'),
  healthy: () => ipcRenderer.invoke('hama:healthy'),
  restartShell: () => ipcRenderer.invoke('hama:restartShell'),
  setKeyboard: (id) => ipcRenderer.invoke('hama:setKeyboard', String(id)),
  setLocale: (lang) => ipcRenderer.invoke('hama:setLocale', String(lang)),
  launch: (id) => ipcRenderer.invoke('hama:launch', String(id)),
  onHwKey: (cb) => ipcRenderer.on('hama:hwkey', (_e, k) => cb(String(k))),
});
