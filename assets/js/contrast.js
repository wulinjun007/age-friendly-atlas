// 对比度计算器：WCAG 2.x 相对亮度的标准算法，结果可与 W3C 官方工具逐位对照
import { $, $$ } from './core.js';

const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function parseHex(hex) {
  const h = hex.replace('#', '');
  if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(h)) return null;
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

export function luminance(hex) {
  const rgb = parseHex(hex);
  if (!rgb) throw new RangeError(`不是合法的十六进制颜色：${hex}`);
  const [r, g, b] = rgb.map((v) => lin(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(fg, bg) {
  const a = luminance(fg); const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const RULES = [
  { key: 'aa', label: '正文 ≥ 4.5:1（AA）', min: 4.5 },
  { key: 'aaLarge', label: '大字 ≥ 3:1（AA，≥24px 或 ≥19px 粗体）', min: 3 },
  { key: 'aaa', label: '正文 ≥ 7:1（AAA）', min: 7 },
  { key: 'ui', label: '图标、边框等非文字 ≥ 3:1', min: 3 },
];

export function initContrast() {
  const root = $('#contrast');
  if (!root) return;
  const fgPicker = $('[data-contrast="fg-picker"]', root);
  const bgPicker = $('[data-contrast="bg-picker"]', root);
  const fgText = $('[data-contrast="fg-text"]', root);
  const bgText = $('[data-contrast="bg-text"]', root);
  const box = $('.swatch', root);
  const ratioOut = $('.ratio', root);
  const verdicts = $('.verdicts', root);

  const render = () => {
    const fg = fgPicker.value; const bg = bgPicker.value;
    fgText.value = fg.toUpperCase(); bgText.value = bg.toUpperCase();
    box.style.background = bg;
    box.style.color = fg;
    const r = contrast(fg, bg);
    ratioOut.textContent = `${r.toFixed(2)}:1`;
        verdicts.replaceChildren(...RULES.map((rule) => {
      const row = document.createElement('div');
      row.className = 'verdict';
      const ok = r >= rule.min;
      row.innerHTML = `<span><b>${rule.label}</b><span class="th">需要不低于 ${rule.min}:1</span></span><span class="pill ${ok ? 'pill--pass' : 'pill--fail'}">${ok ? '通过' : '不通过'}</span>`;
      return row;
    }));
  };

  const apply = (fg, bg) => { fgPicker.value = fg; bgPicker.value = bg; render(); };
  const onText = (input, picker) => () => {
    const v = parseHex(input.value);
    if (v) { picker.value = '#' + v.map((c) => c.toString(16).padStart(2, '0')).join(''); render(); }
  };
  fgPicker.addEventListener('input', render);
  bgPicker.addEventListener('input', render);
  fgText.addEventListener('input', onText(fgText, fgPicker));
  bgText.addEventListener('input', onText(bgText, bgPicker));
  fgText.addEventListener('blur', render);
  bgText.addEventListener('blur', render);
  $$('.chip', root).forEach((chip) => chip.addEventListener('click', () => apply(chip.dataset.fg, chip.dataset.bg)));
  render();
}
