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
    lang: String(req && req.lang), keyboard: String(req && req.keyboard), color: String(req && req.color), tz: String(req && req.tz),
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
  onActivity: (cb) => ipcRenderer.on('hama:activity', () => cb()),
  onDownload: (cb) => ipcRenderer.on('hama:download', (_e, d) => cb({ name: String(d.name), state: String(d.state), dir: String(d.dir) })),
  setTimezone: (tz) => ipcRenderer.invoke('hama:setTimezone', String(tz)),
  changePassword: (oldPw, newPw) => ipcRenderer.invoke('hama:changePassword', String(oldPw), String(newPw)),
  report: () => ipcRenderer.invoke('hama:report'),
  userDirs: () => ipcRenderer.invoke('hama:userDirs'),
  fsList: (d) => ipcRenderer.invoke('hama:fsList', String(d)),
  fsOp: (op, a, b) => ipcRenderer.invoke('hama:fsOp', String(op), String(a), String(b || '')),
  fsRead: (p, kind) => ipcRenderer.invoke('hama:fsRead', String(p), String(kind)),
  fsWrite: (p, text) => ipcRenderer.invoke('hama:fsWrite', String(p), String(text)),
  openOffice: (p) => ipcRenderer.invoke('hama:openOffice', String(p)),
  btDevices: (scan) => ipcRenderer.invoke('hama:btDevices', !!scan),
  btAction: (op, mac) => ipcRenderer.invoke('hama:btAction', String(op), String(mac)),
});
