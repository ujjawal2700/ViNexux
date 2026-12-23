import { brandNames } from '../middlewares/brandNames.js';
import shippingRoutes from './shipping.routes.js';
import { POS_ENABLED, LEDGER_ENABLED } from '../../../shared/operationsAvailability.js';
import { adminQuotationRoutes, receivedQuotationRoutes } from './adminQuotation.routes.js';
import adminInstallerRoutes from './adminInstaller.routes.js';
import ledgerRoutes from './ledger.routes.js';
import { cctvQuoteRoutes, adminCctvQuoteRoutes } from './cctvQuote.routes.js';
import seoRoutes from './seo.routes.js';
import dealerApplicationRoutes from './dealerApplication.routes.js';
import dealerAccountsRoutes from './dealerAccounts.routes.js';
import superAdminRoutes from './superAdmin.routes.js';
import maintenanceRoutes from './maintenance.routes.js';
import { maintenanceGuard } from '../middlewares/maintenance.middleware.js';
import adminFilterRoutes from './adminFilter.routes.js';
import { sharePage } from '../controllers/sharePage.controller.js';
import { adminOfferRoutes, publicOfferRoutes } from './offer.routes.js';
import campaignRoutes from './campaign.routes.js';
import communicationsRoutes from './communications.routes.js';
import adminAccessRoutes from './adminAccess.routes.js';
import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import categoryRoutes from './category.routes.js';
import productRoutes from './product.routes.js';
import dealerRoutes from './dealer.routes.js';
import adminRoutes from './admin.routes.js';
import adminCategoryRoutes from './adminCategory.routes.js';
import adminProductRoutes from './adminProduct.routes.js';
import adminDealerRoutes from './adminDealer.routes.js';
import cartRoutes from './cart.routes.js';
import enquiryRoutes from './enquiry.routes.js';
import addressRoutes from './address.routes.js';
import adminEnquiryRoutes from './adminEnquiry.routes.js';
import adminCustomerRoutes from './adminCustomer.routes.js';
import adminSessionRoutes from './adminSession.routes.js';
import adminReportRoutes from './adminReport.routes.js';
import adminCmsRoutes from './adminCms.routes.js';
import publicCmsRoutes from './publicCms.routes.js';
import uploadRoutes from './upload.routes.js';
import pushRoutes from './push.routes.js';
import adminBrandRoutes from './adminBrand.routes.js';
import posRoutes from './pos.routes.js';
import publicPosRoutes from './publicPos.routes.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

const router = Router();
router.use(maintenanceGuard);
router.use('/seo', seoRoutes);
router.use('/admin/maintenance', maintenanceRoutes);
router.get('/share-page', sharePage);

// Text saved in the database follows the same brand-name format as the code.
router.use(['/content', '/categories', '/products', '/offers', '/admin/cms'], brandNames);

// Mount system routes
router.use('/', healthRoutes);

// Mount authentication module
router.use('/auth', authRoutes);

// Mount catalog modules
router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);

// Mount public CMS content module
router.use('/content', publicCmsRoutes);

// Mount admin core & catalog/dealer management modules
router.use('/admin/shipping', shippingRoutes);
router.use('/admin/offers', adminOfferRoutes);
router.use('/offers', publicOfferRoutes);
router.use('/admin/campaigns', campaignRoutes);
router.use('/communications', communicationsRoutes);
router.use('/admin/access', adminAccessRoutes);
router.use('/admin/super-admins', superAdminRoutes);
router.use('/admin', adminRoutes);
router.use('/admin/pos', posRoutes);
// Temporarily commented out; do not delete ledger routes or persisted data.
router.use('/admin/ledger', (req,res,next) => LEDGER_ENABLED ? next() : res.status(503).json({success:false,message:'Account ledger is temporarily paused.'}), ledgerRoutes);
router.use('/pos', (req,res,next) => POS_ENABLED ? next() : res.status(503).json({success:false,message:'POS is temporarily paused. Use My Orders for order documents.'}), publicPosRoutes);
router.use('/admin/categories', adminCategoryRoutes);
router.use('/admin/products', adminProductRoutes);
router.use('/admin/filters', adminFilterRoutes);
router.use('/admin/brands', adminBrandRoutes);
router.use('/admin/dealers', adminDealerRoutes);
router.use('/admin/dealer-accounts', dealerAccountsRoutes);
router.use('/admin/enquiries', adminEnquiryRoutes);
router.use('/admin/orders', adminEnquiryRoutes);
router.use('/admin/installers', adminInstallerRoutes);
router.use('/admin/customers', adminCustomerRoutes);
router.use('/admin/sessions', adminSessionRoutes);
router.use('/admin/reports', adminReportRoutes);
router.use('/admin/cms', adminCmsRoutes);
router.use('/admin/upload', authenticate, authorize('admin'), uploadRoutes);
router.use('/upload', authenticate, authorize('admin'), uploadRoutes);

// Mount dealer module
router.use('/dealers/application', dealerApplicationRoutes);
router.use('/dealers', dealerRoutes);

// Mount cart, enquiry, and saved-address modules
router.use('/cart', cartRoutes);
router.use('/enquiries', enquiryRoutes);
router.use('/quotations', cctvQuoteRoutes);
router.use('/admin/quotations', adminCctvQuoteRoutes);
router.use('/admin/customer-quotations', adminQuotationRoutes);
router.use('/received-quotations', receivedQuotationRoutes);
router.use('/addresses', addressRoutes);

// Mount push notification token registration (any authenticated role)
router.use('/push', pushRoutes);

export default router;

