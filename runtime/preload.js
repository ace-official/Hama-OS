'use strict';
// Kabuğa açılan küçük ve sınırlı köprü: window.hama
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hama', {
  status: () => ipcRenderer.invoke('hama:status'),
  set: (key, value) => ipcRenderer.invoke('hama:set', String(key), value),
  power: (action) => ipcRenderer.invoke('hama:power', String(action)),
  unlock: (password) => ipcRenderer.invoke('hama:unlock', String(password)),
  connect: (ssid, password) => ipcRenderer.invoke('hama:connect', String(ssid), String(password || '')),
});
