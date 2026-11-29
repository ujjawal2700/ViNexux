import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { formatReportValue, REPORT_FILTER_OPTIONS } from '../../../shared/reportDefinitions.js';
const labels = { account: 'Account', role: 'Account type', balance: 'Balance filter', from: 'From date (IST)', to: 'To date (IST)', startTime: 'Daily time from (IST)', endTime: 'Daily time to (IST)', search: 'Search', city: 'City', state: 'State', minAmount: 'Minimum value (INR)', maxAmount: 'Maximum value (INR)', productId: 'Product ID', categoryId: 'Category ID', brandId: 'Brand ID', assignedTo: 'Assigned administrator ID' };
const filterText = report => Object.entries(report.filters).filter(([key, value]) => !['type', 'page', 'limit', 'format'].includes(key) && value !== '' && value != null).map(([key, value]) => {
  if (key === 'sortBy') return `Sort: ${report.columns.find(c => c.key === value)?.label || value}`;
  if (key === 'sortOrder') return `Direction: ${value === 'asc' ? 'Ascending' : 'Descending'}`;
  const option = REPORT_FILTER_OPTIONS[key];
  return `${option?.[0] || labels[key] || key}: ${option?.[1].find(([v]) => v === value)?.[1] || value}`;
}).join(' | ');
const summaryLabel = (report, key) => ({ openingBalance: 'Opening balance (INR)', closingBalance: 'Closing balance (INR)', currentBalance: 'Current balance (INR)', outstanding: 'Outstanding (INR)', credit: 'Credit (INR)', overdue: 'Overdue (INR)', debit: 'Debit (INR)' }[key]) || (key === 'count' ? 'Matching records' : report.columns.find(c => c.key === key)?.label || key);
export async function detailedReportExcel(report) {
  const workbook = new ExcelJS.Workbook(); workbook.creator = 'VI NEXUS';
  const info = workbook.addWorksheet('Report information');
  info.columns = [{ width: 28 }, { width: 110 }];
  info.addRows([['Report', report.title], ['Generated (IST)', formatReportValue(report.generatedAt, 'date')], ['Filters', filterText(report)], ['Matched rows', report.total], ...Object.entries(report.summary).filter(([key]) => key !== 'count').map(([key, value]) => [summaryLabel(report, key), value])]);
  info.getColumn(2).alignment = { wrapText: true, vertical: 'top' };
  const sheet = workbook.addWorksheet('Details', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = report.columns.map(c => ({ header: c.label, key: c.key, width: c.type === 'date' ? 25 : c.type === 'text' ? 30 : 20 }));
  for (const row of report.rows) sheet.addRow(Object.fromEntries(report.columns.map(c => [c.key, c.type === 'date' ? (row[c.key] ? `${formatReportValue(row[c.key], 'date')} IST` : '') : row[c.key] ?? ''])));
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF800020' } };
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, sheet.rowCount), column: report.columns.length } };
  for (const [index, c] of report.columns.entries()) {
    sheet.getColumn(index + 1).alignment = { vertical: 'top', wrapText: true };
    if (c.type === 'money') sheet.getColumn(index + 1).numFmt = '#,##0.00';
  }
  return workbook.xlsx.writeBuffer();
}
export function detailedReportPdf(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36, bufferPages: true, info: { Title: report.title, Author: 'VI NEXUS' } });
    const chunks = []; doc.on('data', c => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);
    const width = doc.page.width - 72, bottom = doc.page.height - 48;
    const header = () => { doc.font('Helvetica-Bold').fontSize(14).fillColor('#800020').text(`VI NEXUS | ${report.title}`, 36, 30, { width }); doc.font('Helvetica').fontSize(8).fillColor('#555555').text(`Generated ${formatReportValue(report.generatedAt, 'date')} IST | ${report.total} matched rows`, 36, 51, { width }); doc.y = 72; };
    const ensure = height => { if (doc.y + height > bottom) { doc.addPage(); header(); } };
    header();
    doc.font('Helvetica').fontSize(8).fillColor('#333333').text(filterText(report), { width, lineGap: 2 }); doc.moveDown();
    const summary = Object.entries(report.summary).map(([key, value]) => `${summaryLabel(report, key)}: ${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`).join(' | ');
    doc.font('Helvetica-Bold').fontSize(9).text(summary, { width }); doc.moveDown();
    if (!report.rows.length) doc.text('No records match these filters.');
    report.rows.forEach((row, index) => {
      const heading = `${index + 1}. ${String(row.number || row.name || row.product || row.description || 'Record')}`;
      doc.font('Helvetica-Bold').fontSize(9);
      const headingHeight = Math.max(20, doc.heightOfString(heading, { width: width - 12 }) + 12);
      doc.font('Helvetica').fontSize(8);
      const recordHeight = headingHeight + 20 + report.columns.reduce((total, column) => total + Math.max(14, doc.heightOfString(formatReportValue(row[column.key], column.type), { width: width - 140, lineGap: 2 }) + 5), 0);
      ensure(recordHeight < bottom - 72 ? recordHeight : headingHeight + 20);
      const y = doc.y; doc.rect(36, y, width, headingHeight).fill('#f3f0f1');
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#222222').text(heading, 42, y + 6, { width: width - 12 }); doc.y = y + headingHeight + 8;
      for (const column of report.columns) {
        const value = formatReportValue(row[column.key], column.type).replace(/—/g, '-');
        doc.font('Helvetica').fontSize(8);
        const height = Math.max(14, doc.heightOfString(value, { width: width - 140, lineGap: 2 }) + 5);
        ensure(height);
        const top = doc.y;
        doc.font('Helvetica-Bold').fillColor('#555555').text(column.label, 40, top, { width: 128 });
        doc.font('Helvetica').fillColor('#222222').text(value, 176, top, { width: width - 140, lineGap: 2 });
        doc.y = top + height;
      }
      doc.moveDown(0.7);
    });
    const range = doc.bufferedPageRange();
    for (let page = range.start; page < range.start + range.count; page++) { doc.switchToPage(page); doc.page.margins.bottom = 0; doc.font('Helvetica').fontSize(8).fillColor('#777777').text(`Page ${page + 1} of ${range.count} | Times in IST | Amounts in INR`, 36, doc.page.height - 30, { width, align: 'right', lineBreak: false }); }
    doc.end();
  });
}
