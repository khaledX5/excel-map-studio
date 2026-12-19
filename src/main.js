import { get, set } from 'idb-keyval';
import readWorkbook from 'read-excel-file/browser';
import { $, download } from './dom.js';
import { exportMap } from './export.js';
import { emptyFilters } from './filter.js';
import { createScene } from './scene.js';
import { buildTable } from './table.js';
import { rebuildFilters, renderFilters } from './ui/filters.js';
import { renderLook } from './ui/look.js';
import { renderMaps } from './ui/maps.js';
import { buildView } from './view.js';
import { activeMap, addMap, defaultStyle, emptyWorkspace, fromProjectFile, removeMap, renameMap, setOverride, toProjectFile, updateMap } from './workspace.js';

const STORE_KEY = 'workspace';
const SAVE_DELAY = 300;
const MAX_ROWS_LISTED = 8;
const EMPTY_VIEW = { items: [], legend: [], placed: true, total: 0, skipped: [] };

let workspace = emptyWorkspace();
let selectedId = null;
let shownMapId = null;
let view = EMPTY_VIEW;
let saveTimer = 0;

const scene = createScene($('map'), {
  onSelect: (id) => { selectedId = id; render(); },
  onViewChange: (position) => {
    if (shownMapId) commit(updateMap(workspace, shownMapId, () => ({ view: position })), false);
  },
  onError: () => showMessage('Part of the background map did not load. Check the internet connection. Your data is safe.'),
});

function showMessage(text) {
  $('message').textContent = text;
  $('message').hidden = !text;
}

async function save() {
  try {
    await set(STORE_KEY, toProjectFile(workspace));
  } catch {
    showMessage('Your changes could not be saved on this computer. Use "Save project" to keep them in a file.');
  }
}

function commit(next, redraw = true) {
  workspace = next;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, SAVE_DELAY);
  if (redraw) render();
}

const changeMap = (change) => workspace.activeId && commit(updateMap(workspace, workspace.activeId, change));
const changeStyle = (change) => changeMap(({ style }) => ({ style: { ...style, ...change } }));
const changePoint = (change) => changeMap(({ style }) => ({ style: setOverride(style, selectedId, change) }));
const changeColumn = (key, index) => changeMap(({ mapping }) => ({ mapping: { ...mapping, [key]: index } }));

function render() {
  const map = activeMap(workspace);
  const { mode, size, labels } = map?.style ?? defaultStyle();
  view = map ? buildView(map) : EMPTY_VIEW;
  renderMaps(workspace, mapActions);
  renderFilters(map, setColumnFilter);
  renderLook(view, { map, selectedId }, changeColumn);
  renderCount(map);
  scene.show({ items: view.items, mode, size, labels });
  if ((map?.id ?? null) !== shownMapId) openMap(map);
}

function openMap(map) {
  shownMapId = map?.id ?? null;
  if (map?.view) scene.setView(map.view);
  else scene.fit(view.items, false);
}

function countText({ items, placed, total, skipped }) {
  if (!placed) return 'Choose the latitude and longitude columns on the right to show this data.';
  if (skipped.length === 0) return `Showing ${items.length} of ${total} points.`;
  const rows = skipped.slice(0, MAX_ROWS_LISTED).join(', ') + (skipped.length > MAX_ROWS_LISTED ? '…' : '');
  return `Showing ${items.length} of ${total} points. No usable lat/long in Excel row${skipped.length > 1 ? 's' : ''} ${rows}.`;
}

function renderCount(map) {
  $('clear-filters').hidden = !map || (!map.filters.text && Object.keys(map.filters.columns).length === 0);
  $('count').textContent = map ? countText(view) : '';
}

const mapActions = {
  select: (id) => { selectedId = null; commit({ ...workspace, activeId: id }); },
  rename: (id, name) => commit(renameMap(workspace, id, name)),
  remove: (id) => { selectedId = null; commit(removeMap(workspace, id)); },
};

function setColumnFilter(index, rule) {
  changeMap(({ filters }) => {
    const { [index]: _, ...rest } = filters.columns;
    return { filters: { ...filters, columns: rule ? { ...rest, [index]: rule } : rest } };
  });
}

async function chooseSheet(sheets) {
  if (sheets.length === 1) return sheets[0];
  const dialog = $('sheet-dialog');
  $('sheet').replaceChildren(...sheets.map(({ sheet }, i) => new Option(sheet, i)));
  dialog.returnValue = 'cancel';
  dialog.showModal();
  await new Promise((resolve) => { dialog.addEventListener('close', resolve, { once: true }); });
  return dialog.returnValue === 'ok' ? sheets[Number($('sheet').value)] : null;
}

async function readSheets(file, name) {
  try {
    return (await readWorkbook(file)).filter(({ data }) => data.length > 0);
  } catch {
    throw new Error(`"${name}" could not be read. Save it in Excel as .xlsx and try again.`);
  }
}

async function importExcel(file, name) {
  const sheets = await readSheets(file, name);
  if (sheets.length === 0) throw new Error(`"${name}" has no data in it.`);
  const chosen = await chooseSheet(sheets);
  if (!chosen) return;
  const title = sheets.length > 1 ? chosen.sheet : name.replace(/\.xlsx$/i, '');
  selectedId = null;
  commit(addMap(workspace, { name: title, source: name, table: buildTable(chosen.data) }));
}

function onFile(id, handle) {
  $(id).addEventListener('change', async ({ target }) => {
    const [file] = target.files;
    if (!file) return;
    showMessage('');
    try {
      await handle(file);
    } catch (error) {
      showMessage(error.message);
    }
    target.value = '';
  });
}

async function openProject(file) {
  const opened = fromProjectFile(await file.text());
  if (workspace.maps.length && !confirm('Open this project? It replaces the maps listed now.')) return;
  selectedId = null;
  shownMapId = null;
  rebuildFilters();
  commit(opened);
}

async function onExport({ target }) {
  const format = target.dataset.export;
  const map = activeMap(workspace);
  if (!format || !map) return;
  target.disabled = true;
  try {
    await exportMap(await scene.picture(), format, { title: map.name, legend: map.mapping.group === null ? [] : view.legend });
  } catch {
    showMessage('The map could not be saved as a file. Please try again.');
  } finally {
    target.disabled = false;
  }
}

function bindFiles() {
  onFile('import-file', (file) => importExcel(file, file.name));
  onFile('project-file', openProject);
  $('save-project').addEventListener('click', () => download(new Blob([toProjectFile(workspace)], { type: 'application/json' }), 'maps.mapproject'));
  document.querySelector('.bar').addEventListener('click', onExport);
}

function bindFilters() {
  $('search').addEventListener('input', ({ target }) => changeMap(({ filters }) => ({ filters: { ...filters, text: target.value } })));
  $('clear-filters').addEventListener('click', () => {
    rebuildFilters();
    changeMap(() => ({ filters: emptyFilters() }));
    $('search').focus();
  });
}

function bindLook() {
  document.querySelector('.pad').addEventListener('click', ({ target }) => {
    const direction = target.dataset.turn;
    if (direction === 'fit') scene.fit(view.items);
    else if (direction) scene.turn(direction);
  });
  document.querySelectorAll('[name=mode]').forEach((radio) => radio.addEventListener('change', () => changeStyle({ mode: radio.value })));
  document.querySelectorAll('[data-style]').forEach((box) => box.addEventListener('change', () => changeStyle({ [box.dataset.style]: box.checked })));
  $('size').addEventListener('input', ({ target }) => changeStyle({ size: target.valueAsNumber }));
  $('point').addEventListener('change', ({ target }) => { selectedId = target.value === '' ? null : Number(target.value); render(); });
  $('point-color').addEventListener('input', ({ target }) => changePoint({ color: target.value }));
  $('point-bold').addEventListener('change', ({ target }) => changePoint({ bold: target.checked }));
  $('point-reset').addEventListener('click', () => changePoint({ color: null, bold: null }));
  $('colors').addEventListener('input', ({ target }) =>
    changeMap(({ style }) => ({ style: { ...style, groupColors: { ...style.groupColors, [target.dataset.group]: target.value } } })));
}

async function loadSample() {
  const response = await fetch(`${import.meta.env.BASE_URL}sample-stores.xlsx`);
  if (!response.ok) throw new Error('The sample data did not load. Import your own Excel file to start.');
  await importExcel(await response.blob(), 'Sample stores.xlsx');
}

async function start() {
  [bindFiles, bindFilters, bindLook].forEach((bind) => bind());
  const saved = await get(STORE_KEY);
  if (saved) commit(fromProjectFile(saved));
  else await loadSample();
}

start().catch((error) => {
  showMessage(error.message);
  render();
});
