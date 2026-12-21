import { POS_ENABLED } from '../../../shared/operationsAvailability.js';
import { AppError } from '../utils/AppError.js';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { Brand } from '../models/Brand.js';
import { User } from '../models/User.js';
import { z } from 'zod';
import { detailedReportQuery, getDetailedReport } from '../services/detailedReport.service.js';
import { detailedReportExcel, detailedReportPdf } from '../services/detailedReportExport.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { Router } from 'express';
import {
  getSummaryReport,
  getEnquiriesReport,
  getDealersReport,
  getCustomersReport,
} from '../controllers/adminReport.controller.js';
import { validate } from '../middlewares/validate.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  getEnquiryReportQuerySchema,
  getDealerReportQuerySchema,
  getCustomerReportQuerySchema,
} from '../validators/report.validator.js';

const router = Router();

// Protected Admin Reports Operations
router.use(authenticate, authorize('admin'));
router.use((req,res,next)=>{if(!POS_ENABLED && req.path.startsWith('/detailed') && !req.query.type)req.query.type='enquiries';next();});
// Retain POS report implementations, but pause their public entry points.
router.use((req,res,next)=>!POS_ENABLED && (['sales','returns'].includes(req.query.type) || /^\/(sales|returns)(\/|$)/.test(req.path)) ? next(new AppError('POS reports are temporarily paused.',503,'OPERATIONS_PAUSED')):next());

router.get('/options', validate({ query: z.object({ search: z.string().trim().max(150).default('') }) }), asyncHandler(async (req, res) => {
  const search = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const [products, categories, brands, admins] = await Promise.all([
    Product.find(search ? { $or: [{ name: new RegExp(search, 'i') }, { sku: new RegExp(search, 'i') }] } : {}).select('name sku').sort({ name: 1 }).limit(50).lean(),
    Category.find({}).select('name').sort({ name: 1 }).limit(5000).lean(),
    Brand.find({}).select('name').sort({ name: 1 }).limit(5000).lean(),
    User.find({ role: 'admin' }).select('fullName').sort({ fullName: 1 }).limit(1000).lean(),
  ]);
  res.set('Cache-Control', 'no-store');
  return ApiResponse.success(res, 'Report filter options', { products, categories, brands, admins });
}));
router.get('/detailed', validate({ query: detailedReportQuery }), asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  return ApiResponse.success(res, 'Detailed report retrieved', await getDetailedReport(req.query));
}));
router.get('/detailed/export', validate({ query: detailedReportQuery }), asyncHandler(async (req, res) => {
  const report = await getDetailedReport(req.query, true);
  const format = req.query.format || 'xlsx';
  const buffer = format === 'pdf' ? await detailedReportPdf(report) : await detailedReportExcel(report);
  res.set('Cache-Control', 'no-store');
  res.type(format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.attachment(`vinexus-${req.query.type}-report.${format}`).send(buffer);
}));
router.get('/summary', getSummaryReport);
router.get('/enquiries', validate(getEnquiryReportQuerySchema), getEnquiriesReport);
router.get('/dealers', validate(getDealerReportQuerySchema), getDealersReport);
router.get('/customers', validate(getCustomerReportQuerySchema), getCustomersReport);

export default router;
