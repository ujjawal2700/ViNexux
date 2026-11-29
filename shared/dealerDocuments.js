// Keep the legacy Aadhaar document readable; new submissions require both sides.
export const DEALER_DOCUMENT_TYPES = ['gst', 'pan', 'aadhaar-front', 'aadhaar-back', 'aadhaar', 'msme'];
export const REQUIRED_DEALER_DOCUMENT_TYPES = ['gst', 'aadhaar-front', 'aadhaar-back'];
export const DEALER_DOCUMENT_LABELS = { gst: 'GST certificate', pan: 'PAN card', 'aadhaar-front': 'Aadhaar front photo', 'aadhaar-back': 'Aadhaar back photo', aadhaar: 'Aadhaar card (legacy)', msme: 'Udyam certificate' };
export const hasRequiredDealerDocuments = documents => REQUIRED_DEALER_DOCUMENT_TYPES.every(type => (documents || []).some(document => document.type === type && document.url));
