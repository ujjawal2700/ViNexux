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
router.get('/:id/pos-draft', validate(getEnquiryByIdSchema), asyncHandler(async (req, res) => {
  const access = req.user.isEmployee ? { role: 'admin', ...req.adminAccess } : req.user;
  if (!canAdmin(access, 'pos', 'read') || !canAdmin(access, 'pos', 'write')) throw new AppError('POS read and write access are required to send an order to billing.', 403, 'FORBIDDEN');
  res.set('Cache-Control', 'private, no-store');
  return ApiResponse.success(res, 'Bill prepared.', await prepareEnquiryBill(req.params.id, req.user._id));
}));
router.get('/:id', validate(getEnquiryByIdSchema), fetchAdminEnquiryById);
router.put('/:id', validate(adminUpdateEnquiryStatusSchema), changeEnquiryStatus);
router.put('/:id/status', validate(adminUpdateEnquiryStatusSchema), changeEnquiryStatus);
router.post('/:id/sync-google-sheet', validate(getEnquiryByIdSchema), syncEnquiryToGoogleSheet);
router.post('/:id/resend-whatsapp', validate(getEnquiryByIdSchema), resendEnquiryWhatsAppNotification);

export default router;

