// 生成试跑样本：把首页模拟器里的「原版」「适老版」两个界面各截一张 2 倍图，
// 再把界面上看得见的文字、字号、颜色、对比度、可点击尺寸导成一份事实表。
// 单位统一换算成 390pt 宽手机上的 pt。界面是虚构的社区医院 App，不含真实产品或个人信息。
// 用法：node tools/trial/shoot.mjs <首页 URL> <输出目录>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withPage, waitFor } from '../cdp.mjs';

const [url, outDir] = process.argv.slice(2);
if (!url || !outDir) {
  console.error('用法：node tools/trial/shoot.mjs <首页 URL> <输出目录>');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

// 在页面里跑：遍历当前显示的那个界面，收集文字和可点击元素的事实
function facts() {
  const app = document.querySelector('.app:not([hidden])');
  const parse = (c) => (c.match(/[\d.]+/g) || []).slice(0, 4).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const k = 390 / app.getBoundingClientRect().width;
  const pt = (v) => Math.round(v * k);
  // 往上找第一个不透明的背景色；路上碰到渐变或图片背景就算不出来，返回 null
  const bgOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage && s.backgroundImage !== 'none') return null;
      const c = parse(s.backgroundColor);
      if (c.length === 3 || c[3] > 0) return c;
    }
    return [255, 255, 255];
  };
  const TARGET = /(^|\s)(app__btn|app__skip|app__back|app__more|app__voice|app__search)$/;
  const partOf = (el) => {
    for (let e = el; e && e !== app; e = e.parentElement) {
      const c = e.classList[0];
      if (c && c !== 'app') return c;
    }
    return '';
  };
  const out = [];
  for (const el of app.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (el.closest('.app__status')) continue; // 系统状态栏不算应用界面
    if (el.matches('svg') && el.parentElement?.matches('i')) continue; // 图标只记外框的大小
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden') continue;
    const fg = parse(cs.color);
    const bg = bgOf(el);
    const L = bg ? [lum(fg), lum(bg)].sort((a, b) => b - a) : null;
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).filter(Boolean).join(' ');
    const inGroup = el.parentElement && /^(app__quick|app__tabbar|app__big)$/.test(el.parentElement.classList[0]);
    const isTarget = TARGET.test(el.className) || inGroup;
    const icon = el.matches('i, svg') || !!el.querySelector(':scope > i > svg, :scope > svg');
    if (!text && !isTarget && !icon) continue;
    out.push({
      part: partOf(el),
      text,
      sizePt: text ? pt(parseFloat(cs.fontSize)) : null,
      weight: cs.fontWeight,
      color: cs.color,
      bg: bg ? `rgb(${bg.join(', ')})` : '渐变或图片背景',
      contrast: bg ? +(((L[0] + 0.05) / (L[1] + 0.05)).toFixed(2)) : null,
      boxPt: isTarget || icon ? [pt(r.width), pt(r.height)] : undefined,
      target: isTarget,
      icon: !!icon && !text,
    });
  }
  return { devicePt: 390, scale: +k.toFixed(3), rows: out };
}

// 事实表转成模型能读的纯文本
function toText(f) {
  const lines = [];
  for (const r of f.rows) {
    const bits = [];
    if (r.icon) bits.push(`图标 ${r.boxPt.join('×')}pt`);
    if (r.text) bits.push(`文字「${r.text}」${r.sizePt}pt 字重${r.weight} ${r.contrast ? `对比度${r.contrast}:1` : '背景是渐变，对比度算不出来'}`);
    if (r.target) bits.push(`可点击区域 ${r.boxPt.join('×')}pt`);
    lines.push(`- 区域 ${r.part}：${bits.join('，')}`);
  }
  return lines.join('\n');
}

// 视口拉高到能放下整个首屏，这样不用滚动，截图坐标就是页面坐标（页面的平滑滚动会让边滚边量的坐标偏掉）
await withPage({ width: 1280, height: 1500 }, async ({ cmd }) => {
  await cmd('Page.navigate', { url });
  await waitFor(cmd, 'document.readyState === "complete"', 300, 100);
  await new Promise((r) => setTimeout(r, 1500));
  // 去掉老花镜滤镜和入场动画，截的是界面本身
  await cmd('Runtime.evaluate', { expression: `document.querySelector('.screen__app').style.filter = 'none'; document.querySelector('.screen__tint').style.opacity = '0';` });

  for (const name of ['pro', 'elder']) {
    await cmd('Runtime.evaluate', { expression: `document.querySelector('.app--pro').hidden = ${name !== 'pro'}; document.querySelector('.app--elder').hidden = ${name !== 'elder'};` });
    await new Promise((r) => setTimeout(r, 300));
    const rect = (await cmd('Runtime.evaluate', { returnByValue: true, expression: `(() => { const r = document.querySelector('.app:not([hidden])').getBoundingClientRect(); return [r.x, r.y, r.width, r.height, scrollY]; })()` })).result.value;
    if (rect[4] !== 0) throw new Error(`页面发生了滚动（scrollY=${rect[4]}），截图会偏`);
    const shot = await cmd('Page.captureScreenshot', { format: 'png', clip: { x: rect[0], y: rect[1], width: rect[2], height: rect[3], scale: 2 } });
    if (!shot.data) throw new Error(`截图失败：区域 ${rect.join(', ')}，返回 ${JSON.stringify(shot).slice(0, 200)}`);
    writeFileSync(join(outDir, `${name}.png`), Buffer.from(shot.data, 'base64'));
    const res = await cmd('Runtime.evaluate', { returnByValue: true, expression: `(${facts.toString()})()` });
    if (res.exceptionDetails || !res.result?.value) throw new Error(`提取事实失败：${JSON.stringify(res.exceptionDetails || res).slice(0, 600)}`);
    const f = res.result.value;
    writeFileSync(join(outDir, `${name}.facts.json`), JSON.stringify(f, null, 1));
    writeFileSync(join(outDir, `${name}.facts.txt`), toText(f));
    console.log(`${name}: ${rect[2]}×${rect[3]} CSS px，换算系数 ${f.scale}，事实 ${f.rows.length} 行`);
  }
});
