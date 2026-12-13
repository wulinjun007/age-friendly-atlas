// 通用能力：查询、大字模式、导航、数字滚动、复制、分段控件、筛选片
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const fmtInt = new Intl.NumberFormat('zh-CN');

const ELDER_KEY = 'af-elder-mode';

export function initElderMode() {
  const btn = $('[data-elder-toggle]');
  const root = document.documentElement;
  const sync = () => {
    const on = root.dataset.elder === 'on';
    btn?.setAttribute('aria-checked', String(on));
    btn?.querySelector('.switch__label')?.replaceChildren(document.createTextNode(on ? '大字模式已开' : '大字模式'));
  };
  sync();
  btn?.addEventListener('click', () => {
    root.dataset.elder = root.dataset.elder === 'on' ? 'off' : 'on';
    try { localStorage.setItem(ELDER_KEY, root.dataset.elder); } catch { /* 隐私模式下忽略 */ }
    sync();
    window.dispatchEvent(new Event('resize'));
  });
}

export function initNav() {
  const nav = $('.nav');
  const toggle = $('.nav__toggle');
  if (!nav || !toggle) return;
  const links = $('.nav__links');
  const setOpen = (open) => {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
  };
  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
  links?.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });

  const here = location.pathname.replace(/\/$/, '/index.html').split('/').pop();
  $$('.nav__links a').forEach((a) => {
    if (new URL(a.href).pathname.split('/').pop() === here) a.setAttribute('aria-current', 'true');
  });
}

// 关键数字进入视口后从 0 滚到位，只发生一次
export function initCount() {
  const els = $$('[data-count]');
  if (!els.length) return;
  const paint = (el, v) => {
    const d = +(el.dataset.decimals || 0);
    el.textContent = d ? v.toFixed(d) : fmtInt.format(Math.round(v));
  };
  if (reducedMotion() || document.documentElement.dataset.elder === 'on') {
    els.forEach((el) => paint(el, +el.dataset.count));
    return;
  }
  const run = (el) => {
    const to = +el.dataset.count;
    const t0 = performance.now();
    const dur = 900;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      paint(el, to * (1 - (1 - p) ** 3));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) { run(entry.target); io.unobserve(entry.target); }
    }
  }, { threshold: 0.6 });
  els.forEach((el) => io.observe(el));
}

export function initCopy() {
  $$('[data-copy]').forEach((btn) => {
    const source = document.getElementById(btn.dataset.copy);
    if (!source) return;
    btn.addEventListener('click', async () => {
      const text = source.innerText.trim();
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove();
      }
      const old = btn.textContent;
      btn.textContent = '已复制';
      setTimeout(() => { btn.textContent = old; }, 1600);
    });
  });
}

// 分段控件：白滑块跟着选项走；选中变化时派发 segchange，detail.value 是选中的 data-value
export function initSeg(root = document) {
  $$('.seg', root).forEach((seg) => {
    const tabs = $$('[role="tab"]', seg);
    seg.style.setProperty('--n', tabs.length);
    const select = (tab) => {
      tabs.forEach((t, i) => {
        t.setAttribute('aria-selected', String(t === tab));
        t.tabIndex = t === tab ? 0 : -1;
        if (t === tab) seg.dataset.index = i;
      });
      seg.dispatchEvent(new CustomEvent('segchange', { detail: { value: tab.dataset.value, tab }, bubbles: true }));
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', (e) => {
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        const next = tabs[(i + dir + tabs.length) % tabs.length];
        next.focus(); select(next);
      });
    });
    select(tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0]);
  });
}

// 筛选片：单选，选中项 aria-pressed=true
export function initChips(root = document) {
  $$('.chips[data-single]', root).forEach((group) => {
    group.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      $$('[aria-pressed]', group).forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      group.dispatchEvent(new CustomEvent('chipchange', { detail: { value: chip.dataset.value }, bubbles: true }));
    });
  });
}

// 视频：用户点了才播放，离开视口就暂停；系统要求减少动效时不自动播放
export function initVideos() {
  $$('[data-video]').forEach((card) => {
    const video = $('video', card);
    const btn = $('[data-video-toggle]', card);
    if (!video || !btn) return;
    const setIcon = (playing) => btn.querySelector('use')?.setAttribute('href', playing ? '#i-pause' : '#i-play');
    const toggle = () => {
      if (video.paused) video.play().catch(() => {}); else video.pause();
    };
    video.addEventListener('play', () => { btn.setAttribute('aria-pressed', 'true'); btn.lastChild.textContent = '暂停'; setIcon(true); });
    video.addEventListener('pause', () => { btn.setAttribute('aria-pressed', 'false'); btn.lastChild.textContent = '播放'; setIcon(false); });
    btn.addEventListener('click', toggle);
    // 离开视口就停，别在看不见的地方耗电
    new IntersectionObserver((entries) => { entries.forEach((e) => { if (!e.isIntersecting && !video.paused) video.pause(); }); }).observe(video);
  });
}

export function initCore() {
  initElderMode();
  initNav();
  initCount();
  initCopy();
  initSeg();
  initChips();
  initVideos();
}
