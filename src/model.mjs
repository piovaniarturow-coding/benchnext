import { randomUUID } from 'node:crypto';

export const states = ['good', 'unknown', 'failed'];
export const limits = { devices: 60, parts: 180, needs: 6, catalog: 180 };
export class AppError extends Error {
  constructor(code, status = 400, detail = '') {
    super(code);
    this.status = status;
    this.detail = detail;
  }
}

function invalid(field) { throw new AppError('invalid_data', 400, field); }
function line(value, name, max = 100) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) invalid(name);
  return value.trim();
}
function number(value, name, max, min = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) invalid(name);
  return value;
}
function array(value, name, max) {
  if (!Array.isArray(value) || value.length > max) invalid(name);
  return value;
}
function unique(values, name) {
  if (new Set(values).size !== values.length) invalid(name);
}
function condition(value, name) {
  if (!states.includes(value?.state)) invalid(name + '.state');
  return {
    state: value.state,
    p: number(value.p, name + '.p', 1, 0),
    test: number(value.test, name + '.test', 480, 1)
  };
}

export function validateBatch(value) {
  if (!value || typeof value !== 'object') invalid('batch');
  const devices = array(value.devices, 'devices', limits.devices).map((d, i) => {
    const field = 'devices[' + i + ']';
    return {
      id: line(d?.id, field + '.id'),
      name: line(d?.name, field + '.name'),
      ...condition(d, field),
      resale: number(d.resale, field + '.resale', 1e6),
      salvage: number(d.salvage, field + '.salvage', 1e6),
      minutes: number(d.minutes, field + '.minutes', 1e4),
      needs: array(d.needs, field + '.needs', limits.needs).map(g => line(g, field + '.needs')),
      note: typeof d.note === 'string' ? d.note.slice(0, 1000) : ''
    };
  });
  unique(devices.map(d => d.id), 'device IDs');
  const deviceIds = new Set(devices.map(d => d.id));
  const parts = array(value.parts, 'parts', limits.parts).map((p, i) => {
    const field = 'parts[' + i + ']';
    const source = p?.source ?? null;
    if (source !== null && !deviceIds.has(source)) invalid(field + '.source');
    return {
      id: line(p?.id, field + '.id'),
      source,
      group: line(p?.group, field + '.group'),
      cost: number(p.cost, field + '.cost', 1e6),
      ...condition(p, field)
    };
  });
  unique(parts.map(p => p.id), 'part IDs');
  const catalog = array(value.catalog, 'catalog', limits.catalog).map((r, i) => ({
    group: line(r?.group, 'catalog[' + i + '].group'),
    cost: number(r.cost, 'catalog[' + i + '].cost', 1e6)
  }));
  unique(catalog.map(r => r.group), 'catalog groups');
  return {
    id: typeof value.id === 'string' && /^[0-9a-f-]{36}$/i.test(value.id) ? value.id : randomUUID(),
    name: line(value.name, 'name'),
    devices, parts, catalog
  };
}

export function makeSample() {
  const device = (id, name, state, resale, salvage, minutes, needs, p = .8, test = 8) =>
    ({ id, name, state, p, test, resale, salvage, minutes, needs, note: '' });
  const part = (id, source, group, state, cost, p, test) => ({ id, source, group, state, cost, p, test });
  return validateBatch({
    name: 'ThinkPad T480 · Intake 024',
    devices: [
      device('T480-01', 'ThinkPad T480', 'good', 220, 36, 20, ['T480-LCD']),
      device('T480-02', 'ThinkPad T480', 'good', 208, 32, 26, ['T480-LCD', 'T480-BAT']),
      device('T480-03', 'ThinkPad T480', 'failed', 205, 24, 0, []),
      device('T480-04', 'ThinkPad T480', 'unknown', 198, 29, 18, ['T480-BAT'], .78, 12),
      device('T480-05', 'ThinkPad T480', 'good', 174, 28, 15, ['DDR4-8GB']),
      device('T480-06', 'ThinkPad T480', 'good', 161, 25, 12, []),
      device('T480-07', 'ThinkPad T480', 'failed', 198, 22, 0, []),
      device('T480-08', 'ThinkPad T480', 'unknown', 164, 32, 35, ['T480-LCD'], .45, 15)
    ],
    parts: [
      part('LCD-03', 'T480-03', 'T480-LCD', 'unknown', 6, .88, 4),
      part('BAT-07', 'T480-07', 'T480-BAT', 'unknown', 4, .68, 6),
      part('RAM-07', 'T480-07', 'DDR4-8GB', 'good', 3, .95, 5),
      part('BAT-STOCK', null, 'T480-BAT', 'good', 18, .95, 6)
    ],
    catalog: [{ group: 'T480-LCD', cost: 104 }, { group: 'T480-BAT', cost: 52 }, { group: 'DDR4-8GB', cost: 23 }]
  });
}

function parseCsv(input) {
  const rows = [];
  let row = [], cell = '', quoted = false, closedQuote = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') { quoted = false; closedQuote = true; }
      else cell += c;
    } else if (c === ',') {
      row.push(cell); cell = ''; closedQuote = false;
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') i++;
      rows.push([...row, cell]); row = []; cell = ''; closedQuote = false;
    } else if (c === '"' && !cell && !closedQuote) quoted = true;
    else if (closedQuote || c === '"') invalid('CSV quoting');
    else cell += c;
  }
  if (quoted) invalid('CSV quoting');
  if (row.length || cell) rows.push([...row, cell]);
  return rows.filter(r => r.some(c => c.trim()));
}

export function importCsv(input, name) {
  if (typeof input !== 'string') invalid('CSV');
  const [header, ...rows] = parseCsv(input.replace(/^\uFEFF/, ''));
  const columns = ['id', 'name', 'state', 'resale', 'salvage', 'minutes'];
  if (!header || !columns.every(c => header.includes(c)) || new Set(header).size !== header.length) invalid('CSV headers');
  const parseNumber = s => s?.trim() ? Number(s) : NaN;
  const devices = rows.map((cells, i) => {
    if (cells.length !== header.length) invalid('CSV row ' + (i + 2));
    const d = Object.fromEntries(header.map((h, j) => [h, cells[j]]));
    return {
      ...d, resale: parseNumber(d.resale), salvage: parseNumber(d.salvage), minutes: parseNumber(d.minutes),
      p: d.probability?.trim() ? parseNumber(d.probability) : .7,
      test: d.test_minutes?.trim() ? parseNumber(d.test_minutes) : 10,
      needs: d.needs ? d.needs.split('|').map(x => x.trim()).filter(Boolean) : []
    };
  });
  return validateBatch({ name, devices, parts: [], catalog: [] });
}
