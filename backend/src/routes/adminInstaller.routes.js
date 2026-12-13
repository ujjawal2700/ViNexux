import { listAccountUsers } from '../services/customer.service.js';
import { getCustomersQuerySchema } from '../validators/customer.validator.js';
import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { mountAccountCrud } from '../services/adminAccount.service.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { validate } from '../middlewares/validate.js';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { AppError } from '../utils/AppError.js';
const router = Router();
router.use(authenticate, authorize('admin'));
mountAccountCrud(router, 'installer');
const params = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) });
router.get('/', validate({ query: getCustomersQuerySchema.query.omit({ showDealerPrices: true }) }), asyncHandler(async (req, res) => {
  const { users: installers, pagination } = await listAccountUsers(req.query, false, 'installer');
  ApiResponse.success(res, 'Installer accounts', { installers, pagination });
}));
router.get('/:id', validate({ params }), asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, role: 'installer' }).select('+installerDocuments -currentSessionId').lean();
  if (!user) throw new AppError('Installer not found.', 404, 'NOT_FOUND');
  ApiResponse.success(res, 'Installer account', { user });
}));
router.put('/:id/status', validate({ params, body: z.object({ accountStatus: z.enum(['active', 'blocked']) }).strict() }), asyncHandler(async (req, res) => {
  const user = await User.findOneAndUpdate({ _id: req.params.id, role: 'installer' }, { $set: { accountStatus: req.body.accountStatus, status: req.body.accountStatus } }, { new: true });
  if (!user) throw new AppError('Installer not found.', 404, 'NOT_FOUND');
  if (req.body.accountStatus === 'blocked') await Session.updateMany({ userId: user._id }, { $set: { isActive: false, revokedAt: new Date() } });
  ApiResponse.success(res, 'Installer status updated.', { user });
}));
export default router;
