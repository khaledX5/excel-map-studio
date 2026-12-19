import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyFilters, describeColumn, emptyFilters, isOpen } from '../src/filter.js';
import { pickLabels } from '../src/labels.js';
import { bubbleRadius, colorOf, maxValue, PALETTE, share } from '../src/look.js';
import { buildTable, guessMapping, parseNumber, toPoints } from '../src/table.js';
import { activeMap, addMap, emptyWorkspace, fromProjectFile, removeMap, renameMap, setOverride, toProjectFile, updateMap } from '../src/workspace.js';

const SHEET = [
  [null, null],
  ['Store', 'Region', 'Sales', 'Lat', 'Long'],
  ['Katy', 'West', '$1,200', 29.78, -95.82],
  ['Humble', 'North', 800, '29.99', '-95.26'],
  [null, null, null, null, null],
  ['Nowhere', 'North', 50, 'n/a', -95],
];
const table = () => buildTable(SHEET);

test('reads numbers the way people type them in Excel', () => {
  assert.deepEqual(['1,234.5', '$1,200', '-$5', '45%', 7].map(parseNumber), [1234.5, 1200, -5, 45, 7]);
  assert.deepEqual(['', 'abc', null, '1.2.3', NaN, '12 Main St'].map(parseNumber), [null, null, null, null, null, null]);
});

test('finds the header row, skips blank rows and keeps Excel row numbers', () => {
  const { columns, rows } = table();
  assert.deepEqual(columns.map((c) => [c.name, c.type]), [['Store', 'text'], ['Region', 'text'], ['Sales', 'number'], ['Lat', 'text'], ['Long', 'number']]);
  assert.deepEqual(rows.map((r) => r.id), [3, 4, 6]);
});

test('names blank and repeated headers', () => {
  const { columns } = buildTable([['Name', null, 'Name'], ['a', 'b', 'c']]);
  assert.deepEqual(columns.map((c) => c.name), ['Name', 'Column 2', 'Name (2)']);
});

test('explains empty sheets', () => {
  assert.throws(() => buildTable([]), /empty/);
  assert.throws(() => buildTable([['Lat', 'Long']]), /no data/);
});

test('turns dates and yes/no cells into text', () => {
  const { rows } = buildTable([['Opened', 'Active'], [new Date('2026-03-04T00:00:00Z'), true]]);
  assert.deepEqual(rows[0].cells, ['2026-03-04', 'Yes']);
});

test('guesses which column is which', () => {
  assert.deepEqual(guessMapping(table()), { lat: 3, lng: 4, label: 0, value: 2, group: 1 });
});

test('reads a single "Lat/Long" column', () => {
  const t = buildTable([['Site', 'Lat/Long'], ['A', '29.7, -95.3']]);
  const mapping = guessMapping(t);
  assert.equal(mapping.lat, mapping.lng);
  const [point] = toPoints(t.rows, mapping).points;
  assert.deepEqual([point.lat, point.lng], [29.7, -95.3]);
});

test('reports rows without a usable lat/long instead of drawing them', () => {
  const t = table();
  const { points, skipped } = toPoints(t.rows, guessMapping(t));
  assert.deepEqual(points.map((p) => [p.label, p.value, p.group]), [['Katy', 1200, 'West'], ['Humble', 800, 'North']]);
  assert.deepEqual(skipped, [6]);
});

test('search text looks in every column and ignores case', () => {
  const names = (text) => applyFilters(table().rows, { text, columns: {} }).map((r) => r.cells[0]);
  assert.deepEqual(names('NORTH'), ['Humble', 'Nowhere']);
  assert.deepEqual(names(' katy '), ['Katy']);
  assert.deepEqual(names(''), ['Katy', 'Humble', 'Nowhere']);
});

test('column filters combine', () => {
  const columns = { 1: { kind: 'set', values: ['North'] }, 2: { kind: 'range', min: 100, max: null } };
  assert.deepEqual(applyFilters(table().rows, { text: '', columns }).map((r) => r.cells[0]), ['Humble']);
});

test('picks a filter type for each column', () => {
  const { rows, columns } = table();
  assert.deepEqual(describeColumn(rows, columns[1]), { kind: 'set', options: [{ value: 'North', count: 2 }, { value: 'West', count: 1 }] });
  assert.deepEqual(describeColumn(rows, columns[2]), { kind: 'range', min: 50, max: 1200 });
  const many = buildTable([['Id'], ...Array.from({ length: 31 }, (_, i) => [`S-${i}`])]);
  assert.deepEqual(describeColumn(many.rows, many.columns[0]), { kind: 'text' });
  assert.equal(isOpen({ kind: 'set', values: ['North', 'West'] }, describeColumn(rows, columns[1])), true);
});

test('own colour beats group colour, group colour beats the palette', () => {
  const point = { id: 3, group: 'West' };
  const base = { groups: ['North', 'West'], groupColors: {}, overrides: {} };
  assert.equal(colorOf(point, base), PALETTE[1]);
  assert.equal(colorOf(point, { ...base, groupColors: { West: '#000000' } }), '#000000');
  assert.equal(colorOf(point, { ...base, groupColors: { West: '#000000' }, overrides: { 3: { color: '#ffffff' } } }), '#ffffff');
});

test('sizes follow the values', () => {
  const max = maxValue([{ value: 10 }, { value: null }, { value: 40 }]);
  assert.equal(max, 40);
  assert.deepEqual([share(10, max), share(-5, max), share(null, max), share(null, null)], [0.25, 0, 0, 0.5]);
  assert.equal(bubbleRadius(0.25, 60), 30);
});

const withMap = (workspace = emptyWorkspace(), id = 'a', name = 'Stores') => addMap(workspace, { name, source: 's.xlsx', table: table() }, id);

test('maps get unique names and the new one is selected', () => {
  const ws = withMap(withMap(), 'b');
  assert.deepEqual(ws.maps.map((m) => m.name), ['Stores', 'Stores (2)']);
  assert.equal(activeMap(ws).id, 'b');
  assert.deepEqual(renameMap(ws, 'b', 'Branches').maps.map((m) => m.name), ['Stores', 'Branches']);
  assert.equal(renameMap(ws, 'b', '  '), ws);
});

test('removing the selected map selects a neighbour', () => {
  const ws = withMap(withMap(), 'b');
  assert.equal(removeMap(ws, 'b').activeId, 'a');
  assert.deepEqual(removeMap(withMap(), 'a'), { maps: [], activeId: null });
});

test('point changes are added, merged and removed', () => {
  const style = withMap().maps[0].style;
  const colored = setOverride(style, 3, { color: '#111111' });
  const bold = setOverride(colored, 3, { bold: true });
  assert.deepEqual(bold.overrides, { 3: { color: '#111111', bold: true } });
  assert.deepEqual(setOverride(bold, 3, { color: null, bold: null }).overrides, {});
  assert.deepEqual(style.overrides, {});
});

test('a saved project opens with every change kept', () => {
  const ws = updateMap(withMap(), 'a', (map) => ({
    style: setOverride({ ...map.style, mode: 'bubbles' }, 3, { color: '#123456' }),
    filters: { ...emptyFilters(), text: 'katy' },
    view: { center: [-95, 29], zoom: 8, pitch: 50, bearing: 20 },
  }));
  assert.deepEqual(fromProjectFile(toProjectFile(ws)), ws);
});

test('refuses files that are not projects', () => {
  assert.throws(() => fromProjectFile('hello'), /not a saved map/);
  assert.throws(() => fromProjectFile('{}'), /not a saved map/);
  assert.throws(() => fromProjectFile(JSON.stringify({ format: 'excel-map-studio', version: 1, maps: [{}] })), /damaged/);
});

test('a label that would cover a bigger one is left out', () => {
  const at = (name, x, rank) => ({ name, x, y: 0, width: 50, height: 17, rank });
  assert.deepEqual(pickLabels([at('small', 20, 1), at('big', 0, 9), at('far', 200, 2)]).map((b) => b.name), ['big', 'far']);
});
