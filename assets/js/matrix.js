// 标准对照矩阵：一行一个设计维度，一列一份标准
import { $, $$ } from './core.js';
import { MATRIX } from '../../data/standards.js';

export function initMatrix() {
  $$('[data-matrix]').forEach((mount) => {
    const { standards, rows } = MATRIX;
    const thead = `<thead><tr><th scope="col">设计维度</th>${
      standards.map((s) => `<th scope="col"><a href="${s.url}" rel="noopener">${s.name}</a><br><span class="small">${s.org}</span></th>`).join('')}</tr></thead>`;
    const tbody = `<tbody>${rows.map((r) => {
      const cells = standards.map((s) => {
        const c = r.cells[s.id];
        if (!c) return '<td><span class="blank">没有对应条款</span></td>';
        const body = c.items?.length ? `<ul>${c.items.map((i) => `<li>${i}</li>`).join('')}</ul>` : c.html || '';
        return `<td>${body}${c.src?.length ? ` <span class="cite">${c.src.map((id) => `<a href="sources.html#${id}">${id.replace(/\D/g, '')}</a>`).join('')}</span>` : ''}</td>`;
      }).join('');
      return `<tr><th scope="row">${r.dim}${r.hint ? `<small>${r.hint}</small>` : ''}</th>${cells}</tr>`;
    }).join('')}</tbody>`;
    $('table', mount).innerHTML = thead + tbody;
  });
}
