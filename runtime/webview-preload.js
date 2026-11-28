'use strict';
// Web uygulamaları (webview) için tek yetki: bildirimleri Hama OS'a iletmek.
// Sitenin Notification API'si, mesajı kabuğa gönderen küçük bir sınıfla değiştirilir.
const { contextBridge, ipcRenderer, webFrame } = require('electron');

let last = 0;
contextBridge.exposeInMainWorld('__hamaNotify', (title, body) => {
  const now = Date.now();
  if (now - last < 1500) return; // site bildirim yağdırmasın
  last = now;
  ipcRenderer.sendToHost('notify', String(title).slice(0, 120), String(body || '').slice(0, 300));
});

const shim = `(() => {
  const send = window.__hamaNotify;
  class HamaNotification extends EventTarget {
    constructor(title, opts = {}) { super(); this.title = String(title); this.body = String(opts.body || ''); send(this.title, this.body); }
    static get permission() { return 'granted'; }
    static requestPermission(cb) { if (cb) cb('granted'); return Promise.resolve('granted'); }
    close() {}
  }
  window.Notification = HamaNotification;
})();`;
if (contextBridge.executeInMainWorld) contextBridge.executeInMainWorld({ func: new Function(shim) });
else webFrame.executeJavaScript(shim);
