import { $, element } from '../dom.js';
import { describeColumn, isOpen } from '../filter.js';
import { parseNumber } from '../table.js';

const NOT_BUILT = Symbol('not built');
let builtFor = NOT_BUILT;

export const rebuildFilters = () => { builtFor = NOT_BUILT; };

/** Builds the filters once per map. Redrawing them on each change would close panels and lose the cursor. */
export function renderFilters(map, onChange) {
  const id = map?.id ?? null;
  if (id === builtFor) return;
  builtFor = id;
  $('search').value = map?.filters.text ?? '';
  $('search').disabled = !map;
  $('filters').replaceChildren(...(map?.table.columns ?? []).map((column) => columnFilter(map, column, onChange)));
}

const CONTROLS = { set: setFilter, range: rangeFilter, text: textFilter };

function columnFilter(map, column, onChange) {
  const description = describeColumn(map.table.rows, column);
  const rule = map.filters.columns[column.index];
  const summary = element('summary', { textContent: column.name, className: rule ? 'on' : '' });
  const send = (next) => {
    const open = isOpen(next, description);
    summary.className = open ? '' : 'on';
    onChange(column.index, open ? null : next);
  };
  return element('details', { open: Boolean(rule) }, [summary, CONTROLS[description.kind](column, description, rule, send)]);
}

function setFilter(column, { options }, rule, send) {
  const boxes = options.map(({ value }) => element('input', { type: 'checkbox', value, checked: rule ? rule.values.includes(value) : true }));
  const all = element('input', { type: 'checkbox' });
  const sync = () => {
    const on = boxes.filter((box) => box.checked).length;
    all.checked = on === boxes.length;
    all.indeterminate = on > 0 && on < boxes.length;
  };
  const changed = () => {
    sync();
    send({ kind: 'set', values: boxes.filter((box) => box.checked).map((box) => box.value) });
  };
  all.addEventListener('change', () => {
    boxes.forEach((box) => { box.checked = all.checked; });
    changed();
  });
  boxes.forEach((box) => box.addEventListener('change', changed));
  sync();
  const rows = options.map(({ value, count }, i) => element('label', { className: 'check' }, [
    boxes[i], element('span', { textContent: value || '(empty)' }), element('span', { className: 'n', textContent: count }),
  ]));
  return element('div', { className: 'options' }, [element('label', { className: 'check' }, [all, 'All']), ...rows]);
}

function rangeFilter(column, { min, max }, rule, send) {
  const input = (label, value, placeholder) => {
    const node = element('input', { type: 'number', step: 'any', placeholder, value: value ?? '' });
    node.setAttribute('aria-label', `${column.name} ${label}`);
    return node;
  };
  const from = input('from', rule?.min, min);
  const to = input('to', rule?.max, max);
  const row = element('div', { className: 'range' }, [from, 'to', to]);
  row.addEventListener('input', () => send({ kind: 'range', min: parseNumber(from.value), max: parseNumber(to.value) }));
  return row;
}

function textFilter(column, _, rule, send) {
  const input = element('input', { type: 'search', placeholder: 'Contains…', value: rule?.text ?? '' });
  input.setAttribute('aria-label', `${column.name} contains`);
  input.addEventListener('input', () => send({ kind: 'text', text: input.value }));
  return element('div', { className: 'range' }, [input]);
}
