import mongoose from 'mongoose';
import { Enquiry } from '../models/Enquiry.js';
import { storageService } from './storage/storage.service.js';
import { getStorageProvider } from '../integrations/storage/index.js';
import { AppError } from '../utils/AppError.js';
import { orderProductIds } from '../../../shared/orderDocuments.js';

export async function uploadOrderDocument(id, kind, file, productIds, adminId) {
  const order = await Enquiry.findById(id).lean();
  if (!order || ['out-of-stock','on-demand'].includes(order.enquiryType)) throw new AppError('Order not found.',404,'NOT_FOUND');
  if (!['invoice','builty'].includes(kind)) throw new AppError('Invalid document type.',400,'VALIDATION_ERROR');
  const ids = productIds || [];
  if (!Array.isArray(ids) || ids.length > 100 || ids.some(value => !orderProductIds(order).includes(String(value)))) throw new AppError('Select products belonging to this order.',400,'VALIDATION_ERROR');
  if ((order.orderDocuments || []).length >= 30) throw new AppError('This order already has 30 documents. Remove an obsolete document first.',400,'VALIDATION_ERROR');
  const stored = await storageService.uploadFile({...file, folder:`vinexus/order-documents/${id}`, category:'order-document'});
  const document = { _id:new mongoose.Types.ObjectId(),kind,...stored,name:file.originalname.slice(0,180),mimetype:stored.resourceType==='image'?'image/webp':'application/pdf',productIds:ids,uploadedBy:adminId,uploadedAt:new Date() };
  try {
    // One atomic append retains simultaneous uploads and does not overwrite status.
    const updated = await Enquiry.findOneAndUpdate({_id:id, $expr:{$lt:[{$size:{$ifNull:['$orderDocuments',[]]}},30]}},{$push:{orderDocuments:document}},{new:true,runValidators:true});
    if (!updated) throw new AppError('Order changed. Refresh and try again.',409,'CONFLICT');
    return updated;
  } catch(error) { await storageService.deleteFile(stored.publicId).catch(()=>{}); throw error; }
}
export async function downloadOrderDocument(id, documentId, userId) {
  const order = await Enquiry.findOne({_id:id,...(userId?{userId}:{})}).lean();
  const document = order?.orderDocuments?.find(doc=>String(doc._id)===documentId);
  if (!document) throw new AppError('Document not found.',404,'NOT_FOUND');
  return {document,buffer:await getStorageProvider().readOrderDocument(document)};
}
export async function removeOrderDocument(id, documentId) {
  const {assertOrderInvoice,invoiceRequiredForStatus}=await import('../../../shared/orderDocuments.js');
  const session=await mongoose.startSession();let document;
  try{await session.withTransaction(async()=>{
    const order=await Enquiry.findById(id).session(session);
    document=order?.orderDocuments?.find(doc=>String(doc._id)===documentId);
    if(!document)throw new AppError('Document not found.',404,'NOT_FOUND');
    const remaining=order.orderDocuments.filter(doc=>String(doc._id)!==documentId);
    if(invoiceRequiredForStatus(order.status)&&assertOrderInvoice({items:order.items,orderDocuments:remaining}))throw new AppError('Upload the replacement invoice before removing this document.',409,'INVOICE_REQUIRED');
    order.orderDocuments=remaining;await order.save({session});
  });}finally{await session.endSession();}
  // Persistent asset cleanup intents are retried by the existing cleanup worker.
  await storageService.deleteFile(document.publicId);
}
