import { emptyFilters } from './filter.js';
import { guessMapping } from './table.js';

const FORMAT = 'excel-map-studio';
const VERSION = 1;

export const emptyWorkspace = () => ({ maps: [], activeId: null });
export const activeMap = (workspace) => workspace.maps.find((map) => map.id === workspace.activeId) ?? null;

export const defaultStyle = () => ({ mode: 'bars', size: 60, labels: true, bold: false, showValues: false, groupColors: {}, overrides: {} });

export function uniqueName(maps, wanted) {
  const base = wanted.trim() || 'Untitled map';
  const taken = new Set(maps.map((map) => map.name));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} (${n})`)) n += 1;
  return `${base} (${n})`;
}

export function addMap(workspace, { name, source, table, mapping = guessMapping(table) }, id = crypto.randomUUID()) {
  const map = { id, name: uniqueName(workspace.maps, name), source, table, mapping, filters: emptyFilters(), style: defaultStyle(), view: null };
  return { maps: [...workspace.maps, map], activeId: id };
}

export const updateMap = (workspace, id, change) => ({
  ...workspace,
  maps: workspace.maps.map((map) => (map.id === id ? { ...map, ...change(map) } : map)),
});

export function renameMap(workspace, id, name) {
  const others = workspace.maps.filter((map) => map.id !== id);
  return name.trim() ? updateMap(workspace, id, () => ({ name: uniqueName(others, name) })) : workspace;
}

export function removeMap(workspace, id) {
  const at = workspace.maps.findIndex((map) => map.id === id);
  const maps = workspace.maps.filter((map) => map.id !== id);
  const next = maps[Math.min(at, maps.length - 1)]?.id ?? null;
  return { maps, activeId: workspace.activeId === id ? next : workspace.activeId };
}

/** change: { color } and/or { bold }. Null removes that part. */
export function setOverride(style, pointId, change) {
  const merged = Object.fromEntries(Object.entries({ ...style.overrides[pointId], ...change }).filter(([, v]) => v !== null));
  const { [pointId]: _, ...rest } = style.overrides;
  return { ...style, overrides: Object.keys(merged).length ? { ...rest, [pointId]: merged } : rest };
}

export const toProjectFile = (workspace) => JSON.stringify({ format: FORMAT, version: VERSION, ...workspace });

const isMap = (map) =>
  typeof map?.id === 'string' && typeof map.name === 'string'
  && Array.isArray(map.table?.columns) && Array.isArray(map.table?.rows)
  && map.table.rows.every((row) => Number.isInteger(row?.id) && Array.isArray(row.cells))
  && typeof map.mapping === 'object' && map.mapping !== null
  && typeof map.filters?.text === 'string' && typeof map.filters.columns === 'object'
  && typeof map.style?.overrides === 'object' && typeof map.style.groupColors === 'object';

export function fromProjectFile(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This is not a saved map project.');
  }
  if (data?.format !== FORMAT) throw new Error('This is not a saved map project.');
  if (data.version !== VERSION) throw new Error('This project was saved by a different version of the tool.');
  if (!Array.isArray(data.maps) || !data.maps.every(isMap)) throw new Error('This project file is damaged.');
  const activeId = data.maps.some((map) => map.id === data.activeId) ? data.activeId : data.maps[0]?.id ?? null;
  return { maps: data.maps, activeId };
}
