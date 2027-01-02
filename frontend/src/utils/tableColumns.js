export const MIN_COLUMN_WIDTH = 56;
export const MAX_COLUMN_WIDTH = 1200;
export const DEFAULT_COLUMN_WIDTH = 140;
const STORAGE_PREFIX = 'vinexus_admin_table_columns:';

export const clampColumnWidth = width => Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, Math.round(Number(width) || DEFAULT_COLUMN_WIDTH)));

// Columns are remembered by heading, so a layout survives a column being added or hidden.
export function columnKeys(labels) {
  const seen = {};
  return labels.map((label, index) => {
    const base = String(label || '').trim().replace(/\s+/g, ' ') || `column-${index + 1}`;
    seen[base] = (seen[base] || 0) + 1;
    return seen[base] > 1 ? `${base} ${seen[base]}` : base;
  });
}

// Saved order first; a column the layout does not know stays beside its usual left neighbour.
export function orderColumns(keys, saved) {
  const order = [...new Set(Array.isArray(saved) ? saved : [])].filter(key => keys.includes(key));
  keys.forEach((key, index) => {
    if (!order.includes(key)) order.splice(index ? order.indexOf(keys[index - 1]) + 1 : 0, 0, key);
  });
  return order;
}

// `gap` is the space the column is dropped in: 0 is before the first column.
export function moveColumn(order, key, gap) {
  const from = order.indexOf(key);
  if (from < 0) return order;
  const next = order.filter(item => item !== key);
  next.splice(Math.max(0, Math.min(next.length, gap > from ? gap - 1 : gap)), 0, key);
  return next;
}

// Records on detail pages (/admin/ledger/<id>) share one layout.
export function tableLayoutId(pathname, keys) {
  const path = pathname.split('/').map(part => /^(?=.*\d)[\w-]{6,}$/.test(part) ? ':id' : part).join('/').replace(/\/+$/, '');
  return `${path}|${[...keys].sort().join('|')}`;
}

const cleanLayout = value => {
  if (!value || typeof value !== 'object') return null;
  const order = Array.isArray(value.order) ? value.order.filter(key => typeof key === 'string') : null;
  const sizes = value.widths && typeof value.widths === 'object' && !Array.isArray(value.widths)
    ? Object.entries(value.widths).filter(([, width]) => Number.isFinite(width)).map(([key, width]) => [key, clampColumnWidth(width)]) : [];
  const widths = sizes.length ? Object.fromEntries(sizes) : null;
  return order?.length || widths ? { order: order?.length ? order : null, widths } : null;
};

export function readTableLayouts(accountId, storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_PREFIX + accountId) || '{}');
    return Object.fromEntries(Object.entries(saved || {}).map(([id, layout]) => [id, cleanLayout(layout)]).filter(([, layout]) => layout));
  } catch { return {}; }
}

// Reads the stored copy again first, so another open tab's changes are kept.
export function saveTableLayout(accountId, tableId, layout, storage = globalThis.localStorage) {
  const layouts = readTableLayouts(accountId, storage);
  const next = cleanLayout(layout);
  if (next) layouts[tableId] = next; else delete layouts[tableId];
  try { storage.setItem(STORAGE_PREFIX + accountId, JSON.stringify(layouts)); } catch { /* The layout still works until the page is closed. */ }
  return layouts;
}
