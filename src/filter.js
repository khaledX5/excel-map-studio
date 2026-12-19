import { distinct, parseNumber } from './table.js';

const MAX_CHECKBOXES = 30;

export const emptyFilters = () => ({ text: '', columns: {} });

/** What kind of filter a column gets: checkboxes, a number range, or a text box. */
export function describeColumn(rows, column) {
  const values = distinct(rows, column.index);
  if (column.type === 'number') {
    const numbers = values.map(parseNumber);
    const [min, max] = numbers.reduce(([lo, hi], n) => [Math.min(lo, n), Math.max(hi, n)], [Infinity, -Infinity]);
    return { kind: 'range', min, max };
  }
  if (values.length > MAX_CHECKBOXES) return { kind: 'text' };
  const counts = rows.reduce((map, row) => {
    const key = String(row.cells[column.index] ?? '');
    return map.set(key, (map.get(key) ?? 0) + 1);
  }, new Map());
  const options = [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value));
  return { kind: 'set', options };
}

const contains = (cell, text) => String(cell ?? '').toLowerCase().includes(text.trim().toLowerCase());

function matches(cell, rule) {
  if (rule.kind === 'set') return rule.values.includes(String(cell ?? ''));
  if (rule.kind === 'text') return contains(cell, rule.text);
  const number = parseNumber(cell);
  if (number === null) return false;
  return (rule.min === null || number >= rule.min) && (rule.max === null || number <= rule.max);
}

/** True when the rule lets everything through, so it can be dropped. */
export function isOpen(rule, description) {
  if (rule.kind === 'set') return rule.values.length === description.options.length;
  if (rule.kind === 'text') return rule.text.trim() === '';
  return rule.min === null && rule.max === null;
}

export function applyFilters(rows, { text, columns }) {
  const rules = Object.entries(columns);
  return rows.filter((row) =>
    (text.trim() === '' || row.cells.some((cell) => contains(cell, text)))
    && rules.every(([index, rule]) => matches(row.cells[index], rule)));
}
