// Hama OS AI Plugin: bilgisayarda çalışan yapay zeka.
// llama.cpp'nin llama-server'ı ve küçük bir dil modeli kullanıcının ev klasörüne indirilir
// (~/.local/share/hama/ai). Sunucu yalnızca 127.0.0.1'de dinler, ilk soruda açılır,
// 10 dakika kullanılmazsa kapanıp belleği boşaltır. Hiçbir soru bilgisayardan çıkmaz.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const DIR = path.join(os.homedir(), '.local', 'share', 'hama', 'ai');
const ENGINE_DIR = path.join(DIR, 'engine');
const META = path.join(DIR, 'meta.json');
const PORT = 8737;
const GiB = 1024 ** 3;
// 8 GB yazan bilgisayarlarda sistem ~7.6 GiB gösterir; altı uyumlu sayılmaz
const MIN_RAM = 7 * GiB;
const ENGINE = {
  tag: 'b12977',
  url: 'https://github.com/ggml-org/llama.cpp/releases/download/b12977/llama-b12977-bin-ubuntu-x64.tar.gz',
  sha256: '59087e9af2e630a53bc41949c297b69a34d8c2b5aa6b60e1aa1fe11804d0a76b',
};
const HF = (repo, file) => `https://huggingface.co/${repo}/resolve/main/${file}`;
// Sırayla denenir; ilk inen kullanılır. Gemma 3 Türkçede küçük modeller arasında iyidir.
const MODELS = [
  { name: 'Gemma 3 4B', file: 'gemma-3-4b-it-Q4_K_M.gguf', urls: [HF('ggml-org/gemma-3-4b-it-GGUF', 'gemma-3-4b-it-Q4_K_M.gguf'), HF('unsloth/gemma-3-4b-it-GGUF', 'gemma-3-4b-it-Q4_K_M.gguf'), HF('bartowski/google_gemma-3-4b-it-GGUF', 'google_gemma-3-4b-it-Q4_K_M.gguf')] },
  { name: 'Qwen3 4B', file: 'Qwen3-4B-Q4_K_M.gguf', urls: [HF('Qwen/Qwen3-4B-GGUF', 'Qwen3-4B-Q4_K_M.gguf'), HF('unsloth/Qwen3-4B-GGUF', 'Qwen3-4B-Q4_K_M.gguf')] },
];

let onEvent = () => {};
let job = null;          // kurulum: {phase, got, total, error, ctl}
let srv = null;          // llama-server süreci
let srvReady = null;     // hazır olunca çözülen söz
let idleT = null;
const chats = new Map(); // id -> AbortController

const ram = () => Number(process.env.HAMA_FAKE_RAM) * GiB || os.totalmem();
const readMeta = () => { try { return JSON.parse(fs.readFileSync(META, 'utf8')); } catch { return null; } };
function findServer(dir) {
  let found = null;
  const walk = (d, depth) => {
    if (found || depth > 4) return;
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isFile() && e.name === 'llama-server') { found = p; return; }
      if (e.isDirectory()) walk(p, depth + 1);
    }
  };
  walk(dir, 0); return found;
}
function installed() {
  const m = readMeta(); if (!m) return null;
  const model = path.join(DIR, m.file), bin = m.bin && path.join(DIR, m.bin);
  return bin && fs.existsSync(bin) && fs.existsSync(model) ? { ...m, model, bin } : null;
}
function status() {
  const r = ram(), m = installed();
  return {
    ram: r, ok: r >= MIN_RAM, installed: !!m, model: m ? m.name : '',
    installing: !!job && !job.error, job: job ? { phase: job.phase, got: job.got, total: job.total, error: job.error || '' } : null,
    running: !!srv, ready: !!srv && srv._ready === true,
  };
}
const emit = (e) => { try { onEvent(e); } catch {} };
const progress = () => emit({ t: 'progress', ...status() });

async function download(url, dest, ctl, phase) {
  const part = dest + '.part';
  let have = 0; try { have = fs.statSync(part).size; } catch {}
  const res = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: have ? { Range: `bytes=${have}-` } : {} });
  if (res.status === 416) { fs.renameSync(part, dest); return; }
  if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);
  if (res.status !== 206) have = 0;
  const len = Number(res.headers.get('content-length')) || 0;
  job.phase = phase; job.got = have; job.total = len ? have + len : 0; progress();
  let last = 0;
  const src = Readable.fromWeb(res.body);
  src.on('data', (c) => { job.got += c.length; const n = Date.now(); if (n - last > 400) { last = n; progress(); } });
  await pipeline(src, fs.createWriteStream(part, { flags: have ? 'a' : 'w' }), { signal: ctl.signal });
  fs.renameSync(part, dest);
}
const sha256 = (f) => new Promise((res, rej) => {
  const h = crypto.createHash('sha256'); fs.createReadStream(f).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
});
const isGguf = (f) => { try { const fd = fs.openSync(f, 'r'); const b = Buffer.alloc(4); fs.readSync(fd, b, 0, 4, 0); fs.closeSync(fd); return b.toString() === 'GGUF'; } catch { return false; } };
const untar = (file, dir) => new Promise((res, rej) => execFile('tar', ['-xzf', file, '-C', dir], (e) => (e ? rej(e) : res())));

async function install() {
  if (job && !job.error) return status();
  if (ram() < MIN_RAM) return { ...status(), error: 'ram' };
  job = { phase: 'check', got: 0, total: 0, error: '', ctl: new AbortController() };
  const ctl = job.ctl;
  (async () => {
    fs.mkdirSync(ENGINE_DIR, { recursive: true });
    try { const s = fs.statfsSync(DIR); if (s.bavail * s.bsize < 3.5 * GiB) throw new Error('space'); } catch (e) { if (e.message === 'space') throw e; }
    // 1) motor (llama.cpp)
    let bin = findServer(ENGINE_DIR);
    if (!bin) {
      const tgz = path.join(DIR, `llama-${ENGINE.tag}.tar.gz`);
      if (!fs.existsSync(tgz)) await download(ENGINE.url, tgz, ctl, 'engine');
      job.phase = 'verify'; progress();
      if ((await sha256(tgz)) !== ENGINE.sha256) { fs.rmSync(tgz, { force: true }); throw new Error('checksum'); }
      await untar(tgz, ENGINE_DIR); fs.rmSync(tgz, { force: true });
      bin = findServer(ENGINE_DIR); if (!bin) throw new Error('engine');
      try { fs.chmodSync(bin, 0o755); } catch {}
    }
    // 2) model
    let pick = null;
    for (const m of MODELS) {
      const dest = path.join(DIR, m.file);
      if (fs.existsSync(dest) && isGguf(dest)) { pick = m; break; }
      for (const u of m.urls) {
        try { await download(u, dest, ctl, 'model'); } catch (e) { if (ctl.signal.aborted) throw e; continue; }
        if (isGguf(dest)) { pick = m; break; }
        fs.rmSync(dest, { force: true });
      }
      if (pick) break;
    }
    if (!pick) throw new Error('model');
    fs.writeFileSync(META, JSON.stringify({ name: pick.name, file: pick.file, bin: path.relative(DIR, bin), engine: ENGINE.tag, at: Date.now() }));
    // Başka modellerden kalan yarım dosyalar
    for (const f of fs.readdirSync(DIR)) if (f.endsWith('.part') || (f.endsWith('.gguf') && f !== pick.file)) fs.rmSync(path.join(DIR, f), { force: true });
  })().then(() => { job = null; emit({ t: 'done', ...status() }); },
    (e) => { if (!job) return; job.error = ctl.signal.aborted ? 'cancel' : String(e && e.message || e).slice(0, 80); emit({ t: 'error', ...status() }); });
  return status();
}
function cancel() { if (job && job.ctl) job.ctl.abort(); return true; }
async function remove() {
  cancel(); stopServer(); job = null;
  try { fs.rmSync(DIR, { recursive: true, force: true }); } catch {}
  return status();
}

function stopServer() {
  clearTimeout(idleT); idleT = null;
  for (const c of chats.values()) c.abort();
  if (srv) { try { srv.kill('SIGTERM'); } catch {} }
  srv = null; srvReady = null;
}
function touch() { clearTimeout(idleT); idleT = setTimeout(() => { if (!chats.size) stopServer(); else touch(); }, 10 * 60e3); }
function startServer() {
  if (srvReady) return srvReady;
  const m = installed(); if (!m) return Promise.reject(new Error('not-installed'));
  const threads = Math.max(2, Math.min(8, Math.round(os.cpus().length / 2)));
  const args = ['-m', m.model, '--host', '127.0.0.1', '--port', String(PORT), '-c', '4096', '-t', String(threads), '--jinja'];
  const dir = path.dirname(m.bin);
  const env = { ...process.env, LD_LIBRARY_PATH: [dir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') };
  const setpriv = fs.existsSync('/usr/bin/setpriv');
  const p = spawn(setpriv ? 'setpriv' : m.bin, setpriv ? ['--pdeathsig', 'KILL', m.bin, ...args] : args, { env, cwd: dir, stdio: ['ignore', 'ignore', 'pipe'] });
  srv = p; let tail = '';
  p.stderr.on('data', (d) => { tail = (tail + d).slice(-2000); });
  srvReady = new Promise((res, rej) => {
    let done = false;
    const fail = (why) => { if (done) return; done = true; if (srv === p) { srv = null; srvReady = null; } rej(new Error(why)); };
    p.on('error', () => fail('spawn'));
    p.on('exit', () => { if (srv === p) { srv = null; srvReady = null; } fail('exit: ' + tail.split('\n').filter(Boolean).slice(-2).join(' | ')); });
    const t0 = Date.now();
    const poll = async () => {
      if (done) return;
      try { const r = await fetch(`http://127.0.0.1:${PORT}/health`); if (r.ok) { done = true; p._ready = true; emit({ t: 'ready' }); res(); return; } } catch {}
      if (Date.now() - t0 > 180e3) { try { p.kill('SIGKILL'); } catch {} fail('timeout'); return; }
      setTimeout(poll, 500);
    };
    setTimeout(poll, 400);
  });
  emit({ t: 'loading' });
  touch();
  return srvReady;
}

// Akışlı sohbet: parçalar onEvent ile {t:'chunk', id, text} olarak gider
async function chat(id, messages, opts) {
  id = String(id);
  const ctl = new AbortController(); chats.get(id)?.abort(); chats.set(id, ctl);
  try {
    await startServer(); touch();
    const body = {
      messages: (Array.isArray(messages) ? messages : []).slice(-24).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user', content: String(m.content || '').slice(0, 8000) })),
      stream: true, temperature: 0.6, max_tokens: Math.min(2048, Number(opts && opts.max) || 900),
      chat_template_kwargs: { enable_thinking: false },
    };
    const r = await fetch(`http://127.0.0.1:${PORT}/v1/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    let buf = '', out = '';
    const dec = new TextDecoder();
    for await (const chunk of r.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        const d = line.slice(5).trim(); if (d === '[DONE]') continue;
        let j; try { j = JSON.parse(d); } catch { continue; }
        const t = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
        if (t) { out += t; emit({ t: 'chunk', id, text: t }); }
      }
    }
    touch();
    return { ok: true, text: out };
  } catch (e) {
    return { ok: false, aborted: ctl.signal.aborted, error: String(e && e.message || e).slice(0, 200) };
  } finally { if (chats.get(id) === ctl) chats.delete(id); }
}
function stop(id) { const c = chats.get(String(id)); if (c) c.abort(); return true; }

async function call(op, a) {
  switch (op) {
    case 'status': return status();
    case 'install': return install();
    case 'cancel': return cancel();
    case 'remove': return remove();
    case 'warm': if (installed()) startServer().catch(() => {}); return status();
    case 'stop': return stop(a && a.id);
    default: return null;
  }
}
module.exports = { call, chat, setOnEvent: (f) => { onEvent = f; }, shutdown: stopServer };
