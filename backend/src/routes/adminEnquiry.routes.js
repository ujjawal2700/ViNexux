import {CourierPartner} from '../models/CourierPartner.js';
import {saveOrderDispatch} from '../services/orderDispatch.service.js';
import { z } from 'zod';
import { uploadSingle } from '../middlewares/upload.middleware.js';
import { uploadOrderDocument, downloadOrderDocument, removeOrderDocument } from '../services/orderDocuments.service.js';
import { POS_ENABLED } from '../../../shared/operationsAvailability.js';
import { adminRecordSection } from '../../../shared/adminRecordRouting.js';
import { prepareEnquiryBill } from '../services/posEnquiry.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import mongoose from 'mongoose';
import { Enquiry } from '../models/Enquiry.js';
import { canAdmin } from '../../../shared/adminAccess.js';
import { auditContext } from '../audit/audit.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Router } from 'express';
import {
  fetchAllEnquiries,
  fetchAdminEnquiryById,
  changeEnquiryStatus,
  syncEnquiryToGoogleSheet,
  resendEnquiryWhatsAppNotification,
} from '../controllers/enquiry.controller.js';
import { validate } from '../middlewares/validate.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  getEnquiryByIdSchema,
  adminUpdateEnquiryStatusSchema,
  getEnquiriesQuerySchema,
} from '../validators/enquiry.validator.js';

const router = Router();

// Protected Admin Enquiry Management Operations
router.use(authenticate, asyncHandler(async (req, res, next) => {
  const ordersRoute = req.baseUrl.endsWith('/orders');
  const recordId = req.path.split('/')[1];
  let section = req.query.source === 'whatsapp' && !ordersRoute ? 'whatsapp-orders' : ordersRoute ? 'orders' : 'enquiries';
  let type = req.query.userType;
  if (!recordId) {
    req.query.source = section === 'whatsapp-orders' ? 'whatsapp' : 'storefront';
    req.adminRecordKind = section === 'orders' ? 'order' : section === 'enquiries' ? 'availability' : undefined;
  } else {
    if (!mongoose.isValidObjectId(recordId)) throw new AppError('Invalid record ID.',400,'VALIDATION_ERROR');
    const record=await Enquiry.findById(recordId).select('userType source enquiryType').lean();
    if (!record || (ordersRoute && adminRecordSection(record) !== 'orders')) throw new AppError('Record not found.',404,'NOT_FOUND');
    section=adminRecordSection(record);type=record.userType;
  }
  req.adminPermissionSection=section;
  if (req.user.isEmployee && ['orders','enquiries'].includes(section) && !Object.hasOwn(req.adminAccess?.permissions || {},section)) {
    const action=['GET','HEAD'].includes(req.method)?'read':'write';
    const access={role:'admin',...req.adminAccess};
    const allowed=['customer','dealer'].filter(value=>canAdmin(access,`enquiries-${value}s`,action));
    if (type && !allowed.includes(type)) throw new AppError('This record is outside your role.',403,'FORBIDDEN');
    req.adminAllowedUserTypes=allowed;
  }
  if (auditContext.getStore()) auditContext.getStore().section=section;
  next();
}), authorize('admin'));

router.get('/', validate(getEnquiriesQuerySchema), fetchAllEnquiries);
router.get('/:id/couriers', asyncHandler(async(req,res)=>ApiResponse.success(res,'Courier choices',{partners:await CourierPartner.find().sort({name:1}).lean()})));
router.get('/:id/pos-draft', validate(getEnquiryByIdSchema), asyncHandler(async (req, res) => {
  if (!POS_ENABLED) throw new AppError('POS is temporarily paused. Use order documents.',503,'OPERATIONS_PAUSED');
  const access = req.user.isEmployee ? { role: 'admin', ...req.adminAccess } : req.user;
  if (!canAdmin(access, 'pos', 'read') || !canAdmin(access, 'pos', 'write')) throw new AppError('POS read and write access are required to send an order to billing.', 403, 'FORBIDDEN');
  res.set('Cache-Control', 'private, no-store');
  return ApiResponse.success(res, 'Bill prepared.', await prepareEnquiryBill(req.params.id, req.user._id));
}));
// Order-scoped permission checks above run BEFORE parsing any uploaded file.
router.post('/:id/documents/:kind', uploadSingle('file','order-document'), asyncHandler(async(req,res)=>{
  let productIds=[];
  try { productIds=JSON.parse(req.body.productIds || '[]'); } catch { throw new AppError('Invalid product selection.',400,'VALIDATION_ERROR'); }
  const order=await uploadOrderDocument(req.params.id,req.params.kind,req.file,productIds,req.user._id);
  return ApiResponse.success(res,'Order document saved.',{enquiry:order});
}));
router.get('/:id/documents/:documentId', asyncHandler(async(req,res)=>{
  const {document,buffer}=await downloadOrderDocument(req.params.id,req.params.documentId);
  res.set({'Content-Type':document.mimetype,'Content-Disposition':`attachment; filename="${document.kind}-${req.params.id}.${document.format || 'pdf'}"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}).send(buffer);
}));
router.delete('/:id/documents/:documentId', asyncHandler(async(req,res)=>{
  await removeOrderDocument(req.params.id,req.params.documentId);return ApiResponse.success(res,'Document removed.');
}));
router.put('/:id/dispatch', validate({...getEnquiryByIdSchema,body:z.object({courierPartnerId:z.string().regex(/^[a-f0-9]{24}$/i).nullable().default(null),invoiceNumber:z.string().trim().max(100).default(''),courier:z.string().trim().max(150).default(''),docketNumber:z.string().trim().max(100).default(''),boxes:z.number().int().min(0).max(10000).default(0)}).strict()}),asyncHandler(async(req,res)=>{
  const enquiry=await saveOrderDispatch(req.params.id,req.body);
  if(!enquiry)throw new AppError('Order not found.',404,'NOT_FOUND');
  return ApiResponse.success(res,'Dispatch details saved.',{enquiry});
}));
router.get('/:id', validate(getEnquiryByIdSchema), fetchAdminEnquiryById);
router.put('/:id', validate(adminUpdateEnquiryStatusSchema), changeEnquiryStatus);
router.put('/:id/status', validate(adminUpdateEnquiryStatusSchema), changeEnquiryStatus);
router.post('/:id/sync-google-sheet', validate(getEnquiryByIdSchema), syncEnquiryToGoogleSheet);
router.post('/:id/resend-whatsapp', validate(getEnquiryByIdSchema), resendEnquiryWhatsAppNotification);

export default router;

