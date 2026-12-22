export const ENQUIRY_STATUSES = ['new', 'in-progress', 'completed', 'closed', 'spam'];
export const ENQUIRY_STATUS_LABELS = {
  new: 'New', 'in-progress': 'In Progress', completed: 'Completed', closed: 'Closed', spam: 'Spam',
};
export const LEGACY_ENQUIRY_STATUSES = {
  pending: 'new', contacted: 'in-progress', processing: 'in-progress', cancelled: 'closed',
};
export const canonicalEnquiryStatus = (status) => LEGACY_ENQUIRY_STATUSES[status] || status;
export const ALLOWED_ENQUIRY_TRANSITIONS = {
  new: ['in-progress', 'closed', 'spam'],
  'in-progress': ['completed', 'closed', 'spam'],
  completed: ['closed', 'spam'],
  closed: ['completed'],
  spam: [],
};

// Admins may correct/reopen any checkout or WhatsApp order. Availability
// enquiries retain their separate workflow. Validation and permissions still
// happen on the server; this helper keeps both admin status menus in sync.
export const allowedAdminStatusTransitions = record => {
  const current = canonicalEnquiryStatus(record?.status);
  if (!['out-of-stock', 'on-demand'].includes(record?.enquiryType)) {
    return ENQUIRY_STATUSES.filter(status => status !== current);
  }
  return ALLOWED_ENQUIRY_TRANSITIONS[current] || [];
};
