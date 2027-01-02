import React from 'react';
import ColumnTable, { ColumnRow } from './ColumnTable';
import { useTableCardLabels } from './TableCards';
import { SkeletonTable } from './Skeleton';

const wrapperClass = (className = '', scrollable = true, cards = scrollable) =>
  `admin-table-scroll ${cards ? 'admin-table-cards' : ''} w-full ${scrollable ? 'overflow-auto' : 'overflow-visible'} rounded-2xl border border-border bg-card relative shadow-xs ${className}`;

const tableClass = 'w-full text-left text-sm text-foreground border-collapse';
const theadClass = 'bg-muted text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border';
const tbodyClass = 'divide-y divide-border font-medium';
const rowClass = 'hover:bg-muted/40 transition-colors';
const headCellClass = (className = '') => `px-5 py-3.5 text-left ${className}`;
const bodyCellClass = (className = '') => `px-5 py-4 text-sm text-left ${className}`;

export const Table = ({ columns, data, isLoading = false, emptyMessage = 'No data available', className = '', children, scrollable = true, cards = scrollable }) => {
  const wrapper = useTableCardLabels(cards);
  if (isLoading) {
    return <SkeletonTable rows={Math.min(Math.max(data?.length || 5, 5), 8)} columns={columns?.length || 4} className={className} />;
  }

  if (columns) {
    const rows = data || [];
    return (
      <ColumnTable wrapperRef={wrapper} wrapperClassName={wrapperClass(className, scrollable, cards)} className={tableClass}>
          <thead className={theadClass}><ColumnRow>{columns.map((col, idx) => (
            <th key={col.key || idx} className={`px-5 py-3.5 ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'} ${col.className || ''}`}>{col.header}</th>
          ))}</ColumnRow></thead>
          <tbody className={tbodyClass}>
            {rows.length ? rows.map((row, rowIdx) => (
              <ColumnRow key={row._id || row.id || rowIdx} className={rowClass}>
                {columns.map((col, colIdx) => <td key={col.key || colIdx} className={`px-5 py-4 text-sm ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'} ${col.className || ''}`}>{col.render ? col.render(row[col.key], row, rowIdx) : row[col.key]}</td>)}
              </ColumnRow>
            )) : <tr><td colSpan={columns.length} className="px-6 py-12 text-center text-xs text-muted-foreground">{emptyMessage}</td></tr>}
          </tbody>
      </ColumnTable>
    );
  }

  return <ColumnTable wrapperRef={wrapper} wrapperClassName={wrapperClass(className, scrollable, cards)} className={tableClass}>{children}</ColumnTable>;
};

const TableHeader = ({ children, className = '' }) => <thead className={`${theadClass} ${className}`}>{children}</thead>;
const TableBody = ({ children, className = '' }) => <tbody className={`${tbodyClass} ${className}`}>{children}</tbody>;
const TableRow = ({ children, className = '', ...props }) => <ColumnRow className={`${rowClass} ${className}`} {...props}>{children}</ColumnRow>;
const TableHead = ({ children, className = '', ...props }) => <th className={headCellClass(className)} {...props}>{children}</th>;
const TableCell = ({ children, className = '', ...props }) => <td className={bodyCellClass(className)} {...props}>{children}</td>;

TableHead.isHeading = true;

Table.Header = TableHeader;
Table.Body = TableBody;
Table.Row = TableRow;
Table.Head = TableHead;
Table.Cell = TableCell;

export default Table;
