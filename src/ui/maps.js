import { $, element } from '../dom.js';

let renaming = null;

export function renderMaps({ maps, activeId }, actions) {
  const again = () => renderMaps({ maps, activeId }, actions);
  const rows = maps.map((map) => {
    const content = renaming === map.id ? [nameInput(map, actions, again)] : mapButtons(map, map.id === activeId, actions, again);
    return element('li', { className: map.id === activeId ? 'active' : '' }, content);
  });
  const empty = element('li', {}, [element('span', { className: 'open', textContent: 'No maps yet. Import an Excel file to start.' })]);
  $('maps').replaceChildren(...(rows.length ? rows : [empty]));
}

function mapButtons(map, active, actions, again) {
  const small = (text, onclick) => {
    const button = element('button', { type: 'button', className: 'small', textContent: text, onclick });
    button.setAttribute('aria-label', `${text} ${map.name}`);
    return button;
  };
  const open = element('button', { type: 'button', className: 'open', textContent: map.name, title: `From ${map.source}`, onclick: () => actions.select(map.id) });
  if (active) open.setAttribute('aria-current', 'true');
  return [
    open,
    small('Rename', () => { renaming = map.id; again(); $('maps').querySelector('input').select(); }),
    small('Delete', () => confirm(`Delete "${map.name}"? The Excel file is not touched.`) && actions.remove(map.id)),
  ];
}

function nameInput(map, actions, again) {
  const input = element('input', { type: 'text', value: map.name, maxLength: 80 });
  input.setAttribute('aria-label', 'Map name');
  const finish = (save) => {
    if (renaming === null) return;
    renaming = null;
    if (save && input.value.trim() && input.value !== map.name) actions.rename(map.id, input.value);
    else again();
  };
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('keydown', ({ key }) => {
    if (key === 'Enter') finish(true);
    if (key === 'Escape') finish(false);
  });
  return input;
}
