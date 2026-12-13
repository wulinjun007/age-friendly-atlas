// 通用数据表：搜索、分类筛选、点表头排序。
// 列定义里的 {key} 会被替换成该行字段；字段值一律转义，模板本身来自站内数据文件。
import { $, $$, fmtInt } from './core.js';
import { TABLES } from '../../data/tables.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fill = (tpl, row) => tpl.replace(/\{(\w+)\}/g, (_, k) => esc(row[k]));

export function initTables() {
  $$('[data-table]').forEach((mount) => {
    const def = TABLES[mount.dataset.table];
    if (!def) return;

    const tools = $(`.table-tools[aria-controls="${mount.id}"]`);
    const search = $('input[type="search"]', tools);
    const chips = $('.chips', tools);
    const count = $('[data-count-visible]', tools);
    const table = $('table', mount);
    const sort = { key: def.defaultSort, dir: def.columns.find((c) => c.key === def.defaultSort)?.dir ?? -1 };
    let query = '';
    let category = 'all';

    chips?.replaceChildren(...def.categories.map((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.value = c.value;
      b.textContent = c.label;
      return b;
    }));

    const rowsNow = () => {
      const q = query.trim().toLowerCase();
      const key = def.columns.find((c) => c.key === sort.key)?.sortKey || sort.key;
      return def.rows
        .filter((r) => (category === 'all' || r.category === category)
          && (!q || Object.values(r).filter((v) => typeof v === 'string').join(' ').toLowerCase().includes(q)))
        .sort((a, b) => (typeof a[key] === 'number' && typeof b[key] === 'number'
          ? a[key] - b[key] : String(a[key]).localeCompare(String(b[key]), 'zh-Hans-CN')) * sort.dir);
    };

    const render = () => {
      const rows = rowsNow();
      const thead = document.createElement('thead');
      const trh = document.createElement('tr');
      def.columns.forEach((c) => {
        const th = document.createElement('th');
        const b = document.createElement('button');
        th.scope = 'col';
        if (c.align === 'right') th.className = 'num';
        if (c.key === sort.key) th.setAttribute('aria-sort', sort.dir === 1 ? 'ascending' : 'descending');
        b.type = 'button';
        b.textContent = c.label;
        b.addEventListener('click', () => {
          if (sort.key === c.key) sort.dir *= -1; else { sort.key = c.key; sort.dir = c.dir ?? -1; }
          render();
        });
        th.appendChild(b);
        trh.appendChild(th);
      });
      thead.appendChild(trh);

      const tbody = document.createElement('tbody');
      if (rows.length) {
        rows.forEach((r) => {
          const tr = document.createElement('tr');
          def.columns.forEach((c) => {
            const td = document.createElement('td');
            if (c.align === 'right') td.className = 'num';
            if (c.className) td.classList.add(...c.className.split(' '));
            if (c.html) td.innerHTML = fill(c.html, r);
            else td.textContent = typeof r[c.key] === 'number' ? fmtInt.format(r[c.key]) : String(r[c.key] ?? '');
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
      } else {
        const td = document.createElement('td');
        td.colSpan = def.columns.length;
        td.className = 'empty';
        td.textContent = '没有匹配的项目，换个关键词试试。';
        const tr = document.createElement('tr');
        tr.appendChild(td);
        tbody.appendChild(tr);
      }
      table.replaceChildren(thead, tbody);
      if (count) count.textContent = `${rows.length} / ${def.rows.length}`;
    };

    search?.addEventListener('input', () => { query = search.value; render(); });
    chips?.addEventListener('chipchange', (e) => { category = e.detail.value; render(); });
    render();
  });
}
