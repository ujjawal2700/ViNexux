export const hasPosDraftWork = draft => Boolean(
  draft.items?.length || ['name', 'phone', 'whatsappNumber', 'email', 'address', 'city', 'pincode', 'gstin'].some(key => String(draft.customer?.[key] || '').trim()) ||
  draft.shipping || String(draft.notes || '').trim() || draft.freight?.amount > 0 || draft.additionalCharges?.length || draft.billDiscount?.value > 0 ||
  draft.dueDate || draft.invoiceNumber || draft.sourceEnquiryId
);
