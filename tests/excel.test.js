import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import readWorkbook from 'read-excel-file/node';
import { buildView } from '../src/view.js';
import { buildTable } from '../src/table.js';
import { activeMap, addMap, emptyWorkspace, updateMap } from '../src/workspace.js';

const read = (path) => readWorkbook(fileURLToPath(new URL(path, import.meta.url)));

test('a real workbook goes from Excel to points on the map', async () => {
  const sheets = await read('fixtures/two-sheets.xlsx');
  assert.deepEqual(sheets.map((s) => s.sheet), ['Notes', 'Wells', 'Blank']);
  const table = buildTable(sheets[1].data);
  assert.deepEqual(table.rows[0].cells, ['W-1', 'Acme', '12,500', '2025-03-04', 'Yes', 31.9, -102.1]);
  const workspace = addMap(emptyWorkspace(), { name: 'Wells', source: 'two-sheets.xlsx', table }, 'a');
  const view = buildView(activeMap(workspace));
  assert.deepEqual(view.items.map((i) => [i.name, i.part]), [['W-1', 1], ['W-2', 0.784], ['W-3', 0]]);
  assert.deepEqual(view.skipped, [5, 6]);
  assert.deepEqual(view.legend.map((l) => l.name), ['Acme', 'Béta']);
  assert.equal(view.items[0].tip, 'W-1\nDepth (ft): 12,500\nOperator: Acme');
});

test('filters change what is shown but not the size of the bars', async () => {
  const [{ data }] = await read('../public/sample-stores.xlsx');
  const all = addMap(emptyWorkspace(), { name: 'S', source: 's', table: buildTable(data) }, 'a');
  const before = buildView(activeMap(all));
  const west = updateMap(all, 'a', ({ filters }) => ({ filters: { ...filters, text: 'el paso' } }));
  const after = buildView(activeMap(west));
  assert.deepEqual([before.items.length, after.items.length, after.total], [24, 1, 24]);
  assert.equal(after.items[0].part, before.items.find((i) => i.name === 'El Paso').part);
});
