import api from '../api/axios';
export const quoteRequest = async (path = '', options = {}) => (await api({ url: `/received-quotations${path}`, ...options })).data.data;
export const adminQuoteRequest = async (path = '', options = {}) => (await api({ url: `/admin/customer-quotations${path}`, ...options })).data.data;
const pdfBlob = async (id, admin) => (await api.get(`${admin ? '/admin/customer-quotations' : '/received-quotations'}/${id}/pdf`, { responseType: 'blob' })).data;
const savePdf = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
export async function downloadQuotation(id, admin = false) {
  savePdf(await pdfBlob(id, admin), `VI-Nexus-quotation-${id}.pdf`);
}
export async function shareQuotation(id, admin = false, title = 'VI Nexus quotation') {
  const blob = await pdfBlob(id, admin);
  const file = new File([blob], `VI-Nexus-${title.replace(/[^a-z\d-]/gi, '-').slice(0, 80)}.pdf`, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] }) && navigator.share) {
    try { await navigator.share({ files: [file], title }); return 'shared'; }
    catch (error) { if (error.name === 'AbortError') return 'cancelled'; throw error; }
  }
  savePdf(file, file.name);
  return 'downloaded';
}
