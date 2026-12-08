import { element, field } from '../common/dom.js';
export function drawTable(host, headers, rows) {
  const table = element('table');
  const body = element('tbody');
  const head = element('thead');
  const titleRow = element('tr');
  titleRow.append(...headers.map(value => element('th', value, { scope: 'col' })));
  head.append(titleRow);
  for (const item of rows) {
    const values = Array.isArray(item) ? item : item.cells;
    const row = element('tr', undefined, !Array.isArray(item) && item.className ? { class: item.className } : {});
    row.append(...values.map(value => element('td', value ?? '—')));
    body.append(row);
  }
  table.append(head, body);
  host.replaceChildren(table);
}
