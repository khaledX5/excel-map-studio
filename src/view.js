import { applyFilters } from './filter.js';
import { colorOf, hexToRgb, maxValue, share } from './look.js';
import { distinct, toPoints } from './table.js';

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

function buildLegend(groups, look) {
  if (groups.length === 0) return [{ group: '', name: 'All points', color: colorOf({ id: null, group: null }, look) }];
  return groups.map((group) => ({ group, name: group, color: colorOf({ id: null, group }, look) }));
}

function buildItem(point, { table, mapping, style }, look, max) {
  const color = colorOf(point, look);
  const value = point.value === null ? null : number.format(point.value);
  const columnName = (index) => table.columns[index].name;
  return {
    id: point.id, lng: point.lng, lat: point.lat, name: point.label, part: share(point.value, max), color, rgb: hexToRgb(color),
    bold: style.overrides[point.id]?.bold ?? style.bold,
    text: style.showValues && value !== null ? `${point.label}: ${value}` : point.label,
    tip: [
      point.label,
      value !== null && `${columnName(mapping.value)}: ${value}`,
      point.group !== null && `${columnName(mapping.group)}: ${point.group}`,
    ].filter(Boolean).join('\n'),
  };
}

/** Everything the screen needs to show one map, worked out from its data, filters and style. */
export function buildView(map) {
  const { table, mapping, filters, style } = map;
  const groups = mapping.group === null ? [] : distinct(table.rows, mapping.group).map(String);
  const look = { groups, groupColors: style.groupColors, overrides: style.overrides };
  const placed = mapping.lat !== null && mapping.lng !== null;
  const { points, skipped } = placed ? toPoints(table.rows, mapping) : { points: [], skipped: [] };
  const visible = new Set(applyFilters(table.rows, filters).map((row) => row.id));
  const max = maxValue(points);
  const items = points.filter((p) => visible.has(p.id)).map((point) => buildItem(point, map, look, max));
  return { items, legend: buildLegend(groups, look), placed, total: points.length, skipped };
}
