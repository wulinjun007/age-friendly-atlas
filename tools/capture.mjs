#!/usr/bin/env node
// 逐帧渲染 render.html 并截图。零依赖：用 Chrome 的调试协议，Node 22 自带 WebSocket。
// 用法：node tools/capture.mjs <render.html 的 URL> <eyes|taps> <秒数> <帧率> <输出目录>
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, scene, seconds, fps, outDir] = process.argv.slice(2);
if (!url || !scene || !seconds || !fps || !outDir) {
  console.error('用法：node tools/capture.mjs <render.html URL> <eyes|taps> <秒数> <帧率> <输出目录>');
  process.exit(2);
}
const W = 1280; const H = 720;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(CHROME)) { console.error(`找不到 Chrome：${CHROME}`); process.exit(1); }

const profile = mkdtempSync(join(tmpdir(), 'af-chrome-'));
mkdirSync(outDir, { recursive: true });
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
  '--force-device-scale-factor=1', `--window-size=${W},${H}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

const cleanup = () => { try { chrome.kill('SIGKILL'); } catch {} try { rmSync(profile, { recursive: true, force: true }); } catch {} };
process.on('exit', cleanup);

// 从 stderr 里拿到调试端点
const wsBrowser = await new Promise((resolve, reject) => {
  let buf = '';
  const timer = setTimeout(() => reject(new Error('Chrome 启动超时')), 20000);
  chrome.stderr.on('data', (d) => {
    buf += d;
    const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) { clearTimeout(timer); resolve(m[1]); }
  });
  chrome.on('exit', (code) => reject(new Error(`Chrome 提前退出，代码 ${code}`)));
});

const ws = new WebSocket(wsBrowser);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
  }
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const cmd = (m, p) => send(m, p, sessionId);
await cmd('Page.enable');
await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

const t0 = Date.now();
await cmd('Page.navigate', { url: `${url}#scene=${scene}` });
// 等 render.html 报告 ready
for (let i = 0; i < 100; i++) {
  const r = await cmd('Runtime.evaluate', { expression: 'window.ready === true', returnByValue: true });
  if (r.result.value) break;
  await new Promise((r2) => setTimeout(r2, 100));
  if (i === 99) throw new Error('render.html 没有就绪');
}

const total = Math.round(seconds * fps);
for (let i = 0; i < total; i++) {
  const t = i / fps;
  await cmd('Runtime.evaluate', { expression: `window.render(${t.toFixed(5)})`, awaitPromise: true });
  const { data } = await cmd('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
  writeFileSync(join(outDir, `${String(i + 1).padStart(5, '0')}.png`), Buffer.from(data, 'base64'));
  if (i % 30 === 0) process.stdout.write(`  ${scene}: ${i + 1}/${total} 帧\r`);
}
console.log(`\n${scene}: ${total} 帧，用时 ${((Date.now() - t0) / 1000).toFixed(1)} 秒 -> ${outDir}`);
ws.close();
process.exit(0);
