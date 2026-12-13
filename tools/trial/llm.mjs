// 向模型发一次对话请求，把回答、用量和计时原样存盘。超时就停下，已经收到的内容照样保存。
// 支持本机 Ollama 的接口和 OpenAI 兼容接口（网关、工作台通常走后者）。
// 用法：node tools/trial/llm.mjs --api ollama|openai --model <模型> --prompt <提示词文件> [--image <图片>]
//                                   --out <结果.json> [--base <接口地址>] [--timeout 秒] [--max-tokens 数]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : d; };
const api = flag('--api', 'ollama');
const model = flag('--model');
const promptPath = flag('--prompt');
const imagePath = flag('--image');
const out = flag('--out');
const timeoutMs = Number(flag('--timeout', 240)) * 1000;
const maxTokens = Number(flag('--max-tokens', 1200));
const base = (flag('--base', api === 'ollama' ? 'http://127.0.0.1:11434' : '')).replace(/\/$/, '');
if (!model || !promptPath || !out || !base) {
  console.error('用法：node tools/trial/llm.mjs --api ollama|openai --model <模型> --prompt <文件> --out <结果.json> [--image <图片>] [--base <地址>] [--timeout 秒]');
  process.exit(2);
}
const key = api === 'openai' ? (process.env.OPENAI_API_KEY || process.env.LITELLM_KEY || 'sk-local') : undefined;

const prompt = readFileSync(promptPath, 'utf8');
const record = { api, model, base, promptChars: prompt.length, image: imagePath || null, status: 'error', error: null, content: '', wallMs: null, firstTokenMs: null, usage: null, timings: null };
const t0 = Date.now();
const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(), timeoutMs);
let body;

if (api === 'ollama') {
  body = { model, stream: true, think: false, options: { temperature: 0, seed: 20261213, num_predict: maxTokens, num_ctx: 8192 }, messages: [{ role: 'user', content: prompt, ...(imagePath ? { images: [readFileSync(imagePath).toString('base64')] } : {}) }] };
} else {
  const content = imagePath ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:image/png;base64,${readFileSync(imagePath).toString('base64')}` } }] : prompt;
  body = { model, stream: true, temperature: 0, seed: 20261213, max_tokens: maxTokens, messages: [{ role: 'user', content }] };
}

try {
  const res = await fetch(`${base}${api === 'ollama' ? '/api/chat' : '/v1/chat/completions'}`, {
    method: 'POST', signal: ctrl.signal,
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}：${(await res.text()).slice(0, 300)}`);
  const decoder = new TextDecoder();
  let buf = '';
  let first = true;
  for await (const chunk of res.body) {
    buf += decoder.decode(chunk, { stream: true });
    let nl;
    while ((nl = buf.indexOf('\n')) > -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith(api === 'ollama' ? '{' : 'data:')) continue;
      const raw = line.startsWith('data:') ? line.slice(5).trim() : line;
      if (raw === '[DONE]') continue;
      let msg;
      try { msg = JSON.parse(raw); } catch { continue; }
      const delta = api === 'ollama' ? (msg.message?.content || '') : (msg.choices?.[0]?.delta?.content || '');
      // 有的模型先把整段预算花在内部推理上，这部分单独计数，免得和正式回答混在一起
      if (api === 'ollama' && msg.message?.thinking) record.thinkingChars = (record.thinkingChars || 0) + msg.message.thinking.length;
      if (delta) {
        if (first) { record.firstTokenMs = Date.now() - t0; first = false; }
        record.content += delta;
      }
      if (msg.done || msg.usage) {
        record.timings = msg.done ? { evalCount: msg.eval_count, evalDurationNs: msg.eval_duration, promptEvalCount: msg.prompt_eval_count, promptEvalDurationNs: msg.prompt_eval_duration, loadDurationNs: msg.load_duration, totalDurationNs: msg.total_duration } : record.timings;
        record.usage = msg.usage || record.usage;
      }
    }
  }
  record.status = 'ok';
} catch (e) {
  record.status = e.name === 'AbortError' ? 'timeout' : 'error';
  record.error = e.name === 'AbortError' ? `超过 ${timeoutMs / 1000} 秒，主动中断；已保留收到的 ${record.content.length} 个字符` : String(e.message || e);
} finally {
  clearTimeout(timer);
  record.wallMs = Date.now() - t0;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(record, null, 1));
  const t = record.timings || {};
  console.log(`${record.status}  ${record.model}  用时 ${record.wallMs} ms  首字 ${record.firstTokenMs ?? '-'} ms  输出 ${t.evalCount ?? '-'} token  生成 ${t.evalDurationNs && t.evalCount ? (t.evalCount / (t.evalDurationNs / 1e9)).toFixed(1) : '-'} token/s  载入 ${t.loadDurationNs ? Math.round(t.loadDurationNs / 1e6) : '-'} ms  ${record.error || ''}`);
}
