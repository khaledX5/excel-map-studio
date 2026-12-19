const LAT_NAMES = /^(lat|latitude|y)$/i;
const LNG_NAMES = /^(lon|lng|long|longitude|x)$/i;
const PAIR_NAMES = /^(lat(itude)?)\s*[/,&-]?\s*(lon|lng|long|longitude)$/i;
const ID_NAMES = /^(id|no\.?|#|zip|zip ?code|postal ?code|phone|year)$/i;
const MAX_GROUPS = 12;

export const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';

/** Reads 1234, "1,234.5", "$1,200" and "45%". Anything else is null. */
export function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/^([-+]?)[$€£]/, '$1').replace(/%$/, '').replace(/,(?=\d{3}(\D|$))/g, '');
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
}

const toCell = (value) => {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return value;
  return isBlank(value) ? null : String(value).trim();
};

function uniqueNames(headers) {
  const used = new Map();
  return headers.map((header, index) => {
    const base = isBlank(header) ? `Column ${index + 1}` : String(header).trim();
    const count = (used.get(base) ?? 0) + 1;
    used.set(base, count);
    return count === 1 ? base : `${base} (${count})`;
  });
}

/** Turns raw sheet cells into { columns, rows }. Row ids are the Excel row numbers. */
export function buildTable(sheet) {
  const headerAt = sheet.findIndex((row) => row.some((cell) => !isBlank(cell)));
  if (headerAt === -1) throw new Error('This sheet is empty.');
  const rows = sheet
    .slice(headerAt + 1)
    .map((row, i) => ({ id: headerAt + i + 2, cells: row.map(toCell) }))
    .filter((row) => row.cells.some((cell) => cell !== null));
  if (rows.length === 0) throw new Error('This sheet has column headers but no data under them.');
  const width = Math.max(sheet[headerAt].length, ...rows.map((row) => row.cells.length));
  const headers = Array.from({ length: width }, (_, i) => sheet[headerAt][i]);
  const columns = uniqueNames(headers).map((name, index) => {
    const values = rows.map((row) => row.cells[index] ?? null).filter((cell) => cell !== null);
    const numeric = values.length > 0 && values.every((cell) => parseNumber(cell) !== null);
    return { index, name, type: numeric ? 'number' : 'text' };
  });
  return { columns, rows };
}

export const distinct = (rows, index) => [...new Set(rows.map((row) => row.cells[index] ?? null))].filter((v) => v !== null);

/** Best guess for which column holds what. Every value is a column index or null. */
export function guessMapping({ columns, rows }) {
  const find = (test) => columns.find(test)?.index ?? null;
  const pair = find((c) => PAIR_NAMES.test(c.name));
  const lat = find((c) => LAT_NAMES.test(c.name)) ?? pair;
  const lng = find((c) => LNG_NAMES.test(c.name)) ?? pair;
  const isPlace = (c) => c.index === lat || c.index === lng;
  const label = find((c) => c.type === 'text' && !isPlace(c));
  const value = find((c) => c.type === 'number' && !isPlace(c) && !ID_NAMES.test(c.name));
  const group = find((c) => {
    if (c.type !== 'text' || isPlace(c) || c.index === label) return false;
    const count = distinct(rows, c.index).length;
    return count > 1 && count <= MAX_GROUPS;
  });
  return { lat, lng, label, value, group };
}

function readPosition(cells, { lat, lng }) {
  const [latCell, lngCell] = lat === lng ? String(cells[lat] ?? '').split(/[,;]/) : [cells[lat], cells[lng]];
  const position = { lat: parseNumber(latCell), lng: parseNumber(lngCell) };
  const valid = position.lat !== null && position.lng !== null && Math.abs(position.lat) <= 85 && Math.abs(position.lng) <= 180;
  return valid ? position : null;
}

/** Rows that can be drawn, plus the Excel row numbers that have no usable lat/long. */
export function toPoints(rows, mapping) {
  const read = rows.map((row) => ({ row, position: readPosition(row.cells, mapping) }));
  const cell = (row, index) => (index === null ? null : row.cells[index] ?? null);
  const points = read.filter((r) => r.position).map(({ row, position }) => ({
    id: row.id,
    ...position,
    label: String(cell(row, mapping.label) ?? `Row ${row.id}`),
    value: mapping.value === null ? null : parseNumber(cell(row, mapping.value)),
    group: cell(row, mapping.group) === null ? null : String(cell(row, mapping.group)),
  }));
  return { points, skipped: read.filter((r) => !r.position).map((r) => r.row.id) };
}
