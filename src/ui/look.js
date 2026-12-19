import { $, element } from '../dom.js';

const FIELDS = [['lat', 'Latitude', false], ['lng', 'Longitude', false], ['label', 'Label', true], ['value', 'Size by', true], ['group', 'Color by', true]];

export function renderLook(view, { map, selectedId }, onColumn) {
  document.querySelector('.right').hidden = !map;
  if (!map) return;
  const { style } = map;
  document.querySelectorAll('[name=mode]').forEach((radio) => { radio.checked = radio.value === style.mode; });
  document.querySelectorAll('[data-style]').forEach((box) => { box.checked = style[box.dataset.style]; });
  $('size').value = style.size;
  renderPoint(view, style, selectedId);
  renderColors(view);
  renderColumns(map, onColumn);
}

function renderPoint({ items }, style, selectedId) {
  const hint = items.length ? 'Click one on the map, or choose' : 'No points to show';
  $('point').replaceChildren(new Option(hint, ''), ...items.map((item) => new Option(item.name, item.id)));
  const item = items.find((i) => i.id === selectedId);
  $('point').value = item ? item.id : '';
  $('point-edit').hidden = !item;
  if (!item) return;
  $('point-color').value = item.color;
  $('point-bold').checked = item.bold;
  $('point-reset').hidden = !style.overrides[item.id];
}

/** Keeps the existing inputs when the groups are the same, so an open colour picker stays open. */
function renderColors({ legend }) {
  const inputs = [...$('colors').querySelectorAll('input')];
  if (inputs.length === legend.length && inputs.every((input, i) => input.dataset.group === legend[i].group)) {
    inputs.forEach((input, i) => { input.value = legend[i].color; });
    return;
  }
  $('colors').replaceChildren(...legend.map(({ group, name, color }) => {
    const input = element('input', { type: 'color', value: color });
    input.dataset.group = group;
    return element('label', {}, [input, name]);
  }));
}

function renderColumns({ table, mapping }, onColumn) {
  $('columns').replaceChildren(...FIELDS.map(([key, label, optional]) => {
    const select = element('select', { onchange: () => onColumn(key, select.value === '' ? null : Number(select.value)) }, [
      new Option(optional ? 'None' : 'Choose a column', ''),
      ...table.columns.map((column) => new Option(column.name, column.index)),
    ]);
    select.value = mapping[key] ?? '';
    return element('label', { className: 'field' }, [label, select]);
  }));
}
