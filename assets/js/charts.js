// 两张图：人口占比折线（SVG）和分省条形（HTML 列表）。数据来自 data/population.js。
import { $, fmtInt } from './core.js';
import { POPULATION, PROVINCES_2020 } from '../../data/population.js';

const W = 960; const H = 460; const M = { top: 34, right: 110, bottom: 46, left: 58 };

function trend(mount) {
  const pts = POPULATION.points;
  const x0 = pts[0].year; const x1 = pts.at(-1).year;
  const x = (yr) => M.left + ((yr - x0) / (x1 - x0)) * (W - M.left - M.right);
  const y = (v) => H - M.bottom - (v / POPULATION.yMax) * (H - M.top - M.bottom);
  // 2010 年的点是推算的，到 2020 年之间没有逐年的数：这一段画成点线，也不铺面积
  const seg = (from, key) => pts.slice(from).map((p, i) => `${i ? 'L' : 'M'}${x(p.year).toFixed(1)},${y(p[key]).toFixed(1)}`).join('');
  const first = (key) => `M${x(pts[0].year).toFixed(1)},${y(pts[0][key]).toFixed(1)}L${x(pts[1].year).toFixed(1)},${y(pts[1][key]).toFixed(1)}`;

  const grid = [0, 5, 10, 15, 20, 25].map((v) =>
    `<line class="gridline" x1="${M.left}" x2="${W - M.right}" y1="${y(v)}" y2="${y(v)}"/><text x="${M.left - 12}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('');
  const xTicks = pts.map((p) => `<text x="${x(p.year)}" y="${H - M.bottom + 26}" text-anchor="middle">${p.year}</text>`).join('');

  const hits = pts.map((p, i) => {
    const cx = x(p.year); const cy = y(p.share60);
    const derived = p.pop60 == null;
    return `<circle class="marker-bg${derived ? ' marker-bg--derived' : ''}" cx="${cx}" cy="${cy}" r="${i === pts.length - 1 ? 7 : 5}"/>
      <rect class="hit" role="img" x="${cx - 20}" y="${M.top}" width="40" height="${H - M.top - M.bottom}" tabindex="0"
        aria-label="${p.year} 年，60 岁及以上占 ${p.share60}%${p.pop60 ? `，${fmtInt.format(p.pop60)} 万人` : '，由普查公报的对比句推算'}"/>`;
  }).join('');

  mount.innerHTML = `
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="pop-title pop-desc">
      <title id="pop-title">${POPULATION.title}</title>
      <desc id="pop-desc">${POPULATION.desc}</desc>
      ${grid}
      <line class="axis" x1="${M.left}" x2="${W - M.right}" y1="${y(0)}" y2="${y(0)}"/>
      ${xTicks}
      <path class="area" d="${seg(1, 'share60')}L${x(x1)},${y(0)}L${x(pts[1].year)},${y(0)}Z"/>
      <path class="line line--muted line--gap" d="${first('share65')}"/>
      <path class="line line--muted" d="${seg(1, 'share65')}"/>
      <path class="line line--gap" d="${first('share60')}"/>
      <path class="line" d="${seg(1, 'share60')}"/>
      ${hits}
      <g aria-hidden="true">
        <text class="annot" x="${x(pts[0].year) + 10}" y="${y(pts[0].share60) + 26}">13.3%</text>
        <text class="annot" x="${x(x1) - 10}" y="${y(pts.at(-1).share60) - 22}" text-anchor="end">23.0%</text>
        <text x="${x(x1) - 10}" y="${y(pts.at(-1).share65) + 30}" text-anchor="end">65 岁及以上 15.9%</text>
      </g>
      <g class="tip" aria-hidden="true"><rect width="230" height="62" rx="12"/><text x="16" y="27"></text><text x="16" y="50" font-weight="400"></text></g>
    </svg>
    <div class="legend">
      <span><i style="background:#0071e3"></i>60 岁及以上</span>
      <span><i style="background:#1d1d1f;border-radius:2px;height:4px;width:22px"></i>65 岁及以上</span>
      <span><i style="background:#fff;border:2.5px solid #0071e3;width:12px;height:12px;border-radius:50%"></i>空心点：由对比句推算</span>
    </div>`;

  const svg = $('svg', mount);
  const tip = $('.tip', svg);
  const [t1, t2] = svg.querySelectorAll('.tip text');
  const hide = () => tip.classList.remove('show');
  const show = (p) => {
    t1.textContent = `${p.year} 年`;
    t2.textContent = p.pop60 ? `60 岁及以上 ${p.share60}%，${fmtInt.format(p.pop60)} 万人` : `60 岁及以上 ${p.share60}%（推算）`;
    tip.setAttribute('transform', `translate(${Math.max(M.left, Math.min(W - M.right - 240, x(p.year) - 115))},${Math.max(M.top, y(p.share60) - 76)})`);
    tip.classList.add('show');
  };
  svg.querySelectorAll('.hit').forEach((el, i) => {
    el.addEventListener('mouseenter', () => show(pts[i]));
    el.addEventListener('mouseleave', hide);
    el.addEventListener('focus', () => show(pts[i]));
    el.addEventListener('blur', hide);
  });
}

function provinces(mount) {
  const { rows, national } = PROVINCES_2020;
  const max = rows[0].p60;
  mount.innerHTML = `<ul class="bars">${rows.map((r) => {
    const hl = r.name === '重庆' || r.name === '四川';
    return `<li${hl ? ' class="is-hl"' : ''}><span class="bars__name">${r.name}</span><span class="bars__track" aria-hidden="true" style="--w:${(r.p60 / max * 100).toFixed(1)}%;--n:${(national / max * 100).toFixed(1)}%"><i></i></span><span class="bars__value">${r.p60.toFixed(2)}%${hl ? '<small> 川渝</small>' : ''}</span></li>`;
  }).join('')}</ul>`;
}

export function initCharts() {
  const t = $('[data-chart="trend"]');
  if (t) trend(t);
  const p = $('[data-chart="provinces"]');
  if (p) provinces(p);
}
