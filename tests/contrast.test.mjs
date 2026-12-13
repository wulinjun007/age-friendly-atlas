// 对比度函数的回归测试。期望值出处：
// - 黑白 21:1 是 WCAG 2.x 相对亮度公式的定义结果
// - 其余期望值是按 WCAG 2.x《Relative Luminance》定义的公式手工独立算出的，
//   用来防止函数实现写错（2026-12-13 首次测试就查出一个色值解析错位的 bug）
// 运行：node tests/contrast.test.mjs
import { contrast, parseHex } from '../assets/js/contrast.js';

const cases = [
  ['#000000', '#FFFFFF', 21],
  ['#767676', '#FFFFFF', 4.54],
  ['#777777', '#FFFFFF', 4.48],
  ['#FFFFFF', '#0071E3', 4.70],
  ['#8E8E93', '#FFFFFF', 3.26],
  ['#FFFFFF', '#07C160', 2.38],
  ['#FFFFFF', '#FF9500', 2.20],
  ['#0066CC', '#FFFFFF', 5.57],
  ['#1D1D1F', '#FFFFFF', 16.83],
  ['#515154', '#FFFFFF', 7.91],
  ['#000', '#FFF', 21],
  ['#fff', '#000', 21],
];

let failed = 0;
for (const [fg, bg, want] of cases) {
  const got = +contrast(fg, bg).toFixed(2);
  const ok = Math.abs(got - want) < 0.01;
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'}  ${fg} / ${bg}  期望 ${want}  实得 ${got}`);
}
if (parseHex('zz') !== null || parseHex('#12345') !== null) { failed += 1; console.log('失败  非法色值应返回 null'); }
console.log(failed ? `\n${failed} 项失败` : '\n全部通过');
process.exit(failed ? 1 : 0);
