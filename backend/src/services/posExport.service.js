import { posDocumentDate } from '../../../shared/posDates.js';
import { returnReportRows } from './posReturnReport.service.js';
import ExcelJS from 'exceljs';

export async function generatePosExport(sales) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'VI NEXUS'; workbook.created = new Date();
  const make = (name, columns) => {
    const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = columns.map(([header, key, width = 20, format]) => ({ header, key, width, ...(format ? { style: { numFmt: format } } : {}) }));
    const row = sheet.getRow(1); row.height = 30;
    row.eachCell(cell => { cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF26364A' } }; cell.alignment = { vertical: 'middle', wrapText: true }; });
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
    sheet.properties.defaultRowHeight = 20;
    return sheet;
  };
  const currency = '#,##0.00';
  const orders = make('Offline sales', [
    ['Invoice', 'invoiceNumber', 25], ['Date (IST)', 'date', 24, 'dd-mmm-yyyy hh:mm'], ['Status', 'status', 14], ['Customer', 'name', 28],
    ['Phone', 'phone'], ['WhatsApp', 'whatsappNumber'], ['Email', 'email', 30], ['Address', 'address', 55], ['City', 'city'],
    ['State', 'state'], ['PIN code', 'pincode', 12], ['Customer GSTIN', 'gstin', 24],
    ['Taxable value', 'subtotal', 20, currency], ['CGST', 'cgst', 18, currency], ['SGST', 'sgst', 18, currency], ['IGST', 'igst', 18, currency],
    ['Round off', 'roundOffAmount', 18, currency], ['Invoice total', 'total', 20, currency], ['Returns', 'returnedAmount', 18, currency],
    ['Net sales', 'net', 20, currency], ['Net received', 'paidAmount', 20, currency], ['Balance due', 'balanceDue', 20, currency],
    ['Refund due', 'refundDue', 20, currency], ['Payment status', 'paymentStatus'], ['Void reason', 'voidReason', 35], ['Notes', 'notes', 40],
    ['Item subtotal (price mode)', 'itemsTotal', 26, currency], ['Discount (price mode)', 'discountTotal', 24, currency], ['Prices include GST', 'taxMode', 22], ['Freight before GST', 'freightAmount', 24, currency], ['Freight GST %', 'freightRate', 18], ['Freight HSN', 'freightHsn', 18], ['Freight taxable after discount', 'freightTaxable', 24, currency], ['Freight CGST', 'freightCgst', 18, currency], ['Freight SGST', 'freightSgst', 18, currency], ['Freight IGST', 'freightIgst', 18, currency], ['Freight total after discount', 'freightTotal', 24, currency],
  ]);
  const items = make('Line items', [['Invoice', 'invoiceNumber', 25], ['SKU', 'sku', 25], ['Product', 'productName', 45], ['Model', 'modelNumber', 25],
    ['HSN/SAC', 'hsn'], ['Quantity', 'quantity', 12, '0'], ['Returned qty', 'returnedQuantity', 15, '0'], ['Unit', 'unit', 12],
    ['Unit price', 'unitPrice', 18, currency], ['Discount %', 'discountPercent', 15, '0.00'], ['GST %', 'gstRate', 12, '0.00'],
    ['Taxable', 'taxable', 18, currency], ['CGST', 'cgst', 18, currency], ['SGST', 'sgst', 18, currency], ['IGST', 'igst', 18, currency], ['Line total', 'lineTotal', 18, currency], ['Serial numbers', 'serials', 55], ['Variant', 'variantName', 20]]);
  const payments = make('Payments and refunds', [['Invoice', 'invoiceNumber', 25], ['Date (IST)', 'date', 24, 'dd-mmm-yyyy hh:mm'], ['Type', 'type', 15], ['Method', 'method', 15], ['Amount', 'amount', 18, currency], ['Reference', 'reference', 35], ['Customer', 'customerName', 28], ['Phone', 'phone', 20], ['Customer GSTIN', 'gstin', 24], ['Credit note', 'creditNoteNumber', 28]]);
  const returns = make('Returns', [['Invoice', 'invoiceNumber', 25], ['Credit note', 'creditNoteNumber', 28], ['Date (IST)', 'date', 24, 'dd-mmm-yyyy hh:mm'], ['Customer', 'customerName', 28], ['Phone', 'phone', 20], ['Customer GSTIN', 'gstin', 24], ['Credit note amount', 'amount', 20, currency], ['Reason', 'reason', 35], ['Returned products / SKU / model / quantity', 'items', 75], ['Refunds linked to this return', 'linkedRefunds', 65], ['Other refunds on invoice (not allocated to a return)', 'otherRefunds', 65], ['Total invoice refunds processed', 'invoiceRefunded', 24, currency], ['Invoice refund still due', 'refundDue', 24, currency], ['Refund status', 'refundStatus', 28], ['Invoice date (IST)', 'invoiceDate', 24, 'dd-mmm-yyyy hh:mm'], ['Bill type', 'billType'], ['Invoice status', 'status'], ['Email', 'email', 30], ['WhatsApp', 'whatsappNumber'], ['Address', 'address', 55], ['City', 'city'], ['State', 'state'], ['PIN code', 'pincode'], ['Returned quantity', 'quantity'], ['Taxable value', 'taxable', 20, currency], ['CGST', 'cgst', 18, currency], ['SGST', 'sgst', 18, currency], ['IGST', 'igst', 18, currency], ['Returned goods total', 'goodsTotal', 22, currency], ['Credit adjustment (charges / rounding)', 'adjustment', 30, currency], ['Original invoice total', 'invoiceTotal', 24, currency], ['Invoice net received', 'paidAmount', 22, currency], ['Invoice balance due', 'balanceDue', 22, currency]]);
  const returnItems = make('Return line items', [['Invoice', 'invoiceNumber', 25], ['Credit note', 'creditNoteNumber', 28], ['Date (IST)', 'date', 24, 'dd-mmm-yyyy hh:mm'], ['Customer', 'customerName', 28], ['Customer GSTIN', 'gstin', 24], ['Product', 'productName', 45], ['Variant', 'variantName'], ['SKU', 'sku'], ['Model', 'modelNumber'], ['HSN/SAC', 'hsn'], ['Unit', 'unit'], ['Returned quantity', 'quantity'], ['Original unit price', 'unitPrice', 20, currency], ['Discount %', 'discountPercent'], ['Allocated item discount', 'discountAmount', 24, currency], ['Allocated bill discount', 'billDiscountAmount', 24, currency], ['GST %', 'gstRate'], ['Taxable value', 'taxable', 20, currency], ['CGST', 'cgst', 18, currency], ['SGST', 'sgst', 18, currency], ['IGST', 'igst', 18, currency], ['Goods credit', 'lineTotal', 20, currency], ['Returned serials (if recorded)', 'serials', 45], ['Reason', 'reason', 40]]);

  // Excel has no timezone. Store a typed date representing the IST wall clock.
  const localDate = value => new Date(new Date(value).getTime() + 330 * 60000);
  for (const sale of sales) {
    orders.addRow({ ...sale, ...sale.customer, date: localDate(posDocumentDate(sale)), freightAmount: sale.freight?.taxMode === 'exclusive' ? sale.freight.amount : Math.round((sale.freight?.amount || 0) / (1 + (sale.freight?.gstRate || 0) / 100) * 100) / 100, freightTaxable: sale.freight?.taxable || 0, freightCgst: sale.freight?.cgst || 0, freightSgst: sale.freight?.sgst || 0, freightIgst: sale.freight?.igst || 0, freightTotal: sale.freight?.netAmount || 0, freightRate: sale.freight?.gstRate ?? '', freightHsn: sale.freight?.amount ? '996511' : '', net: sale.status === 'voided' ? 0 : sale.total - (sale.returnedAmount || 0) });
    sale.items.forEach(item => items.addRow({ ...item, invoiceNumber: sale.invoiceNumber, serials: item.serialNumbers.join(', ') }));
    for (const [type, entries] of [['Payment', sale.payments], ['Refund', sale.refunds || []]]) entries.forEach(p => payments.addRow({ ...p, customerName: sale.customer.name, phone: sale.customer.phone, gstin: sale.customer.gstin || '', invoiceNumber: sale.invoiceNumber, date: localDate(p.createdAt), type }));
    returnReportRows(sale).forEach(row => {
      returns.addRow({ ...row, date: localDate(row.createdAt), invoiceDate: localDate(row.invoiceDate) });
      row.lines.forEach(line => returnItems.addRow({ ...line, invoiceNumber: row.invoiceNumber, creditNoteNumber: row.creditNoteNumber, date: localDate(row.createdAt), customerName: row.customerName, gstin: row.gstin, reason: row.reason }));
    });
  }
  workbook.eachSheet(sheet => {
    sheet.eachRow((row, n) => { if (n > 1) row.eachCell(cell => { cell.alignment = { vertical: 'top', wrapText: true }; }); });
    sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, printTitlesRow: '1:1' };
  });
  return workbook.xlsx.writeBuffer();
}
