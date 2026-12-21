import {z} from 'zod';
import { reorderOwnOrder } from '../services/enquiry.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { downloadOrderDocument } from '../services/orderDocuments.service.js';
import { Router } from 'express';
import {
  createWhatsAppOrder, createEnquiry, createAvailability, sendCustomerMessage, readCustomerReplies,
  fetchMyEnquiries,
  fetchMyEnquiryById,
} from '../controllers/enquiry.controller.js';
import { validate } from '../middlewares/validate.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  whatsappOrderSchema, createEnquirySchema, availabilityEnquirySchema, customerEnquiryMessageSchema, readEnquiryRepliesSchema,
  getEnquiryByIdSchema,
  getEnquiriesQuerySchema,
} from '../validators/enquiry.validator.js';

const router = Router();

// Protected Customer / Dealer Enquiry Operations
router.use(authenticate, authorize('customer', 'dealer', 'installer'));

router.post('/:id/reorder', validate(getEnquiryByIdSchema),asyncHandler(async(req,res)=>ApiResponse.success(res,'Order added to cart at current prices.',await reorderOwnOrder(req.user._id,req.params.id))));
router.post('/whatsapp', validate(whatsappOrderSchema), createWhatsAppOrder);
router.post('/availability', validate(availabilityEnquirySchema), createAvailability);
router.post('/:id/messages', validate(customerEnquiryMessageSchema), sendCustomerMessage);
router.post('/:id/read', validate(readEnquiryRepliesSchema), readCustomerReplies);
router.post('/', validate(createEnquirySchema), createEnquiry);
router.get('/', validate(getEnquiriesQuerySchema), fetchMyEnquiries);
router.get('/:id/documents/:documentId', validate({params:getEnquiryByIdSchema.params.extend({documentId:z.string().regex(/^[a-f\d]{24}$/i)})}), asyncHandler(async(req,res)=>{
  const {document,buffer}=await downloadOrderDocument(req.params.id,req.params.documentId,req.user._id);
  res.set({'Content-Type':document.mimetype,'Content-Disposition':`attachment; filename="${document.kind}-${req.params.id}.${document.format || 'pdf'}"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}).send(buffer);
}));
router.get('/:id', validate(getEnquiryByIdSchema), fetchMyEnquiryById);

export default router;
