// 给一次试跑结果打分：对照事先写好的 planted defects，算召回，把对不上的发现单独列出来人工判。
// 用法：node tools/trial/score.mjs <结果.json> <标准答案.json> <样本名 pro|elder>
import { readFileSync } from 'node:fs';

const [resultPath, truthPath, sample] = process.argv.slice(2);
if (!resultPath || !truthPath || !sample) {
  console.error('用法：node tools/trial/score.mjs <结果.json> <标准答案.json> <样本名>');
  process.exit(2);
}
const result = JSON.parse(readFileSync(resultPath, 'utf8'));
const truth = JSON.parse(readFileSync(truthPath, 'utf8'))[sample];
const norm = (s) => String(s || '').replace(/\s+/g, '');

// 从回答里把 JSON 抠出来：容忍前后多出的说明文字和代码块标记
function parseIssues(text) {
  if (!text) return { ok: false, reason: '没有输出内容', issues: [] };
  const start = Math.min(...['{', '['].map((c) => (text.indexOf(c) > -1 ? text.indexOf(c) : Infinity)));
  if (!Number.isFinite(start)) return { ok: false, reason: '输出里没有 JSON', issues: [] };
  const candidates = [];
  for (const close of ['}', ']']) {
    const end = text.lastIndexOf(close);
    if (end > start) candidates.push(text.slice(start, end + 1));
  }
  for (const c of candidates) {
    try {
      const v = JSON.parse(c);
      const issues = Array.isArray(v) ? v : v.issues || v.findings || [];
      return { ok: true, reason: null, issues: Array.isArray(issues) ? issues : [], notCheckable: Array.isArray(v?.not_checkable) ? v.not_checkable : [] };
    } catch { /* 试下一个候选 */ }
  }
  return { ok: false, reason: '输出不是合法 JSON', issues: [], tail: text.slice(-160) };
}

const parsed = parseIssues(result.content);
const issues = parsed.issues;
const textOf = (i) => norm(`${i.rule} ${i.evidence} ${i.detail}`);
const hit = (g) => issues.findIndex((i) => !i.used && norm(String(i.rule || '')).includes(g.rule) && textOf(i).includes(norm(g.key)));
const found = []; const missed = [];
for (const g of truth.planted) {
  const i = hit(g);
  if (i > -1) { found.push({ ...g, detail: issues[i].detail }); issues[i].used = true; } else missed.push(g);
}
const extras = issues.filter((i) => !i.used).map((i) => ({ rule: i.rule, evidence: i.evidence, detail: i.detail }));
const accepted = truth.acceptable || [];
const valid = extras.filter((x) => accepted.some((a) => norm(String(x.rule || '')).includes(a.rule) && textOf(x).includes(norm(a.key))));
const invalid = extras.filter((x) => !valid.includes(x));
const t = result.timings || {};
const report = {
  sample, model: result.model, api: result.api, status: result.status,
  jsonValid: parsed.ok, parseError: parsed.reason,
  planted: truth.planted.length, recalled: found.length,
  recall: truth.planted.length ? +(found.length / truth.planted.length).toFixed(2) : null,
  totalFindings: issues.length, validExtras: valid.length, invalidFindings: invalid.length,
  notCheckable: parsed.notCheckable,
  wallMs: result.wallMs, firstTokenMs: result.firstTokenMs,
  outputTokens: t.evalCount ?? result.usage?.completion_tokens ?? null,
  tokensPerSec: t.evalDurationNs && t.evalCount ? +(t.evalCount / (t.evalDurationNs / 1e9)).toFixed(1) : null,
  loadMs: t.loadDurationNs ? Math.round(t.loadDurationNs / 1e6) : null,
  missed: missed.map((m) => `${m.rule} ${m.key}`),
  invalid: invalid.map((x) => `${x.rule} | ${x.evidence} | ${x.detail}`),
  validExtras: valid.map((x) => `${x.rule} | ${x.evidence}`),
};
console.log(JSON.stringify(report, null, 1));
