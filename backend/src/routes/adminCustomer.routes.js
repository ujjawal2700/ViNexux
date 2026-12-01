import { mountAccountCrud } from '../services/adminAccount.service.js';
import { Router } from 'express';
import {
  updateCustomerPricingController,
  getCustomers,
  getCustomer,
  updateCustomerStatusController,
} from '../controllers/adminCustomer.controller.js';
import { validate } from '../middlewares/validate.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import {
  updateCustomerPricingSchema,
  getCustomerByIdSchema,
  updateCustomerStatusSchema,
  getCustomersQuerySchema,
} from '../validators/customer.validator.js';

const router = Router();

// Protected Admin Customer Management Operations
router.use(authenticate, authorize('admin'));
mountAccountCrud(router, 'customer');

router.get('/', validate(getCustomersQuerySchema), getCustomers);
router.get('/:id', validate(getCustomerByIdSchema), getCustomer);
router.put('/:id/pricing', validate(updateCustomerPricingSchema), updateCustomerPricingController);
router.put('/:id/status', validate(updateCustomerStatusSchema), updateCustomerStatusController);

export default router;
