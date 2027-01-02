import { readFileSync, readdirSync } from 'node:fs';
import { clampColumnWidth, columnKeys, moveColumn, orderColumns, readTableLayouts, saveTableLayout, tableLayoutId } from '../../frontend/src/utils/tableColumns.js';

const memory = (start = {}) => { const data = { ...start }; return { data, getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = value; } }; };

test('columns are named by heading, and unnamed or repeated headings stay distinct', () => {
  expect(columnKeys(['Image', '', 'Status', 'Status'])).toEqual(['Image', 'column-2', 'Status', 'Status 2']);
});

test('a saved order ignores removed columns and keeps new ones beside their neighbour', () => {
  expect(orderColumns(['A', 'B', 'C'], undefined)).toEqual(['A', 'B', 'C']);
  expect(orderColumns(['A', 'B', 'C', 'D'], ['D', 'B', 'gone', 'A', 'B'])).toEqual(['D', 'B', 'C', 'A']);
  expect(orderColumns(['New', 'A'], ['A'])).toEqual(['New', 'A']);
});

test('a column lands in the gap it is dropped in', () => {
  const order = ['A', 'B', 'C', 'D'];
  expect(moveColumn(order, 'A', 3)).toEqual(['B', 'C', 'A', 'D']);
  expect(moveColumn(order, 'D', 0)).toEqual(['D', 'A', 'B', 'C']);
  expect(moveColumn(order, 'B', 1)).toEqual(order);
  expect(moveColumn(order, 'B', 2)).toEqual(order);
  expect(moveColumn(order, 'A', 99)).toEqual(['B', 'C', 'D', 'A']);
  expect(moveColumn(order, 'missing', 1)).toBe(order);
});

test('widths stay usable', () => { expect([clampColumnWidth(3), clampColumnWidth(212.4), clampColumnWidth(9e9), clampColumnWidth('x')]).toEqual([56, 212, 1200, 140]); });

test('detail pages share a layout while different pages and tables do not', () => {
  const id = path => tableLayoutId(path, ['Debit', 'Credit']);
  expect(id('/admin/ledger/507f1f77bcf86cd799439011')).toBe(id('/admin/ledger/607f1f77bcf86cd799439022'));
  expect(id('/admin/customers')).not.toBe(id('/admin/installers'));
  expect(tableLayoutId('/admin/ledger', ['Debit'])).not.toBe(id('/admin/ledger'));
});

test('layouts are kept per account, merge with other tabs, reset, and survive damaged storage', () => {
  const storage = memory();
  saveTableLayout('one', 'products', { order: ['B', 'A'], widths: { A: 20, B: 300, C: 'wide' } }, storage);
  saveTableLayout('one', 'orders', { order: null, widths: { A: 90 } }, storage);
  expect(readTableLayouts('one', storage)).toEqual({ products: { order: ['B', 'A'], widths: { A: 56, B: 300 } }, orders: { order: null, widths: { A: 90 } } });
  expect(readTableLayouts('two', storage)).toEqual({});
  expect(saveTableLayout('one', 'products', null, storage)).toEqual({ orders: { order: null, widths: { A: 90 } } });
  for (const bad of ['{', 'null', '[]', '{"x":5,"y":{"order":"A","widths":[1]}}']) expect(readTableLayouts('one', memory({ 'vinexus_admin_table_columns:one': bad }))).toEqual({});
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  expect(saveTableLayout('one', 'products', { order: ['A'] }, blocked)).toEqual({ products: { order: ['A'], widths: null } });
});

test('no admin screen uses a plain table without column controls', () => {
  const files = ['pages/admin', 'components/admin', 'components/quotations', 'components/invoices'].flatMap(folder => {
    const path = `frontend/src/${folder}`;
    return readdirSync(path, { recursive: true }).filter(name => name.endsWith('.jsx')).map(name => `${path}/${name}`);
  });
  expect(files.length).toBeGreaterThan(40);
  expect(files.filter(file => /<(table|tr)[\s>]/.test(readFileSync(file, 'utf8')))).toEqual([]);
});
