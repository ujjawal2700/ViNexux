export const todayInIndia = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
export const posDocumentDate = record => {
  const day = record.documentType === 'delivery-note' ? record.deliveryNoteDate || record.dispatchDetails?.date : record.invoiceDate;
  return day ? `${day}T00:00:00+05:30` : record.createdAt;
};
export const validInvoiceDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') &&
  Number.isFinite(new Date(`${value}T00:00:00Z`).getTime()) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
