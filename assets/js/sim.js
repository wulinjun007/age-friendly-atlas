// 老花镜：把「变糊、变灰、变黄」和「手抖」压成两个可调参数，用来建立直觉。
// 它是示意模型，不是医学模拟，也不能替代真人测试。
import { $, $$, clamp } from './core.js';

// 视力：40 岁前不加滤镜，之后随年龄加重。系数是示意值，只求方向对。
export function vision(age) {
  const t = clamp((age - 40) / 50, 0, 1);
  return {
    blur: +(2.6 * t * t).toFixed(2),      // px
    contrast: Math.round(100 - 30 * t),   // %
    tint: +(0.28 * t).toFixed(3),         // 晶状体黄化的叠色不透明度
  };
}

// 误差函数（Abramowitz & Stegun 7.1.26）
function erf(x) {
  const s = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return s * y;
}

// 命中率：手抖按各向同性高斯分布（标准差 σ）估计。目标按较小边长当正方形算，结果偏保守。
export function hitRate(side, sigma) {
  if (sigma < 0.05) return 1;
  const e = erf(side / (2 * Math.SQRT2 * sigma));
  return e * e;
}

function gauss() {
  let u = 0; let v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const pct = (v) => `${(v * 100).toFixed(v >= 0.995 ? 0 : 1)}%`;
const state = (v) => (v >= 0.95 ? 'pass' : v >= 0.8 ? 'warn' : 'fail');
const ICON = { pass: '✓', warn: '!', fail: '×' };

export function initSim() {
  const root = $('#lens');
  if (!root) return;

  const ageInput = $('[data-sim="age"]', root);
  const sigmaInput = $('[data-sim="sigma"]', root);
  const stage = $('.screen__app', root);
  const tint = $('.screen__tint', root);
  const screen = $('.screen', root);
  const status = $('[data-sim="status"]', root);

  const paintTrack = (input) => {
    input.style.setProperty('--p', `${((input.value - input.min) / (input.max - input.min)) * 100}%`);
  };
  const currentUi = () => $('.app:not([hidden])', stage);

  const render = () => {
    const age = +ageInput.value;
    const sigma = +sigmaInput.value;
    const v = vision(age);
    const ui = currentUi();
    const btn = $('.app__btn', ui);

    // 直接操作不加过渡：手一动，画面就变
    stage.style.filter = v.blur < 0.01 ? 'none' : `blur(${v.blur}px) contrast(${v.contrast}%)`;
    tint.style.opacity = v.tint;
    // 同一副镜片借给下面的坑清单：那边的演示比手机大，模糊半径按比例放大
    document.documentElement.style.setProperty('--lens-filter', v.blur < 0.01 ? 'none' : `blur(${(v.blur * 1.3).toFixed(2)}px) contrast(${v.contrast}%)`);
    document.documentElement.style.setProperty('--lens-tint', v.tint);
    $('[data-out="age"]', root).textContent = `${age} 岁`;
    $('[data-out="sigma"]', root).textContent = sigma === 0 ? '关掉' : `${sigma}px`;
    paintTrack(ageInput);
    paintTrack(sigmaInput);

    const side = Math.round(Math.min(btn.offsetWidth, btn.offsetHeight));
    const rate = hitRate(side, sigma);
    $('[data-out="size"]', root).textContent = `${Math.round(btn.offsetWidth)}×${Math.round(btn.offsetHeight)}px`;
    const hit = $('[data-out="hit"]', root);
    hit.textContent = `${ICON[state(rate)]} ${pct(rate)}`;
    hit.closest('.readout').dataset.state = state(rate);
    root.dataset.sigma = sigma;
  };

  const tap = () => {
    const btn = $('.app__btn', currentUi());
    const sigma = +sigmaInput.value;
    const n = 50;
    const base = screen.getBoundingClientRect();
    const box = btn.getBoundingClientRect();
    const cx = box.left - base.left + box.width / 2;
    const cy = box.top - base.top + box.height / 2;
    $$('.tap-dot', screen).forEach((d) => d.remove());

    const frag = document.createDocumentFragment();
    let hits = 0;
    for (let i = 0; i < n; i++) {
      const px = cx + gauss() * sigma;
      const py = cy + gauss() * sigma;
      const inside = px >= box.left - base.left && px <= box.right - base.left && py >= box.top - base.top && py <= box.bottom - base.top;
      if (inside) hits += 1;
      const d = document.createElement('span');
      d.className = `tap-dot ${inside ? 'tap-dot--hit' : 'tap-dot--miss'}`;
      d.style.left = `${px}px`;
      d.style.top = `${py}px`;
      frag.appendChild(d);
    }
    screen.appendChild(frag);
    status.textContent = `50 次模拟点击，点中 ${hits} 次。绿点是点中，红点是脱靶。`;
  };

  ageInput.addEventListener('input', render);
  sigmaInput.addEventListener('input', render);
  $('[data-sim="tap"]', root).addEventListener('click', tap);
  $('.seg', root).addEventListener('segchange', (e) => {
    $$('.app', stage).forEach((el) => { el.hidden = !el.classList.contains(`app--${e.detail.value}`); });
    render();
  });
  window.addEventListener('resize', render);

  const lensToggle = $('[data-lens-toggle]');
  lensToggle?.addEventListener('click', () => {
    const on = lensToggle.getAttribute('aria-checked') !== 'true';
    lensToggle.setAttribute('aria-checked', String(on));
    lensToggle.closest('.pitfalls').dataset.lens = on ? 'on' : 'off';
  });
  render();
}
