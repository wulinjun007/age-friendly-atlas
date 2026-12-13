#!/usr/bin/env node
// 本地体检：用 axe-core 查无障碍违规，用浏览器自己的性能接口量 LCP、CLS 和传输量。
// 这是自测，不是第三方认证；线上的第三方结果见首页“本站体检报告”。
// 用法：node tools/audit-local.mjs <axe.min.js 路径> <页面 URL> [<页面 URL> ...]
import { readFileSync } from 'node:fs';
import { withPage, waitFor } from './cdp.mjs';

const [axePath, ...urls] = process.argv.slice(2);
if (!axePath || !urls.length) {
  console.error('用法：node tools/audit-local.mjs <axe.min.js> <URL> [URL ...]');
  process.exit(2);
}
const AXE = readFileSync(axePath, 'utf8');
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const round = (v, d = 0) => +v.toFixed(d);

for (const url of urls) {
  const runs = [];
  for (let i = 0; i < 3; i++) {
    runs.push(await withPage({ width: 390, height: 844 }, async ({ cmd, on }) => {
      let bytes = 0; let requests = 0;
      on((m) => {
        if (m.method === 'Network.requestWillBeSent') requests += 1;
        if (m.method === 'Network.loadingFinished') bytes += m.params.encodedDataLength;
      });
      await cmd('Network.setCacheDisabled', { cacheDisabled: true });
      // 近似 Slow 4G：下行 1.6 Mbps，往返 150 毫秒
      await cmd('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200 * 1024, uploadThroughput: 750 * 1024 });
      const nav = new Promise((resolve) => on((m) => { if (m.method === 'Page.loadEventFired') resolve(); }));
      const t0 = Date.now();
      await cmd('Page.navigate', { url });
      await waitFor(cmd, 'document.readyState === "complete"', 300, 100);
      await nav;
      const wall = Date.now() - t0;
      const perf = await cmd('Runtime.evaluate', {
        returnByValue: true, awaitPromise: true,
        expression: `(async () => {
          const shift = (list) => list.filter(e => !e.hadRecentInput).reduce((s, e) => s + e.value, 0);
          const lcpList = await new Promise((r) => { const p = new PerformanceObserver((l) => r(l.getEntries())); p.observe({ type: 'largest-contentful-paint', buffered: true }); setTimeout(() => r([]), 600); });
          const clsList = await new Promise((r) => { const p = new PerformanceObserver((l) => r(l.getEntries())); p.observe({ type: 'layout-shift', buffered: true }); setTimeout(() => r([]), 600); });
          const nav = performance.getEntriesByType('navigation')[0];
          const res = performance.getEntriesByType('resource');
          return {
            lcp: lcpList.length ? lcpList.at(-1).startTime : null,
            lcpElement: lcpList.length ? (lcpList.at(-1).element?.tagName || lcpList.at(-1).url ? (lcpList.at(-1).element ? lcpList.at(-1).element.tagName + (lcpList.at(-1).element.className ? '.' + String(lcpList.at(-1).element.className).split(' ')[0] : '') : 'image') : null) : null,
            cls: shift(clsList),
            ttfb: nav ? nav.responseStart - nav.requestStart : null,
            dcl: nav ? nav.domContentLoadedEventStart : null,
            domNodes: document.getElementsByTagName('*').length,
            resources: res.length,
          };
        })()`,
      });
      const p = perf.result.value;
      return { wall, bytes, requests, ...p };
    }));
  }
  // 无障碍只查一次
  const a11y = await withPage({ width: 1280, height: 900 }, async ({ cmd }) => {
    await cmd('Page.navigate', { url });
    await waitFor(cmd, 'document.readyState === "complete"', 300, 100);
    await new Promise((r) => setTimeout(r, 800));
    await cmd('Runtime.evaluate', { expression: AXE });
    const r = await cmd('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: 'axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"] }).then((r) => JSON.stringify({ v: r.violations.map((x) => ({ id: x.id, impact: x.impact, help: x.help, tags: x.tags.filter((t) => /wcag\\d|best-practice/.test(t)), n: x.nodes.length, targets: x.nodes.slice(0, 4).map((n) => n.target.join(" ") + " :: " + (n.failureSummary || "").replace(/\\s+/g, " ").slice(0, 160)) })), passes: r.passes.length, incomplete: r.incomplete.map((x) => x.id) }))' });
    return JSON.parse(r.result.value);
  });

  const m = (k) => median(runs.map((x) => x[k]));
  console.log(`\n=== ${url}`);
  console.log(`性能（3 次取中位数，模拟 Slow 4G，手机视口 390×844）`);
  console.log(`  LCP ${round(m('lcp'))} ms   CLS ${round(m('cls'), 4)}   TTFB ${round(m('ttfb'))} ms   传输 ${round(m('bytes') / 1024)} KB / ${m('requests')} 个请求   DOM 节点 ${m('domNodes')}   LCP 元素 ${runs[1].lcpElement}`);
  console.log(`无障碍（axe-core）：违规 ${a11y.v.length} 项，通过 ${a11y.passes} 条规则，需人工复核 ${a11y.incomplete.length} 项${a11y.incomplete.length ? '（' + a11y.incomplete.join(', ') + '）' : ''}`);
  for (const v of a11y.v) console.log(`  ✗ [${v.impact}] ${v.id} ×${v.n}：${v.help}\n      ${v.targets.join('\n      ')}`);
}
