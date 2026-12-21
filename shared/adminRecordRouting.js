import { isAvailabilityEnquiry } from './enquiryConversation.js';
export const adminRecordSection=record=>record?.source==='whatsapp'?'whatsapp-orders':isAvailabilityEnquiry(record)?'enquiries':'orders';
export const adminRecordPath=record=>`/admin/${adminRecordSection(record)}/${record?._id}`;
export const customerTypeLabel=type=>type==='dealer'?'B2B':type==='installer'?'Installer':'B2C';
