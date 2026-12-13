// 工作台页：排名表、每个项目的流程图、三泳道主图与三条路径的分步演示。都是零依赖，数据在 data/workbench.js 和 data/paths.js。
import { $, $$ } from './core.js';
import { RANKED, WEIGHTS, TASK, TOP3 } from '../../data/workbench.js';
import { PIPELINE, PATHS } from '../../data/paths.js';

const LANE = ['var(--pass)', 'var(--accent)', '#6e56cf'];
const LANE_NAME = ['本机', '客户端', '远程'];
const ESC = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 一条横向的小流程图，用在一个项目上
export function flowLine(steps, label) {
  const W = 168; const GAP = 30; const H = 74; const TOP = 16;
  const width = steps.length * W + (steps.length - 1) * GAP + 16;
  const boxes = steps.map((s, i) => {
    const x = 8 + i * (W + GAP);
    const c = LANE[s.lane];
    return `<g class="fstep">
      <rect x="${x}" y="${TOP}" width="${W}" height="${H}" rx="12" class="fbox"/>
      <rect x="${x}" y="${TOP}" width="5" height="${H}" rx="2.5" fill="${c}"/>
      <text x="${x + 16}" y="${TOP + 30}" class="ft">${ESC(s.t)}</text>
      <text x="${x + 16}" y="${TOP + 52}" class="fs">${s.s ? ESC(s.s) : LANE_NAME[s.lane]}</text>
      ${i ? `<path d="M${x - GAP + 2},${TOP + H / 2}H${x - 6}" class="farrow"/>` : ''}
    </g>`;
  }).join('');
  return `<svg class="flowline" viewBox="0 0 ${width} ${H + TOP * 2 + 8}" role="img" aria-label="${ESC(label || '流程图')}" preserveAspectRatio="xMinYMid meet">${boxes}</svg>`;
}

// 三泳道主图：本机 / 客户端 / 远程
function master(highlight = new Set(), dim = false) {
  const COL = [110, 470, 830]; const ROW0 = 64; const RH = 92;
  const W = 1180; const H = ROW0 + 6 * RH + 10;
  const pos = {};
  const nodes = PIPELINE.nodes.map((n) => {
    const x = COL[n.lane] - 100; const y = ROW0 + n.row * RH;
    pos[n.id] = { x, y, cx: COL[n.lane], cy: y + 27 };
    return { n, x, y };
  });
  const edges = PIPELINE.edges.map(([a, b, label, style, mode]) => {
    const A = pos[a]; const B = pos[b];
    if (!A || !B) return '';
    let d; let lx; let ly; let anchor = 'middle';
    if (mode === 'arc') {
      const x = Math.min(A.x, B.x) - 46;
      d = `M${A.x},${A.cy}H${x}V${B.cy}H${B.x}`;
      lx = x - 8; ly = (A.cy + B.cy) / 2 + 4; anchor = 'end';
    } else if (A.cx === B.cx) {
      d = `M${A.cx},${A.y + 54}V${B.y}`;
      lx = A.cx + 10; ly = (A.y + 54 + B.y) / 2 + 4; anchor = 'start';
    } else if (mode === 'top' || mode === 'bottom' || A.cy === B.cy) {
      const dir = B.cx > A.cx ? 1 : -1;
      d = `M${A.cx + dir * 100},${A.cy}H${B.cx - dir * 100}`;
      lx = (A.cx + B.cx) / 2; ly = mode === 'bottom' ? A.cy + 18 : A.cy - 9;
    } else {
      const y = A.y + 54;
      d = `M${A.cx},${y}V${B.cy}H${B.cx}`;
      lx = A.cx + 10; ly = (y + B.cy) / 2 + 4; anchor = 'start';
    }
    const on = !dim || (highlight.has(a) && highlight.has(b)) || highlight.has(a) || highlight.has(b);
    return `<g class="fedge${style === 'dash' ? ' is-dash' : ''}${on ? '' : ' is-dim'}">
      <path d="${d}" marker-end="url(#farw)"/>
      ${label ? `<text class="fel" x="${lx}" y="${ly}" text-anchor="${anchor}">${ESC(label)}</text>` : ''}
    </g>`;
  }).join('');
  const rects = nodes.map(({ n, x, y }) => {
    const w = 200; const h = 54;
    const kind = n.kind === 'store' ? 'is-store' : n.kind === 'model' ? 'is-model' : n.kind === 'check' ? 'is-check' : n.kind === 'human' ? 'is-human' : '';
    const on = !dim || highlight.has(n.id);
    return `<g class="fnode ${kind}${on ? '' : ' is-dim'}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/>
      <text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" class="fn">${ESC(n.label)}</text>
    </g>`;
  }).join('');
  const lanes = PIPELINE.lanes.map((name, i) => `<text x="${COL[i] - 100}" y="30" class="flanel" fill="${LANE[i]}">${ESC(name)}</text>`).join('');
  return `<svg class="flowsvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${ESC(PIPELINE.title)}。${ESC(PIPELINE.desc)}">
    <defs><marker id="farw" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="fhead"/></marker></defs>
    ${lanes}${edges}${rects}
  </svg>`;
}

function table() {
  const rows = RANKED.map((p) => `<tr>
    <td class="num">${p.rank}</td>
    <td class="name"><a href="#p-${p.id}">${ESC(p.name)}</a><span class="owner">${ESC(p.owner)}</span></td>
    <td>${ESC(p.cat)}</td>
    <td class="num">${p.fit}</td><td class="num">${p.hybrid}</td><td class="num">${p.trace}</td><td class="num">${p.maint}</td>
    <td class="num"><b>${p.total}</b></td>
    <td class="num">${p.stars >= 10000 ? `${(p.stars / 1000).toFixed(0)}k` : p.stars}</td>
    <td>${ESC(p.license)}</td>
  </tr>`).join('');
  return `<table class="data-table table--rank">
    <caption class="visually-hidden">20 个自动化工作台的得分，按总分排序</caption>
    <thead><tr><th scope="col" class="num">#</th><th scope="col">项目</th><th scope="col">类别</th>
      <th scope="col" class="num">适配<span class="th-w">40</span></th><th scope="col" class="num">协同<span class="th-w">30</span></th>
      <th scope="col" class="num">追踪<span class="th-w">20</span></th><th scope="col" class="num">维护<span class="th-w">10</span></th>
      <th scope="col" class="num">总分</th><th scope="col" class="num">Stars</th><th scope="col">许可证</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function card(p, full) {
  const marks = ['输', '检', '审', '分', '人', '出'];
  const six = p.six.map((v, i) => `<span class="six ${v === true ? 'is-yes' : v === '~' ? 'is-part' : 'is-no'}" title="${['输入', '检索', '审查', '打分', '人工', '导出'][i]}：${v === true ? '有现成机制' : v === '~' ? '要自己拼' : '没有'}">${marks[i]}</span>`).join('');
  const shot = full && p.shot ? `<figure class="wb-shot"><img src="${p.shot.src}" width="700" height="420" loading="lazy" decoding="async" alt="${ESC(p.shot.alt)}"><figcaption>${ESC(p.shot.cap)}</figcaption></figure>` : '';
  return `<article class="wb" id="p-${p.id}">
    <header class="wb__head">
      <p class="wb__rank">${p.rank}</p>
      <div>
        <h3><a href="https://github.com/${p.owner}/${p.id}" rel="noopener">${ESC(p.name)}</a></h3>
        <p class="wb__meta">${ESC(p.owner)} · ${ESC(p.cat)} · ${ESC(p.license)} · 核到 ${ESC(p.version)} · ${p.stars.toLocaleString('en-US')} stars</p>
      </div>
      <p class="wb__score"><b>${p.total}</b><span>总分</span></p>
    </header>
    ${full ? `<p class="wb__why">${ESC(p.why)}</p><div class="wb__six">${six}</div>` : ''}
    <div class="wb__flow">${flowLine(p.flow, `${p.name} 的流程`)}</div>
    ${full ? `<div class="wb__grid">
      <div><h4>它怎么运作</h4><p>${ESC(p.mech)}</p></div>
      <div><h4>可以拿走什么</h4><p>${ESC(p.borrow)}</p></div>
    </div>
    <blockquote class="wb__quote">${ESC(p.quote)}<cite><a href="${p.quoteUrl}" rel="noopener">README</a></cite></blockquote>
    ${shot}` : ''}
    <p class="wb__status"><span class="pill ${p.status === '实测通过' ? 'pill--pass' : p.status === '官方演示可见' ? 'pill--warn' : ''}">${ESC(p.status)}</span></p>
    <pre class="cmd"><code>${ESC(p.cmd)}</code></pre>
  </article>`;
}

function initStepper() {
  const root = $('[data-flow]');
  if (!root) return;
  const mount = $('[data-flow-canvas]', root);
  const tabs = $('[data-flow-tabs]', root);
  const panel = $('[data-flow-panel]', root);
  const bar = $('[data-flow-bar]', root);
  let pathIndex = 0; let step = 0;

  tabs.innerHTML = PATHS.map((p, i) => `<button type="button" role="tab" aria-selected="${i === 0}" data-path="${i}">${ESC(p.name)}</button>`).join('');
  const draw = () => {
    const path = PATHS[pathIndex];
    const s = path.steps[step];
    mount.innerHTML = master(new Set(s.on || []), true);
    $$('[data-path]', tabs).forEach((b, i) => b.setAttribute('aria-selected', String(i === pathIndex)));
    bar.innerHTML = path.steps.map((x, i) => `<button type="button" class="dot${i === step ? ' is-on' : ''}${i < step ? ' is-done' : ''}" data-step="${i}" data-n="${i + 1}" aria-label="第 ${i + 1} 步：${ESC(x.title)}" ${i === step ? 'aria-current="step"' : ''}></button>`).join('');
    panel.innerHTML = `<div class="stepcard">
      <p class="stepcard__n">第 ${step + 1} 步，共 ${path.steps.length} 步</p>
      <h3>${ESC(s.title)}</h3>
      <p class="stepcard__text">${ESC(s.text)}</p>
      <dl class="stepcard__kv">
        <div><dt>状态</dt><dd>${ESC(s.status)}</dd></div>
        <div><dt>存下了什么</dt><dd>${ESC(s.store)}</dd></div>
        <div><dt>模型调用</dt><dd>${ESC(s.calls)}</dd></div>
      </dl>
      <div class="stepcard__nav">
        <button class="btn btn--ghost btn--sm" type="button" data-go="-1" ${step === 0 ? 'disabled' : ''}>上一步</button>
        <button class="btn btn--sm" type="button" data-go="1" ${step === path.steps.length - 1 ? 'disabled' : ''}>下一步</button>
      </div>
    </div>`;
  };
  root.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-path]');
    if (tab) { pathIndex = +tab.dataset.path; step = 0; draw(); return; }
    const dot = e.target.closest('[data-step]');
    if (dot) { step = +dot.dataset.step; draw(); return; }
    const go = e.target.closest('[data-go]');
    if (go) {
      const path = PATHS[pathIndex];
      step = Math.max(0, Math.min(path.steps.length - 1, step + Number(go.dataset.go)));
      draw();
    }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const path = PATHS[pathIndex];
      const next = step + (e.key === 'ArrowRight' ? 1 : -1);
      if (next >= 0 && next < path.steps.length) { e.preventDefault(); step = next; draw(); }
    }
  });
  draw();
}

export function initFlow() {
  const rank = $('[data-workbench-table]');
  if (rank) rank.innerHTML = table();
  const cards = $('[data-workbench-cards]');
  if (cards) cards.innerHTML = TOP3.map((p) => card(p, true)).join('');
  const rest = $('[data-workbench-rest]');
  if (rest) rest.innerHTML = RANKED.slice(3).map((p) => card(p, false)).join('');
  const w = $('[data-weights]');
  if (w) w.innerHTML = WEIGHTS.map((x) => `<div class="weight"><p class="weight__n">${x.max}</p><p class="weight__name">${ESC(x.name)}</p><p class="weight__note">${ESC(x.note)}</p></div>`).join('');
  const t = $('[data-task]');
  if (t) t.innerHTML = `<dl class="taskdef">
    <div><dt>输入</dt><dd>${ESC(TASK.input)}</dd></div>
    <div><dt>交付物</dt><dd>${ESC(TASK.deliverable)}</dd></div>
    <div><dt>通过标准</dt><dd>${ESC(TASK.pass)}</dd></div>
  </dl>`;
  initStepper();
}
