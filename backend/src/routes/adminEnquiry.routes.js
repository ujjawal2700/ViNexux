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
  if (!req.query.source) req.query.source = 'storefront';
  if (!req.user.isEmployee) return next();
  let whatsapp = req.query.source === 'whatsapp';
  const action = ['GET', 'HEAD'].includes(req.method) ? 'read' : 'write';
  let type = req.query.userType;
  const recordId = req.path.split('/')[1];
  if (recordId) {
    if (!mongoose.isValidObjectId(recordId)) throw new AppError('Invalid enquiry ID.', 400, 'VALIDATION_ERROR');
    const record = await Enquiry.findById(recordId).select('userType source').lean();
    if (!record) throw new AppError('Enquiry not found.', 404, 'NOT_FOUND');
    type = record.userType;
    whatsapp = record.source === 'whatsapp';
  }
  if (!type && !whatsapp) {
    const allowed = ['customer', 'dealer'].filter(value => canAdmin({ role: 'admin', ...req.adminAccess }, `enquiries-${value}s`, action));
    if (allowed.length === 2) { req.adminPermissionSection = 'enquiries-customers'; }
    else if (allowed.length === 1) { type = allowed[0]; req.query.userType = type; }
  }
  if (type) req.adminPermissionSection = `enquiries-${type}s`;
  if (whatsapp) req.adminPermissionSection = 'whatsapp-orders';
  if (auditContext.getStore()) auditContext.getStore().section = req.adminPermissionSection || 'enquiries';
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

