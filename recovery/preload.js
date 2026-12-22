'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('rec', {
  info: call('info'), net: call('net'), scan: call('scan'), connect: call('connect'), stable: call('stable'),
  update: call('update'), progress: call('progress'), power: call('power'), shown: call('shown'),
  webOpen: call('webOpen'), webClose: call('webClose'), webNav: call('webNav'),
  onWeb: (cb) => ipcRenderer.on('web', (_e, d) => cb(d)),
});
